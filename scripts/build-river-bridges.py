#!/usr/bin/env python3
"""Locate railway bridges carrying the simulator's routes across waterways.

  python scripts/build-river-bridges.py raw-data --cache .cache/river
  python scripts/build-river-bridges.py --check

Requires pyosmium, orjson, pyproj and Shapely 2.1. Uses the five Geofabrik
extracts for rails.py. © OpenStreetMap contributors, ODbL 1.0.
"""
import argparse
import math
from pathlib import Path
import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo
from shapely.affinity import translate

SRC=Path(__file__).resolve().parents[1]/'src/data'
OUTPUT=SRC/'river-bridges-data.json'
DISTRICTS=('karlsruhe','stuttgart','freiburg','tuebingen','rheinland-pfalz')
PROJECT=Transformer.from_crs(4326,25832,always_xy=True).transform
WATER={'river','canal','stream','ditch','drain','riverbank'}


def project(node):
    x,z=PROJECT(node.lon,node.lat)
    return [round(x-456000,2),round(5428000-z,2)]


def water(t):
    return t.get('waterway') in WATER or t.get('water') in WATER


def extract(path):
    data={}
    wanted=osm.filter.KeyFilter('bridge','waterway','water','man_made','step_count','bridge:support')
    ways=(osm.FileProcessor(path).with_locations()
          .with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(wanted))
    for w in ways:
        t=w.tags
        if (t.get('bridge','no')=='no' and t.get('man_made') not in ('bridge','pier')
                and not water(t) and t.get('step_count') is None and not t.get('bridge:support')):
            continue
        if not w.nodes or not w.nodes[0].location.valid():
            continue
        p=w.nodes[0]
        if not (7.94<p.lon<9.70 and 48.26<p.lat<49.48):
            continue
        pts=[project(n) for n in w.nodes if n.location.valid()]
        if len(pts)>=2:
            data[str(w.id)]=[dict(t),pts]
    return data


def ways(source,cache):
    result={}
    if cache:
        cache.mkdir(parents=True,exist_ok=True)
    for district in DISTRICTS:
        path=source/(district+'.osm.pbf')
        saved=cache/(path.stem+'.2.json') if cache else None
        if saved and saved.exists() and saved.stat().st_mtime>path.stat().st_mtime:
            rows=orjson.loads(saved.read_bytes())
        else:
            rows=extract(path)
            if saved:
                saved.write_bytes(orjson.dumps(rows))
        result.update(rows)
    # A small number of adjoining features do not carry bridge or
    # waterway keys. Fetch them by ID rather than importing a building
    # archive or guessing at the outline from the bridge dimensions.
    extras={'stuttgart':[34306031,686159723,310103245,308363455],
            'rheinland-pfalz':[991536469]}
    for district,ids in extras.items():
        src=source/(district+'.osm.pbf')
        saved=cache/(district+'.riverbanks.json') if cache else None
        if saved and saved.exists() and saved.stat().st_mtime>src.stat().st_mtime:
            rows=orjson.loads(saved.read_bytes())
        else:
            rows={}
        if not all(str(key) in rows for key in ids):
            selected=(osm.FileProcessor(src).with_locations()
                      .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
                      .with_filter(osm.filter.IdFilter(ids)))
            for w in selected:
                rows[str(w.id)]=[dict(w.tags),[project(n) for n in w.nodes]]
            if saved:
                saved.write_bytes(orjson.dumps(rows))
        result.update(rows)
    return result


def line_index():
    rails=orjson.loads((SRC/'rail-data.json').read_bytes())
    return geo.STRtree([geo.LineString(p) for p in rails.values()])


def near(tree,p,d):
    return tree.query(p,predicate='dwithin',distance=d)


def follows(rail,lines):
    return all(len(near(lines,rail.interpolate(t,normalized=True),9)) for t in (.15,.5,.85))


def unit(a,b):
    dx,dz=b[0]-a[0],b[1]-a[1]
    d=math.hypot(dx,dz)
    return dx/d,dz/d


