"""Rebuild georeferenced station buildings against the current regional shells.

After refreshing the network, region, platforms and rail furniture:
    python scripts/build-depot-buildings.py raw-data
    python scripts/build-depot-buildings.py --check
For just the Karlsruhe-Durlach model in the separately compiled city:
    python scripts/build-depot-buildings.py raw-data --durlach

Supply the five .osm.pbf districts used for build-region.py. LoD2 products
are downloaded from the two state portals to <source>/depot-lod2 on first
use. Retain the archives to rebuild offline. For a new survey edition, use a
fresh directory or replace the corresponding archives before rebuilding.
The browser consumes only src/data/depot-buildings-{data,durlach}.json.

Requires osmium, orjson, pyproj, requests and shapely >= 2.1.
OSM data © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
"""
import argparse
from base64 import b64decode
from collections import defaultdict
from itertools import pairwise
from math import hypot
from pathlib import Path
import re
import struct
import subprocess
import zlib

import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo

SRC = Path(__file__).resolve().parents[1] / 'src/data'
OUTPUT = SRC / 'depot-buildings-data.json'
DURLACH = SRC / 'depot-buildings-durlach.json'
DISTRICTS = ('karlsruhe', 'stuttgart', 'freiburg', 'tuebingen', 'rheinland-pfalz')
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
TILE = 192
SCALE = 20


def project(lon, lat):
    east, north = PROJECT(lon, lat)
    return round(east - 456000, 2), round(5428000 - north, 2)


def read_osm(source, stations, districts=DISTRICTS):
    """Keep local entrance nodes and buildings, including relation outlines."""
    buildings, entrances = {}, {}
    # Cache by geographic cells rather than by station name or line numbering.
    grid = {(int(lon * 200) + i, int(lat * 200) + j)
             for _, lat, lon in stations.values()
             for i in range(-2, 3) for j in range(-1, 2)}
    keys = ('building', 'entrance')
    for district in districts:
        path = source / (district + '.osm.pbf')
        cache = source / (district + '.station-buildings')
        bounds = osm.FileProcessor(path).header.box()
        cells = {(x,y) for x,y in grid if bounds.bottom_left.lon*200 - 1 <= x <= bounds.top_right.lon*200
                 and bounds.bottom_left.lat*200 - 1 <= y <= bounds.top_right.lat*200}
        if cache.exists() and cache.stat().st_mtime > path.stat().st_mtime:
            old_cells, local, doors = orjson.loads(cache.read_bytes())
            if cells.issubset(map(tuple, old_cells)):
                buildings.update(local)
                entrances.update(doors)
                continue
            # A single-station rebuild must not evict other cached stations.
            cells.update(map(tuple, old_cells))
        found, doors = {}, {}
        data = (osm.FileProcessor(path).with_areas(osm.filter.KeyFilter('building'))
                .with_filter(osm.filter.EntityFilter(osm.osm.AREA | osm.osm.NODE))
                .with_filter(osm.filter.KeyFilter(*keys)))
        for obj in data:
            if obj.is_node():
                kind = obj.tags.get('entrance')
                if kind and kind != 'no' and (int(obj.lon*200), int(obj.lat*200)) in cells:
                    doors[str(obj.id)] = [kind, project(obj.lon, obj.lat)]
                continue
            if not obj.tags.get('building'):
                continue
            for i, ring in enumerate(obj.outer_rings()):
                p = ring[0]
                if (int(p.lon*200), int(p.lat*200)) not in cells:
                    continue
                key = ('w' if obj.from_way() else 'r') + str(obj.orig_id())
                if i:
                    key += '.' + str(i)
                found[key] = [dict(obj.tags), [project(n.lon,n.lat) for n in ring]]
        print(district, len(found), 'buildings,', len(doors), 'entrances', flush=True)
        cache.write_bytes(orjson.dumps([sorted(cells), found, doors]))
        buildings.update(found)
        entrances.update(doors)
    return buildings, entrances


def shells():
    """Unpack the same local integer coordinates as src/world/buildings/region.js."""
    tiles = orjson.loads((SRC / 'region-data.json').read_bytes())
    assert tiles['tileSize'] == TILE
    for key, packed in tiles['tiles'].items():
        ix, iz = map(int, key.split(','))
        data = zlib.decompress(b64decode(packed))
        pos = 0
        while pos < len(data):
            size, height = struct.unpack_from('<HH', data, pos)
            x = z = 0
            coords = []
            pos += 4
            for _ in range(size):
                dx, dz = struct.unpack_from('<hh', data, pos)
                pos += 4
                x += dx
                z += dz
                coords.append((x, z))
            footprint = geo.Polygon([(ix*TILE+x/SCALE, iz*TILE+z/SCALE) for x,z in coords])
            yield key, height, coords, footprint


