"""Import roadside railway signs, signal posts and point equipment.

Run after build-sidetracks.py using the same Geofabrik extracts. Requires
osmium, orjson, pyproj and shapely. Example:
    python scripts/build-rail-signals.py raw-data --cache .cache/signal
    python scripts/build-rail-signals.py --check

Coordinates in metres use EPSG:25832 relative to the project origin.
© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
"""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
import math

import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo

SRC = Path(__file__).resolve().parents[1] / 'src/data'
OUTPUT = SRC / 'rail-signals-data.json'
DISTRICTS = ('karlsruhe','stuttgart','freiburg','tuebingen','rheinland-pfalz')
PROJECT = Transformer.from_crs(4326,25832,always_xy=True).transform
NODE_TYPES = ('signal','milestone','switch','signal_box','switch_box',
              'buffer_stop','railway_crossing','derail','signal_post')
RAIL = ('rail','light_rail','tram')


def point(node):
    x,z=PROJECT(node.lon,node.lat)
    return [round(x-456000,3),round(5428000-z,3)]


def extract(path,cache):
    if cache and cache.exists() and cache.stat().st_mtime>path.stat().st_mtime:
        return orjson.loads(cache.read_bytes())
    wanted=osm.filter.TagFilter(*[('railway',k) for k in (*NODE_TYPES,*RAIL)])
    objects=(osm.FileProcessor(str(path)).with_locations()
             .with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.NODE))
             .with_filter(wanted))
    nodes={}
    for obj in objects:
        railway=obj.tags.get('railway')
        if obj.is_node():
            if railway in NODE_TYPES and obj.location.valid():
                nodes[obj.id]=[point(obj),dict(obj.tags),[]]
            continue
        if railway not in RAIL or len(obj.nodes)<2:
            continue
        matches=[(i,n.ref) for i,n in enumerate(obj.nodes) if n.ref in nodes]
        if not matches:
            continue
        tag=dict(obj.tags)
        if tag.get('location')=='underground' or any(tag.get(k,'no')!='no' for k in (
                'tunnel','indoor','disused','abandoned','construction')):
            continue
        way=[point(n) if n.location.valid() else None for n in obj.nodes]
        for i,key in matches:
            before=way[i-1] if i else None
            after=way[i+1] if i+1<len(way) else None
            nodes[key][2].append([obj.id,railway,before,after,tag.get('railway:track_ref',''),
                tag.get('service',''),tag.get('layer',''),tag.get('bridge','')])
    result={str(k):v for k,v in nodes.items() if v[2]}
    if cache:
        cache.write_bytes(orjson.dumps(result))
    return result


def sources(folder,cache):
    if cache:
        cache.mkdir(parents=True,exist_ok=True)
    records={}
    for district in DISTRICTS:
        path=folder/(district+'.osm.pbf')
        part=extract(path,cache/(district+'.json') if cache else None)
        print(district,len(part),'items with an attached track',flush=True)
        for key,row in part.items():
            if key not in records:
                records[key]=row
                continue
            existing=records[key][2]
            existing.extend(way for way in row[2] if way not in existing)
    return records


def read(name):
    return orjson.loads((SRC/(name+'.json')).read_bytes())


def track_index():
    data=read('sidetracks-data')
    scale=data['scale']
    def points(path):
        x,z=path[1:3]
        yield x/scale,z/scale
        for dx,dz in zip(path[3::2],path[4::2]):
            x+=dx
            z+=dz
            yield x/scale,z/scale
    return geo.STRtree([geo.LineString(list(points(path))) for path in data['paths']])


