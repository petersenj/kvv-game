"""Fit one continuous rail elevation for both traffic directions.

Usage: python scripts/build-grades.py /path/to/elevation-cache
The OSM edge endpoints form a sparse linear system. Each measured rail
point pulls on its height, with a penalty on abrupt changes of grade.
Bridges and tunnels follow their approaches rather than the pixel below or
above them. Actual bridges get a vertical separation from crossing rails.
Measurements are metres above the DHHN reference. For rendering, the datum
is the central Karlsruhe tramway. This is a simulation, not a survey plan.
Trams near the centre are held at the datum. Run build-nordstadt-cutting.py
and build-neureut-underpass.py after build-ground.py to restore the cuttings.
"""
from pathlib import Path
import argparse
import zlib
import base64

import orjson
import numpy as np
import shapely as sh
import scipy.sparse as sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from height_raster import ROOT,Raster,railways

SRC=ROOT/'src/data'
DATUM=115.
TRAM,BRIDGE,BORE=1,32,32768
WIRE=8
STEP=14.
# Metres east and south of (456000,5428000), EPSG:25832.
REGIONAL=orjson.loads((SRC/'regional-platforms-data.json').read_bytes())['stops']


def fit_samples(lines, records):
    spans=np.maximum(1,np.rint(sh.length(lines)/STEP).astype(int))
    ends=np.cumsum(spans+1)
    first=ends-spans-1
    edge=np.repeat(np.arange(len(lines)),spans+1)
    at=(np.arange(ends[-1])-first[edge])/spans[edge]
    pts=sh.get_coordinates(sh.line_interpolate_point(lines[edge],at,normalized=True))
    # A geometric intersection has no node unless OSM says the rails join.
    links=np.array([r[:2]for r in records['links']])
    ids=np.arange(len(pts))
    ids[first]=links[:,0]+len(ids)
    ids[ends-1]=links[:,1]+len(ids)
    _,idx=np.unique(ids,return_inverse=True)
    offsets=[idx[first[i]:ends[i]]for i in range(len(first))]
    return pts,edge,offsets,idx,spans


def through_slope(pts,ids,offsets,lines,spans):
    # Penalise the difference of the incoming and outgoing grades. Join
    # a fork to each forward leg, never directly from one tip to the other.
    n=int(ids.max())+1
    coords=np.zeros((n,2))
    coords[ids]=pts
    u,v=np.concatenate([q[:-1]for q in offsets]),np.concatenate([q[1:]for q in offsets])
    lengths=np.repeat(sh.length(lines)/spans,spans)
    connections=[[] for _ in range(n)]
    for i,(a,b) in enumerate(zip(u,v)):
        if a!=b:
            connections[a].append((b,i))
            connections[b].append((a,i))
    rows=[]
    for i,neighbors in enumerate(connections):
        for j,(a,k) in enumerate(neighbors):
            for b,l in neighbors[j+1:]:
                if a==b:
                    continue
                if len(neighbors)>2:
                    left=coords[a]-coords[i]
                    right=coords[b]-coords[i]
                    if np.dot(left,right)>-.48*lengths[k]*lengths[l]:
                        continue
                rows.append([a,i,b,k,l])
    a,b,c,i,j=np.array(rows).T
    p=1/np.maximum(lengths[i],.08)
    q=1/np.maximum(lengths[j],.08)
    def matrix(ix,values):
        return sparse.csr_matrix((np.array(values).ravel(),(np.tile(np.arange(len(ix[0])),len(ix)),np.array(ix).ravel())),
                                 shape=(len(ix[0]),n))
    smooth=matrix([a,b,c],[p,-p-q,q])
    rate=matrix([u,v],[-1/np.maximum(.05,lengths),1/np.maximum(.05,lengths)])
    return smooth,rate,coords


def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def observations(raster,pts,edge,flags):
    x,z=pts.T
    h=raster.sample(x,z)
    top=raster.sample(x,z,surface=True)
    valid=np.isfinite(h)
    print('DGM points',sum(valid),'/',len(pts),'DOM',sum(np.isfinite(top)),flush=True)
    if not valid.all():
        d,nearest=cKDTree(pts[valid]).query(pts[~valid])
        print('DGM gaps',len(d),'longest',d.max().round(1),'m',pts[~valid][d.argmax()],flush=True)
        h[~valid]=h[valid][nearest]
    tram=(flags[edge]&TRAM)!=0
    span=(flags[edge]&BRIDGE)!=0
    tunnel=(flags[edge]&BORE)!=0
    weight=np.where(valid,.93,.003)
    # DGM1 is bare earth. At a viaduct the surface model can supply
    # the rail level. Later robust fitting rejects wires and roof returns.
    use=span&~tunnel&np.isfinite(top)&(top-h>=-.3)&(top-h<26)
    weight[span|tunnel]=0
    h[use]=top[use]-.04
    weight[use]=.79
    # The Karlsruhe tram tunnel and three portals use their own survey.
    # Hold the approach at the tram datum instead of restoring the hill
    # above the tunnel or the pavement crossing it.
    radial=np.hypot(x,z)
    city=tram&~span&~tunnel
    blend=smooth(2400,5000,radial)
    h[city]=DATUM+(h[city]-DATUM)*blend[city]
    level=city&(radial<2400)
    weight[level]=12
    return h,weight,top