def tile_for(x, z, rp):
    # The Baden-Württemberg 2 km index starts at odd eastings.
    offset = 0 if rp else 1
    e = int((456000+x-offset*1000)/2000)*2 + offset
    n = int((5428000-z)/2000)*2
    return e, n, rp


def download(source, key):
    """Use public 2 km LoD2 products. Retain the source archives outside the app."""
    import gzip
    import requests
    import time
    from zipfile import ZipFile

    east, north, rp = key
    name = f'LoD2_32_{east}_{north}_2_' + ('RP.gml' if rp else 'bw.zip')
    root = ('https://geobasis-rlp.de/data/geb3dlo/current/gml/' if rp
            else 'https://opengeodata.lgl-bw.de/data/lod2/')
    path = source / 'depot-lod2' / (name + ('.gz' if rp else ''))
    if path.exists():
        return path
    path.parent.mkdir(exist_ok=True)
    partial = path.with_suffix('.partial')
    for attempt in range(3):
        try:
            with requests.get(root+name, stream=True, timeout=(12, 90)) as response:
                if response.status_code == 404:
                    return None  # A tile straddling a state border may be empty.
                response.raise_for_status()
                with (gzip.open(partial, 'wb', compresslevel=2) if rp else partial.open('wb')) as target:
                    for part in response.iter_content(262144):
                        target.write(part)
            if rp:
                with gzip.open(partial) as item:
                    assert b'CityModel' in item.read(512), name
            else:
                with ZipFile(partial) as archive:
                    assert any(p.endswith('.gml') for p in archive.namelist()), name
            partial.replace(path)
            print('Downloaded', name, flush=True)
            return path
        except (requests.RequestException, OSError):
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def fetch_all(source, keys):
    from concurrent.futures import ThreadPoolExecutor
    from functools import partial
    with ThreadPoolExecutor(max_workers=3) as pool:
        return list(pool.map(partial(download, source), sorted(set(keys))))


def station_points():
    network = orjson.loads((SRC / 'network-data.json').read_bytes())['stops']
    platforms = orjson.loads((SRC / 'regional-platforms-data.json').read_bytes())['stops']
    # Include street-running regional lines without separate DB platform records.
    stops = {k:v for k,v in network.items() if re.match(r'^(?:de:)?0[78]', k)}
    points = {k:platforms.get(k, {}).get('origin', project(lon,lat))
              for k,(_,lat,lon) in stops.items()}
    return stops, points


def survey_files(path):
    import gzip
    from zipfile import ZipFile
    if path.suffix == '.gz':
        with gzip.open(path) as stream:
            yield stream.read()
    else:
        with ZipFile(path) as archive:
            for name in sorted(archive.namelist()):
                if name.endswith('.gml'):
                    yield archive.read(name)


