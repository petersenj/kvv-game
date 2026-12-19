"""Terrain below KVV bridges in local metres. Run after building the network.

    python scripts/build-relief.py raw-data --cache .cache/roads \
       --city raw-data/karlsruhe.geojson --heights .cache/heights

Input CRS EPSG:25832. The 1 m DGM is resampled to 2 m. The relative
elevation is anchored to the simulated track, not a level above sea level.
LGL, www.lgl-bw.de, dl-de/by-2-0. © OpenStreetMap contributors (ODbL).
"""
from pathlib import Path
import argparse
import base64
import math
import orjson
import rasterio
from rasterio.features import rasterize
from affine import Affine
import scipy.ndimage as nd
import numpy as np
import shapely as sh
import zlib
import subprocess
import runpy

from bridge_elevations import download, SOURCE


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/data/relief-data.json'
STEP = 2
TILE = 192
SIDE = 1 + TILE//STEP
R = runpy.run_path(str(ROOT/'scripts/build-roads.py'))
bridges = orjson.loads(SOURCE.read_bytes())['bridges']


def load_vectors(args):
    # Reuse the road builder's exact OSM filters and widths. The vector
    # export is cached only during development, outside the project.
    cache = args.heights/'water-roads-2.json'
    if not cache.exists() or args.refresh:
        paths = orjson.loads((ROOT/'src/data/rail-data.json').read_bytes())
        city = sh.from_geojson(args.city.read_text())
        geo,tags = R['load_features'](args,np.array([sh.LineString(v) for v in paths.values()]),city)
        shapes = []
        bounds = sh.STRtree([sh.LineString(b['axis']) for b in bridges])
        selected = np.unique(bounds.query(geo,predicate='dwithin',distance=322)[0])
        for i in selected:
            g,t = geo[i],tags[i]
            if t.get('tunnel') in ('yes','culvert') or t.get('location')=='underground':
                continue
            if g.geom_type in ('Polygon','MultiPolygon'):
                if R['land'](t)==R['WATER'] and g.area>7:
                    shapes.append(('water',g.wkb_hex))
            elif g.geom_type in ('LineString','MultiLineString'):
                if R['custom_path'](g,t):
                    continue
                if p:=R['road'](t):
                    width = p[1]/10
                    deck = t.get('bridge','no')!='no'
                    kind = 'deck' if deck else 'street' if p[0]<=34 else 'walk'
                    shapes.append((kind,g.buffer(width*.5,quad_segs=3).wkb_hex))
                    if deck and p[0]<=34 and g.geom_type=='LineString':
                        shapes.append(('road-axis',g.wkb_hex))
                    if deck and p[0]<=34:
                        shapes.append(('road-deck',g.buffer(width*.5,quad_segs=3).wkb_hex))
                elif t.get('waterway') in ('canal','river','stream'):
                    w = R['number'](t.get('width'),{'canal':3,'river':6,'stream':1.8}[t['waterway']])
                    shapes.append(('stream',g.buffer(max(1,min(9,w*.5)),quad_segs=2).wkb_hex))
        cache.write_bytes(orjson.dumps(shapes))
    indices = {}
    for kind,shape in orjson.loads(cache.read_bytes()):
        indices.setdefault(kind,[]).append(sh.from_wkb(bytes.fromhex(shape)))
    program = """import {getRailGraph} from './src/network/sidetracks-graph.js'
console.log(JSON.stringify(getRailGraph().edges.filter(e=>!(e.flags&(32|32768))).map(e=>e.points)))"""
    rails = orjson.loads(subprocess.check_output(['node','--input-type=module','-e',program],cwd=ROOT))
    indices['track'] = [sh.LineString(p) for p in rails]
    # The rail surface and all of the passenger platforms stay at the
    # model datum. Keep the terrain up to them outside the bridge decks.
    for station in orjson.loads((ROOT/'src/data/regional-platforms-data.json').read_bytes())['stops'].values():
        for p in station['platforms']:
            if not sh.Polygon(p['outline']).is_valid:
                continue
            platform = sh.Polygon(np.asarray(p['outline'])+station['origin'])
            indices['track'].append(platform)
    print('Local geometry', {k:len(v) for k,v in indices.items()})
    return {k:sh.STRtree(v) for k,v in indices.items()}

