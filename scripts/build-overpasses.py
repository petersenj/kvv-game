#!/usr/bin/env python3
"""Build rail overpasses from the surveyed track graph and local OSM extracts.

  python scripts/build-overpasses.py raw-data --cache .cache/river
  python scripts/build-overpasses.py --check

Uses the Python environment for build-grades.py and build-river-bridges.py.
No external image or raster data is embedded. Geometry is in local metres.
"""
import argparse
from collections import defaultdict
import hashlib
import importlib.util
import math
from pathlib import Path

import numpy as np
import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo
from height_raster import ROOT, railways

SRC=ROOT/'src/data'
OUTPUT=SRC/'overpasses-data.json'
BRIDGE=32
spec=importlib.util.spec_from_file_location('rivers',Path(__file__).with_name('build-river-bridges.py'))
rivers=importlib.util.module_from_spec(spec)
spec.loader.exec_module(rivers)


def load(source,cache):
    records={}
    for district in rivers.DISTRICTS:
        name=district+'.osm'
        cached=cache/(name+'.2.json')
        raw=source/(name+'.pbf')
        if cached.exists() and (not raw.exists() or cached.stat().st_mtime>=raw.stat().st_mtime):
            records.update(orjson.loads(cached.read_bytes()))
        else:
            layer=rivers.extract(raw)
            cache.mkdir(parents=True,exist_ok=True)
            cached.write_bytes(orjson.dumps(layer))
            records.update(layer)
    return {int(k):v for k,v in records.items()}


def lookup(records):
    keys=list(records)
    tree=geo.STRtree(list(records.values()))
    return lambda feature,distance:[keys[i] for i in tree.query(feature,predicate='dwithin',distance=distance)]


def underways(source,cache,network,flags):
    """Local side cache of intersecting road ways and surveyed supports."""
    digest=hashlib.sha1((SRC/'sidetracks-data.json').read_bytes()).hexdigest()[:10]
    cached=cache/f'under-{digest}.json'
    if cached.exists():
        return orjson.loads(cached.read_bytes())
    mask=geo.union_all(geo.buffer(network[(flags&BRIDGE)!=0],18,quad_segs=2))
    inverse=Transformer.from_crs(25832,4326,always_xy=True).transform
    mask=geo.transform(mask,lambda x,z:inverse(x+456000,5428000-z),interleaved=False)
    geo.prepare(mask)
    rows={}
    keys=('highway','bridge','layer','name','lanes','width','maxheight','bridge:support','material')
    factory=osm.geom.WKBFactory()
    def flush():
        if not batch:
            return
        geometries=geo.from_wkb([wkb for _,_,wkb in batch])
        selected=np.flatnonzero(geo.intersects(mask,geometries))
        converted=geo.transform(geometries[selected],rivers.PROJECT,interleaved=False)
        for i,geometry in zip(selected,converted):
            name,tags,_=batch[i]
            row=geo.get_coordinates(geometry)
            row[:,0]-=456000
            row[:,1]=5428000-row[:,1]
            rows[name]=[tags,row.round(2).tolist()]
        batch.clear()
    for district in rivers.DISTRICTS:
        batch=[]
        src=source/(district+'.osm.pbf')
        stream=(osm.FileProcessor(src).with_locations()
                .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
                .with_filter(osm.filter.KeyFilter('highway','bridge:support')))
        for obj in stream:
            if len(obj.nodes)<2:
                continue
            try:
                wkb=bytes.fromhex(factory.create_linestring(obj))
            except (RuntimeError,osm.InvalidLocationError):
                continue
            tags={k:v for k,v in obj.tags if k in keys}
            batch.append((str(obj.id),tags,wkb))
            if len(batch)>=8192:
                flush()
        flush()
        stream=(osm.FileProcessor(src).with_filter(osm.filter.EntityFilter(osm.osm.NODE))
                .with_filter(osm.filter.KeyFilter('bridge:support')))
        for node in stream:
            if node.location.valid() and geo.intersects_xy(mask,node.location.lon,node.location.lat):
                rows['n'+str(node.id)]=[{k:v for k,v in node.tags if k in keys},[rivers.project(node.location)]]
        print(district,len(rows),'features near overpasses',flush=True)
    cache.mkdir(parents=True,exist_ok=True)
    cached.write_bytes(orjson.dumps(rows))
    return rows