def read_surveys(path, points):
    """Index the public CityGML profile, retaining real walls and roof polygons.

    One XML document can contain tens of thousands of unrelated buildings.
    Reject distant objects by their first vertex before parsing their shells.
    """
    cache = path.with_suffix('.models')
    if cache.exists() and cache.stat().st_mtime >= path.stat().st_mtime:
        old_points, models = orjson.loads(zlib.decompress(cache.read_bytes()))
        if set(map(tuple, points)).issubset(map(tuple, old_points)):
            return models
    homes = [(x+456000, 5428000-z) for x,z in points]
    buildings = {}
    bldg = re.compile(b'<bldg:Building gml:id="([^"]+)"')
    usage = re.compile(b'<bldg:function>(31001_[0-9]+)</bldg:function>')
    start = re.compile(rb'<gml:posList[^>]*>\s*([0-9.]+)\s+([0-9.]+)')
    surfaces = re.compile(rb'<bldg:(Ground|Wall|Roof)Surface\b[^>]*>(.*?)</bldg:\1Surface>', re.S)
    polygon = re.compile(rb'<gml:Polygon\b[^>]*>(.*?)</gml:Polygon>', re.S)
    lists = re.compile(rb'<gml:posList[^>]*>([^<]+)</gml:posList>')
    for document in survey_files(path):
        assert b'ETRS89_UTM32' in document[:5000], path
        for match in bldg.finditer(document):
            end = document.index(b'</bldg:Building>', match.end())
            func = usage.search(document, match.end(), end)
            if not func:
                continue
            first = start.search(document, match.end(), end)
            if not first:
                continue
            e, n = map(float, first.groups())
            if not any((e-x)**2+(n-y)**2 < 380**2 for x,y in homes):
                continue
            pieces = {b'Ground':[], b'Wall':[], b'Roof':[]}
            for kind, body in surfaces.findall(document, match.end(), end):
                for face in polygon.findall(body):
                    rings = []
                    for line in lists.findall(face):
                        coords = iter(map(float, line.split()))
                        ring = [[round(x-456000,2), round(h,2), round(5428000-y,2)]
                                for x,y,h in zip(coords,coords,coords)]
                        if ring and ring[-1] == ring[0]:
                            ring.pop()
                        if len(ring) >= 3:
                            rings.append(ring)
                    if rings:
                        pieces[kind].append(rings)
            if all(pieces.values()):
                buildings[match[1].decode()] = [func[1].decode()[6:], *pieces.values()]
    cache.write_bytes(zlib.compress(orjson.dumps([list(points),buildings]), 2))
    return buildings


# Reviewed former stations whose present OSM use is a shop, restaurant or club.
# The historical building is still there. Do not mark it as a ticket office.
HISTORIC = {'w106647445', 'w236872677', 'w208522589', 'w194460299', 'w180708768',
            'w60146072', 'w52122625', 'w88280572', 'w218359335', 'w261902573',
            'w202126527', 'w62947481', 'w200436739'}
# Reviewed reception buildings with a generic modern use. Cross-check
# the heritage listing's coordinates/address against the OSM polygon, then
# require a matching LoD2 body. A street named Bahnhofstraße alone is not
# sufficient evidence. Keep these bindings separate from the auto-detection.
# https://de.wikipedia.org/wiki/Liste_der_Kulturdenkmale_in_<municipality>
LISTED = {
    'w258936442': 'Waldbronn',             # Etzenrot, Herrenalber Straße 4
    'w111743996': 'Karlsbad_(Baden)',      # Langensteinbach
    'w111748305': 'Karlsbad_(Baden)',      # Fischweier
    'w323117359': 'Walzbachtal',           # Jöhlingen, Bahnhofstraße 29
    'w27436133': 'Pfinztal',               # Kleinsteinbach, Burgstraße 4
    'w530629552': 'Kraichtal',             # Oberöwisheim, Neuenwegstraße 95
    'w49641567': 'Ellhofen',               # Bahnhofstraße 21
    'w32568176': 'Neuenbürg',              # Central wing with two flanking wings
    'w410655188': 'Baiersbronn',            # Huzenbach, Murgtalstraße 509
    'w304059066': 'Baiersbronn',            # Röt, Dorfwiesen 7
    'w569006012': 'Schopfloch_(Schwarzwald)', # Main building at no. 23
    'w569006010': 'Schopfloch_(Schwarzwald)', # Goods shed at no. 25
    'w120833249': 'Forbach_(Baden)',        # Raumünzach 4
}
# https://de.wikipedia.org/wiki/Liste_der_Kulturdenkmäler_in_Jockgrim
# https://de.wikipedia.org/wiki/Bahnhof_Bellheim
# https://www.bahnhof-leingarten.de/ and https://www.bahnhof.de/bietigheim-baden
HISTORIC.update({'w162139100','w318719651','w59922268','w37831455','w27436133',
                 'w530629552','w49641567','w120833249','w569006010'})
# Bretten has an authored frontage. Böckingen is a depot, not the station.
SKIP = {'w174639408', 'w16144119'}
# The mapped Bahnhofsgaststätte at Sülmertor is a separate railway restaurant.
RESTAURANT = 'w51366586'


def ground_shape(ground):
    parts = []
    for rings in ground:
        projected = [[(x,z) for x,_,z in ring] for ring in rings]
        poly = geo.Polygon(projected[0], projected[1:])
        if not poly.is_valid:
            poly = geo.make_valid(poly)
        parts.extend(p for p in geo.get_parts(poly) if p.area)
    return geo.union_all(parts)


