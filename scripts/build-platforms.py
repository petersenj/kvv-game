"""Generate regional platform geometry for the KVV simulator.

Run in the project root using the five Geofabrik extracts used for rails.py.
    python scripts/build-platforms.py raw-data
    python scripts/build-platforms.py raw-data --stations k1206 k1207
    python scripts/build-platforms.py --check

Requires osmium, pyproj, orjson and shapely >= 2.1.
OSM data © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
"""
import argparse
from collections import Counter, defaultdict
from itertools import pairwise
import math
from pathlib import Path
import re

import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src/data'
OUTPUT = SRC / 'regional-platforms-data.json'
DISTRICTS = ('karlsruhe', 'stuttgart', 'freiburg', 'tuebingen', 'rheinland-pfalz')
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
FEATURES = {
    'railway': ('platform','platform_edge','stop','rail','light_rail','tram','station','halt','train_station'),
    'public_transport': ('platform','stop_position'),
    'highway': ('steps','elevator'),
    'building': ('roof','canopy','shelter','train_station'),
    'building:part': ('roof','canopy'),
    'amenity': ('bench','shelter','clock','vending_machine','waste_basket'),
    'man_made': ('canopy',),
    'information': ('board','timetable'),
    'barrier': ('fence',),
}
# Stations with their mapped fences checked against the drawn platform. The
# fence behind the northbound platform at Battstraße is missing in OSM.
FENCED = ('k1208','k1209')
UNMAPPED_FENCES = ('w150824900',)
# These flights lead up from the end of the platform to the footbridge at
# Schloss Rüppurr, not down through its surface. The bridge draws them.
BRIDGE_STAIRS = ('w4194304','w1388505120')
# Stop boards on the wall behind a platform, see src/data/tram-stop-boards.js.
# An estimated clock stands beyond them, out of the driver's line of sight.
WALL_BOARDS = {'w157466518':(-8.62,18.15)}


def project(lon, lat):
    east, north = PROJECT(lon, lat)
    return (round(east - 456000, 2), round(5428000 - north, 2))


def extract(source, positions):
    """Deduplicate overlapping extracts and preserve OSM way coordinates."""
    features = {}
    near = geo.STRtree([geo.Point(p) for p in positions])
    for district in DISTRICTS:
        path = source / (district + '.osm.pbf')
        cache = source / (district + '.platforms')
        if cache.exists() and cache.stat().st_mtime > max(p.stat().st_mtime for p in (path,SRC/'network-data.json',Path(__file__))):
            features.update(orjson.loads(cache.read_bytes()))
            continue
        selected = {}
        wanted = osm.filter.TagFilter(*[(k, v) for k, values in FEATURES.items() for v in values])
        objects = (osm.FileProcessor(path).with_locations()
                   .with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.NODE))
                   .with_filter(wanted))
        for obj in objects:
            node = obj.is_node()
            if not node and not obj.nodes:
                continue
            p = obj if node else obj.nodes[0]
            if not p.location.valid() or not (7.99 < p.lon < 9.70 and 48.26 < p.lat < 49.48):
                continue
            pts = [project(p.lon,p.lat)] if node else [project(n.lon,n.lat) for n in obj.nodes if n.location.valid()]
            if len(pts) < (1 if node else 2):
                continue
            g = geo.Point(pts[0]) if node else geo.LineString(pts)
            if not len(near.query(g,predicate='dwithin',distance=420)):
                continue
            selected[('n' if node else 'w')+str(obj.id)] = [dict(obj.tags), pts]
        print(district,len(selected),'station features',flush=True)
        cache.write_bytes(orjson.dumps(selected))
        features.update(selected)
    return features