def platform_index():
    floors,heights,obstacles,roofs=[],[],[],[]
    paths=[]
    signs=0
    furniture=read('rail-furniture')['platforms']
    for sid,station in read('regional-platforms-data')['stops'].items():
        ox,oz=station['origin']
        def shape(ring):
            return geo.Polygon([(x+ox,z+oz)for x,z in ring]).buffer(0)
        roofs.extend(shape(r['outline'])for r in station.get('roofs',[]))
        for p in station['platforms']:
            floors.append(shape(p['outline']))
            heights.append(round(100*p['height'])+7)
            outline=[(x+ox,z+oz)for x,z in p['outline']]
            edges=geo.MultiLineString([(outline[i],outline[(i+1)%len(outline)])for i,_ in p['edges']])
            paths.append((edges,.76 if sid=='08215:1551' else .6))
            patch=furniture.get(p['osm'],{})
            fixtures=[f for i,f in enumerate(p.get('fixtures',[])) if i not in patch.get('omit',[])]
            fixtures.extend(patch.get('extra',[]))
            # Number plates are part of the platform furnishing, so they
            # must not be repeated on the railway signal or its mast.
            shown=set()
            for kind,x,z,*opts in fixtures:
                if kind=='track':
                    signs+=1
                    shown.update([opts[0].get('left'),opts[0].get('right')])
                radius={'lamp':.22,'display':1.26,'name':.44,'clock':.43,'track':.79,
                        'shelter':2,'bench':1.18,'exit':.74}.get(kind,.53)
                obstacles.append(geo.Point(ox+x,oz+z).buffer(radius,quad_segs=4))
            assert not set(patch.get('refs',[]))-shown,p['osm']
            for x,z,u,v,width,*_ in p.get('stairs',[]):
                path=geo.LineString([(x+ox,z+oz),(u+ox,v+oz)])
                obstacles.append(path.buffer(width/2+.24))
            for x,z,*_ in p.get('lifts',[]):
                obstacles.append(geo.Point(x+ox,z+oz).buffer(1.9))
    print(signs,'existing track number signs checked against',len(floors),'sections')
    return geo.STRtree(floors),heights,geo.STRtree(obstacles),geo.STRtree(roofs),paths


def unit(x,z):
    length=math.hypot(x,z)
    if length>.01:
        return x/length,z/length


def heading(p,ways,switch=False):
    # At a split use the tangent of the single incoming leg. The orientation
    # of each OSM way can be different, so a first-way shortcut won't work.
    arms=[]
    for _,_,before,after,*_ in ways:
        for i,q in enumerate([before,after]):
            if q:
                vec=unit(q[0]-p[0],q[1]-p[1])
                if vec:
                    arms.append((*vec,2*i-1))
    if switch:
        if len(arms)!=3:
            return
        for x,z,_ in arms:
            if sum(x*u+z*v<-.75 for u,v,_ in arms)==2:
                return -x,-z
        return
    if not arms:
        return
    x,z=unit(*[sum(v[i]*v[2] for v in arms)for i in [0,1]]) or (0,0)
    if any((u*x+v*z)*s<.93 for u,v,s in arms):
        return
    return x,z


# Compact visual properties shared with rail-signals-models.js. One mast
# per OSM node, even when it carries both a main and a distant signal.
LOW,REPEATER,SHUNT,SLOW,APPROACH,COMBINED,STOP_ONLY,AMBER,HEATED,SUBSTITUTE=(
    1,2,4,8,16,32,64,128,256,512)
LIGHTS={'hp','ks','vr','vks','sh','rep'}
POINTS={'motor','manual','drive'}