def candidate_shells(source, stops, stations, region):
    """Match OSM object identities to the exact packed regional footprint."""
    buildings, entrances = read_osm(source, stops)
    tagged = {}
    reserved = set()
    for osm_id, (tags, ring) in buildings.items():
        if (tags['building'] != 'train_station' and osm_id not in HISTORIC
                and osm_id not in LISTED and osm_id != RESTAURANT):
            continue
        if tags.get('demolished:building') or tags.get('demolished'):
            continue
        shape = geo.Polygon(ring)
        if not shape.area or not shape.is_valid:
            continue
        if shape.distance(stations.geometries[stations.nearest(shape)]) > 320:
            continue
        for i in region.query(shape, predicate='intersects'):
            shell = region.geometries[i]
            overlap = shell.intersection(shape).area
            if overlap / max(shape.area, shell.area) < .96:
                continue
            if osm_id in SKIP:
                reserved.add(i)
            else:
                tagged[i] = (osm_id, tags)
    return tagged, reserved, entrances


def station_surveys(source, points, tagged, reserved, region):
    """Pair official building components to OSM shells by area, never by name alone."""
    keys = {tile_for(x,z,k.removeprefix('de:').startswith('07')) for k,(x,z) in points.items()}
    for i in tagged:
        x,z = region.geometries[i].centroid.coords[0]
        closest = min(points, key=lambda k:(points[k][0]-x)**2+(points[k][1]-z)**2)
        rp = closest.removeprefix('de:').startswith('07')
        # A polygon spanning a boundary can be delivered in either tile.
        for u,v in region.geometries[i].envelope.exterior.coords:
            keys.add(tile_for(u,v,rp))
    files = fetch_all(source, keys)
    refs = geo.STRtree([region.geometries[i] for i in tagged])
    hits = defaultdict(dict)
    absorbed = defaultdict(set)
    for (east,north,_), path in zip(sorted(keys), files):
        if not path:
            continue
        x,z = east*1000-455000,5427000-north*1000
        near = [p for p in points.values() if abs(p[0]-x)<1390 and abs(p[1]-z)<1390]
        models = read_surveys(path, near)
        for obj, record in models.items():
            func, ground, _, _ = record
            u,_,v = ground[0][0][0]
            # ALKIS 3090/3091 are reception / train station buildings.
            if func not in ('3090','3091') and not len(refs.query(geo.box(u-120,v-120,u+120,v+120))):
                continue
            footprint = ground_shape(ground)
            if footprint.area < 3:
                continue
            overlaps = {}
            for i in region.query(footprint, predicate='intersects'):
                if i in reserved or (i not in tagged and func not in ('3090','3091')):
                    continue
                shell = region.geometries[i]
                area = footprint.intersection(shell).area
                if area > 0:
                    overlaps[i] = area
            if overlaps:
                i = max(overlaps, key=overlaps.get)
                # Some OSM station wings have individual IDs, while LoD2
                # contains the complete building. Hide all covered blocks.
                siblings = {j for j,area in overlaps.items() if j != i and j in tagged
                            and area > .65 * region.geometries[j].area}
                if overlaps[i] + sum(overlaps[j] for j in siblings) > .48*footprint.area:
                    hits[i][obj] = (record, footprint)
                    absorbed[i].update(siblings)
    return hits, absorbed


def track_index():
    raw = orjson.loads((SRC / 'rail-data.json').read_bytes())
    return geo.STRtree([geo.LineString(line) for line in raw.values() if len(line) >= 2])