def alignment(g,q):
    u,v=rivers.unit(g.coords[0],g.coords[-1]),rivers.unit(q.coords[0],q.coords[-1])
    return abs(u[0]*v[0]+u[1]*v[1])


def matches(records,network,flags):
    # The rail graph may split a way at a turnout, or join ways with
    # identical attributes. Match the overlapping length within a 3 cm
    # tube rather than equating a graph edge number with an OSM way ID.
    lines={k:geo.LineString(p) for k,(t,p) in records.items()
           if t.get('bridge','no')!='no' and t.get('railway') in ('rail','tram','light_rail')}
    decks={k:geo.Polygon(p) for k,(t,p) in records.items() if rivers.is_deck(t,p)}
    shared={k:geo.LineString(p) for k,(t,p) in records.items() if t.get('bridge','no')!='no'
            and t.get('highway') and t['highway'] not in ('path','footway','steps','cycleway')}
    river=orjson.loads((SRC/'river-bridges-data.json').read_bytes())['bridges']
    known={wid for r in river for wid in r['ways']}
    river_decks={wid for r in river for wid in r.get('decks',[])}
    by_rail,by_deck,by_road=map(lookup,[lines,decks,shared])
    edges=defaultdict(list)
    for i in np.where((flags&BRIDGE)!=0)[0]:
        p=network[i]
        found=[key for key in by_rail(p,.1) if p.intersection(lines[key].buffer(.03)).length>min(.22,.7*p.length)]
        assert found,('unmatched railway',int(i),p)
        for k in found:
            if k not in known:
                edges[k].append(int(i))
    groups=defaultdict(set)
    solo=set()
    for k in sorted(edges):
        rail=lines[k]
        mapped=None
        for deck in sorted(by_deck(rail,.1)):
            shape=decks[deck]
            if shape.buffer(.05).intersection(rail).length<.55*rail.length:
                continue
            # This long road deck over the Karlsruhe bypass also covers
            # the footprint of a shorter transverse flyover on its way.
            if deck==1051910541 and k==162547659:
                continue
            mapped=deck
            break
        if mapped is None:
            solo.add(k)
        elif mapped not in river_decks:
            groups[mapped].add(k)
    for deck,members in sorted(groups.items()):
        polygon=decks[deck]
        axis=max((lines[k] for k in members),key=lambda l:l.length)
        road=[j for j in by_road(polygon,.1) if alignment(axis,shared[j])>.889 and
              polygon.intersection(shared[j]).length>min(.36*axis.length,.5*shared[j].length)]
        yield sorted(members),deck,sorted(road),edges,lines
    # Unsurveyed deck outlines use the width of the entire track bundle.
    # Split tracks at adjacent crossings should never be chained together.
    while solo:
        pending=[min(solo)]
        group=set()
        while pending:
            k=pending.pop()
            if k not in solo:
                continue
            solo.remove(k)
            group.add(k)
            p=lines[k]
            for j in by_rail(p,6.18):
                if j not in solo or alignment(p,lines[j])<.902:
                    continue
                q=lines[j]
                same=bool(set(edges[j]).intersection(edges[k]))
                near=min(p,q,key=lambda l:l.length).interpolate(.5,normalized=True)
                if same or max(near.distance(p),near.distance(q))<6.18:
                    pending.append(j)
        yield sorted(group),None,[],edges,lines


def outline(records,ids,deck,road,lines):
    rails=[rivers.forward(lines[j]) for j in ids]
    axis,half=rivers.spine(rails)
    tram=all(records[k][0]['railway']=='tram' for k in ids)
    half=round(half-(.54 if tram else .13),2)
    if deck is None:
        shape=axis.buffer(half,cap_style='flat',join_style='mitre')
    else:
        shape=geo.Polygon(records[deck][1])
        if road:
            # One physical deck shared with a road. Keep only the rail
            # reservation here so the road modules can furnish the rest.
            corridor=axis.buffer(half-.16,cap_style='square',join_style='mitre')
            clipped=shape.intersection(corridor)
            if clipped.geom_type=='Polygon':
                shape=clipped
    return axis,half,shape