def relations(source, positions):
    """Platforms are often multipolygons with separate platform_edge ways."""
    features = {}
    near = geo.STRtree([geo.Point(p) for p in positions])
    for district in DISTRICTS:
        path = source / (district + '.osm.pbf')
        cache = source / (district + '.platform-relations')
        if cache.exists() and cache.stat().st_mtime > max(p.stat().st_mtime for p in (path,SRC/'network-data.json',Path(__file__))):
            features.update(orjson.loads(cache.read_bytes()))
            continue
        selected = {}
        wanted = osm.filter.TagFilter(('railway','platform'),('public_transport','platform'),
                                      ('building','roof'),('building','canopy'))
        ways, rels = {}, {}
        for rel in osm.FileProcessor(path,osm.osm.RELATION).with_filter(wanted):
            if rel.tags.get('type') != 'multipolygon':
                continue
            members = [(m.ref,m.role) for m in rel.members if m.type == 'w']
            rels[rel.id] = (dict(rel.tags),members)
            ways.update(dict.fromkeys(i for i,_ in members))
        objects = (osm.FileProcessor(path).with_locations()
                   .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
                   .with_filter(osm.filter.IdFilter(list(ways))))
        for obj in objects:
            pts = [project(n.lon,n.lat) for n in obj.nodes if n.location.valid()]
            if len(pts) >= 2:
                ways[obj.id] = geo.LineString(pts)
        for ref,(tags,members) in rels.items():
            outlines = [ways[i] for i,r in members if r != 'inner' and ways[i] is not None]
            holes = [ways[i] for i,r in members if r == 'inner' and ways[i] is not None]
            for j, g in enumerate(geo.get_parts(geo.polygonize(outlines))):
                if len(near.query(g,predicate='dwithin',distance=420)):
                    t = dict(tags)
                    t['_holes'] = [list(h.exterior.coords) for h in geo.get_parts(geo.polygonize(holes)) if g.covers(h)]
                    selected[f'r{ref}.{j}'] = [t,list(g.exterior.coords)]
        print(district,len(selected),'station areas',flush=True)
        cache.write_bytes(orjson.dumps(selected))
        features.update(selected)
    return features


def measure(value, default=0):
    part = re.match(r'^\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|m)?\s*$', value or '')
    if not part:
        return default
    return float(part[1].replace(',','.')) / {'cm':100, 'mm':1000}.get(part[2],1)


def refs(tags):
    value = tags.get('local_ref') or tags.get('ref') or ''
    return [s.strip() for s in re.split('[;/,]', value) if re.fullmatch(r'\d+[a-zA-Z]?', s.strip())]


def geometry(pts):
    if len(pts) == 1:
        return geo.Point(pts[0])
    if len(pts) >= 4 and pts[0] == pts[-1]:
        g = geo.Polygon(pts)
        if g.is_valid:
            return g
        return g.buffer(0)
    return geo.LineString(pts)


class Index:
    def __init__(self, features, predicate):
        self.items = [(key,tags,geometry(pts)) for key,(tags,pts) in sorted(features.items())
                      if predicate(tags,pts)]
        self.tree = geo.STRtree([g for _,_,g in self.items])

    def near(self, point, radius):
        for i in sorted(self.tree.query(point,predicate='dwithin',distance=radius)):
            yield self.items[i]

    def closest(self, point):
        return self.items[self.tree.nearest(point)]


def local(p, origin):
    return [round(a-b,2) for a,b in zip(p, origin)]


def ring(g, origin):
    return [local(p, origin) for p in list(g.exterior.coords)[:-1]]


def axis(polygon):
    points = polygon.minimum_rotated_rectangle.exterior.coords
    a,b = max(pairwise(points),key=lambda p: math.dist(*p))
    length = math.dist(a,b)
    # A stable positive east/south direction makes neighbouring fixtures agree.
    if (b[0]-a[0] if abs(b[0]-a[0]) > abs(b[1]-a[1]) else b[1]-a[1]) < 0:
        a,b = b,a
    return (b[0]-a[0])/length, (b[1]-a[1])/length, length


def align_line(g, tags, tracks):
    # For platforms with only a centre line, infer a width from the distance
    # to the closest rail unless the mapper specified it.
    centre = g.interpolate(.5, normalized=True)
    d = tracks.closest(centre)[2].distance(centre)
    width = measure(tags.get('width'), min(4.5,max(2.35,(d-1.55)*2)))
    return g.buffer(width/2, cap_style='flat', join_style='mitre')


def clearance(shape, tracks, gap=1.43):
    """Retain the survey outline except where rails intrude into the slab."""
    dx,dz,_ = axis(shape)
    cuts = []
    for _,_,rail in tracks.near(shape,gap):
        if rail.distance(shape) >= gap:
            continue
        p = rail.project(shape.centroid)
        a,b = rail.interpolate(max(0,p-7)),rail.interpolate(p+7)
        if abs(dx*(a.x-b.x)+dz*(a.y-b.y)) < .76*a.distance(b):
            continue
        cuts.append(rail.buffer(gap,quad_segs=3))
    if not cuts:
        return shape
    result = shape.difference(geo.union_all(cuts))
    return max(geo.get_parts(result),key=lambda g:g.area,default=shape)


def mapped_shelter(tags, g):
    return tags.get('amenity')=='shelter' and tags.get('shelter_type') in (None,'public_transport') and 0<g.area<58