def candidates(source, records):
    stops, points = station_points()
    ids = list(points)
    stations = geo.STRtree([geo.Point(p) for p in points.values()])
    region = geo.STRtree([p[3] for p in records])
    tagged, reserved, entrances = candidate_shells(source, stops, stations, region)
    surveys, absorbed = station_surveys(source, points, tagged, reserved, region)
    print(len(stops), 'regional stops,', len(tagged), 'station shells from OSM', flush=True)
    rails = track_index()
    skip = {i for siblings in absorbed.values() for i in siblings}
    if skip.intersection(surveys):
        raise ValueError("An OSM subbuilding has competing official models")
    for i in sorted((set(tagged) | set(surveys))-skip):
        key,height,coords,shell = records[i]
        osm_id, tags = tagged.get(i, ('', {}))
        models = surveys[i]
        sid = ids[stations.nearest(shell)]
        if osm_id == 'w641540751' and '08121:26' in stops:
            sid = '08121:26'  # The forecourt tram stop is closer to the facade.
        label = stops[sid][0]
        dist = shell.distance(geo.Point(points[sid]))
        siblings = sorted(absorbed[i])
        if siblings:
            shell = geo.union_all([shell]+[records[j][3] for j in siblings])
        if models:
            union = geo.union_all([shape for _, shape in models.values()])
            cover = shell.intersection(union).area / shell.area
            clearance = union.distance(rails.geometries[rails.nearest(union)])
            if not osm_id and (dist > 180 or shell.area < 60 or cover < .6):
                continue
            if cover < .52 or clearance < 2.2:
                models = {}
        else:
            cover = clearance = 0
        parts = [i]+siblings
        if not models:
            # A newly updated shell with no matching survey remains unchanged.
            print('No matching LoD2', label, osm_id, flush=True)
            continue
        identifiers = [tagged[j][0] for j in parts if j in tagged]
        hidden = [records[j][:3] for j in parts]
        yield key,hidden,shell,sid,label,points[sid],identifiers,tags,models,entrances,rails


def area_vector(ring):
    """Newell's method is stable for concave and stepped gables."""
    normal = [0., 0., 0.]
    for p,q in pairwise([*ring, ring[0]]):
        for i in range(3):
            normal[i] += (p[i-2]-q[i-2]) * (p[i-1]+q[i-1])
    return normal


def triangulate(rings):
    """Triangulate on a face's dominant plane, then reuse the original 3D vertices."""
    normal = area_vector(rings[0])
    axis = max(range(3), key=lambda k:abs(normal[k]))
    if abs(normal[axis]) < 1e-4:
        return
    lookup = {}
    paths = []
    for ring in rings:
        path = []
        for v in ring:
            uv = (v[axis-2], v[axis-1])
            lookup[uv] = v
            if not path or path[-1] != uv:
                path.append(uv)
        if len(set(path)) < 3:
            return
        paths.append(path)
    face = geo.Polygon(paths[0], paths[1:])
    if not face.is_valid:
        face = geo.make_valid(face)
    for t in geo.get_parts(geo.constrained_delaunay_triangles(face)):
        if t.area < 1e-4:
            continue
        coords = list(t.exterior.coords)[:3]
        # Rounding an exceptionally thin sliver to cm can create a new vertex.
        if not all(p in lookup for p in coords):
            continue
        if geo.is_ccw(t.exterior) != (normal[axis]>0):
            coords.reverse()
        yield [lookup[p] for p in coords]


def exterior(a, b, footprint):
    """Return +1 when the left normal in the X/Z plane points outside."""
    x,y,z = a
    u,_,v = b
    length = hypot(u-x,v-z)
    if length < .09:
        return 0
    nx,nz = (z-v)/length,(u-x)/length
    mid = (x+u)*.5,(z+v)*.5
    def inside(t):
        return int(geo.contains_xy(footprint, mid[0]+nx*t, mid[1]+nz*t))
    return inside(-.07) - inside(.07)


def upper_storeys(ring, datum, base):
    """Fit window rows into an exposed gable or a wall above another wing.

    Fit in the elevation polygon. A dormer, stepped eave or sloping roof of
    the adjacent wing must not receive a floating rectangle in front of it.
    """
    nx,_,nz = area_vector(ring)
    length = hypot(nx,nz)
    if length < 1:
        return
    ux,uz = nz/length,-nx/length
    x0,_,z0 = ring[0]
    shape = geo.Polygon([((x-x0)*ux + (z-z0)*uz,h-datum) for x,h,z in ring])
    if not shape.is_valid:
        shape = geo.make_valid(shape)
    left,bottom,right,top = shape.bounds
    floor = max(bottom,base)
    if floor < 2.3 or right-left<2.8 or top-floor<2.62:
        return
    count = max(1,round((top-floor)/3.85))
    step = (top-floor)/count
    found = False
    for level in range(count):
        y = floor+step*level
        h = min(step,3.8)
        bays = max(1,round((right-left-.52)/3.1))
        pitch = (right-left-.52)/bays
        for i in range(bays):
            u = left+.26+(i+.5)*pitch
            half = min(.65,.27*pitch)
            if shape.contains(geo.box(u-half-.19,y+.55,u+half+.19,y+h-.38)):
                found = True
                yield [[round(x0+ux*t,2),round(datum+y,2),round(z0+uz*t,2)] for t in (u-half,u+half)],h
    center = (left+right)*.5
    if not found and top-floor>3 and shape.contains(geo.box(center-.67,floor+.49,center+.67,floor+1.93)):
        yield [[round(x0+ux*t,2),round(datum+floor,2),round(z0+uz*t,2)]
               for t in (center-.43,center+.43)],2.21


