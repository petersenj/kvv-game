"""Transverse rail and street sections for the LGL terrain."""
from pathlib import Path
import runpy, types
import numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage as nd
import shapely as sh
import orjson
from height_raster import ROOT,railways

SRC=ROOT/'src/data'
BRIDGE=32
BORE=32768
WIRE=8

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


class Tracks:
    """Fixed point observations projected along the original polyline."""
    def __init__(self,cache):
        lines,self.flags,_=railways()
        b=np.load(cache/'rail-grades.npz')
        n=b['spans']
        self.n=n
        self.start=np.cumsum(n+1)-n-1
        self.lines=lines
        self.h=np.round(b['grade']*100)*.01
        self.length=sh.length(lines)
        assert np.array_equal(b['flags'],self.flags)
        self.index=sh.STRtree(lines)

    def evaluate(self,ids,part):
        v=np.clip(part,0,1)*self.n[ids]
        j=np.minimum(v.astype(int),self.n[ids]-1)
        p=self.start[ids]+j
        return self.h[p]+(v-j)*(self.h[p+1]-self.h[p])

    def height(self,i,p):
        t=self.lines[i].project(p,normalized=True)
        return float(self.evaluate(int(i),np.array(t)))

    def anchors(self):
        # The grade under the running rails is at formation level. Bridge
        # and bore interiors have independent surfaces, so only their
        # approaches can deform the terrain.
        n=np.maximum(1,np.ceil(self.length/1.5).astype(int))
        edge=np.repeat(np.arange(len(n)),n+1)
        d=(np.arange(len(edge))-(np.cumsum(n+1)-n-1)[edge])/n[edge]
        xy=sh.get_coordinates(sh.line_interpolate_point(self.lines[edge],d,normalized=True))
        h=self.evaluate(edge,d)
        s=d*self.length[edge]
        category=self.flags[edge]
        rail=(category&(BRIDGE|BORE))==0
        # A portal has a short open cutting before the bore proper.
        portal=((category&BORE)>0)&(np.minimum(s,self.length[edge]-s)<1.9)
        self.rail=Field(xy[rail|portal],h[rail|portal])
        self.bridge=Field(xy[category&BRIDGE!=0],h[category&BRIDGE!=0])