def collect(records,network,flags):
    bridges=[]
    rail_index=geo.STRtree(network)
    for ids,deck,road,edges,lines in matches(records,network,flags):
        axis,half,shape=outline(records,ids,deck,road,lines)
        upper=sorted({i for k in ids for i in edges[k]})
        lower=sorted({int(j) for i in upper for j in rail_index.query(network[i],predicate='crosses')
                      if not flags[j]&BRIDGE and network[j].intersects(shape.buffer(.2))})
        row={'ways':ids,'decks':[deck] if deck else [],'edges':upper,'flags':[int(flags[i]) for i in upper],
             'axis':rivers.points(axis),'outline':rivers.points(shape.exterior)[:-1],
             'length':round(axis.length,2),'half':half,'tracks':lower}
        if road:
            row['shared']=road
        tags=([records[deck][0]] if deck else [])+[records[k][0] for k in ids]
        name=next((t['bridge:name'] for t in tags if t.get('bridge:name')),None)
        if deck and tags[0].get('name'):
            name=tags[0]['name']
        if name:
            row['name']=name
        for key in ['bridge:structure','material']:
            val=next((t[key] for t in tags if key in t),None)
            if val:
                row[key.split(':')[-1]]=val
        bridges.append(row)
    bridges.sort(key=lambda t:(-t['length'],t['ways'][0]))
    return bridges


def width(tags):
    """Approximate the paved corridor where no OSM width is available."""
    for key in ('width','lanes'):
        try:
            n=float(tags[key].partition(' ')[0].replace(',','.'))
            if 0<n<36:
                return n if key=='width' else n*3.35+.5
        except (ValueError,KeyError):
            pass
    road=tags['highway']
    if road in ('path','steps','footway','cycleway','pedestrian','bridleway'):
        return 2.6
    if road in ('motorway','trunk'):
        return 9.6
    if road in ('primary','secondary','tertiary'):
        return 7.2
    if road in ('service','track'):
        return 3.8
    return 5.5


def local_frame(path,s):
    a,b=path.interpolate(max(0,s-1.6)),path.interpolate(s+1.6)
    return rivers.unit(a.coords[0],b.coords[0])


def parts(path):
    return [p for p in geo.get_parts(path) if p.geom_type=='LineString' and p.length>.01]


def trim(side,index,blocks,minimum):
    # Most segments are complete and need only one integer in the asset.
    for p in parts(side.difference(blocks)):
        if p.length<minimum:
            continue
        if p.length>=side.length-.004:
            yield index
        else:
            yield [index,*sorted(round(side.project(geo.Point(p.coords[j]),normalized=True),4) for j in (0,-1))]


def edge_treatments(b,path,deck,upper,lower):
    sides=[]
    caps=[]
    for i,(p,q) in enumerate(zip(deck.exterior.coords,deck.exterior.coords[1:])):
        side=geo.LineString([p,q])
        if side.length<.23:
            continue
        x,z=local_frame(path,path.project(side.centroid))
        u,v=rivers.unit(p,q)
        longitudinal=abs(x*u+z*v)
        if longitudinal>.68 and side.centroid.distance(path)>1.65:
            if not b.get('shared'):
                sides.extend(trim(side,i,upper,.72))
        elif not b.get('foundations') and longitudinal<.73:
            caps.extend(trim(side,i,lower,.38))
    if sides:
        b['sides']=sides
    if caps:
        b['caps']=caps