def under_shelters(shape, index, tracks):
    """Continue the slab below a shelter in a recess or behind the platform."""
    for _,t,g in index.near(shape,.3):
        if not mapped_shelter(t,g):
            continue
        piece = g.difference(shape)
        # A roof can also overhang the boarding edge. Never widen that side.
        if piece.area<1 or any(tracks.near(piece,1.9)):
            continue
        # A shelter that fits in front of a recess keeps the mapped rear edge.
        # At Ostendorfplatz a wall follows that edge around the shelter.
        dx,dz,run = axis(g)
        c = g.centroid
        strip = geo.LineString([(c.x-dz*8,c.y+dx*8),(c.x+dz*8,c.y-dx*8)]).buffer(run/2,cap_style='flat')
        depth = shape.intersection(strip).area/run
        if depth>=g.minimum_rotated_rectangle.area/run+.18:
            continue
        result = geo.union_all([shape,g.buffer(.02,join_style='mitre')])
        result = result.buffer(.12,join_style='mitre').buffer(-.12,join_style='mitre')
        if result.geom_type=='Polygon':
            shape = geo.Polygon(result.exterior).simplify(.02)
    return shape


def fences(item, shape, origin, index):
    """Mapped fences on the outline, or the whole rear where OSM has none."""
    outline = item['outline']
    if item['osm'] in UNMAPPED_FENCES:
        boarding = {i for i,_ in item['edges']}
        n = len(outline)
        rear = [i for i in range(n) if i not in boarding and math.dist(outline[i],outline[(i+1)%n])>3]
        runs = []
        for i in rear:
            if runs and runs[-1][-1]==i:
                runs[-1].append((i+1)%n)
            else:
                runs.append([i,(i+1)%n])
        if len(runs)>1 and runs[-1][-1]==runs[0][0]:
            runs[0] = runs.pop()[:-1]+runs[0]
        return [[outline[i] for i in max(runs,key=len)]]
    ring_line = shape.exterior
    result = []
    for _,_,g in index.near(shape,.5):
        line = g.exterior if g.geom_type == "Polygon" else g
        points = [geo.Point(p) for p in line.coords]
        if g.length<1 or any(ring_line.distance(p)>.5 for p in points):
            continue
        result.append([local(ring_line.interpolate(ring_line.project(p)).coords[0],origin) for p in points])
    return result


def edge_labels(shape, tags, tracks, borders):
    """Indices address the start vertex of a boarding edge, wrapping at end."""
    labels = refs(tags)
    result = []
    for index,(a,b) in enumerate(pairwise(shape.exterior.coords)):
        length = math.dist(a,b)
        if length < .03:
            continue
        u,v = (b[0]-a[0])/length,(b[1]-a[1])/length
        mid = geo.Point((a[0]+b[0])/2,(a[1]+b[1])/2)
        # Counter-clockwise outline, in simulator x/z. Trains run outside.
        candidate = None
        best = 3.8
        for _,t,g in tracks.near(mid,3.8):
            s = g.project(mid)
            p = g.interpolate(s)
            gap = v*(p.x-mid.x)-u*(p.y-mid.y)
            if gap < .75:
                continue
            start,end = g.interpolate(max(0,s-4)),g.interpolate(s+4)
            if abs(u*(start.x-end.x)+v*(start.y-end.y)) < .85*start.distance(end):
                continue
            distance = p.distance(mid)
            if distance < best:
                best,candidate = distance,t
        if candidate is None:
            continue
        close = [(g.distance(mid),t) for _,t,g in borders.near(mid,.45) if refs(t)]
        label = refs(min(close,key=lambda p:p[0])[1])[0] if close else ''
        rail_ref = candidate.get('railway:track_ref','')
        if not label and (not labels or rail_ref in labels):
            label = rail_ref
        if not label and len(labels)==1:
            label = labels[0]
        result.append([index,label])
    return result


def height(g,tags,borders,station):
    h = measure(tags.get('height'))
    if .1 <= h <= 1:
        return h
    heights = Counter()
    for _,t,b in borders.near(g,.4):
        h = measure(t.get('height'))
        if .1 <= h <= 1:
            heights[h] += b.intersection(g.buffer(.4)).length
    if heights:
        return heights.most_common(1)[0][0]
    return .76 if station=='k90' else .55


def mainline_ids(paths, rails):
    # k802 is the street tram interchange at Durlach. Its mainline counterpart
    # is k801. k89 likewise refers to the tram square north of k90.
    points = {}
    for pair,line in paths.items():
        a,b = pair.split('/')
        points[a],points[b] = geo.Point(line[0]),geo.Point(line[-1])
    return {k:p for k,p in sorted(points.items()) if k not in ('k802','k89','k1201')
            and rails.closest(p)[1]['railway'] in ('rail','light_rail')}