def signal(tag):
    get=lambda key:tag.get('railway:signal:'+key,'')
    direction=get('direction')
    if direction not in ('forward','backward') or get('position') not in ('left','right'):
        return
    sign=1 if direction=='forward' else -1
    # Position is relative to the OSM way, not to the approaching train.
    side=sign*(1 if get('position')=='right' else -1)
    ref=tag.get('ref','')
    flags=0
    if get('combined')=='DE-ESO:ks' or get('main') in ('DE-ESO:ks','DE-ESO:hp'):
        key='combined' if get('combined')=='DE-ESO:ks' else 'main'
        if get(key+':form')!='light':
            return
        kind=get(key).split(':')[-1]
        states=get(key+':states')
        if 'hp2' in states:
            flags|=AMBER
            if 'hp1' not in states:
                flags|=SLOW
        if states and not any(k in states for k in ('hp1','hp2','ks1')):
            flags|=STOP_ONLY
        if get('minor')=='DE-ESO:sh1':
            flags|=SHUNT
        if get('distant')=='DE-ESO:vr' and get('distant:form')=='light':
            flags|=APPROACH
        if key=='combined':
            flags|=COMBINED
        if get(key+':substitute_signal').endswith(':zs1'):
            flags|=SUBSTITUTE
    elif get('distant') in ('DE-ESO:vr','DE-ESO:ks') and get('distant:form')=='light':
        key='distant'
        kind='vks' if get(key)=='DE-ESO:ks' else 'vr'
        if get('distant:repeated')=='yes':
            flags|=REPEATER
        if 'vr2' in get(key+':states') and 'vr1' not in get(key+':states'):
            flags|=SLOW
    elif get('minor')=='DE-ESO:sh' and get('minor:form')=='light':
        key,kind='minor','sh'
        if get('minor:states') and 'sh1' not in get('minor:states'):
            flags|=STOP_ONLY
    elif get('main_repeated')=='DE-ESO:fahrtanzeiger' and get('main_repeated:form')=='light':
        key,kind='main_repeated','rep'
    elif get('stop') in ('DE-ESO:ne5','DE-ESO:zuglänge'):
        key='stop'
        kind='ne5' if get('stop')=='DE-ESO:ne5' else 'length'
        ref=get('stop:caption')
        if not ref and kind=='length':
            return
    else:
        ref=''
        for key,options in [('speed_limit',('lf7','zs3')),('speed_limit_distant',('lf6','zs3v')),
                            ('main',('ne1',)),('distant',('db:ne2',)),
                            ('distant_distant',('ne3',)),('shunting',('ra10',)),
                            ('whistle',('db:bü4',))]:
            if get(key+':form')!='sign' or get(key) not in ['DE-ESO:'+v for v in options]:
                continue
            kind=get(key).split(':')[-1]
            if key.startswith('speed'):
                speed=get(key+':speed')
                if not speed.isdecimal() or not 0<int(speed)<=300 or int(speed)%10:
                    continue
                ref=str(int(speed)//10)
            elif kind=='ne3':
                ref=get(key+':stripes')
                if ref not in ('1','2','3'):
                    continue
            break
        else:
            return
    if get(key+':height')=='dwarf':
        flags|=LOW
    return kind,sign,side,ref,flags


def switch(tag):
    kind='drive'
    if tag.get('railway:switch:electric')=='yes':
        kind='motor'
    elif tag.get('railway:switch:electric')=='no' and tag.get('railway:local_operated')=='yes':
        kind='manual'
    side=-1 if tag.get('railway:turnout_side')=='right' else 1
    flags=HEATED if tag.get('railway:switch:heated')=='yes' else 0
    return kind,1,side,tag.get('ref',''),flags


# Model half-width plus a reserve for rounding, yaw and the 18 cm correction
# on curved secondary track. Switch cabinets are entirely below step height.
def clearance(kind):
    return {'vr':2.08,'lf6':2.06,'zs3':2.06,'zs3v':2.06,'ne1':2.06,'hp':2.04,
            'ks':2.01,'vks':2.01,'sh':1.93,'rep':1.92,'manual':1.91,
            'motor':1.91,'drive':1.91}.get(kind,1.94)


def location(row):
    _,x,z,a,lateral,*_=row
    return (x+math.cos(a/10000)*lateral)/100,(z+math.sin(a/10000)*lateral)/100


def place(items,tracks,platforms):
    floors,heights,obstacles,roofs,paths=platforms
    occupied=defaultdict(list)
    result=[]
    for _,key,x,z,a,kind,side,ref,flags in sorted(items):
        points=kind in POINTS
        large=kind in ('hp','ks','vr','vks')
        # The longitudinal coordinate is the OSM signal node. Its side is
        # surveyed, but the transverse offset is not. Find a safe distance
        # on that side. Keep the hardware away from stairs and other masts.
        candidates=[204,195,217] if points else (
            [227,236,215,205,199,258,278,304,322] if flags&LOW else [278,255,236,222,214,207,201,196,304,322,341])
        if not points and len(floors.query(geo.Point(x*.01,z*.01),predicate='dwithin',distance=3.1)):
            candidates.extend(range(293,361,7))
            candidates.extend(range(272,193,-5))
        signs=(side,-side) if points else (side,)
        for lateral in [s*d for s in signs for d in candidates]:
            row=[key,x,z,a,lateral,0,kind,ref,flags]
            u,v=location(row)
            site=geo.Point(u,v)
            if len(tracks.query(site,predicate='dwithin',distance=clearance(kind))):
                continue
            footprint=.40 if large or points else .27
            if len(obstacles.query(site,predicate='dwithin',distance=footprint)):
                continue
            floor=floors.query(site,predicate='dwithin',distance=footprint)
            if len(floor):
                if points or not floors.geometries[floor[0]].contains(site):
                    continue
                # Keep the base off the white tactile path and edge lip.
                # Offsets follow platformSlab() in regional-platforms-structures.
                edges,inset=paths[floor[0]]
                gap=site.distance(edges)
                pad=.234 if large else .151
                if gap<.195+pad or inset-pad<gap<inset+.287+pad:
                    continue
                row[5]=heights[floor[0]]
            if large and len(roofs.query(site,predicate='dwithin',distance=.55)):
                continue
            ix,iz=math.floor(u),math.floor(v)
            if any(math.hypot(u-x0,v-z0)<footprint+r+.16 for i in range(ix-1,ix+2)
                   for j in range(iz-1,iz+2)for x0,z0,r in occupied[i,j]):
                continue
            occupied[ix,iz].append((u,v,footprint))
            if not flags:
                row.pop()
                if not ref:
                    row.pop()
            result.append(row)
            break
    return result


def build(records,tracks,platforms):
    selected,skipped=[],Counter()
    for key,(p,t,ways) in records.items():
        kind=t['railway']
        if kind not in ('signal','switch') or all(w[1]=='tram' for w in ways):
            continue
        if not len(tracks.query(geo.Point(p),predicate='dwithin',distance=.16)):
            continue
        points=kind=='switch'
        model=switch(t) if points else signal(t)
        if not model:
            skipped['other form, side or direction']+=1
            continue
        tangent=heading(p,ways,points)
        if not tangent:
            skipped['ambiguous track direction']+=1
            continue
        kind,sign,side,ref,flags=model
        a=round(math.atan2(sign*tangent[0],-sign*tangent[1])*10000)
        priority=0 if kind in LIGHTS else 1 if kind=='ne5' else 2 if not points else 3
        selected.append((priority,int(key),round(100*p[0]),round(100*p[1]),a,kind,side,ref,flags))
    rows=place(selected,tracks,platforms)
    skipped['insufficient space']+=len(selected)-len(rows)
    print('Not drawn',dict(skipped))
    return {'source':'© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
            'items':rows}


def check(data,tracks):
    ids=set()
    counts=Counter()
    gap=10
    for row in data['items']:
        key,x,z,a,lateral,base,kind,*_=row
        assert key not in ids and key>0,key
        ids.add(key)
        assert abs(a)<=31416 and 190<=abs(lateral)<=360 and 0<=base<=120,row
        centre=geo.Point(x/100,z/100)
        assert len(tracks.query(centre,predicate='dwithin',distance=.168)),row
        site=geo.Point(*location(row))
        distance=site.distance(tracks.geometries[tracks.nearest(site)])
        assert distance>=clearance(kind),(row,distance)
        gap=min(gap,distance)
        counts[kind]+=1
    print(len(ids),'OSM nodes, nearest centreline %.3f m'%gap,dict(counts))
    print('Surveyed signal posts',sum(counts[k]for k in LIGHTS),
          'switches',sum(counts[k]for k in POINTS))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    network=track_index()
    stations=platform_index()
    if args.check:
        check(read('rail-signals-data'),network)
    else:
        data=build(sources(args.source,args.cache),network,stations)
        check(data,network)
        OUTPUT.write_bytes(orjson.dumps(data))
