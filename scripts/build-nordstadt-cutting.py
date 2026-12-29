"""Survey the tram cutting between Knielinger Allee and Haus Bethlehem.

    python scripts/build-nordstadt-cutting.py .cache/heights
    python scripts/build-nordstadt-cutting.py --check

build-grades.py holds trams near the centre at the city datum. That also
erased this cutting, and the bridges were then lifted to clear the raised
rails. Patch the rails, terrain and streets here from the LGL DGM1 and DOM1.
Run it after build-grades.py and build-ground.py. All other data is kept.
The ends are blended into the existing heights: start from freshly built or
committed data, never from a previous run of this script.
Missing LGL archives are downloaded to the given folder.

The game flattens the land towards the centre. Shift the rails, the decks
and the ground by the same amount, so that their separation is as surveyed.
Source: LGL, www.lgl-bw.de, dl-de/by-2-0, filtered and reprojected.
"""
from pathlib import Path
from struct import pack, unpack_from
import argparse
import base64
import importlib.util
import subprocess
import zlib

import numpy as np
import orjson
from scipy import ndimage as nd
import shapely as sh

from height_raster import ROOT, Raster, railways

SRC=ROOT/'src/data'
DATUM=115.
TILE=192
# Both tracks between the stop at Knielinger Allee and Neureut.
SOUTH,NORTH=-1745,-4100
# Portals of the Franz-Lust-Straße underpass, OSM 152908948 and 152908950.
PORTALS=(-1981.2,-1947.8)
spec=importlib.util.spec_from_file_location('ground',Path(__file__).with_name('build-ground.py'))


def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def unpack(text):
    return zlib.decompress(base64.b64decode(text))


def packed(data):
    return base64.b64encode(zlib.compress(data,9)).decode()


class Rails:
    """Decoded samples of gradients-data.json, with their coordinates."""
    def __init__(self,box=None):
        self.data=orjson.loads((SRC/'gradients-data.json').read_bytes())
        self.lines,self.flags,_=railways()
        self.spans=np.frombuffer(unpack(self.data['spans']),'<u2').astype(int)
        self.start=np.cumsum(self.spans+1)-self.spans-1
        n=self.data['count']
        b=np.frombuffer(unpack(self.data['samples']),'u1').reshape(3,n).astype(int)
        diff=b[0]+256*b[1]+65536*b[2]
        diff[diff>=1<<23]-=1<<24
        total=np.cumsum(diff)
        base=np.repeat(total[self.start]-diff[self.start],self.spans+1)
        self.cm=total-base
        # A generous box around the two running lines and their crossovers.
        box=box or sh.Polygon([(-1690,SOUTH+3),(-1650,SOUTH+3),(-1484,NORTH-8),(-1524,NORTH-8)])
        self.used=[i for i,g in enumerate(self.lines) if box.covers(g)]

    def points(self,i):
        n=self.spans[i]
        return sh.get_coordinates(sh.line_interpolate_point(self.lines[i],np.arange(n+1)/n,normalized=True))

    def save(self):
        diff=np.diff(self.cm,prepend=0)
        diff[self.start]=self.cm[self.start]
        raw=diff.astype('<i4').view('u1').reshape(-1,4).T[:3].copy()
        self.data['samples']=packed(raw.tobytes())
        (SRC/'gradients-data.json').write_bytes(orjson.dumps(self.data))