def crossings(lines,flags,offsets):
    i,j=sh.STRtree(lines).query(lines,predicate='crosses')
    order=np.where(flags&BORE,-1,np.where(flags&BRIDGE,1,0))
    keep=order[i]>order[j]
    i,j=i[keep],j[keep]
    a,b=i,j
    pts=sh.centroid(sh.intersection(lines[a],lines[b]))
    coeffs=[]
    rows=[]
    cols=[]
    for sign,rails in [(1,a),(-1,b)]:
        ts=sh.line_locate_point(lines[rails],pts,normalized=True)
        for k,(rail,t) in enumerate(zip(rails,ts)):
            r=offsets[rail]
            s=t*(len(r)-1)
            lo=min(len(r)-2,int(s))
            rows.extend([k,k])
            cols.extend(r[lo:lo+2])
            coeffs.extend([sign*(1-s+lo),sign*(s-lo)])
    n=max(p.max()for p in offsets)+1
    matrix=sparse.csr_matrix((coeffs,(rows,cols)),shape=(len(a),n))
    return matrix,a,b,sh.get_coordinates(pts)


def platform_links(lines,flags,offsets,coords):
    # Keep a long shared island level, including the two tracks on
    # opposite sides. Use the actual face polylines, not a circular area.
    tree=cKDTree(coords)
    tracks=sh.STRtree(lines)
    stations={}
    for sid,stop in REGIONAL.items():
        edges=[]
        for p in stop['platforms']:
            a=p['outline']
            for i,_ in p['edges']:
                q=sh.LineString(np.array([a[i],a[(i+1)%len(a)]])+stop['origin'])
                if q.length>.5:
                    edges.append(q)
        if not edges:
            continue
        xy=sh.get_coordinates(sh.segmentize(edges,1))
        ids=tree.query_ball_point(xy,3.8)
        mask=np.unique([v for vs in ids for v in vs]).astype(int)
        # A railway can leave a platform on a viaduct straight over
        # another line. Only the parallel tracks touch a platform face.
        if len(mask):
            use=set()
            platform=sh.MultiLineString(edges)
            area=platform.buffer(4.2)
            for rail in tracks.query(area):
                # The two light-rail platforms at Hubstraße occupy the
                # upper level. The main line passes the tips at an angle
                # shallow enough to satisfy a tangent test on its own.
                if sid=='k1510' and not flags[rail]&2:continue
                line=lines[rail]
                for v in offsets[rail]:
                    pt=sh.Point(coords[v])
                    if not area.covers(pt):continue
                    along=line.project(pt)
                    a=np.array(line.interpolate(min(line.length,along+3)).coords[0])
                    b=np.array(line.interpolate(max(0,along-3)).coords[0])
                    direction=(b-a)/max(.001,np.linalg.norm(b-a))
                    for face in edges:
                        if face.distance(pt)>4.2:continue
                        tangent=np.subtract(*list(face.coords))/face.length
                        if abs(np.dot(tangent,direction))>.925:
                            use.add(v)
                            break
            mask=np.asarray([i for i in mask if i in use],int)
        if not len(mask):
            continue
        stations[sid]=mask
    return stations