def structures(features):
    return Index(features, lambda t,p: t.get('highway') in ('elevator','steps')
                 or t.get('building') in ('roof','canopy','shelter') or t.get('building:part')=='roof'
                 or t.get('amenity') in ('bench','shelter','clock','waste_basket')
                 or t.get('man_made')=='canopy' or t.get('information')=='timetable'
                 or 'public_transport_ticket' in t.get('vending',''))


def stairs(ways, holes):
    """Join consecutive flights with a short intermediate landing."""
    flights = []
    for key,t,g in ways:
        if key in BRIDGE_STAIRS:
            continue
        if g.geom_type != 'LineString' or g.length<1.6 or g.length>28:
            continue
        if t.get('access')=='private' or t.get('tunnel')=='yes':
            continue
        ends = list(g.coords)[::len(g.coords)-1]
        top,bottom = ends if t.get('incline')=='down' else ends[::-1]
        length = math.dist(top,bottom)
        if length<1.6:
            continue
        escalator = t.get('conveying') in ('yes','forward','backward','reversible')
        width = measure(t.get('width'),1.47 if escalator else 2.45)
        for h in holes:
            if h.covers(g.centroid) and not escalator:
                width = h.minimum_rotated_rectangle.area/axis(h)[2]
                break
        count = round(measure(t.get('step_count'),length/.31))
        flights.append([top,bottom,min(5,width),count,escalator,t.get('handrail:center')=='yes'])
    result = []
    while flights:
        flight = flights.pop()
        if not flight[4]:
            for i,other in enumerate(flights):
                if other[4]:
                    continue
                a,b = flight,other
                if math.dist(a[1],b[0])>2.65:
                    a,b = b,a
                if math.dist(a[1],b[0])>2.65:
                    continue
                if math.dist(a[0],b[1])<math.dist(*a[:2])+math.dist(*b[:2])-.15:
                    continue
                flight = [a[0],b[1],min(a[2],b[2]),a[3]+b[3],False,a[5] or b[5]]
                flights.pop(i)
                break
        result.append(flight)
    return result


def rig_station(station,record,index,features):
    origin = record['origin']
    items = record['platforms']
    areas = [geo.Polygon([(x+origin[0],z+origin[1]) for x,z in p['outline']]) for p in items]
    deck = geo.union_all(areas)
    holes = [geo.Polygon(h) for p in items for h in features[p['osm']][0].get('_holes',[])]
    vicinity = list(index.near(deck,4.6))
    def owner(point):
        return min(range(len(areas)),key=lambda i:areas[i].distance(point))
    for top,bottom,width,count,escalator,rail in stairs(
            ((k,t,g) for k,t,g in vicinity if t.get('highway')=='steps'),holes):
        centre = geo.LineString([top,bottom])
        if deck.distance(geo.Point(top))>1.3 and deck.distance(centre.centroid)>1.3:
            continue
        if count<5 or width<1.0:
            continue
        i = owner(centre.centroid)
        # Some island-platform maps give the width of the whole stairwell,
        # including its retaining walls. Keep an accessible strip on both sides.
        available = areas[i].boundary.distance(centre.centroid)
        if available>1 and areas[i].contains(centre.centroid):
            width = max(1.05,min(width,available*2-1.6))
        entry = [*local(top,origin),*local(bottom,origin),round(width,2),count,
                 (1 if escalator else 0)+(2 if rail else 0)]
        items[i].setdefault('stairs',[]).append(entry)
        opening = centre.buffer(width/2,cap_style='flat').intersection(areas[i].buffer(-.06))
        if opening.area>1 and opening.geom_type=='Polygon':
            items[i].setdefault('openings',[]).append(ring(opening,origin))
    roofs = []
    for key,t,g in vicinity:
        if g.is_empty or t.get('tunnel')=='yes' or t.get('layer')=='-1':
            continue
        centre = g.centroid
        if t.get('highway')=='elevator' and deck.distance(centre)<.2:
            i = owner(centre)
            width,length = 2.15,2.95
            for hole in holes:
                if hole.covers(centre):
                    length = axis(hole)[2]
                    width = hole.minimum_rotated_rectangle.area/length
                    break
            items[i].setdefault('lifts',[]).append([*local(centre.coords[0],origin),
                round(min(3.2,width),2),round(min(4,length),2)])
        if g.geom_type!='Polygon' or g.area<3 or t.get('amenity')=='bicycle_parking':
            continue
        if t.get('building:part')=='roof' and any(v.get('building')=='roof' and
                g.intersection(parent).area > g.area*.8 for _,v,parent in vicinity):
            continue
        covered = deck.intersection(g).area
        if covered<g.area*.21:
            continue
        if g.area<58 and (t.get('amenity')=='shelter' or t.get('building')=='shelter'):
            continue
        if t.get('building') not in ('roof','shelter','canopy') and t.get('building:part')!='roof' and t.get('amenity')!='shelter':
            continue
        part = owner(centre)
        dx,dz,length = axis(g)
        cx,cz = g.minimum_rotated_rectangle.centroid.coords[0]
        roof = {'osm':key,'outline':ring(geo.orient_polygons(g),origin),'platform':part,
                'height':round(max(3.25,min(6,measure(t.get('height'),4.0))),2),
                'axis':[local((cx-dx*length/2,cz-dz*length/2),origin),
                        local((cx+dx*length/2,cz+dz*length/2),origin)]}
        if key=='w128209522':
            roof['hall'] = True
        if t.get('roof:material')=='glass' or key=='w240735415':
            roof['glass'] = True
        roofs.append(roof)
    if roofs:
        record['roofs']=roofs
    for i,(p,area) in enumerate(zip(items,areas)):
        fit_platform(station,origin,p,area,roofs,[(k,t,g) for k,t,g in vicinity
                    if area.distance(g.centroid)<.28 and owner(g.centroid)==i])