class Cutting:
    """Heights along the line. Every curve is a function of the northing."""
    tiles=(range(-1840//TILE,-1330//TILE+1),range(NORTH//TILE,int(PORTALS[0])//TILE+1))

    def __init__(self,raster,rails):
        self.raster=raster
        self.z=np.arange(NORTH-60,SOUTH+61,2.)
        # The two centre lines run almost due north. Average their eastings.
        xy=np.concatenate([rails.points(i) for i in rails.used])
        old=np.concatenate([rails.cm[rails.start[i]:rails.start[i]+rails.spans[i]+1] for i in rails.used])*.01
        order=np.argsort(xy[:,1])
        xy,old=xy[order],old[order]
        self.x=nd.gaussian_filter1d(self.mean(xy[:,1],xy[:,0]),6)
        before=self.mean(xy[:,1],old)
        self.tracks=sh.MultiLineString([rails.lines[i] for i in rails.used])
        # Undisturbed land beside the cutting, without houses or ramps.
        offsets=np.r_[-70:-24:5,25:71:5].astype(float)
        side=raster.sample(self.x[:,None]+offsets,np.broadcast_to(self.z[:,None],(len(self.z),len(offsets)))).reshape(len(self.z),-1)-DATUM
        self.land=nd.gaussian_filter1d(nd.median_filter(np.nanmedian(side,axis=1),91),30)
        # Franz-Lust-Straße itself lies at the city datum in the road data.
        # Its deck is 0.4 m higher in the DOM1. Refer the bore to the road.
        near=smooth(-2130,-2050,self.z)*smooth(-1820,-1900,self.z)
        self.land+=near*(.4-self.land)
        rail=np.nanmedian([raster.sample(self.x+d,self.z)-DATUM for d in (-1.9,-1.2,1.2,1.9)],axis=0)
        # The DGM contains the road above the bore. Join the two mouths.
        hidden=(self.z>PORTALS[0]-5)&(self.z<PORTALS[1]+5)
        rail[hidden]=np.interp(self.z[hidden],self.z[~hidden],rail[~hidden])
        rail=nd.gaussian_filter1d(nd.median_filter(rail,9),5)
        self.surveyed=rail
        level=rail+self.shift(self.x,self.z)
        # The stop at Knielinger Allee is part of the flat city network.
        level*=smooth(-1755,-1825,self.z)
        # The fade steepens the ramp. Start it a little later, at up to 4.8 %.
        ramp=self.z>PORTALS[1]
        level[ramp]=np.min(level+.048*np.abs(self.z[ramp][:,None]-self.z),axis=1)
        level=nd.gaussian_filter1d(level,3)
        w=smooth(NORTH+15,NORTH+110,self.z)
        self.rail=before+w*(level-before)

    def mean(self,z,v):
        w=np.exp(-.5*((self.z[:,None]-z)/6)**2)+1e-12*np.exp(-np.abs(self.z[:,None]-z)/50)
        return (w@v)/w.sum(axis=1)

    def at(self,curve,z):
        return np.interp(z,self.z,curve)

    def shift(self,x,z):
        return -(1-smooth(2220,4800,np.hypot(x,z)))*self.at(self.land,z)

    def region(self,x,z):
        """Full weight around the bridges, none beyond the neighbouring streets."""
        off=np.abs(x-self.at(self.x,z))
        # West of the northern ramp a retaining wall holds up the path.
        east=np.where(x<self.at(self.x,z),smooth(-2114,-2132,z),1)
        t=smooth(PORTALS[0]-10,-2250,z)
        wide=smooth(24+126*t,12+88*t,off)
        return wide*east*(z<=PORTALS[0])*smooth(NORTH+15,NORTH+110,z)

    def ground(self,x,z,old):
        h=self.raster.sample(x,z).reshape(np.shape(x))-DATUM+self.shift(x,z)
        # Beside the southern portal only cut. The road there is level.
        h=np.where(z>-2060,np.minimum(old,h)*smooth(-2060,PORTALS[0],z)+h*smooth(PORTALS[0],-2060,z),h)
        out=old+self.region(x,z)*(h-old)
        # Clear both tracks. The survey is finer than the terrain grid.
        near=(np.abs(x-self.at(self.x,z))<16)&(z<=PORTALS[0])&(z>=NORTH)
        if near.any():
            d=sh.distance(self.tracks,sh.points(x[near],z[near]))
            out[near]+=smooth(5.4,3.1,d)*(self.at(self.rail,z[near])-out[near])
        return out


def patch_rails(rails,cut):
    for i in rails.used:
        s=rails.start[i]
        z=rails.points(i)[:,1]
        rails.cm[s:s+rails.spans[i]+1]=np.rint(cut.at(cut.rail,z)*100).astype(int)
    # Continuations outside the box keep their level at the shared node.
    ends={}
    for i in range(len(rails.lines)):
        for k,p in ((rails.start[i],0),(rails.start[i]+rails.spans[i],-1)):
            ends.setdefault(tuple(np.round(rails.lines[i].coords[p],2)),[]).append((i,k))
    used=set(rails.used)
    for group in ends.values():
        fixed=[k for i,k in group if i not in used]
        if fixed and len(fixed)<len(group):
            for i,k in group:
                if i in used:
                    assert abs(rails.cm[k]-rails.cm[fixed[0]])<=12,(i,rails.cm[k],rails.cm[fixed[0]])
                    rails.cm[k]=rails.cm[fixed[0]]


def patch_streets(cut):
    """Return the axes and heights of the decks for the upper ground layer."""
    file=SRC/'street-grades.json'
    data=orjson.loads(file.read_bytes())
    axes=orjson.loads(subprocess.check_output(['node','scripts/street-axes.mjs'],cwd=ROOT))
    changed={}
    rows=[]
    joints={}
    for ix,iz,kind,width,_,path in axes:
        g=sh.LineString(path)
        n=max(1,int(np.ceil(g.length/6)))
        xy=sh.get_coordinates(sh.line_interpolate_point(g,np.arange(n+1)/n,normalized=True))
        w=cut.region(*xy.T)
        if not w.any():continue
        # A short footbridge to a house entrance lies outside the cutting.
        h=deck(cut,g,n,width*.1) if kind>=48 and g.distance(cut.tracks)<30 else None
        nodes=[tuple(np.rint(p*16).astype(int)) for p in xy[[0,-1]]]
        rows.append((ix,iz,kind,width,g,xy,w,h,nodes))
        if h is not None:
            for node,v in zip(nodes,h[[0,-1]]):joints.setdefault(node,[]).append(v)
    # The terrain drops away below an abutment. Streets and the fragments
    # of a deck at a tile border meet at the height of the bridge.
    joints={k:np.mean(v) for k,v in joints.items()}
    decks=[]
    for ix,iz,kind,width,g,xy,w,h,nodes in rows:
        n=len(xy)-1
        key=f'{ix},{iz}'
        if key not in changed:changed[key]=records(data['tiles'].get(key))
        ends=np.rint((xy[[0,-1]]-[ix*TILE,iz*TILE])*16).astype(int)
        name=(*(ends[:,0]+4096*ends[:,1]).tolist(),kind,round(g.length*10))
        old=changed[key].get(name,np.zeros(n+1,int))*.01
        if h is None:h=cut.ground(*xy.T,old)
        fit=[joints[p]-v if p in joints else 0 for p,v in zip(nodes,h[[0,-1]])]
        if kind>=48:h=h+np.linspace(*fit,n+1)
        else:h[[0,-1]]+=fit
        new=np.rint((old+w*(h-old))*100).astype(int)
        assert np.abs(np.diff(new)).max()<128,(key,kind,new)
        changed[key][name]=new
        if kind>=48:decks.append((g,new*.01,width*.05))
    for key,table in changed.items():
        chunk=bytearray()
        for (a,b,kind,length),hs in table.items():
            if not hs.any():continue
            chunk+=a.to_bytes(3,'little')+b.to_bytes(3,'little')
            chunk+=pack('<BHHi',kind,length,len(hs),hs[0])+np.diff(hs).astype('i1').tobytes()
        if chunk:data['tiles'][key]=packed(bytes(chunk))
        else:data['tiles'].pop(key,None)
    file.write_bytes(orjson.dumps(data))
    return decks


def records(text):
    table={}
    raw=unpack(text) if text else b''
    i=0
    while i<len(raw):
        a,b=(int.from_bytes(raw[i+j:i+j+3],'little') for j in (0,3))
        kind,length,n,first=unpack_from('<BHHi',raw,i+6)
        i+=15
        table[a,b,kind,length]=first+np.r_[0,np.frombuffer(raw,'i1',n-1,i).astype(int).cumsum()]
        i+=n-1
    return table


def deck(cut,line,n,width):
    # Median of the surface returns over the deck. A straight fit rejects
    # railings, lamp posts and the gaps beside a narrow footbridge.
    m=max(8,int(line.length))
    d=np.linspace(.04,.96,m)*line.length
    a=sh.get_coordinates(sh.line_interpolate_point(line,d))
    t=np.gradient(a,axis=0)
    t/=np.linalg.norm(t,axis=1,keepdims=True)
    rows=[cut.raster.sample(a[:,0]-t[:,1]*u,a[:,1]+t[:,0]*u,surface=True) for u in np.linspace(-.25,.25,5)*width]
    h=np.nanmedian(rows,axis=0)-DATUM+cut.shift(*a.T)
    keep=np.isfinite(h)
    for _ in range(4):
        p=np.polyfit(d[keep],h[keep],1) if line.length>12 else [0,np.median(h[keep])]
        r=np.abs(np.polyval(p,d)-h)
        keep=np.isfinite(h)&(r<=max(.15,np.nanmedian(r[keep])*2.5))
    return np.polyval(p,np.arange(n+1)/n*line.length)


def patch_ground(cut,decks,module):
    file=SRC/'ground-data.json'
    data=orjson.loads(file.read_bytes())
    # The deck knots of one crossing can lie in two tiles.
    xy,heights,radii=[],[],[]
    for g,h,r in decks:
        d=np.arange(0,g.length+.5,.5).clip(0,g.length)
        xy.append(sh.get_coordinates(sh.line_interpolate_point(g,d)))
        heights.append(np.interp(d/g.length*(len(h)-1),np.arange(len(h)),h))
        radii.append(np.full(len(d),r))
    upper=module.Field(np.concatenate(xy),np.concatenate(heights),np.concatenate(radii))
    count=0
    for ix in cut.tiles[0]:
        for iz in cut.tiles[1]:
            x,z=np.meshgrid(ix*TILE+np.arange(97.)*2,iz*TILE+np.arange(97.)*2)
            w=cut.region(x,z)
            if not w.any():continue
            key=f'{ix},{iz}'
            old=module.unpack_height(data['tiles'].get(key))
            ground=cut.ground(x,z,old[0])
            top=ground.copy()
            module.patch(top,(ix,iz),np.stack((x,z),axis=-1),upper,8,
                lambda a,d,h,r:module.adjust(a,d,h,r+.2,r+2.6))
            planes=[ground,ground+(1-w)*(old[1]-old[0]),top+(1-w)*(old[2]-old[0])]
            data['tiles'][key]=module.encode(planes)
            count+=1
    file.write_bytes(orjson.dumps(data))
    return count


def check():
    """Validate the shipped rail profile without the elevation archives."""
    rails=Rails()
    points=np.concatenate([rails.points(i) for i in rails.used])
    cm=np.concatenate([rails.cm[rails.start[i]:rails.start[i]+rails.spans[i]+1] for i in rails.used])
    deep=(points[:,1]<-1990)&(points[:,1]>-3700)
    assert deep.sum()>200 and cm[deep].max()<-400 and cm[deep].min()>-580
    steep=max(np.abs(np.diff(rails.cm[rails.start[i]:rails.start[i]+rails.spans[i]+1])).max()
              *rails.spans[i]/rails.lines[i].length for i in rails.used)
    assert steep<5.5
    print('Cutting',len(rails.used),'tracks, level',cm[deep].min()/100,'to',cm[deep].max()/100,'m, grade',round(steep,2),'%')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path,nargs='?')
    p.add_argument('--check',action='store_true')
    a=p.parse_args()
    if a.check:
        return check()
    if not a.cache:
        p.error('the elevation cache is required')
    raster=Raster(a.cache)
    for y in (5428,5430,5432):
        for kind in ('dgm','dom'):
            if not raster.download_exact((453,y,kind)):
                raise SystemExit(f'Missing LGL archive {kind} 453 {y}')
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    rails=Rails()
    cut=Cutting(raster,rails)
    for z in range(-1750,NORTH,-150):
        print(z,*(round(float(cut.at(v,z)),2) for v in (cut.surveyed,cut.land,cut.rail)))
    patch_rails(rails,cut)
    decks=patch_streets(cut)
    for g,h,_ in decks:
        print('Deck',np.round(g.coords[0]),h.round(2).tolist())
    tiles=patch_ground(cut,decks,module)
    rails.save()
    print('Ground tiles',tiles)
    check()


if __name__=='__main__':
    main()