def parallel_ties(pts,idx,edge,spans,flags,xy):
    # Compare each survey sample to a point on the neighbouring rail at
    # the *same chainage*. The two OSM ways rarely have matching vertices.
    # Orientations separate diagonal crossings. Bridges and bores only
    # match other spans of the same type.
    start=np.flatnonzero(edge[1:]==edge[:-1])
    seg=pts[start+1]-pts[start]
    length=np.linalg.norm(seg,axis=1)
    tangent=seg/np.maximum(length[:,None],.01)
    d=np.empty(pts.shape)
    d[start+1]=tangent
    d[start]=tangent
    links=cKDTree(pts).sparse_distance_matrix(cKDTree(pts[start]+seg*.5),14,output_type='coo_matrix')
    i,k=links.row,links.col
    j=start[k]
    keep=(edge[i]!=edge[j]) & (((flags[edge[i]]^flags[edge[j]])&(BRIDGE|BORE))==0)
    i,j,k=i[keep],j[keep],k[keep]
    a=pts[i]-pts[j]
    dot=lambda a,b:np.sum(a*b,axis=1)
    u=dot(a,tangent[k])/np.maximum(length[k],.01)
    dist=np.linalg.norm(a-seg[k]*u[:,None],axis=1)
    span=(flags[edge[j]]&(BORE|BRIDGE))!=0
    # A separation greater than about two track centres is not a match
    # except for paired tunnel tubes or spans separated by a pier.
    good=(u>=0)&(u<=1)&(dist<np.where(span,11.8,6.45))&(dist>.08)&(np.abs(dot(tangent[k],d[i]))>.976)
    i,j,u,span=i[good],j[good],u[good],span[good]
    scale=np.where(span,15.,4.)
    a=np.stack([idx[i],idx[j],idx[j+1]],axis=1).ravel()
    values=np.stack([scale,scale*(u-1),-u*scale],axis=1)
    return sparse.csr_matrix((values.ravel(),(np.repeat(np.arange(len(i)),3),a)),shape=(len(i),len(xy)))


def tram_stops(xy,idx,edge,flags):
    # A street stop can have a staggered pair of platforms. Fit each
    # boarding zone independently, without flattening the whole street.
    import subprocess
    data=subprocess.check_output(['node','--input-type=module','-e',"""
import {route,lines,Track} from './src/simulation/simulation.js'
import {hasRegionalPlatforms} from './src/stations/regional/regional-platforms-data.js'
const stops=new Map()
for(const [i,l] of lines.entries())for(const rev of [false,true]){
  const t=new Track(route(i,rev))
  for(const s of t.route.stops){
    if(!s.surface||s.technical||hasRegionalPlatforms(s)||s.id==='k89')continue
    const points=[]
    for(let d=-46;d<=10;d+=2){
      const k=Math.round(s.pos+d+600),r=t.spacing[k]*.5
      points.push([t.east[k]+r*Math.cos(t.yaw[k]),t.north[k]+r*Math.sin(t.yaw[k])])
    }
    const key=s.id+','+points[14].map(v=>Math.round(v/5)).join(',')
    stops.set(key,points)
  }
}
process.stdout.write(JSON.stringify([...stops.values()]))
"""],cwd=ROOT)
    tree=cKDTree(xy)
    pairs=[]
    for samples in orjson.loads(data):
        near=tree.query_ball_point(samples,2.52)
        ids=np.unique([i for points in near for i in points]).astype(int)
        if len(ids)<2:
            continue
        ref=ids[np.argmin(np.sum((xy[ids]-samples[14])**2,axis=1))]
        pairs.extend((ref,v) for v in ids if v!=ref)
    j=np.asarray(pairs)
    return sparse.csr_matrix((np.tile([1.,-1.],len(j)),(np.repeat(np.arange(len(j)),2),j.ravel())),
                           shape=(len(j),len(xy)))