def shift(p,d,s):
    return p[0]+s*d[0],p[1]+s*d[1]


def points(line):
    return [[round(x,2),round(z,2)] for x,z in line.coords]


def forward(line):
    a,b=line.coords[0],line.coords[-1]
    dx,dz=unit(a,b)
    return line if (dx if abs(dx)>abs(dz) else dz)>0 else geo.reverse(line)


def is_deck(t,p):
    return t.get('man_made')=='bridge' and len(p)>3 and p[0]==p[-1]


def parallel(a,b):
    # Bridge ways can be split at a switch. Permit only adjacent spans
    # sharing a cross-section or an endpoint on the same water crossing.
    da,db=(unit(g.coords[0],g.coords[-1]) for g in (a,b))
    if abs(da[0]*db[0]+da[1]*db[1])<.906:
        return False
    if a.distance(b)<.04:
        return True
    p=min((a,b),key=lambda q:q.length).interpolate(.5,normalized=True)
    return max(a.distance(p),b.distance(p))<=7.1


def groups(data):
    network=line_index()
    flows=[]
    decks=[]
    rails=[]
    for key,(t,p) in data.items():
        if water(t):
            if len(p)>3 and p[0]==p[-1] and (t.get('waterway')=='riverbank' or t.get('natural')=='water'):
                g=geo.Polygon(p)
            else:
                g=geo.LineString(p)
            flows.append((key,t,g))
        if is_deck(t,p):
            decks.append((key,t,geo.Polygon(p)))
        if t.get('bridge','no')!='no' and t.get('railway') in ('rail','tram','light_rail'):
            rail=geo.LineString(p)
            if rail.length>2:
                rails.append((key,t,rail))
    wt=geo.STRtree([q[-1] for q in flows])
    dt=geo.STRtree([q[-1] for q in decks])
    rt=geo.STRtree([q[-1] for q in rails])
    scheduled={i for i,(_,_,r) in enumerate(rails) if follows(r,network)}
    assigned=set()
    for i in sorted(scheduled,key=lambda i:int(rails[i][0])):
        key,_,rail=rails[i]
        # Two long, explicitly named Murgtalbahn viaducts span ravines
        # without a continuous stream tagged at the point of crossing.
        if i in assigned or (not len(near(wt,rail,2)) and key not in ('729403092','120529144')):
            continue
        todo={i}
        members=set()
        found=set()
        rivers=set()
        while todo:
            j=todo.pop()
            if j in assigned:
                continue
            assigned.add(j)
            members.add(j)
            q=rails[j][-1]
            rivers.update(near(wt,q,2))
            for k in dt.query(q,predicate='intersects'):
                outline=decks[k][-1].buffer(.05)
                if k in found or q.intersection(outline).length<q.length*.61:
                    continue
                found.add(k)
                for m in rt.query(outline,predicate='intersects'):
                    other=rails[m][-1]
                    if other.intersection(outline).length>other.length*.61:
                        todo.add(m)
            for k in near(rt,q,7.1):
                if k in assigned:
                    continue
                other=rails[k][-1]
                if not parallel(q,other):
                    continue
                if rivers.intersection(near(wt,other,2)):
                    todo.add(k)
        yield ([rails[j] for j in sorted(members,key=lambda q:int(rails[q][0]))],
               [decks[j] for j in sorted(found,key=lambda q:int(decks[q][0]))],
               [flows[j] for j in sorted(rivers,key=lambda q:int(flows[q][0]))])


def over(points_,base):
    # Extend the longest centreline to include skew abutments of a pair.
    a,b=base.coords[0],base.coords[-1]
    start=unit(a,base.coords[1])
    end=unit(base.coords[-2],b)
    def proj(p,d,q):
        return (q[0]-p[0])*d[0]+(q[1]-p[1])*d[1]
    lo=min(proj(a,start,p) for p in points_)
    hi=max(proj(b,end,p) for p in points_)
    coords=list(base.coords)
    if lo<-.1:
        coords.insert(0,shift(a,start,lo))
    if hi>.1:
        coords.append(shift(b,end,hi))
    return geo.LineString(coords)