def fit_platform(station,origin,p,area,roofs,vicinity):
    # Work in the platform's across/along coordinates. Use actual sections of
    # curved, tapered polygons when finding the free width for a fixture.
    from shapely.affinity import affine_transform
    dx,dz,length = axis(area)
    rx,rz = -dz,dx
    ox,oz = area.centroid.coords[0]
    transform = [rx,rz,dx,dz,-rx*ox-rz*oz,-dx*ox-dz*oz]
    def frame(g):
        return affine_transform(g,transform)
    def world(x,s):
        return local((ox+rx*x+dx*s,oz+rz*x+dz*s),origin)
    def point(a,b):
        return frame(geo.Point(a+origin[0],b+origin[1])).coords[0]
    poly = frame(area)
    lo,start,hi,end = poly.bounds
    edges = []
    for i,ref in p['edges']:
        a,b = p['outline'][i],p['outline'][(i+1)%len(p['outline'])]
        edges.append((geo.LineString([point(*a),point(*b)]),ref))
    p['yaw']=round(-math.atan2(dx,-dz),5)
    occupied,covered,fixtures = [],[],[]
    # The outer bus/train kerbs were added after the overhead line survey.
    # Leave space for the fixed masts when inferring timetables and benches.
    mast_bases={
        'w193494489':[(-2.81,-1.38),(12.82,-40.09)],
        'w289565553':[(-1.56,8.81),(36.47,27.76)]
    }
    for x,z in mast_bases.get(p['osm'],[]):
        occupied.append(geo.Point(*point(x,z)).buffer(1.05))
    for roof in roofs:
        footprint = geo.Polygon([point(*v) for v in roof['outline']])
        if footprint.intersects(poly):
            covered.append((footprint,0 if roof.get('hall') else roof['height']-.13))
    for a,b,c,d,w,_,_ in p.get('stairs',[]):
        occupied.append(geo.LineString([point(a,b),point(c,d)]).buffer(w/2+.24,cap_style='square'))
    for a,b,w,l in p.get('lifts',[]):
        x,s = point(a,b)
        occupied.append(geo.box(x-w/2-.2,s-l/2-.2,x+w/2+.2,s+l/2+.2))

    def section(s):
        line = geo.LineString([(lo-1,s),(hi+1,s)]).intersection(poly)
        sections = [v for v in geo.get_parts(line) if v.geom_type=='LineString' and v.length>.45]
        if not sections:
            return
        left,_,right,_ = max(sections,key=lambda v:v.length).bounds
        def nearest(x):
            q = geo.Point(x,s)
            d,ref = min((v.distance(q),ref) for v,ref in edges)
            return ref if d<.3 else None
        return left,right,nearest(left),nearest(right)

    def put(kind,s,w,l,*,x=None,opts=None,mapped=False):
        section_at = section(s)
        if not section_at:
            return False
        left,right,left_ref,right_ref = section_at
        if kind=='track' and not (left_ref or right_ref):
            return False
        margin = .16 if mapped else .56 if kind in ('track','lamp','clock') else .84
        a = left+w/2+(margin if left_ref is not None else .07)
        b = right-w/2-(margin if right_ref is not None else .07)
        if b<a:
            if not mapped or right-left<w+.18:
                return False
            a,b = left+w/2+.07,right-w/2-.07
        if x is None:
            x = (a+b)*.5
            if left_ref is None and right_ref is not None:
                x = max(a,b-(1 if kind=='lamp' else 1.65))
            if right_ref is None and left_ref is not None:
                x = min(b,a+(1 if kind=='lamp' else 1.65))
        x = max(a,min(b,x))
        footprint = geo.box(x-w/2,s-l/2,x+w/2,s+l/2)
        if any(footprint.intersects(q) for q in occupied):
            return False
        if not poly.buffer(.11 if mapped else .03).covers(footprint):
            return False
        roof = next((h for q,h in covered if q.intersects(footprint)),None)
        if roof is not None and kind=='lamp':
            return False
        options = dict(opts or {})
        if roof and kind in ('track','clock','display','exit'):
            options['ceiling'] = round(roof,2)
        if kind=='track':
            options.update(left=left_ref or '',right=right_ref or '')
            if station in ('08215:1551','k90'):
                options['squares']=True
                if station=='08215:1551' and roof is None:
                    options['lamp']=True
        if kind=='lamp' and station=='08215:1551':
            options['cap']=True
        if kind in ('bench','ticket','shelter') and left_ref is not None and (right_ref is None or x-left<right-x):
            options['face']=-1
        entry = [kind,*world(x,s)]
        if options:
            entry.append(options)
        fixtures.append(entry)
        occupied.append(footprint.buffer(.12 if mapped else .42,quad_segs=1))
        return True

    # Place mapped items before adding any representative equipment.
    for k,t,g in sorted(vicinity,key=lambda v:0 if v[1].get('amenity')=='shelter' else 1):
        x,s = frame(g.centroid).coords[0]
        amenity = t.get('amenity')
        if t.get('layer')=='-1':
            continue
        if amenity=='shelter' and g.area<58 and t.get('shelter_type') in (None,'public_transport'):
            if g.area:
                run = axis(g)[2]
                width = g.minimum_rotated_rectangle.area/run
                w,l = round(min(width,4.5),2), round(min(run,34),2)
            else:
                w,l = 1.56,4.1
            if w>=.83 and l>=1.8:
                put('shelter',s,w,l,x=x,opts={'width':w,'length':l},mapped=True)
        if amenity=='bench':
            seats=max(1,min(6,round(measure(t.get('seats'),3))))
            opts={'colour':t.get('colour','blue'),'seats':seats}
            if station=='08215:1551' and p['osm']=='w116442957' and seats==3:
                opts['windbreak']=True
            put('bench',s,.68,seats*.66+.1,x=x,opts=opts,mapped=True)
        if amenity=='waste_basket':
            put('bin',s,.43,.43,x=x,mapped=True)
        if amenity=='clock':
            put('clock',s,.78,.2,x=x,mapped=True)
        if 'public_transport_ticket' in t.get('vending',''):
            put('ticket',s,.66,.91,x=x,opts={'brand':t.get('brand','DB')},mapped=True)
        if t.get('information')=='timetable':
            put('timetable',s,.18,1.55,x=x,mapped=True)

    def place(kind,s,w,l,opts=None,reach=7):
        for offset in range(0,reach+1):
            for d in (1,-1) if offset else (1,):
                if put(kind,s+offset*d,w,l,opts=opts):
                    return True
        return False

    def missing(kind):
        return not any(f[0]==kind for f in fixtures)

    middle = (start+end)/2
    # Beside a very long shelter the free space begins farther away.
    long = max((f[3]['length'] for f in fixtures if f[0]=='shelter'),default=0)
    past = round(long/2) if long>19 else 0
    if length>9:
        if (p.get('covered') and not covered and missing('shelter')
                and not any(mapped_shelter(t,g) for _,t,g in vicinity)):
            for w,l in [(1.89,4.61),(1.41,3.8),(1.16,3.18)]:
                if place('shelter',middle,w,l,{'width':w,'length':l}):
                    break
        for a,b,c,d,w,_,_ in p.get('stairs',[]):
            _,top = point(a,b)
            _,bottom = point(c,d)
            place('exit',top+math.copysign(w*.5+.62,top-bottom),2,.2,reach=2)
        n = max(1,math.ceil(length/64))
        for i in range(n):
            pos = start+(i+.5)*length/n
            place('name',pos,.2,3.82,reach=12)
        for i in range(max(1,math.ceil(length/67))):
            s = start+4.4+i*(length-8.8)/max(1,math.ceil(length/67)-1)
            place('track',s,1.65,.18)
        if length>=38:
            place('display',middle-8,2.38,.22,reach=15)
            if missing('timetable'):
                place('timetable',middle+8,.2,1.55,reach=13+past)
            # The NVBW station survey (de:08212:1510, 8 July 2021) shows
            # no platform clocks on either side of the Hubstraße bridge.
            if station!='k1510' and missing('clock') and length>82:
                at = middle+4
                if p['osm'] in WALL_BOARDS:
                    # Trains keep right, so the boarding edge is on the left
                    # of a passenger facing the direction of travel.
                    ahead = 1 if edges[0][0].centroid.x<0 else -1
                    at = point(*WALL_BOARDS[p['osm']])[1]+5*ahead
                place('clock',at,.78,.2,reach=15)
            if missing('bench') and missing('shelter'):
                place('bench',middle-14,.7,2.08,reach=13)
            if missing('bin'):
                place('bin',middle+13,.48,.48,reach=12+past)
        lamps = max(1,round(length/23))
        for i in range(lamps):
            place('lamp',start+length*(i+.5)/lamps,.36,.33,reach=4)
    if fixtures:
        p['fixtures']=fixtures