def place_piers(b,path,deck,obstacles):
    # The 17 fields of the Bauerbach viaduct are known (K. Gotsch,
    # https://www.karl-gotsch.de/Album/D_EB_BW.htm). Other intermediate
    # columns without a footprint are inferred, never on a lower route.
    bauerbach=5121304 in b['ways']
    if (b.get('shared') or b['length']<46 or b.get('structure') in ('arch','truss') or
            any(f['kind']=='pier' for f in b.get('foundations',[]))):
        return
    n=17 if bauerbach else round(path.length/28)
    proposed=[]
    size=min(35,b['half']+2.55)
    lo=0
    for i in range(1,n):
        origin=path.length*i/n
        offsets=[0] if bauerbach else [k*.55*d for k in range(20) for d in (-1,1)]
        for shift in offsets:
            s=origin+shift
            if min(s-lo,path.length-s)<12:
                continue
            start=path.interpolate(s)
            x,z=start.coords[0]
            u,v=local_frame(path,s)
            section=geo.LineString([(x+v*size,z-u*size),(x-v*size,z+u*size)])
            choices=parts(section.intersection(deck))
            if not choices:
                continue
            longest=max(choices,key=lambda p:p.length)
            if longest.length<3.75:
                continue
            x,z=longest.centroid.coords[0]
            h=3.36 if bauerbach else min(b['half']-.6,longest.length*.5-.76)
            if h<1.08:
                continue
            support=geo.LineString([(x+v*h,z-u*h),(x-v*h,z+u*h)])
            if support.distance(obstacles)<(1.86 if bauerbach else 1.24):
                if bauerbach:
                    continue
                # Skew crossings often use an eccentric support on the
                # part of the upper deck clear of both lower carriageways.
                recess=parts(longest.difference(obstacles.buffer(1.23)))
                if not recess:
                    continue
                free=max(recess,key=lambda p:p.length)
                h=min(h,free.length*.5-.51)
                if h<.82:
                    continue
                x,z=free.centroid.coords[0]
                support=geo.LineString([(x+v*h,z-u*h),(x-v*h,z+u*h)])
                if support.distance(obstacles)<1.24:
                    continue
            d=(z-start.y)*u-(x-start.x)*v
            proposed.append([round(s,2),round(d,2),round(h,2)])
            lo=s
            break
    if proposed:
        b['piers']=proposed


def wing_lines(b,deck,network,tracks,roads):
    # Reserve the complete lower train envelope before constructing the
    # wing walls at steep cuttings. Include adjacent turnouts, trimming at
    # every path. Heights and the actual need for a wall depend on the DGM.
    if not b['tracks'] or b.get('shared') or b['length']>96:
        return
    cut=geo.union_all([network[j].buffer(2.64 if 129253934 in b['ways'] else 2.84)
                       for j in sorted(tracks)])
    outline=cut.boundary.intersection(deck.buffer(12.4))
    if roads:
        outline=outline.difference(geo.union_all(roads).buffer(1.28))
    lines=[]
    for q in parts(outline):
        if q.length<3.6:
            continue
        path=q.simplify(.055)
        p=path.centroid
        s=path.project(p)
        dx,dz=local_frame(path,s)
        x,z=path.interpolate(s).coords[0]
        if cut.covers(geo.Point(x-dz*.45,z+dx*.45)):
            path=geo.reverse(path)
        lines.append(rivers.points(path))
    if lines:
        b['wings']=lines