class Field:
    def __init__(self,xy,h,r=None):
        self.xy=np.asarray(xy,dtype='f8')
        self.tree=cKDTree(self.xy)
        self.height=np.append(np.asarray(h,dtype='f'),0.)
        self.r=np.append(np.asarray(r,dtype='f'),0.) if r is not None else None
        self.tiles={}
        i,j=(self.xy//192).astype('i').T
        keys=i*65536+j
        for k in np.unique(keys):
            a,b=(int(k)+32768)//65536,(int(k)+32768)%65536-32768
            for u in range(a-1,a+2):
                for v in range(b-1,b+2):
                    self.tiles[u,v]=True

    def near(self,key,xy,r):
        if key not in self.tiles:
            return None
        pos=np.asarray(key)*192+96
        candidates=self.tree.query_ball_point(pos,136+r)
        if not candidates:
            return None
        c=np.array(candidates)
        inside=(np.max(np.abs(self.xy[c]-pos),axis=1)<96+r+1)
        c=c[inside]
        if len(c)==0:
            return None
        # Query only the rectangle covered by the local observations.
        local=self.xy[c]
        lo=local.min(0)-r
        hi=local.max(0)+r
        z,x=np.shape(xy)[:2]
        sx=np.searchsorted(xy[0,:,0],(lo[0],hi[0]))
        sz=np.searchsorted(xy[:,0,1],(lo[1],hi[1]))
        sl=np.s_[sz[0]:sz[1],sx[0]:sx[1]]
        # Global tree resolves ties identically on either side of a tile.
        d,i=self.tree.query(xy[sl],distance_upper_bound=r)
        return sl,d,self.height[i],self.r[i] if self.r is not None else None


def load_streets(cache,a):
    roads=runpy.run_path(str(ROOT/'scripts/build-roads.py'))
    f=cache/'streets.json'
    if not f.exists():
        args=types.SimpleNamespace(source=a.source,city=a.city,cache=a.road_cache)
        routes=orjson.loads((SRC/'rail-data.json').read_bytes())
        city=sh.from_geojson(a.city.read_text())
        geo,tags=roads['load_features'](args,np.array([sh.LineString(v)for v in routes.values()]),city)
        f.write_bytes(orjson.dumps([[g.wkb_hex,t] for g,t in zip(geo,tags) if g.geom_type=='LineString' and t.get('highway')]))
    geometry,tags=zip(*((sh.from_wkb(bytes.fromhex(j)),v)for j,v in orjson.loads(f.read_bytes())))
    return np.array(geometry),tags,roads['road']


def sample_line(line,step=1.5):
    n=max(1,int(np.ceil(line.length/step)))
    return sh.get_coordinates(sh.line_interpolate_point(line,np.arange(n+1)/n,normalized=True))


def street_data(cache,args,tracks,raster):
    # A road bridge is a second road layer. A road crossing beneath a
    # railway bridge depresses the *ground*, leaving a clear opening.
    streets,props,road=load_streets(cache,args)
    index=sh.STRtree(streets)
    elevated=[]
    lower=[]
    tunnels=[]
    for i,t in enumerate(props):
        o=road(t)
        if o is None or t.get('indoor')=='yes':
            continue
        if t.get('bridge','no')!='no':
            elevated.append(i)
        elif t.get('tunnel')=='yes':
            tunnels.append(i)
    over=np.where(tracks.flags&BRIDGE!=0)[0]
    below=set()
    for j in over:
        for i in index.query(tracks.lines[j],predicate='crosses'):
            t=props[i]
            if t.get('bridge','no')=='no' and t.get('tunnel')!='yes' and road(t) and t.get('indoor')!='yes':
                below.add(i)
    lower=sorted(below)
    chosen=lower+elevated+tunnels
    # Read each street from the reference terrain. Routes on a deck are
    # supported at their abutments and cross the obstacle on a smooth grade.
    curves=[sample_line(streets[i]) for i in chosen]
    coord=np.concatenate(curves)
    h=raster.sample(*coord.T)-115.
    heights=np.split(h,np.cumsum(list(map(len,curves)))[:-1])
    spans=[]
    keys=[]
    print('Streets: lower',len(lower),'upper',len(elevated),'tunnels',len(tunnels),flush=True)
    under,deck=[],[]
    tunnel_geometry=[]
    for i,p,v in zip(chosen,curves,heights):
        if not np.isfinite(v).any():continue
        hi=props[i].get('bridge','no')!='no'
        bore=props[i].get('tunnel')=='yes'
        k,w,f=road(props[i])
        width=w*.1
        motor=k<=34
        length=streets[i].length
        if length<.1:continue
        line=streets[i]
        # Extend the height across NoData at the edge of a source file.
        missing=~np.isfinite(v)
        if missing.any():
            v[missing]=np.interp(np.flatnonzero(missing),np.flatnonzero(~missing),v[~missing])
        t=np.linspace(0,length,len(v))
        v*=smooth(2220,4800,np.linalg.norm(p,axis=1))
        v=nd.gaussian_filter1d(v,2.)
        if hi or bore:
            v=np.linspace(v[0],v[-1],len(t))
        limits=[]
        for j in tracks.index.query(line,predicate='crosses'):
            flag=tracks.flags[j]
            if hi and (flag&(BRIDGE|BORE)):continue
            if not hi and not bore and not flag&BRIDGE:continue
            if bore and flag&BORE:continue
            hit=sh.centroid(sh.intersection(tracks.lines[j],line))
            a=line.project(hit)
            rail_level=tracks.height(j,hit)
            gap=(7.1 if flag&WIRE else 6.05) if hi else (5.8 if motor else 3.8)
            limits.append((a,rail_level+(gap if hi else -gap)))
        if bore and not limits:
            continue
        if bore and length>185:
            continue
        if hi:
            # At crossings, carry the required clearance onto the approach.
            for a,h0 in limits:
                v=np.maximum(v,h0-np.maximum(0,np.abs(t-a)-4)*.068)
        else:
            for a,h0 in limits:
                v=np.minimum(v,h0+np.maximum(0,np.abs(t-a)-4)*.084)
        if bore:
            tunnel_geometry.append([np.round(p,2).tolist(),round(width,2),f])
        if hi:
            side=width*.5+max(2 if f&8 else 0,2 if f&16 else 0)+1.2
            deck.append(np.column_stack((p,v,np.full(len(t),side))))
            spans.append(np.round(p[::max(1,int(3.5*len(p)/length))],2).tolist())
            if spans[-1][-1]!=np.round(p[-1],2).tolist():spans[-1].append(np.round(p[-1],2).tolist())
        elif not bore:
            radius=width*.5+1.6
            under.append(np.column_stack((p,v,np.full(len(t),radius))))
        # At a road underpass the street continues below the formation. At a
        # flyover it rejoins the ordinary pavement at the two abutments.
        if hi or bore or limits:
            for sign in (-1,1):
                at=0 if sign==-1 else -1
                u=p[at]
                vec=u-p[1 if at==0 else -2]
                vec/=max(.001,np.linalg.norm(vec))
                if not hi and not bore and min(a if sign==-1 else length-a for a,_ in limits)>75: continue
                keys.append((i,u,vec,v[at],width,bore,hi))
    print('Ground crossing constraints',len(under),'raised streets',len(deck),'approach ends',len(keys),flush=True)
    return under,deck,keys,spans,tunnel_geometry



def street_fields(cache,args,tracks,raster):
    under,decks,ends,spans,tunnels=street_data(cache,args,tracks,raster)
    # Only the immediate approach rises to the deck. Weighting against
    # distance smooths the junction with the surrounding bare earth.
    points=[]
    for i,origin,axis,h,w,bore,upper in ends:
        if np.linalg.norm(axis)<.1:continue
        points.append([*origin,*axis,float(h),w,1 if bore else 0,1 if upper else 0])
    a=np.asarray(points)
    d=np.arange(0,81.,1.5)
    xy=a[:,None,:2]+a[:,None,2:4]*d[:,None]
    land=raster.sample(*xy.reshape(-1,2).T).reshape(xy.shape[:2])-115
    land*=smooth(2220,4800,np.linalg.norm(xy,axis=2))
    arr=[]
    for p,x,h in zip(a,xy,land):
        mask=np.isfinite(h)
        if not mask.any():continue
        # Ignore a fragment which continues directly onto another bridge.
        # Its matching end is handled by the corresponding deck surface.
        road=np.interp(d,d[mask],h[mask])
        t=p[4]-road
        height=road+np.sign(t)*np.maximum(0,np.abs(t)-.085*np.maximum(0,d-3))
        active=(np.abs(height-road)>.09)|(d<4)
        ix=np.flatnonzero(~active)
        n=ix[0] if ix.size else len(d)
        if n<2:continue
        arr.append(np.column_stack((x[:n],height[:n],np.full(n,p[5]*.5+.6))))
    under=np.concatenate(under)
    decks=np.concatenate(decks)
    ends=np.concatenate(arr)
    # For car tunnels the terrain stays above. A shell and a narrow
    # carriageway are drawn between open approaches by the renderer.
    tunnel_points=[]
    end_index=cKDTree(ends[:,:2])
    for path,width,flags in tunnels:
        xy=np.array(path)
        v=end_index.query(xy[[0,-1]])[1]
        h=ends[v,2]
        tunnel_points.append(np.column_stack((xy,np.linspace(*h,len(xy)),np.full(len(xy),.5*width+1))))
    tunnels_xy=np.concatenate(tunnel_points) if tunnel_points else np.empty((0,4))
    return under,decks,ends,tunnels_xy,spans,tunnels


def streets(cache,args,tracks,raster,force=False):
    base=cache/'road-heights.npz'
    if force or not base.exists():
        a,b,c,d,spans,tunnels=street_fields(cache,args,tracks,raster)
        np.savez(base,low=a,high=b,ramp=c,tunnel=d)
        (cache/'deck-axes.json').write_bytes(orjson.dumps([spans,tunnels]))
    a=np.load(base)
    spans,tunnels=orjson.loads((cache/'deck-axes.json').read_bytes())
    def field(name):
        data=a[name]
        return Field(data[:,:2],data[:,2],data[:,3])
    return tuple(map(field,['low','high','ramp','tunnel'])),spans,tunnels