# At Hubstraße each side of the bridge continues for another six metres
# beyond the mapped span. Keep each pair as one uninterrupted boarding lip.
HUB_ENDS = {'w156348869':'w1165349208', 'w156348870':'w1165349209'}


def collect(features, network, paths, only=None):
    rails = Index(features, lambda t,p: t.get('railway') in ('rail','light_rail','tram') and len(p)>1)
    def at_grade(t,p):
        return t.get('railway') in ('rail','light_rail') and len(p)>1 and t.get('tunnel')!='yes'
    # Yard tracks have a physical loading gauge even if no passenger train
    # boards there. For example, way 381820985 touches the Albgaubad platform.
    clearance_rails = Index(features, at_grade)
    tracks = Index(features, lambda t,p: at_grade(t,p) and t.get('service')!='yard')
    # Some outer platforms share their rear kerb with a bus stop. A railway
    # platform explicitly used by trains still has a separate boarding edge.
    platforms = Index(features, lambda t,p: t.get('railway')=='platform' and len(p)>1
                      and (t.get('bus')!='yes' or t.get('train')=='yes'))
    borders = Index(features, lambda t,p: t.get('railway')=='platform_edge' and len(p)>1)
    barriers = Index(features, lambda t,p: t.get('barrier')=='fence' and len(p)>1)
    index = structures(features)
    stations = {}
    for station,c in mainline_ids(paths,rails).items():
        if only and station not in only:
            continue
        name = network['stops'][station][0]
        origin = [round(c.x),round(c.y)]
        record = {'origin':origin,'platforms':[]}
        candidates = []
        for key,t,g in platforms.near(c,180):
            if station=='k1510' and key in HUB_ENDS.values():
                continue
            if station=='k1510' and key in HUB_ENDS:
                tail=features.get(HUB_ENDS[key])
                if tail:
                    g=g.union(geometry(tail[1]))
            if station=='k90' and ('Vorplatz' in t.get('name','') or t.get('tram')=='yes'):
                continue
            if station=='k801' and t.get('tram')=='yes':
                continue
            if g.distance(c)>65:
                ifopt = t.get('ref:IFOPT','')
                stop_id = '08212:'+station[1:] if station.startswith('k') else station.removeprefix('de:')
                if ifopt and stop_id not in ifopt:
                    continue
                if not ifopt and (g.distance(c)>100 or not refs(t)):
                    continue
            if g.length < 14 or not any(tracks.near(g,5.5)):
                continue
            candidates.append((key,t,g))
        # Keep the indices used by existing berths, lifts and footbridges.
        candidates.sort(key=lambda row:row[1].get('bus')=='yes')
        for key,t,g in candidates:
            linear = not g.area
            if linear:
                if any(a.area and a.distance(g)<.4 and a.buffer(.5).intersection(g).length>g.length*.55
                       for _,_,a in candidates):
                    continue
                g = align_line(g,t,tracks)
            if g.area<8 or g.geom_type!='Polygon':
                continue
            face_tracks=tracks
            if station=='k1510' and key in HUB_ENDS:
                # DB 4000 crosses *under* AVG 12200. A 2-D subtraction
                # cuts both decks in half. The upper tracks leave a little
                # extra space for a 20 m rigid car on the tight curve.
                nearby={k:features[k] for k,t,_ in clearance_rails.near(g,6) if t.get('ref')!='4000'}
                face_tracks=Index(nearby,at_grade)
                shape=clearance(g,face_tracks,1.60)
            else:
                shape=clearance(g,clearance_rails)
                if not linear:
                    shape=under_shelters(shape,index,clearance_rails)
            if shape.area<8 or shape.geom_type!='Polygon':
                continue
            shape = geo.orient_polygons(geo.set_precision(shape,.01))
            if shape.geom_type!='Polygon' or shape.is_empty:
                continue
            labels = edge_labels(shape,t,face_tracks,borders)
            if not labels:
                print('no boarding edge',station,name,key)
                continue
            item = {'osm':key,'height':height(g,t,borders,station),'outline':ring(shape,origin),'edges':labels}
            if linear:
                item['linear'] = True
            if t.get('tactile_paving')=='no':
                item['plain'] = True
            if t.get('surface')=='asphalt':
                item['asphalt'] = True
            if t.get('shelter')=='yes' or t.get('covered')=='yes':
                item['covered'] = True
            if station in FENCED or key in UNMAPPED_FENCES:
                item['fences'] = fences(item,shape,origin,barriers)
                if not item['fences']:
                    del item['fences']
            record['platforms'].append(item)
        if record['platforms']:
            rig_station(station,record,index,features)
            stations[station]=record
        else:
            print('no surface',station,name)
    return stations