def furnish(bridges,features,network,flags):
    roads={int(k):geo.LineString(p) for k,(t,p) in features.items()
           if t.get('highway') and len(p)>1 and t.get('bridge','no')=='no'}
    supports={int(k):geo.Polygon(p) for k,(t,p) in features.items()
              if t.get('bridge:support') in ('pier','abutment') and len(p)>3 and p[0]==p[-1]}
    nearby_road,nearby_support=map(lookup,[roads,supports])
    index=geo.STRtree(network)
    stations=orjson.loads((SRC/'regional-platforms-data.json').read_bytes())['stops']
    # Keep the outer handrail of an accurately mapped platform bridge
    # (Hubstraße). Omit one that would run down the middle of a platform
    # on an estimated footprint (Bretten Stadtmitte, Bietigheim, Ettlingen).
    boarding=[geo.Polygon(np.asarray(p['outline'])+st['origin']).buffer(-.09)
              for st in stations.values() for p in st['platforms']]
    platforms=geo.STRtree(boarding)
    for b in bridges:
        deck=geo.Polygon(b['outline'])
        path=geo.LineString(b['axis'])
        tracks=set(b['tracks'])
        for j in index.query(deck,predicate='dwithin',distance=4.2):
            if flags[j]&BRIDGE or network[j].distance(path)<.2 and alignment(network[j],path)>.84:
                continue
            if alignment(network[j],path)<.84:
                tracks.add(int(j))
        # A skew approach at a yard can look transverse to the average
        # deck heading. Only confirmed lower crossings may pass under the
        # parapets. Preserve space for every other turnout and siding.
        rails=[network[j] for j in index.query(deck,predicate='dwithin',distance=2.28)
               if j not in b['tracks'] and not flags[j]&32768]
        walks=[boarding[i] for i in platforms.query(deck,predicate='intersects')]
        upper=geo.union_all([p.buffer(2.18) for p in rails]+walks)
        roads_below=[]
        road_space=[]
        for k in sorted(nearby_road(deck,6)):
            way=roads[k]
            if way.intersects(deck):
                roads_below.append(k)
            road_space.append(way.buffer(.5*width(features[str(k)][0])+.36))
        if roads_below:
            b['streets']=roads_below
        obstacles=geo.union_all(road_space+[network[j].buffer(2.87) for j in sorted(tracks)])
        for k in sorted(nearby_support(deck,21 if 24583564 in b['ways'] else .26)):
            outline=supports[k]
            tags=features[str(k)][0]
            row={'way':k,'kind':tags['bridge:support'],'outline':rivers.points(outline.exterior)[:-1]}
            if 'material' in tags:
                row['material']=tags['material']
            b.setdefault('foundations',[]).append(row)
        edge_treatments(b,path,deck,upper,obstacles.buffer(.91))
        place_piers(b,path,deck,obstacles)
        wing_lines(b,deck,network,tracks,road_space)


def check(data):
    network,flags,_=railways()
    river=orjson.loads((SRC/'river-bridges-data.json').read_bytes())['bridges']
    used={wid for r in river for wid in r['ways']}
    mapped={wid for r in river for wid in r.get('decks',[])}
    bridges=data['bridges']
    for b in bridges:
        assert not used.intersection(b['ways']),b['ways']
        used.update(b['ways'])
        assert not mapped.intersection(b['decks'])
        mapped.update(b['decks'])
        assert all(flags[i]&BRIDGE for i in b['edges'])
        assert b['flags']==[int(flags[i]) for i in b['edges']]
        assert all(not flags[i]&BRIDGE for i in b['tracks'])
        assert geo.LineString(b['axis']).is_simple,b
        p=geo.Polygon(b['outline'])
        assert p.is_valid and p.area>1,b
        for key in ('caps','sides'):
            for entry in b.get(key,[]):
                i=entry[0] if isinstance(entry,list) else entry
                assert 0<=i<len(b['outline'])
                if isinstance(entry,list):
                    assert 0<=entry[1]<entry[2]<=1
        if b.get('shared'):
            assert not b.get('sides') and not b.get('piers')
    bretten=next(b for b in bridges if 129253934 in b['ways'])
    assert bretten['decks']==[494752438] and len(bretten['tracks'])==2
    print(len(bridges),'bridges,',sum(bool(b['decks']) for b in bridges),'surveyed decks,',
          sum(len(b['ways']) for b in bridges),'OSM railway ways,',sum(bool(b['tracks']) for b in bridges),
          'rail-over-rail sites,',sum(bool(b.get('shared')) for b in bridges),'with roads')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    parser.add_argument('--cache',type=Path,default=Path('.cache/river'))
    parser.add_argument('--under-cache',type=Path,default=Path('.cache/overpasses'))
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    if args.check:
        result=orjson.loads(OUTPUT.read_bytes())
    else:
        rows=load(args.source,args.cache)
        rails,modes,_=railways()
        result={'source':'© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
                'bridges':collect(rows,rails,modes)}
        furnish(result['bridges'],underways(args.source,args.under_cache,rails,modes),rails,modes)
    check(result)
    if not args.check:
        OUTPUT.write_bytes(orjson.dumps(result))