def model(item):
    key,hidden,shell,sid,label,stop,identifiers,tags,models,entrances,rails = item
    ix,iz = map(int,key.split(','))
    x0,z0 = ix*TILE, iz*TILE
    footprint = geo.union_all([p for _,p in models.values()])
    geo.prepare(footprint)
    datum = min(h for (_,ground,_,_),_ in models.values()
                for rings in ground for _,h,_ in rings[0])
    ground_points = {tuple(p) for (_,ground,_,_),_ in models.values()
                     for rings in ground for ring in rings for p in ring}
    lookup = {}
    vertices, walls, roofs, eaves, facades, upper = [], [], [], [], [], []
    def vertex(v):
        x,y,z = v
        h = 0 if tuple(v) in ground_points else round((y-datum)*100)
        t = round((x-x0)*100), max(0,h), round((z-z0)*100)
        if t not in lookup:
            lookup[t] = len(lookup)
            vertices.extend(t)
        return lookup[t]

    for obj,((func,ground,wall,roof),part) in sorted(models.items()):
        for faces,buffer in [(wall,walls),(roof,roofs)]:
            for rings in faces:
                for tri in triangulate(rings):
                    ids = [vertex(v) for v in tri]
                    if len(set(ids)) == 3:
                        buffer.extend(ids)
                outer = rings[0]
                if buffer is walls:
                    # Only the outward, ground-level walls get windows.
                    # Internal partitions and high terrace walls stay solid.
                    low = [p for p in outer if tuple(p) in ground_points]
                    top = [p[1]-datum for p in outer if tuple(p) not in ground_points and p[1]-datum>1.8]
                    if not top:
                        continue
                    for (left,right),span in upper_storeys(outer,datum,min(top) if low else 0):
                        upper.extend([vertex(left),vertex(right),round(span*100)])
                    if len(low)<2:
                        continue
                    a,b = max(((a,b) for a in low for b in low),
                              key=lambda pair:hypot(pair[0][0]-pair[1][0], pair[0][2]-pair[1][2]))
                    side = exterior(a,b,footprint)
                    if side:
                        if side<0:
                            a,b = b,a
                        facades.append([vertex(a),vertex(b),round(min(top)*100),[]])
                else:
                    # Preserve the measured slope as the roof continues past
                    # the cadastral wall line. Shared ridges do not overhang.
                    dx,dy,dz = area_vector(outer)
                    if abs(dy) <= .0001:
                        continue
                    for a,b in pairwise([*outer,outer[0]]):
                        side = exterior(a,b,footprint)
                        if not side:
                            continue
                        if side<0:
                            a,b = b,a
                        nx,nz = a[2]-b[2],b[0]-a[0]
                        slope = -(nx*dx+nz*dz)/(dy*hypot(nx,nz))
                        eaves.extend([vertex(a), vertex(b), round(max(-1.6,min(.8,slope))*100)])

    def plan_point(i):
        return vertices[i*3]/100+x0, vertices[i*3+2]/100+z0
    def axis(face):
        return geo.LineString([plan_point(i) for i in face[:2]])

    if not facades or not walls or not roofs:
        raise ValueError(f'No facades or surface geometry for {label} {identifiers}')
    segments = [axis(f) for f in facades]
    mapped = []
    x1,z1,x2,z2 = shell.bounds
    for node,(kind,p) in entrances.items():
        if kind in ('emergency','service','garage','exit','staircase'):
            continue
        u,v = p
        if not x1-1 < u < x2+1 or not z1-1 < v < z2+1:
            continue
        if shell.boundary.distance(geo.Point(p)) > .22:
            continue
        pos = geo.Point(p)
        best = min(range(len(segments)), key=lambda i:segments[i].distance(pos))
        seg = segments[best]
        if seg.distance(pos) < 3.5 and seg.length > 1.36:
            d = round(seg.project(pos)*100)
            if all(abs(d-old)>100 for old in facades[best][3]):
                facades[best][3].append(d)
                mapped.append(node)
    # Choose the long, visible facade oriented toward the train's *actual*
    # approach, which can differ from the stop marker at a tram interchange.
    def score(i):
        seg = segments[i]
        m = seg.centroid
        track = rails.geometries[rails.nearest(m)]
        p = track.interpolate(track.project(m))
        a,b = seg.coords
        nx,nz = a[1]-b[1],b[0]-a[0]
        d = max(.01,p.distance(m))
        along = (nx*(p.x-m.x)+nz*(p.y-m.y))/(seg.length*d)
        return seg.length * (max(0,along)**2+.02) / (d+9)
    front = max(range(len(facades)),key=score)
    # Physical width available before a door awning could approach the route.
    clearance = footprint.distance(rails.geometries[rails.nearest(footprint)])
    record = dict(station=sid,name=label,osm=identifiers,lod2=sorted(models),
                  entranceNodes=sorted(mapped),front=front,
                  clearance=round(clearance*100),vertices=vertices,walls=walls,
                  roofs=roofs,eaves=eaves,facades=facades,upper=upper)
    for tag,field in [('building:levels','levels'),('building:colour','color'),('roof:colour','roof')]:
        if tag in tags:
            record[field] = tags[tag]
    if set(identifiers).intersection(HISTORIC):
        record['former'] = True
    if RESTAURANT in identifiers:
        record['name'] = 'Bahnhofsgaststätte'
    return record


