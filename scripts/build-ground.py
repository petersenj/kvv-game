"""Near terrain under every mapped railway, road, building and tree.

python scripts/build-ground.py /path/to/height-cache --reuse /path/to/rasters
Run build-grades.py, build-relief.py and build-roads.py first. The DGM contains the terrain
below crossings. Where an embankment is omitted or quantised it is matched
to the fitted railway grade. Roads on bridges get their own height plane.
"""
from pathlib import Path
import argparse, base64, zlib, time
from functools import lru_cache
import orjson
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import shapely as sh
from height_raster import ROOT, Raster, railways

SRC=ROOT/'src/data'
BASE=115.
TILE=192
STEP=4
TRAM,BRIDGE,BORE=1,32,32768


def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def field_keys():
    keys=set(orjson.loads((SRC/'roads-data.json').read_bytes()))
    keys.update(orjson.loads((SRC/'relief-data.json').read_bytes())['tiles'])
    for name in ['city','region','depot-buildings']:
        data=orjson.loads((SRC/f'{name}-data.json').read_bytes())
        if 'tiles' in data:
            keys.update(data['tiles'])
    # Free rail driving can leave a scheduled corridor. Include every
    # mapped siding and approach, even if the roads file has no feature.
    selected={tuple(map(int,p.split(',')))for p in keys if ',' in p}
    lines,_,_=railways()
    xy=sh.get_coordinates(sh.segmentize(lines,42))
    for dx in (-108,108):
        for dz in (-108,108):
            i,j=((xy+[dx,dz])//TILE).astype(int).T
            for key in np.unique(i*65536+j):
                x,z=divmod(int(key)+32768,65536)
                selected.add((x,z-32768))
    return sorted(selected)


def measured(raster,cache,keys):
    file=cache/'earth.npy'
    index=cache/'earth.keys'
    stored=orjson.dumps([STEP,keys])
    if file.exists() and index.exists() and index.read_bytes()==stored:
        return np.load(file,mmap_mode='r')
    # Batched requests in a spatially sorted order reuse the same
    # GeoTIFFs in the LGL raster cache. Extra samples avoid tile seams.
    levels=np.arange(-2,TILE//STEP+3,dtype='f')*STEP
    corners=np.array(keys,dtype='i')*TILE
    earth=np.empty((len(keys),len(levels),len(levels)),dtype='f')
    order=np.lexsort((corners[:,1],corners[:,0]//2048))
    for k in range(0,len(keys),192):
        sel=order[k:k+192]
        x,z=corners[sel].T
        shape=(len(sel),1,1)
        u,v=np.broadcast_arrays(x.reshape(shape)+levels,z.reshape(shape)+levels[:,None])
        earth[sel]=raster.sample(u,v).reshape(u.shape)-BASE
        if k%1920==0:
            print('DGM',k,'/',len(keys),flush=True)
    missing=~np.isfinite(earth)
    if missing.any():
        i,j,l=np.nonzero(missing)
        print('Missing periphery samples',len(i),'in',len(np.unique(i)),'tiles',flush=True)
        for k in np.unique(i):
            m=missing[k]
            if m.all():
                continue
            p=nd.distance_transform_edt(m,return_distances=False,return_indices=True)
            earth[k]=earth[k][tuple(p)]
        empty=~np.isfinite(earth[:,0,0])
        if empty.any():
            d,p=cKDTree(corners[~empty]).query(corners[empty])
            earth[empty]=np.nanmean(earth[~empty][p],axis=(1,2),keepdims=True)
    # On a data boundary only one of two adjacent patches may have an
    # observation. Resolve it once, before interpolating the finer grids.
    index_map={k:i for i,k in enumerate(keys)}
    for i,(x,z) in enumerate(keys):
        left=index_map.get((x-1,z))
        north=index_map.get((x,z-1))
        if left is not None:
            earth[i,:,2]=earth[left,:,-3]
        if north is not None:
            earth[i,2,:]=earth[north,-3,:]
    assert np.isfinite(earth).all()
    np.save(file,earth)
    index.write_bytes(stored)
    print('Terrain',earth.shape,float(earth.min()),float(earth.max()),flush=True)
    return earth

from formation import Tracks,streets,Field
from street_profiles import Streets


def unpack_water(record):
    b=zlib.decompress(base64.b64decode(record))
    v=np.frombuffer(b,dtype='u1').reshape(2,-1).astype('i')
    d=(v[0]+256*v[1]).astype('<i2').reshape((3,97,97))
    return np.cumsum(np.cumsum(d,axis=2),axis=0)*.05


def encode(planes):
    # A two-level pyramid keeps high resolution only where the reference
    # surface is curved. Boundary samples have the same predictor in both
    # neighbouring tiles, including at the four-way corner.
    a=np.rint(-np.stack(planes)*20).astype('<i2')
    active=3 if not np.array_equal(a[2],a[1]) else 2 if not np.array_equal(a[1],a[0]) else 1
    a=a[:active]
    if active==1 and not a.any():
        return None
    d=a.copy()
    d[1:]-=a[:-1]
    b=d[:,::4,::4]
    b[:,:,1:]-=b[:,:,:-1].copy()
    b[:,1:,:1]-=b[:,:-1,:1].copy()
    restore=a.copy()
    for step in (2,1):
        for axis in (2,1):
            # Predict odd sample columns, then rows of this detail level.
            i,j=np.s_[:,::2*step,::step],np.s_[:,::step,::step]
            view=i if axis==2 else j
            h=np.swapaxes(restore[view],axis,-1)
            src=np.swapaxes(a[view],axis,-1)
            dst=np.swapaxes(d[view],axis,-1)
            pred=(h[...,::2][...,:-1]+h[...,2::2])//2
            diff=src[...,1::2]-pred
            diff[np.abs(diff)<=1]=0
            h[...,1::2]=pred+diff
            dst[...,1::2]=diff
            dst[1:,...,1::2]-=diff[:-1]
    raw=d.astype('<i2').view('u1').reshape(-1,2).T.tobytes()
    return base64.b64encode(zlib.compress(raw,5)).decode()


def unpack_height(record):
    if not record:return np.zeros((3,97,97))
    b=zlib.decompress(base64.b64decode(record))
    v=np.frombuffer(b,dtype='u1').reshape(2,-1).astype('i')
    d=(v[0]+256*v[1]).astype('<i2').reshape((-1,97,97))
    b=d[:,::4,::4]
    b[:,:,0]=b[:,:,0].cumsum(axis=1)
    b[:]=b.cumsum(axis=2)
    d=d.cumsum(axis=0)
    for step in (2,1):
        for axis in (2,1):
            view=np.s_[:,::2*step,::step] if axis==2 else np.s_[:,::step,::step]
            h=np.swapaxes(d[view],axis,-1)
            h[...,1::2]+=(h[...,:-1:2]+h[...,2::2])//2
    return -.05*d[np.minimum(np.arange(3),len(d)-1)]


def patch(terrain,key,grid,field,radius,callback):
    query=field.near(key,grid,radius)
    if query is None:return
    sl,d,h,r=query
    callback(terrain[sl],d,h,r)


def interpolate(base):
    # A two-cell apron around each input tile supports centred interpolation.
    # Work in 2 m cells where there is track or a steep bank.
    a=base[2:-2,2:-2]
    h=np.empty((97,97),dtype='f')
    h[::2,::2]=a
    h[::2,1::2]=(a[:,1:]+a[:,:-1])*.5
    h[1::2]=(h[::2][1:]+h[::2][:-1])*.5
    return h


def adjust(w,h,ref,buf,fade,offset=None):
    if offset is not None:
        ref=ref-offset
    w+=smooth(fade,buf,h)*(ref-w)


def shape(field,key,grid):
    # Aligning the visible ground with the top of the sleepers prevents a
    # hill from poking through a curve. Reduce the width next to a parallel
    # railway on another level. Road and bridge decks remain independent.
    def adjust_rail(w,d,h,r):
        delta=np.abs(h-w)
        outer=10.4+np.minimum(8,delta*.9)
        adjust(w,d,h,3.8,outer)
    def adjust_low(w,d,h,r):
        adjust(w,d,np.minimum(w,h),r,r+5.25)
    def adjust_ramp(w,d,h,r):
        adjust(w,d,h,r,r+6.6)
    def adjust_deck(w,d,h,r):
        adjust(w,d,h,r,r+2.6)
    def adjust_bore(w,d,h,r):
        adjust(w,d,h,r,r+1.6)
    return adjust_rail,adjust_low,adjust_ramp,adjust_deck,adjust_bore



def waterways(tracks):
    # Reuse the dimensions of each rendered span to keep its underside
    # open where the original terrain grid smooths a narrow channel away.
    import subprocess
    data=orjson.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {riverBridges} from './src/world/bridges/river-bridges-data.js'
import {bridgeGrade} from './src/world/bridges/river-bridges-grade.js'
import {profile} from './src/world/bridges/river-bridges-supports.js'
const spans=riverBridges.map((span,i)=>{
    const g=bridgeGrade(span),p=profile(span)
    const n=Math.ceil(span.length/2)
    const heights=Array.from({length:n+1},(_,j)=>g.at(j/n*span.length))
    const depth=({box:3.45,truss:3.45,lattice:6.65,arch:2.16})[p.form]||Math.min(1.895,span.length/p.spans.length*.059)+.66
    const target=({0:9.6,1:10.7,14:4.22,10:22})[i]||
        (p.form==='arch'?Math.max(3,Math.min(14,p.height*.73)):
         p.form==='truss'?5.4:depth+Math.min(3,Math.max(.75,span.length*.05)))
    return {a:span.axis[0],b:span.axis.at(-1),heights,target,depth,
        width:span.half,length:span.length,b10:span.road?.axis}
})
process.stdout.write(JSON.stringify(spans))
"""],cwd=ROOT))
    spans={}
    for i,rec in enumerate(data):
        a,b=np.array(rec['a']),np.array(rec['b'])
        extent=220 if i==1 else 35
        u,v=(np.minimum(a,b)-extent)//192
        e,f=(np.maximum(a,b)+extent)//192
        for ix in range(int(u),int(e)+1):
            for iz in range(int(v),int(f)+1):
                spans.setdefault((ix,iz),[]).append((i,rec))
    return spans


def projection(x,z,points):
    a,b=np.array(points[0]),np.array(points[-1])
    dx,dz=(b-a)/np.linalg.norm(b-a)
    return (x-a[0])*dx+(z-a[1])*dz,(x-a[0])*dz-(z-a[1])*dx,np.linalg.norm(b-a)


def banks(ground,x,z,features,old):
    for i,span in features:
        if i==0:continue
        s,q,length=projection(x,z,[span['a'],span['b']])
        q=np.abs(q)
        d=np.minimum(s,length-s)
        if np.max(d)<-2:continue
        v=span['heights']
        h=np.interp(s,np.linspace(0,length,len(v)),v)
        a=span['width']
        target=span['target']
        # The main depression is concentrated in the middle of the span.
        # Long viaducts retain the surveyed banks at the sides.
        wt=smooth(-1,min(length*.27,8),d)*smooth(a+11,a+2.7,q)
        h0=h-target
        if i==1:
            h0=np.minimum(np.min(v)-8.8,h-target)
            wt=smooth(-.2,17,d)*smooth(108,70,q)
        if i==14:
            wt*=smooth(0,8,d)
        ground+=wt*np.minimum(0,h0-ground)


def maxau(upper,x,z,features):
    for i,span in features:
        if i!=1:continue
        s,q,length=projection(x,z,span['b10'])
        v=span['heights']
        axis,_,dist=projection(x,z,[span['a'],span['b']])
        h=np.interp(axis,np.linspace(0,dist,len(v)),v)
        wt=smooth(-210,-176,s)*smooth(length+42,length+3,s)*smooth(22,16,np.abs(q))
        upper+=wt*(h-upper)


def platform_areas(cache,tracks):
    # The reference DGM may classify a shelter, platform or stairhead as
    # terrain. Clamp the ground beneath the measured outline, preserving
    # its actual edge, and taper down locally at the back of the station.
    surveys=orjson.loads((SRC/'regional-platforms-data.json').read_bytes())['stops']
    grade=np.load(cache/'rail-grades.npz')
    heights=dict(zip(grade['station'],grade['platform']))
    zones={}
    for sid,stop in surveys.items():
        if sid not in heights:continue
        origin=stop['origin']
        for face in stop['platforms']:
            if len(face['outline'])<3:continue
            shape=sh.Polygon(np.asarray(face['outline'])+origin)
            if not shape.is_valid:
                shape=shape.buffer(0)
            if shape.is_empty:
                continue
            # The upper deck at Hubstraße and its bridge stairway are
            # supported by the viaduct. The line underneath stays open.
            height=heights[sid]
            a,b,c,d=shape.bounds
            for i in range(int((a-10)//192),int((c+10)//192)+1):
                for j in range(int((b-10)//192),int((d+10)//192)+1):
                    zones.setdefault((i,j),[]).append((shape,height))
    return zones


def lower_platforms(ground,x,z,areas):
    for shape,height in areas:
        a,b,c,d=shape.bounds
        m=(x>=a-10)&(x<=c+10)&(z>=b-10)&(z<=d+10)&(ground>height+.04)
        if not m.any():continue
        coords=sh.points(x[m],z[m])
        distance=sh.distance(shape,coords)
        wt=smooth(9.9,3.8,distance)
        ground[m]+=wt*np.minimum(0,height+.04-ground[m])


def tile(key,base,tracks,fields,old,rivers,plates):
    u,v=key
    x,z=np.meshgrid(u*192+np.arange(97)*2,v*192+np.arange(97)*2)
    xy=np.stack((x,z),axis=-1).astype('f8')
    radial=np.hypot(x,z)
    ground=interpolate(base)
    ground*=smooth(2220,4800,radial)
    low,high,ramp,bore,motor,deck=fields
    adjust_rail,adjust_low,adjust_ramp,adjust_deck,adjust_bore=shape(fields,key,xy)
    # The earlier, detailed river surveys are relative to the rail bridge.
    # Use their water depression in place of the bare earth directly at
    # the crossing. It is not an additional cut below the DGM.
    original=None
    if old:
        original=unpack_water(old)
        sl=tracks.bridge.near(key,xy,124)
        if sl is not None:
            b,d,h,_=sl
            oldfield=original[0][b]
            w=smooth(124,30,d)*smooth(.0,.42,oldfield)
            g=ground[b]
            g+=w*(h-oldfield-g)
    patch(ground,key,xy,ramp,23,adjust_ramp)
    patch(ground,key,xy,low,24,adjust_low)
    # Join the entire approach to its road bridge. A parallel street on
    # the bank below retains the height of its own centreline.
    def carriageway(w,d,h,r):
        adjust(w,d,h-.035,r+.95,r+6.6)
    patch(ground,key,xy,motor,22,carriageway)
    patch(ground,key,xy,tracks.rail,19,adjust_rail)
    # The Karlsruhe entrance hall separates the low tram square from the
    # raised regional platforms. The entrance overhang is on the low side.
    if abs(u)<=2 and 3<=v<=7:
        forecourt=.355*(x-137.2)+.935*(z-1014.6)
        corridor=np.abs(.935*(x-137.2)-.355*(z-1014.6))
        ground*=1-smooth(242,155,corridor)*smooth(-130,-70,forecourt)*smooth(22,4,forecourt)
    lower_platforms(ground,x,z,plates)
    banks(ground,x,z,rivers,original)
    regular=ground.copy()
    patch(regular,key,xy,bore,20,adjust_bore)
    upper=regular.copy()
    patch(upper,key,xy,high,22,adjust_deck)
    patch(upper,key,xy,deck,22,adjust_deck)
    maxau(upper,x,z,rivers)
    return ground,regular,upper


def build(cache,keys,earth,args):
    begin=time.monotonic()
    tracks=Tracks(cache)
    tracks.anchors()
    spans_near=waterways(tracks)
    stations=platform_areas(cache,tracks)
    raster=Raster(cache,args.reuse)
    fields,spans,tunnels=streets(cache,args,tracks,raster,args.roads)
    file=cache/'street-geometry.npz'
    if args.roads or not file.exists():
        roads=Streets()
        heights=roads.solve(raster,tracks,cache)
        np.save(cache/'street-knots.npy',heights)
        roads.pack(heights,SRC/'street-grades.json')
        roads.raster_edges(heights,cache)
    with np.load(file) as geometry:
        for key in ('street','deck'):
            pts=geometry[key]
            fields+=Field(pts[:,:2],pts[:,2],pts[:,3]),
    rivers=orjson.loads((SRC/'relief-data.json').read_bytes())
    print('Loaded',round(time.monotonic()-begin,1),len(keys),flush=True)
    records={}
    size=0
    borders={}
    junctions={}
    for i,(ix,iz) in enumerate(keys):
        k=f'{ix},{iz}'
        if args.bretten and not(103<=ix<=121 and -23<=iz<=-13):continue
        planes=tile((ix,iz),earth[i],tracks,fields,rivers['tiles'].get(k),spans_near.get((ix,iz),[]),stations.get((ix,iz),[]))
        # Some short, hand-measured depressions end exactly on the grid
        # boundary. Share the final vertex after all rail and road cuts.
        for index,adjacent in enumerate(((ix-1,iz),(ix,iz-1))):
            if adjacent in borders:
                for plane,edge in zip(planes,borders[adjacent][index]):
                    if index==0:plane[:,0]=edge
                    else:plane[0,:]=edge
        # A clipped corridor can touch a square only at a diagonal corner.
        # Without the common corner the fine-level predictor will also
        # reconstruct different values in the next three two-metre cells.
        for dx,x in ((0,0),(1,-1)):
            for dz,z in ((0,0),(1,-1)):
                levels=junctions.setdefault((ix+dx,iz+dz),[p[z,x]for p in planes])
                for plane,y in zip(planes,levels):plane[z,x]=y
        borders[(ix,iz)]=([p[:,-1].copy()for p in planes],[p[-1].copy()for p in planes])
        if not np.isfinite(planes).all():
            raise ValueError(f'Bad height {k}')
        data=encode(planes)
        if data:
            records[k]=data
            size+=len(data)
        if i%500==499:
            print(i,round(time.monotonic()-begin,1),size,flush=True)
    out={'source':'LGL www.lgl-bw.de, GeoBasis-DE/LVermGeoRP 2026 dl-de/by-2-0. OSM contributors ODbL.',
         'encoding':2,'datum':BASE,'step':2,'tiles':records,'roads':spans,'subways':tunnels}
    dest=SRC/('ground-data.json' if not args.bretten else 'ground-bretten.json')
    tmp=cache/'ground-tmp.json'
    tmp.write_bytes(orjson.dumps(out))
    dest.write_bytes(tmp.read_bytes())
    print(dest,len(records),dest.stat().st_size,round(time.monotonic()-begin,2),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('--reuse',type=Path)
    p.add_argument('--only-dem',action='store_true')
    p.add_argument('--roads',action='store_true',help='rebuild road height cache')
    p.add_argument('--bretten',action='store_true')
    p.add_argument('--source',type=Path)
    p.add_argument('--road-cache',type=Path)
    p.add_argument('--city',type=Path)
    a=p.parse_args()
    keys=field_keys()
    earth=measured(Raster(a.cache,a.reuse),a.cache,keys)
    if not a.only_dem:
        build(a.cache,keys,earth,a)