def compute(raster,cache):
    lines,flags,records=railways()
    pts,edge,offsets,idx,spans=fit_samples(lines,records)
    curvature,rate,xy=through_slope(pts,idx,offsets,lines,spans)
    h,w,top=observations(raster,pts,edge,flags)
    n=len(xy)
    stations=platform_links(lines,flags,offsets,xy)
    # A virtual joint between both faces of the same platform helps
    # stabilise parallel tracks where the DGM also contains a platform edge.
    joints=[]
    for sid,ids in stations.items():
        centre=REGIONAL[sid]['origin']
        ref=ids[np.argmin(np.sum((xy[ids]-centre)**2,axis=1))]
        joints.extend((ref,v)for v in ids if v!=ref)
    j=np.asarray(joints)
    ties=sparse.csr_matrix((np.tile([1.,-1.],len(j)),(np.repeat(np.arange(len(j)),2),j.ravel())),
                           shape=(len(j),n))
    parallel=parallel_ties(pts,idx,edge,spans,flags,xy)
    tram=tram_stops(xy,idx,edge,flags)
    print("Paired rail and platform constraints",parallel.shape[0],tram.shape[0],flush=True)
    gaps,a,b,intersections=crossings(lines,flags,offsets)
    # A minimum gap represents contact wire, sleeper and deck envelopes.
    # It is a clearance for the game, not a measured engineering dimension.
    clearance=np.where(flags[b]&WIRE,7.20,6.12)
    strength=np.ones(len(idx))
    steep_valley=(sh.get_x(sh.centroid(lines))<10000)&(sh.get_y(sh.centroid(lines))>38000)
    cap=np.repeat(np.where((flags&TRAM)>0,.055,np.where(steep_valley,.052,.033)),spans)
    penalty=np.zeros_like(cap)
    clamped=np.zeros_like(cap)
    gapwt=np.zeros(len(a))
    # Curvature is expressed in change of grade. Penalise very abrupt
    # transitions more than gentle inclines along the length of a line.
    fix=(curvature.T@curvature)*(193.**2)+(rate.T@rate)*11+(ties.T@ties)*275
    fix+=parallel.T@parallel+(tram.T@tram)*170
    H=np.zeros(n)
    for k in range(13):
        A=fix+sparse.diags(np.bincount(idx,weights=w*strength,minlength=n)+1e-8)
        target=np.bincount(idx,weights=(h-DATUM)*w*strength,minlength=n)
        if k:
            A+=rate.T@sparse.diags(penalty)@rate+gaps.T@sparse.diags(gapwt)@gaps
            target+=rate.T@(penalty*clamped)+gaps.T@(gapwt*clearance)
        H=spsolve(A.tocsc(),target)
        grade=rate@H
        left=gaps@H
        print('iteration',k+1,'grade',round(np.max(np.abs(grade))*1000,2),
              'low',sum(left<clearance-.15),'min',round(min(left),2),'range',np.round([H.min(),H.max()],2),flush=True)
        strength=np.minimum(1,.70/np.maximum(np.abs(H[idx]+DATUM-h),.001))
        gapwt[left<clearance-.015]=np.minimum(2e5,np.maximum(1350.,gapwt[left<clearance-.015]*3))
        over=np.abs(grade)>cap+.00001
        penalty[over]=np.minimum(4e6,np.maximum(162000.,penalty[over]*11))
        clamped[over]=cap[over]*np.sign(grade[over])
        penalty[np.abs(grade)<cap-.002]=0
    assert np.isfinite(H).all()
    # Nearby visual geometry uses the same fixed point samples as the train.
    H[idx[np.where((flags[edge]&TRAM!=0)&(np.hypot(*pts.T)<2180)&(np.abs(H[idx])<.075))[0]]]=0
    grades=H[idx]
    matrix=rate@H
    refs=np.repeat(np.arange(len(lines)),spans)
    critical=np.where(np.abs(matrix)>.036)[0]
    with (cache/'check.log').open('w') as f:
        for i in np.argsort(-np.abs(matrix))[:200]:
            print('grade',refs[i],round(matrix[i]*1000,1),flags[refs[i]],np.round(lines[refs[i]].coords[0],1),file=f)
        for i in np.argsort(left):
            print('cross',a[i],b[i],np.round(intersections[i],1),round(left[i],2),file=f)
        for sid,ids in stations.items():
            print('station',sid,len(ids),round(np.median(H[ids])+DATUM,2),round(np.ptp(H[ids]),3),file=f)
        for i,l in enumerate(lines):
            if l.distance(sh.Point(20500,-3580))<165 or i in [428,429,968,7581,8130,3054,3055,3056,7562]:
                print('Bretten',i,np.round(H[offsets[i]][::max(1,len(offsets[i])//8)]+DATUM,2),file=f)
    print('profiles',len(lines),'crossings',len(a),'stations',len(stations),'points',len(grades),'steep',len(critical),flush=True)
    file=cache/'rail-grades.npz'
    np.savez(file,grade=grades,xy=pts,edge=edge,spans=spans,flags=flags,station=np.array(list(stations.keys())),
             platform=np.array([np.median(H[ids])for ids in stations.values()]))
    return lines,flags,records,spans,grades


def export(lines,flags,records,spans,grades):
    # Interleave the absolute base with signed centimetre deltas per edge.
    # Split into byte planes for zlib and reconstruct lazily in JavaScript.
    path=np.rint(grades*100).astype('i')
    starts=np.cumsum(spans+1)-spans-1
    diff=np.diff(path,prepend=0)
    diff[starts]=path[starts]
    assert np.max(np.abs(diff))<65536
    assert np.max(spans)<65536
    def pack(a):
        return base64.b64encode(zlib.compress(a.tobytes(),9)).decode()
    data={'credit':'LGL www.lgl-bw.de, GeoBasis-DE/LVermGeoRP 2026 dl-de/by-2-0. OSM contributors ODbL.',
          'notes':'Rail heights relative to tram datum. Fitted to DGM1 and selected DOM1 rasters. Modelled approaches and bridge clearances.',
          'origin':DATUM,'count':len(path),
          'spans':pack(spans.astype('<u2')),
          'samples':pack(diff.astype('<i4').view('u1').reshape(-1,4).T[:3].copy())}
    dest=SRC/'gradients-data.json'
    dest.write_bytes(orjson.dumps(data))
    print(dest.name,dest.stat().st_size,flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('--reuse',type=Path)
    a=p.parse_args()
    export(*compute(Raster(a.cache,a.reuse),a.cache))