def durlach_model(source):
    """Durlach is compiled into city-data, not the regional outline file."""
    sid,osm_id,obj = 'k801','w33354672','DEBW_511G0000NnI'
    station = orjson.loads((SRC / 'network-data.json').read_bytes())['stops'][sid]
    stop = orjson.loads((SRC / 'regional-platforms-data.json').read_bytes())['stops'][sid]['origin']
    buildings, entrances = read_osm(source, {sid:station}, ('karlsruhe',))
    tags,ring = buildings[osm_id]
    shell = geo.Polygon(ring)
    if tags['building'] != 'train_station' or shell.distance(geo.Point(stop)) > 95:
        raise ValueError('Check Karlsruhe-Durlach station mapping')
    path = download(source, tile_for(*stop, False))
    record = read_surveys(path,[stop])[obj]
    shape = ground_shape(record[1])
    overlap = shape.intersection(shell).area
    if record[0] not in ('3090','3091') or overlap < .65*max(shape.area,shell.area):
        raise ValueError('Check Durlach LoD2 identity and city filter')
    return model(('24,1',[],shell,sid,station[0],stop,[osm_id],tags,
                  {obj:(record,shape)},entrances,track_index()))


def duplicated_structures(records):
    """Only hide a small block if its matching lift or bridge is modelled."""
    platforms = orjson.loads((SRC / 'regional-platforms-data.json').read_bytes())['stops']
    bridges = orjson.loads((SRC / 'rail-furniture.json').read_bytes())['bridges']
    anchors = []
    for sid,stop in platforms.items():
        x,z = stop['origin']
        bridge = bridges.get(stop['platforms'][0]['osm'], {})
        lifts = [v for p in stop['platforms'] for v in p.get('lifts',[])]
        for dx,dz,w,h,*_ in [*lifts,*bridge.get('extra',[])]:
            anchors.append((sid,geo.Point(x+dx,z+dz),w*h,'lift'))
        # OSM w1495002721 is the hexagonal blue pylon of the Sinsheim
        # footbridge. Its dedicated cable support replaces the service block.
        if sid=='08226:3550' and bridge:
            anchors.append((sid,geo.Point(x+3.875,z+12.16),.86,'pylon'))
    index = geo.STRtree([p for sid,p,area,kind in anchors])
    seen = set()
    for key,height,coords,shape in records:
        if shape.area>15:
            continue
        for i in index.query(shape,predicate='contains'):
            sid,p,area,kind = anchors[i]
            if shape.centroid.distance(p)>.6:
                continue
            if kind=='pylon':
                if height!=150 or abs(shape.area-area)>.12:
                    continue
            elif not (1.55<=shape.area<=max(2.1,area*1.95) and 20<=height<=100):
                continue
            if i in seen:
                raise ValueError(f'Multiple candidate shells for {sid} {kind}')
            seen.add(i)
            yield key,height,coords,sid,kind
            break