def build(source, only=None):
    network = orjson.loads((SRC / 'network-data.json').read_bytes())
    paths = orjson.loads((SRC / 'rail-data.json').read_bytes())
    positions = [project(lon,lat) for _,lat,lon in network['stops'].values()]
    features = extract(source,positions)
    features.update(relations(source,positions))
    return {'source':'© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
            'stops':collect(features,network,paths,only)}


def dimensions(data):
    """Keep the plan outline: a listed stopping length need not span the entire slab."""
    for operator in ('avg','db'):
        source = ROOT / 'scripts' / f'{operator}-platform-heights.json'
        if not source.exists():
            continue
        catalogue = orjson.loads(source.read_bytes())
        changed = known = 0
        for station, sections in catalogue['stops'].items():
            by_way = {p['osm']:p for p in data['stops'][station]['platforms']}
            for key, spec in sections.items():
                p = by_way[key]
                height = spec['height']/100
                assert .1 <= height <= 1, (station,key,spec)
                known += 1
                changed += p['height'] != height
                p['height'] = height
                p['operator'] = operator.upper()
                if spec.get('length'):
                    p['listedLength'] = spec['length']
                else:
                    p.pop('listedLength',None)
                if spec.get('lengths'):
                    p['faceLengths'] = spec['lengths']
                else:
                    p.pop('faceLengths',None)
        print(operator,known,'platforms,',changed,'heights updated')