def spine(rails):
    # At a turnout undirected line_merge may walk onto the adjacent track
    # and back across the same span. Align even diagonal rails consistently.
    direction=unit(*[max(rails,key=lambda q:q.length).coords[i] for i in (0,-1)])
    def align(r):
        x,z=unit(r.coords[0],r.coords[-1])
        return r if x*direction[0]+z*direction[1]>0 else geo.reverse(r)
    merged=geo.line_merge(geo.MultiLineString([align(r) for r in rails]),directed=True)
    main=forward(max(geo.get_parts(merged),key=lambda q:q.length))
    points_=[p for r in rails for p in r.coords]
    line=over(points_,main)
    direction=unit(line.coords[0],line.coords[-1])
    sides=[]
    for p in points_:
        v=geo.Point(p)
        x,z=line.interpolate(line.project(v)).coords[0]
        side=(p[1]-z)*direction[0]-(p[0]-x)*direction[1]
        sides.append(side)
    off=(min(sides)+max(sides))/2
    if abs(off)>.02:
        line=translate(line,-direction[1]*off,direction[0]*off)
    return line.simplify(.035),round((max(sides)-min(sides))/2+2.86,2)


def bridge(group):
    ways,decks,flows=group
    tracks=[forward(r) for _,_,r in ways]
    axis,half=spine(tracks)
    if decks:
        shape=geo.union_all([g for _,_,g in decks])
    if not decks or shape.geom_type!='Polygon':
        shape=axis.buffer(half,cap_style='flat',join_style='mitre')
    first=ways[0][1]
    names=[t.get('name') for _,t,_ in decks]+[t.get('bridge:name') for _,t,_ in ways]
    names.extend(t.get('name') for _,t,_ in ways if any(s in t.get('name','').lower() for s in ('brücke','viadukt')))
    river=next((t['name'] for _,t,_ in flows if t.get('name') and t.get('waterway')=='river'),None)
    river=river or next((t['name'] for _,t,_ in flows if t.get('name')),'')
    result={'name':next((n for n in names if n),''),'river':river,
            'ways':[int(k) for k,_,_ in ways],'axes':[points(q) for q in tracks],
            'axis':points(axis),'outline':points(shape.exterior)[:-1],
            'half':half,'length':round(axis.length,2)}
    if decks:
        result['decks']=[int(k) for k,_,_ in decks]
    if first.get('ref'):
        result['ref']=first['ref']
    kind=next((t['bridge:structure'] for _,t,_ in ways+decks if t.get('bridge:structure')),None)
    if kind:
        result['structure']=kind
    if any(t.get('railway')=='tram' or t.get('embedded_rails') for _,t,_ in ways):
        result['tram']=True
    unpowered=[i for i,(_,t,_) in enumerate(ways) if t.get('electrified')=='no']
    if unpowered:
        result['unpowered']=unpowered
    return result


def foundations(bridges,data):
    decks=geo.STRtree([geo.Polygon(b['outline']) for b in bridges])
    for key,(tags,pts) in data.items():
        kind=tags.get('bridge:support')
        if kind not in ('pier','abutment') or len(pts)<4 or pts[0]!=pts[-1]:
            continue
        poly=geo.Polygon(pts)
        if not poly.is_valid:
            continue
        for i in decks.query(poly.centroid,predicate='within'):
            if poly.intersection(decks.geometries[i]).area<.8*poly.area:
                continue
            span=bridges[i]
            at=geo.LineString(span['axis']).project(poly.centroid)
            row={'way':int(key),'kind':kind,'outline':pts[:-1],'at':round(at,2)}
            if tags.get('material'):
                row['material']=tags['material']
            span.setdefault('supports',[]).append(row)
    for span in bridges:
        if 'supports' in span:
            span['supports'].sort(key=lambda s:s['at'])