def build(source,records):
    tiles = defaultdict(list)
    suppress = defaultdict(list)
    for item in candidates(source,records):
        key,hidden = item[:2]
        record = model(item)
        tiles[key].append(record)
        for tile,height,coords in hidden:
            suppress[tile].append([height,[q for p in coords for q in p]])
    for tile,height,coords,sid,kind in duplicated_structures(records):
        suppress[tile].append([height,[q for p in coords for q in p],sid,kind])
    return {
        'source': [
            '© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
            'Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0, https://opengeodata.lgl-bw.de/',
            '©GeoBasis-DE / LVermGeoRP 2026, dl-de/by-2-0, www.lvermgeo.rlp.de, https://geoshop.rlp.de/opendata-geb3dlo.html',
            'https://www.govdata.de/dl-de/by-2-0 · LoD2-Gebäudemodelle trianguliert und auf die Gleisebene gesetzt.',
            'Fassadendetails und Dachüberstände angenähert. Maße in cm, ersetzte OSM-Umrisse in 5-cm-Schritten.'
        ],
        'tiles': dict(tiles), 'suppress': dict(suppress)
    }


def check(data,records,durlach):
    stops, _ = station_points()
    stops['k801'] = orjson.loads((SRC / 'network-data.json').read_bytes())['stops']['k801']
    wanted = {(tile,height,tuple(coords)) for tile,parts in data['suppress'].items() for height,coords,*_ in parts}
    matched = sum((tile,height,tuple(q for p in coords for q in p)) in wanted
                  for tile,height,coords,_ in records)
    assert len(wanted)==matched, (len(wanted),matched)
    other = {(tile,h,tuple(ring),*details) for tile,parts in data['suppress'].items()
             for h,ring,*details in parts if details}
    expected = {(tile,h,tuple(q for point in coords for q in point),sid,kind)
                for tile,h,coords,sid,kind in duplicated_structures(records)}
    assert other==expected, 'Rebuild after a platform, bridge or lift update'
    lifts = sum(row[4]=='lift' for row in other)
    pylons = len(other)-lifts
    seen,active = set(),set()
    buildings = [m for tile in data['tiles'].values() for m in tile]
    assert durlach['station']=='k801' and durlach['osm']==['w33354672']
    buildings.append(durlach)
    for m in buildings:
        assert m['station'] in stops
        active.add(m['station'])
        assert m['clearance']>=220
        assert m['lod2'] and not seen.intersection(m['lod2'])
        seen.update(m['lod2'])
        assert not set(m['osm']).intersection(SKIP)
        assert not len(m['vertices'])%3
        assert all(type(v) is int for v in m['vertices'])
        for key in ('walls','roofs'):
            assert m[key] and not len(m[key])%3
            assert min(m[key])>=0 and max(m[key])<len(m['vertices'])//3
        assert 0<=m['front']<len(m['facades'])
        assert sum(len(f[3]) for f in m['facades'])==len(m['entranceNodes'])
        for a,b,h,entries in m['facades']:
            assert 0<=a<len(m['vertices'])//3 and 0<=b<len(m['vertices'])//3
            assert a!=b and h>0 and all(d>=0 for d in entries)
        for key in ('upper','eaves'):
            buf = m[key]
            assert len(buf)%3==0
            for i in range(0,len(buf),3):
                assert 0<=buf[i]<len(m['vertices'])//3 and 0<=buf[i+1]<len(m['vertices'])//3
                assert buf[i]!=buf[i+1]
    print(len(active), 'sites,', len(buildings), 'models from',len(seen),'LoD2 records,',
          matched-len(other)+1,'station shells replaced,',sum(len(m['entranceNodes']) for m in buildings),
          'mapped entrances,',lifts,'duplicate lifts, bridge supports hidden',pylons)


def check_renderer():
    """Exercise the actual renderer, survey anchors and track clearances."""
    subprocess.run(['node', '--test', 'tests/depot-buildings.test.mjs'], cwd=SRC.parent.parent, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check',action='store_true')
    mode.add_argument('--durlach',action='store_true')
    args = parser.parse_args()
    records = list(shells())
    generated = orjson.loads(OUTPUT.read_bytes()) if args.check or args.durlach else build(args.source,records)
    city = orjson.loads(DURLACH.read_bytes()) if args.check else durlach_model(args.source)
    check(generated,records,city)
    if not args.check:
        if not args.durlach:
            OUTPUT.write_bytes(orjson.dumps(generated,option=orjson.OPT_SORT_KEYS)+b'\n')
        DURLACH.write_bytes(orjson.dumps(city,option=orjson.OPT_SORT_KEYS)+b'\n')
    check_renderer()
