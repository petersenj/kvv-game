#!/usr/bin/env python3
"""Extract the regional railway tunnels used by the local KVV network.

    python scripts/build-line-tunnels.py raw-data --cache .cache/line
    python scripts/build-line-tunnels.py --check

Requires pyosmium, pyproj, orjson and Shapely 2.1. Input is the same five
Geofabrik extracts used by rails.py. © OpenStreetMap contributors, ODbL 1.0.
"""
import argparse
from collections import defaultdict
from pathlib import Path

import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo

SRC = Path(__file__).resolve().parents[1] / 'src/data'
OUTPUT = SRC / 'line-tunnels-data.json'
DISTRICTS = ('karlsruhe', 'stuttgart', 'freiburg', 'tuebingen', 'rheinland-pfalz')
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
# These short underpasses carry no tunnel:name. At Ubstadt the
# adjacent non-electrified yard track forks just inside the western mouth.
UNDERPASSES = {'30695009':'Wörth', '188736669':'Ubstadt',
               '98241445':'Weinweg', '98241447':'Weinweg',
               '152908948':'Franz-Lust-Straße', '152908950':'Franz-Lust-Straße'}
# Interior size where it differs from the usual underpass. The road above
# the Nordstadt cutting leaves little more than the contact wire height.
PROFILES = {'Franz-Lust-Straße':{'width':9.6,'height':4.78}}
# Mapped as separate bridges of the L 605 instead of a tunnel. The axes are
# cut from the tracks at the outline of the common deck, way 1393484435.
DECKS = [{'name':'','ref':'9429','ways':[158927038,158927039],
          'axes':[[[-427.78,-6113],[-434.0,-6081.5]],[[-423.05,-6113],[-429.55,-6081.5]]],
          'underpass':'Linkenheimer Landstraße','width':9.6,'height':5.2}]
YARD_AXIS = ('228464294','188736671')  # track 124 through to track 126
YARD_SWITCH = '426169647'             # diverging track 125


def project(node):
    x,z = PROJECT(node.lon,node.lat)
    return [round(x-456000,2),round(5428000-z,2)]


def extract(path):
    data = {}
    wanted = osm.filter.TagFilter(*[('railway',k) for k in ('rail','tram','light_rail')])
    ways = (osm.FileProcessor(path).with_locations()
            .with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(wanted))
    for w in ways:
        t = w.tags
        if t.get('tunnel','no')=='no' and t.get('covered','no')=='no' and t.get('location')!='underground':
            continue
        if not w.nodes or not w.nodes[0].location.valid():
            continue
        p = w.nodes[0]
        if not (7.99<p.lon<9.70 and 48.26<p.lat<49.48):
            continue
        pts = [project(n) for n in w.nodes if n.location.valid()]
        if len(pts)>=2:
            data[str(w.id)] = [dict(t),pts]
    return data


def ways(source,cache):
    result = {}
    if cache:
        cache.mkdir(parents=True,exist_ok=True)
    for district in DISTRICTS:
        path = source/(district+'.osm.pbf')
        saved = cache/(path.stem+'.json') if cache else None
        if saved and saved.exists() and saved.stat().st_mtime>path.stat().st_mtime:
            rows = orjson.loads(saved.read_bytes())
        else:
            rows = extract(path)
            if saved:
                saved.write_bytes(orjson.dumps(rows))
        result.update(rows)
    return result


def line_index():
    rails = orjson.loads((SRC/'rail-data.json').read_bytes())
    return geo.STRtree([geo.LineString(p) for p in rails.values()])


def follows(rail,lines):
    # A crossing line is not a match. Both directions may share only one
    # mapped path in rail-data, so allow room for the second physical rail.
    return all(len(lines.query(rail.interpolate(t,normalized=True),
                    predicate='dwithin',distance=9)) for t in (.15,.5,.85))