def collect(data):
    bridges=[bridge(group) for group in groups(data)]
    # The B10 is a separate cable-stayed bridge north of the railway.
    # Average the ends of its two carriageways for the median and mast.
    maxau=next(t for t in bridges if 5043743 in t['ways'])
    roads=[forward(geo.LineString(data[k][1])) for k in ('5043513','153678336')]
    centre=[[round((a+b)/2,2) for a,b in zip(roads[0].coords[i],roads[1].coords[i])] for i in (0,-1)]
    maxau['road']={'deck':520965940,'ways':[5043513,153678336],
                   'axis':centre,'outline':data['520965940'][1][:-1]}
    def path(key):
        tags,pts=data[str(key)]
        record={'way':key,'points':pts}
        if tags.get('step_count'):
            record['count']=int(tags['step_count'])
        return record
    maxau['road']['approach']={'deck':520965941,'ways':[5043739,172476289],
                              'outline':data['520965941'][1][:-1]}
    maxau['road']['paths']=[path(k) for k in (991535394,991535395,991536468,125150934,160799626)]
    maxau['road']['steps']=[path(991536469),path(4550532)]
    heilbronn=next(t for t in bridges if 37451164 in t['ways'])
    def area(key):
        pts=data[str(key)][1]
        assert pts[0]==pts[-1]
        return {'way':key,'outline':pts[:-1]}
    # End the island at the northern edge of the hotel terrace. The
    # rest of the island is supplied by the existing town landscape.
    island=geo.Polygon(data['308363455'][1])
    tip=island.intersection(geo.box(59685,-15340,59755,-15260))
    heilbronn['quay']={'ship':area(34306031),'house':area(686159723),
                       'gallery':area(310103245),'island':{'way':308363455,'outline':points(tip.exterior)[:-1]},
                       'piers':[area(148932523),area(106326816)],
                       'stairs':[path(34234466),path(34234484)]}
    foundations([*bridges,maxau['road']],data)
    station=next(t for t in bridges if 150939185 in t['ways'])
    station['stairs']=[]
    for steps,access in [('253084758','151052584'),('253084759','253084753')]:
        t,p=data[steps]
        start=min(data[access][1],key=lambda q:math.dist(q,p[0]))
        station['stairs'].append({'way':int(steps),'start':start,'points':p,'count':int(t['step_count'])})
    bridges.sort(key=lambda t:(-t['length'],t['ways'][0]))
    return {'source':'© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
            'bridges':bridges}


def check(data):
    lines=line_index()
    used=set()
    bridges=data['bridges']
    for b in bridges:
        assert not used.intersection(b['ways'])
        used.update(b['ways'])
        assert any(follows(geo.LineString(q),lines) for q in b['axes'])
        assert geo.Polygon(b['outline']).is_valid,b
        assert geo.LineString(b['axis']).is_simple
        assert math.dist(b['axis'][0],b['axis'][-1])>.87*b['length'],b
    assert {5043743,88060787,4283121,24241730,24241726,24241728,120529144,729403092}<=used
    west,east=next(b['stairs'] for b in bridges if b.get('stairs'))
    assert west['points'][2]==east['points'][2] and east['count']>west['count']
    all_decks=bridges+[b['road'] for b in bridges if 'road' in b]
    supports={s['way'] for b in all_decks for s in b.get('supports',[])}
    assert {520993705,520965943,520993704,520965942,568740913,1530674706,1530674707}<=supports
    print(len(used),'railway ways,',len(bridges),'crossings,',sum(bool(b.get('decks')) for b in bridges),
          'with surveyed deck boundaries,',round(sum(b['length'] for b in bridges),1),'m')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    survey=orjson.loads(OUTPUT.read_bytes()) if args.check else collect(ways(args.source,args.cache))
    check(survey)
    if not args.check:
        OUTPUT.write_bytes(orjson.dumps(survey))