def ease(a,b,x):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def generate(bridge,filename,indices,tiles):
    path = sh.LineString(bridge['axis'])
    length = path.length
    padding = round(min(251,max(46,1.3*length)))
    xmin,zmin,xmax,zmax = path.bounds
    i,j = math.floor((xmin-padding)/STEP),math.floor((zmin-padding)/STEP)
    m,n = math.ceil((xmax+padding)/STEP),math.ceil((zmax+padding)/STEP)
    x,z = np.meshgrid(np.arange(i,m+1)*STEP,np.arange(j,n+1)*STEP)
    transform = Affine(STEP,0,i*STEP-STEP/2,0,STEP,j*STEP-STEP/2)
    extent = sh.box(i*STEP,j*STEP,m*STEP,n*STEP)
    def mask(items):
        if not len(items):
            return np.zeros_like(x,dtype=bool)
        return rasterize(items,out_shape=x.shape,transform=transform,all_touched=False).astype(bool)
    def features(kind):
        tree = indices[kind]
        return tree.geometries[tree.query(extent)]
    def distance(mark):
        if not mark.any():
            return np.full_like(x,1e4,dtype=float)
        return nd.distance_transform_edt(~mark)*STEP
    # Distance along the rail is measured from the first abutment. Include
    # the curved ends of long viaducts when fading back to the track bed.
    a = np.array(bridge['axis'][0])
    c = np.array(bridge['axis'][-1])
    dx,dz = (c-a)/np.linalg.norm(c-a)
    s = (x-a[0])*dx+(z-a[1])*dz
    along = np.clip(s/np.linalg.norm(c-a),0,1)
    near = distance(mask([path.buffer(1.7)]))
    water = mask(features('water'))
    channels = mask(features('stream'))
    channel = channels | water
    track = mask([g if g.geom_type=='Polygon' else g.buffer(1.85) for g in features('track')])
    abutment = distance(track)
    polygon = sh.Polygon(bridge['outline'])
    deck = mask([polygon.buffer(.85)])
    near_foot = distance(deck)
    if filename:
        with rasterio.open(filename) as ds:
            raw = ds.read(1).astype(float)
            pixels = np.array([(5428000-z-ds.bounds.top)/ds.transform.e-.5,
                               (456000+x-ds.bounds.left)/ds.transform.a-.5])
            dem = nd.map_coordinates(raw,pixels,order=1,mode='nearest')
    else:
        dem = np.zeros_like(x,dtype=float)
    available = dem>50
    if available.any():
        if not available.all():
            nearest = nd.distance_transform_edt(~available,return_indices=True,return_distances=False)
            dem = dem[tuple(nearest)]
        dem = nd.gaussian_filter(nd.median_filter(dem,size=3),1.25)
        ends = []
        for point,sign in [(a,-1),(c,1)]:
            p = point[0]+dx*sign*np.arange(4,21)
            q = point[1]+dz*sign*np.arange(4,21)
            v = nd.map_coordinates(dem,[q/STEP-j,p/STEP-i],order=1)
            ends.append(np.median(v))
        datum = ends[0]*(1-along)+ends[1]*along
        drop = np.maximum(0,datum-dem)
    else:
        drop = np.zeros_like(dem)
    # Do not let another low-lying field create a cliff next to a
    # minor stream crossing. Discard outliers from neighbouring valleys.
    measured = np.percentile(drop[deck],95) if deck.any() else 0
    limit = min(58, max(2, length*.21), measured+1.6)
    if bridge['name']=='Rheinbrücke Maxau':
        # The model places the carriageways flush with the tram datum.
        # Set the waterline in relation to that deck and its piers.
        limit = 11.26
    if bridge.get('stairs'):
        # The upper deck of the Bannwaldallee is absent from the bare-earth
        # model. Fit the lower landing of the 62-step staircase to the path.
        drop += 5.2*ease(padding*.64,52,near_foot)
        limit = 12.22
    drop = np.minimum(drop,limit)
    relevant = channel & (near_foot<max(7,length*.2))
    if relevant.any():
        level = max(min(2.4,.155*length),np.median(drop[relevant]))
        if bridge['name']=='Rheinbrücke Maxau':
            level=limit
        d = distance(channel)
        w = ease(max(5,min(22,length*.145)),0,d)
        local = ease(min(padding,150),4,near_foot)
        drop += w*local*(level-drop)
    # The 1 m DGM sometimes retains a short culvert or a grass bank under
    # the track. Preserve a clear opening where the mapped span crosses it.
    minimum = min(2.6,.18*length)
    drop = np.maximum(drop,minimum*ease(5,0,near_foot))
    if length<55:
        drop *= np.maximum(ease(19,5,near_foot),ease(12,1,distance(channel)))
    drop *= ease(padding-4,padding*.39,near)
    bare=drop.copy()
    # Adjacent railway formations stay on the level. This also pins the
    # four corners where a cutting transitions back to solid ground.
    if length < 32:
        # The nearest rail vertex on a short bridge is its abutment.
        # Pin the endpoints but preserve the channel in the middle.
        inset = np.minimum(along,1-along)
        centre = ease(.045,.26,inset)*ease(8,1,near_foot)
        drop *= np.maximum(centre,ease(1.05,7.,abutment))
    else:
        drop *= ease(2.1,10.6,abutment)
    streets = mask(features('street'))
    sidewalks = mask(features('walk'))
    roaddeck = mask(features('deck'))
    gap = distance(roaddeck)
    # Roads in a valley have a gentler longitudinal grade than the bank
    # underneath them. Derive a continuous, slope-limited road surface before
    # placing cuttings. The main carriageway and the lane solver share it.
    road = nd.gaussian_filter(bare,5)
    under = streets & deck & (gap>2)
    if under.any() and length>=28:
        radio = distance(under)
        road = np.maximum(road,5.25-radio*.105)
    if bridge['name']=='Rheinbrücke Maxau':
        # The two roads on the riverbank pass underneath both upper decks.
        # The eastern and western staircase landings fix their local levels.
        for u,v,h in [(-6776.57,-3736.37,6.83),(-7053.96,-3844.09,9.95)]:
            dx0,dz0=x-u,z-v
            off=np.hypot(dx0+dz0*.19,dz0*.41)
            road += ease(72,21,off)*(h-road)
    # Two distance envelopes put an upper bound on the street slope even
    # where a river bed cuts close to the side of a road.
    high,low = road.copy(),road.copy()
    for _ in range(18):
        high = np.maximum(high,nd.maximum_filter(high,size=3)-.19)
        low = np.minimum(low,nd.minimum_filter(low,size=3)+.19)
    road = nd.gaussian_filter(low*.5+high*.5,1.8)
    if under.any() and length>=28:
        road = np.maximum(road,5.25-radio*.107)
    road *= ease(padding-4,padding*.57,near)
    # Follow the road for the pavement and one shoulder. A steeper bank
    # starts only past this strip, never through an animated traffic lane.
    toStreet=distance(streets)
    pavement = ease(9,2.1,toStreet)*ease(.2,2,distance(channel))
    # Preserve the rail formation on the approach to a bridge unless a
    # mapped lower road crosses under the deck.
    pavement *= np.maximum(ease(1,4,abutment),ease(10,1,near_foot))
    drop += pavement*(road-drop)
    # Smooth pedestrian paths without raising staircases into rail decks.
    blend = ease(4,0,distance(sidewalks))
    drop += blend*(nd.gaussian_filter(drop,1.12)-drop)
    if bridge.get('stairs'):
        foot = sh.LineString([bridge['stairs'][1]['points'][2],[-1859.69,861.48],[-1846.56,851.78]])
        d = distance(mask([foot.buffer(2.8)]))
        drop += ease(14,3,d)*(9.60-drop)
        road += ease(10,2,d)*(9.60-road)
    drop = nd.gaussian_filter(drop,.49)
    drop += .045*pavement*ease(0,1,drop)
    if bridge.get('stairs'):
        drop += ease(7,3,d)*(9.60-drop)
    if bridge.get('quay'):
        # A bare-earth grid includes the quay wall in the last shoreline
        # pixel. Continue the same waterline under both spans in Heilbronn.
        wet = ease(5,.1,distance(water))*ease(126,65,near_foot)
        drop += wet*(4.22-drop)
        for u,v in [(59711.12,-15291.48),(59726.35,-15289.95)]:
            drop += ease(5.1,1.9,np.hypot(x-u,z-v))*(3.74-drop)
    # Store a second street plane for true OSM bridges. It remains separate
    # from walkways underneath and carries cars following the upper road.
    upper = road.copy()
    if roaddeck.any():
        deckbed = nd.minimum_filter(road,size=21)
        upper += ease(11,2,gap)*(deckbed-upper)
        if bridge.get('tram'):
            upper *= ease(3,14,gap)
    if bridge['name']=='Rheinbrücke Maxau':
        upper.fill(0)
        # Shared ramps at the two ends of the high roadway. The paths on
        # the bank below use the lower layer, including the car park.
        for u,v,h in [(-6776.57,-3736.37,6.83),(-7053.96,-3844.09,9.95),
                      (-6758.12,-3745.89,0),(-6757.45,-3749.28,0),(-7102.45,-3805.78,0),
                      (-7233.44,-3876.86,0)]:
            r=np.hypot(x-u,z-v)
            drop += ease(13,2.2,r)*(h-drop)
            road += ease(13,2.2,r)*(h-road)
        for u,v,sign in [(-6769.5,-3767.4,1),(-7236.25,-3861.17,-1)]:
            cross=(z-v)*.98-(x-u)*.195
            along=((x-u)*.98+(z-v)*.195)*sign
            weight=ease(27,14,np.abs(cross))*ease(-2,4,along)
            road *= 1-weight
            drop *= 1-weight
        for u,v in [(-6766.55,-3741.11),(-6759.37,-3739.49)]:
            drop += .38*ease(4.5,1.4,np.hypot(x-u,z-v))
    if not available.any():
        drop = np.maximum(drop,minimum*ease(8,0,near_foot))
    # All fields taper to zero between patches. Never create an abrupt
    # surface at a tile border because a source ended partway through it.
    taper=ease(padding-2,padding*.93,near)
    data = np.round(np.stack((drop,road,upper))*taper*20).astype(np.uint16)
    for tx in range(i//96,(m//96)+1):
        for tz in range(j//96,(n//96)+1):
            u,v = max(i,tx*96),max(j,tz*96)
            w,h = min(m,(tx+1)*96)-u+1,min(n,(tz+1)*96)-v+1
            if min(w,h)<1:
                continue
            patch = data[:,v-j:v-j+h,u-i:u-i+w]
            if not patch.any():
                continue
            key = tx,tz
            if key not in tiles:
                tiles[key] = np.zeros((3,SIDE,SIDE),dtype=np.uint16)
            dest = tiles[key][:,v-tz*96:v-tz*96+h,u-tx*96:u-tx*96+w]
            np.maximum(dest,patch,out=dest)
    centre=(np.abs((x-a[0])*dz-(z-a[1])*dx)<3)&(along>.18)&(along<.82)
    return (round(float(np.max(drop[centre])),2) if centre.any() else 0, bool(available.any()))


def compress(tile):
    # Store only a sparse delta between road decks and ground.
    tile[2] -= tile[1]
    tile[1] -= tile[0]
    diff = np.diff(tile,axis=2,prepend=np.zeros((3,SIDE,1),dtype=np.uint16))
    buf = diff.astype('<u2').view(np.uint8).reshape(-1,2).T.tobytes()
    return base64.b64encode(zlib.compress(buf,9)).decode()


def main(args):
    files = download(args.heights)
    indices = load_vectors(args)
    tiles,dem = {},0
    for i,(bridge,filename) in enumerate(zip(bridges,files)):
        depth,has_dem = generate(bridge,filename,indices,tiles)
        dem += has_dem
        print(i,bridge['name'] or bridge['river'],depth,'DGM' if has_dem else 'channel')
    for (x,z),tile in tiles.items():
        right = tiles.get((x+1,z))
        front = tiles.get((x,z+1))
        if right is not None:
            assert np.array_equal(tile[:,:,-1],right[:,:,0]),(x,z,'seam')
        if front is not None:
            assert np.array_equal(tile[:,-1,:],front[:,0,:]),(x,z,'seam')
    data = {'source':'LGL, www.lgl-bw.de, dl-de/by-2-0. DGM1, reprojected, filtered and adjusted to the simulated rail level. © OpenStreetMap contributors (ODbL).',
            'sites':len(bridges),'dgm':dem,
            'roads':[[[round(x,2),round(z,2)] for x,z in path.coords] for path in indices['road-axis'].geometries],
            'tiles':{f'{i},{j}':compress(tile) for (i,j),tile in sorted(tiles.items())}}
    OUT.write_bytes(orjson.dumps(data))
    print(len(tiles),'terrain tiles',dem,'DGM sites',OUT.stat().st_size,'bytes')

def options():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('--cache',type=Path)
    p.add_argument('--city',type=Path,required=True)
    p.add_argument('--heights',type=Path,required=True)
    p.add_argument('--refresh',action='store_true')
    return p.parse_args()

if __name__ == '__main__':
    main(options())