def collect(entities):
    lines = line_index()
    groups = defaultdict(list)
    for key,(t,p) in entities.items():
        name = t.get('tunnel:name')
        if t.get('tunnel')!='yes' or key not in UNDERPASSES and (not name or t.get('railway')!='rail'):
            continue
        rail = geo.LineString(p)
        if follows(rail,lines):
            groups[name or UNDERPASSES[key]].append((int(key),t,rail))
    tunnels = []
    for group,parts in sorted(groups.items()):
        parts.sort(key=lambda row:row[0])
        key,t,_ = parts[0]
        axes = []
        # The last 9 m of both Pforzheim tracks are separate OSM ways.
        # Merge by actual shared endpoints before finding either portal.
        merged = geo.line_merge(geo.MultiLineString([q for _,_,q in parts]))
        for line in geo.get_parts(merged):
            points = [list(p) for p in line.coords]
            dx,dz = (b-a for a,b in zip(points[0],points[-1]))
            if (dx if abs(dx)>abs(dz) else dz)<0:
                points.reverse()
            axes.append(points)
        axes.sort(key=lambda p:p[0])
        record = {'name':t.get('tunnel:name',''),'ref':t.get('ref',''),
                  'ways':[i for i,_,_ in parts],'axes':axes}
        if 'tunnel:length' in t:
            record['length'] = float(t['tunnel:length'])
        if 'tunnel:width' in t:
            record['width'] = float(t['tunnel:width'])
        if str(key) in UNDERPASSES:
            record['underpass']=group
            record.update(PROFILES.get(group,{}))
        if group=='Ubstadt':
            yard = geo.line_merge(geo.MultiLineString([entities[k][1] for k in YARD_AXIS]))
            assert yard.geom_type=='LineString'
            points = [list(p) for p in yard.coords]
            if points[-1][0]<points[0][0]:
                points.reverse()
            axes.append(points)
            record['ways'].extend(map(int, (*YARD_AXIS,YARD_SWITCH)))
            record['unelectrified']=[1]
            record['siding']=entities[YARD_SWITCH][1]
        tunnels.append(record)
    tunnels.extend(DECKS)
    return {'source':'© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
            'tunnels':tunnels}


def check(data):
    lines = line_index()
    tunnels = data['tunnels']
    names = {t['name'] for t in tunnels if t['name']}
    assert {'Weinsberger Tunnel','Böttinger Tunnel','Pforzheimer Tunnel','Ersinger Tunnel'} <= names
    assert len(names)>=19 and sum(t['ref']=='4240' for t in tunnels)==10
    assert {t['underpass'] for t in tunnels if 'underpass' in t}=={*UNDERPASSES.values(),*(t['underpass'] for t in DECKS)}
    length = 0
    used = set()
    for t in tunnels:
        assert not used.intersection(t['ways'])
        used.update(t['ways'])
        rails = [geo.LineString(p) for p in t['axes']]
        assert 1<=len(rails)<=2
        for rail in rails:
            assert rail.length>=30 and rail.is_simple and follows(rail,lines)
            assert abs(rail.length-t.get('length',rail.length))<14
        if len(rails)==2:
            for i in range(21):
                a,b = [rail.interpolate(i/20,normalized=True) for rail in rails]
                assert 2.8<a.distance(b)<7,(t['name'],a.distance(b))
        if 'siding' in t:
            branch=geo.LineString(t['siding'])
            assert branch.intersects(rails[1])
            assert all(geo.Point(p).distance(rails[1])<1.2 for p in branch.coords)
        length += sum(r.length for r in rails)/len(rails)
    print(len(names),'named tunnels,',len(tunnels)-len(names),'underpasses,',
          len(used),'OSM ways,',round(length,1),'m of tunnel centreline')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--check',action='store_true')
    args = parser.parse_args()
    survey = orjson.loads(OUTPUT.read_bytes()) if args.check else collect(ways(args.source,args.cache))
    check(survey)
    if not args.check:
        OUTPUT.write_bytes(orjson.dumps(survey))