def check(data):
    stops = data['stops']
    assert {'k90','k801','08215:1551'} <= stops.keys() and 'k89' not in stops and 'k802' not in stops
    for station,key in (('08215:1132','w193494489'),('08215:1231','w289565553'),('08235:9558','w819186416')):
        assert any(p['osm']==key for p in stops[station]['platforms']), (station,'missing shared bus/train platform')
    def faces(p):
        return frozenset(ref for _,ref in p['edges'] if ref)
    bretten = stops['08215:1551']
    assert {faces(p) for p in bretten['platforms']} == {frozenset(s) for s in ('1','23','56')}
    assert len(bretten['platforms'])==3 and len(bretten['roofs'])==4
    assert sum(len(p.get('stairs',[])) for p in bretten['platforms'])==3
    main = stops['k90']
    assert set().union(*(faces(p) for p in main['platforms'])) == {str(n) for n in [*range(1,15),101,102]}
    assert sum(bool(r.get('hall')) for r in main['roofs'])==1
    for station,r in stops.items():
        assert len({p['osm'] for p in r['platforms']})==len(r['platforms'])
        for roof in r.get('roofs',[]):
            assert 0<=roof['platform']<len(r['platforms']) and math.dist(*roof['axis'])>0
        for p in r['platforms']:
            shape = geo.Polygon(p['outline'])
            assert shape.is_valid and shape.area > 1 and shape.exterior.is_ccw, (station,p['osm'])
            assert .1 <= p['height'] <= 1 and p['edges']
            assert all(0<=i<len(p['outline']) for i,_ in p['edges'])
            for kind,x,z,*_ in p.get('fixtures',[]):
                assert shape.covers(geo.Point(x,z)), (station,p['osm'],kind)
    items = [p for r in stops.values() for p in r['platforms']]
    print(len(stops),'stations,',len(items),'platform sections,',sum(bool(p.get('linear')) for p in items),'line-only')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--dimensions',action='store_true',
                        help='apply station height tables to an existing survey')
    parser.add_argument('--stations',nargs='+',metavar='ID',
                        help='replace only these stations; OSM extracts of their surroundings are enough')
    args = parser.parse_args()
    if args.check or args.dimensions or args.stations:
        survey = orjson.loads(OUTPUT.read_bytes())
    if args.stations:
        fresh = build(args.source,args.stations)['stops']
        missing = set(args.stations)-fresh.keys()
        if missing:
            raise SystemExit('No platforms found for '+', '.join(sorted(missing)))
        survey['stops'].update(fresh)
    elif not (args.check or args.dimensions):
        survey = build(args.source)
    if not args.check:
        dimensions(survey)
    check(survey)
    if not args.check:
        OUTPUT.write_bytes(orjson.dumps(survey))
