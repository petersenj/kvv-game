"""Survey the tram underpass between Neureut-Kirchfeld and Eggenstein Süd.

    python scripts/build-neureut-underpass.py .cache/heights
    python scripts/build-neureut-underpass.py --check

The S1 and S11 pass below the junction of the L 605 in a trough between two
retaining walls. build-grades.py bridges the covered part and rounds off the
lowest point, 1.6 m above the real one. Patch the rails, terrain and streets
from the LGL DGM1 and DOM1. The ground beside the walls continues across the
trough. walled-cuttings.js cuts it open for drawing.
Run it after build-grades.py and build-ground.py, on freshly built or
committed data, never on its own result.
Source: LGL, www.lgl-bw.de, dl-de/by-2-0, filtered and reprojected.
"""
from pathlib import Path
import argparse
import importlib.util

import numpy as np
from scipy import ndimage as nd
import shapely as sh

from height_raster import Raster


def load(name):
    spec=importlib.util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


base=load('build-nordstadt-cutting')
smooth,DATUM,TILE=base.smooth,base.DATUM,base.TILE
SOUTH,NORTH=-5800,-6440
# Outline of the deck, OSM 1393484435, and the walls, OSM 1385159901/2.
DECK=(-6113,-6081.5)
WALLS=(-6340,-5870)
# Both running tracks, but not the freight line east of the road.
BOX=sh.Polygon([(-515,-5685),(-495,-5685),(-415,-6100),(-280,-6690),(-296,-6690),(-440,-6100)])


class Underpass(base.Cutting):
    tiles=(range(-600//TILE,-250//TILE+1),range(NORTH//TILE,SOUTH//TILE+1))

    def __init__(self,raster,rails):
        self.raster=raster
        self.z=np.arange(NORTH-60,SOUTH+61,2.)
        xy=np.concatenate([rails.points(i) for i in rails.used])
        xy=xy[np.argsort(xy[:,1])]
        self.x=nd.gaussian_filter1d(self.mean(xy[:,1],xy[:,0]),4)
        self.tracks=sh.MultiLineString([rails.lines[i] for i in rails.used])
        level=np.nanmedian([raster.sample(self.x+d,self.z)-DATUM for d in (-2.6,-1.6,0,1.6,2.6)],axis=0)
        # The DGM contains the deck. Join the trough on both sides of it.
        hidden=(self.z>DECK[0]-8)&(self.z<DECK[1]+4)
        level[hidden]=np.interp(self.z[hidden],self.z[~hidden],level[~hidden])
        level=nd.gaussian_filter1d(nd.median_filter(level,7),4)
        self.rail=level

    def along(self,z):
        return smooth(NORTH,NORTH+60,z)*smooth(SOUTH,SOUTH-40,z)

    def shift(self,x,z):
        # More than 4.8 km from the centre the land is not flattened.
        return np.zeros(np.shape(x))

    def region(self,x,z):
        return smooth(110,65,np.abs(x-self.at(self.x,z)))*self.along(z)

    def ground(self,x,z,old):
        h=self.raster.sample(x,z).reshape(np.shape(x))-DATUM
        off=x-self.at(self.x,z)
        # Continue the land across the trough.
        a,b=(self.raster.sample(self.at(self.x,z)+d,z).reshape(np.shape(x))-DATUM for d in (-8.2,8.2))
        land=a+(b-a)*np.clip(off/16.4+.5,0,1)
        walled=smooth(WALLS[0]-4,WALLS[0]+4,z)*smooth(WALLS[1]+4,WALLS[1]-4,z)
        h=np.where(np.abs(off)<8.2,h+walled*(land-h),h)
        out=old+self.region(x,z)*(h-old)
        near=(np.abs(off)<12)&(z>NORTH)&(z<SOUTH)
        if near.any():
            d=sh.distance(self.tracks,sh.points(x[near],z[near]))
            w=smooth(5.4,3.1,d)*(1-walled[near])
            out[near]+=w*(self.at(self.rail,z[near])-out[near])
        return out


def patch_rails(rails,cut):
    for i in rails.used:
        s=rails.start[i]
        part=slice(s,s+rails.spans[i]+1)
        z,old=rails.points(i)[:,1],rails.cm[part]
        rails.cm[part]=np.rint(old+cut.along(z)*(100*cut.at(cut.rail,z)-old)).astype(int)


def check():
    """Validate the shipped rail profile without the elevation archives."""
    rails=base.Rails(BOX)
    points=np.concatenate([rails.points(i) for i in rails.used])
    parts=[rails.cm[rails.start[i]:rails.start[i]+rails.spans[i]+1] for i in rails.used]
    cm=np.concatenate(parts)
    deck=(points[:,1]>DECK[0]-10)&(points[:,1]<DECK[1]+10)
    assert len(rails.used)==8 and deck.sum()>=4 and cm[deck].max()<-860 and cm.min()>-930
    steep=max(np.abs(np.diff(h)).max()*rails.spans[i]/rails.lines[i].length for i,h in zip(rails.used,parts))
    assert steep<4.5
    print('Underpass',len(rails.used),'tracks, lowest',cm.min()/100,'m, grade',round(steep,2),'%')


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
    for y in (5432,5434):
        for kind in ('dgm','dom'):
            if not raster.download_exact((455,y,kind)):
                raise SystemExit(f'Missing LGL archive {kind} 455 {y}')
    module=load('build-ground')
    rails=base.Rails(BOX)
    cut=Underpass(raster,rails)
    for z in range(SOUTH,NORTH-1,-40):
        print(z,*(round(float(cut.at(v,z)),2) for v in (cut.x,cut.rail)))
    patch_rails(rails,cut)
    decks=base.patch_streets(cut)
    for g,h,_ in decks:
        print('Deck',np.round(g.coords[0]),h.round(2).tolist())
    tiles=base.patch_ground(cut,decks,module)
    rails.save()
    print('Ground tiles',tiles)
    check()


if __name__=='__main__':
    main()
