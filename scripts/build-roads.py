#!/usr/bin/env python3
"""Build the street and landscape tiles for the Karlsruhe simulator.

Run after rails.py with a directory containing paths.json and Geofabrik
*.osm.pbf extracts. Optional --city is the Karlsruhe boundary in world x,z.
Requires osmium, pyproj, numpy, shapely >= 2.1, orjson and the project's
Node.js runtime. The simulator alignment supplies the final rail clearances.

Data © OpenStreetMap contributors (ODbL), downloaded from Geofabrik.
https://www.openstreetmap.org/copyright
"""
import argparse
import base64
import collections
import hashlib
import math
import re
import subprocess
import time
import zlib
from itertools import islice
from pathlib import Path

import numpy as np
import orjson
import osmium
import shapely as sh
from pyproj import Transformer
from shapely.ops import substring

ROOT = Path(__file__).resolve().parents[1]
TILE = 192
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
START = time.monotonic()


def log(*args):
    print(f'[{time.monotonic() - START:6.1f}s]', *args, flush=True)


def world(lon, lat):
    x, y = PROJECT(lon, lat)
    return x - 456000, 5428000 - y


def options():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path, help='Directory of Geofabrik PBF files')
    p.add_argument('--paths', type=Path, help='Projected KVV stop-to-stop polylines from rails.py')
    p.add_argument('--city', type=Path, help='Karlsruhe city limits as projected GeoJSON')
    p.add_argument('--cache', type=Path, help='Optional directory for intermediate extracts')
    p.add_argument('--out', type=Path, default=ROOT / 'src/data/roads-data.json')
    return p.parse_args()


STREETS = {
    'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link',
    'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified',
    'residential', 'living_street', 'service', 'road', 'busway', 'bus_guideway',
    'pedestrian', 'track', 'footway', 'path', 'cycleway', 'steps', 'bridleway',
}
ROAD_NODES = {'street_lamp', 'traffic_signals', 'crossing', 'mini_roundabout'}
LAND = {
    'landuse': {'forest', 'meadow', 'grass', 'allotments', 'farmland', 'orchard',
                'vineyard', 'plant_nursery', 'recreation_ground', 'cemetery',
                'village_green', 'flowerbed', 'brownfield', 'construction',
                'residential', 'industrial', 'commercial', 'retail', 'railway',
                'farmyard', 'garages', 'basin', 'reservoir'},
    'natural': {'wood', 'water', 'shrubbery', 'scrub', 'heath', 'sand', 'grassland',
                'wetland', 'bare_rock', 'scree', 'beach'},
    'leisure': {'park', 'garden', 'pitch', 'playground', 'sports_centre',
                'swimming_pool', 'dog_park', 'common', 'golf_course'},
    'amenity': {'parking', 'parking_space', 'marketplace', 'grave_yard'},
    'area:highway': STREETS | {'traffic_island', 'parking', 'parking_space'},
    'waterway': {'riverbank', 'dock'},
    'highway': {'pedestrian', 'footway', 'cycleway', 'service', 'path'},
    'place': {'square'},
}
POINTS = {'natural': {'tree'}, 'highway': ROAD_NODES, 'amenity': {'bench', 'waste_basket'}}
LINES = {
    'highway': STREETS, 'railway': {'tram', 'light_rail', 'rail'},
    'natural': {'tree_row'}, 'barrier': {'hedge', 'fence', 'wall', 'railing'},
    'waterway': {'river', 'stream', 'canal', 'ditch', 'drain'},
}


def pairs(table):
    return {(key, value) for key, values in table.items() for value in values}


def extract(src, mask, cache):
    """Keep polygon holes (including multipolygons) and deduplicate PBF overlaps.

    The first pass collects a wide envelope, shared by successive rebuilds.
    Classification and clipping happen later, in projected metres.
    """
    if cache and cache.is_file():
        records = orjson.loads(zlib.decompress(cache.read_bytes()))
        log(src.name, len(records), 'cached features')
        return records
    log('Reading', src.name)
    wanted = pairs(LAND) | pairs(POINTS) | pairs(LINES)
    kinds = osmium.osm.NODE | osmium.osm.WAY | osmium.osm.AREA
    source = (osmium.FileProcessor(str(src)).with_locations()
              .with_areas(osmium.filter.TagFilter(*pairs(LAND)))
              .with_filter(osmium.filter.EntityFilter(kinds))
              .with_filter(osmium.filter.TagFilter(*wanted)))
    factory = osmium.geom.WKBFactory()
    records, batch, skipped = [], [], 0
    # Native geometry tests avoid constructing Python objects for every
    # individual vertex in the five regional extracts.
    def flush():
        if not batch:
            return
        geometries = sh.from_wkb([bytes.fromhex(wkb) for _, _, wkb in batch])
        for i in np.flatnonzero(sh.intersects(mask, geometries)):
            records.append(batch[i])
        batch.clear()

    for obj in source:
        try:
            if obj.is_node():
                if not obj.location.valid():
                    continue
                key = 'n' + str(obj.id)
                wkb = factory.create_point(obj)
            elif obj.is_way():
                if len(obj.nodes) < 2:
                    continue
                if not any(obj.tags.get(k) in v for k, v in LINES.items()):
                    continue
                key = 'w' + str(obj.id)
                wkb = factory.create_linestring(obj)
            else:
                if obj.tags.get('highway') and obj.tags.get('area') != 'yes' and not obj.tags.get('area:highway'):
                    continue
                key = 'a' + str(obj.id)
                wkb = factory.create_multipolygon(obj)
        except (RuntimeError, osmium.InvalidLocationError):
            skipped += 1
            continue
        # Stop at the known length. pyosmium iterators otherwise raise a
        # relatively expensive native exception at the end of each tag list.
        batch.append((key, dict(islice(obj.tags, len(obj.tags))), wkb))
        if len(batch) >= 8192:
            flush()
    flush()
    log(src.name, len(records), 'features,', skipped, 'unusable geometries')
    if cache:
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_bytes(zlib.compress(orjson.dumps(records), 2))
    return records


def load_features(args, routes, city):
    # Convert the generous preliminary filter back to lon/lat. Only the small
    # set of features that intersects it will need full UTM projection.
    inverse = Transformer.from_crs(25832, 4326, always_xy=True).transform
    region = sh.union_all([city.buffer(420), *sh.buffer(routes, 420, quad_segs=3)])
    mask = sh.transform(region, lambda x, z: inverse(x + 456000, 5428000 - z), interleaved=False)
    sh.prepare(mask)
    digest = hashlib.sha256(mask.wkb + repr(sorted(pairs(LAND) | pairs(POINTS) | pairs(LINES))).encode()).hexdigest()[:12]
    features = {}
    files = sorted(args.source.glob('*.osm.pbf'), key=lambda p: (not p.name.startswith('karlsruhe'), p.name))
    if not files:
        raise SystemExit('No Geofabrik .osm.pbf files found')
    for src in files:
        cache = args.cache and args.cache / f'{src.stem}-{src.stat().st_size}-{digest}.z'
        for key, tags, wkb in extract(src, mask, cache):
            features.setdefault(key, (tags, wkb))
    geo = sh.transform(sh.from_wkb([bytes.fromhex(v[1]) for v in features.values()]), world, interleaved=False)
    tags = np.array([v[0] for v in features.values()], dtype=object)
    log(len(features), 'unique OSM features')
    return geo, tags


# Opcodes are shared with roads.js. Low numbers are polygon materials, 32+
# are centre lines, and 64+ are objects whose anchor belongs to one tile.
(GROUND, URBAN, WORKS, FIELD, MEADOW, ORCHARD, PARK, WOOD, SCRUB, GRASS,
 PITCH, SAND, WATER, PLAZA, PARKING, ISLAND, ASPHALT, RAIL_YARD,
 CYCLE_AREA, PATH_AREA, BAY) = range(21)
(ARTERIAL, LOCAL, ACCESS, PAVERS, FOOT, CYCLE, DIRT, STREAM, HEDGE, FENCE,
 WALL, ARROW) = range(32, 44)
TREE, PINE = 64, 65
CAR, LAMP, BENCH, BIN, ZEBRA, CROSSING, SIGNAL, STOP_LINE = range(69, 77)

LANDUSE = {
    WOOD: 'forest', GRASS: 'grass village_green flowerbed', MEADOW: 'meadow recreation_ground',
    ORCHARD: 'orchard vineyard plant_nursery allotments', FIELD: 'farmland',
    PARK: 'cemetery', WORKS: 'industrial retail commercial garages farmyard',
    URBAN: 'residential', SAND: 'construction brownfield', RAIL_YARD: 'railway',
    WATER: 'reservoir',
}
GROUND_BY_TAG = {k: key for key, names in LANDUSE.items() for k in names.split()}


def land(t):
    if t.get('location') == 'underground' or t.get('building') or t.get('indoor') == 'yes':
        return None
    n, a, l = t.get('natural'), t.get('amenity'), t.get('leisure')
    if n == 'water' or t.get('waterway') in ('riverbank', 'dock') or l == 'swimming_pool':
        return WATER
    if n == 'wood':
        return WOOD
    if n in ('scrub', 'shrubbery', 'heath'):
        return SCRUB
    if n in ('grassland', 'wetland'):
        return MEADOW
    if n in ('sand', 'bare_rock', 'scree', 'beach') or l == 'playground':
        return SAND
    if a in ('parking', 'parking_space'):
        if t.get('parking') in ('underground', 'multi-storey', 'rooftop') or t.get('covered') == 'yes':
            return None
        return BAY if a == 'parking_space' else PARKING
    area = t.get('area:highway') or t.get('highway')
    if area == 'cycleway':
        return CYCLE_AREA
    if area == 'traffic_island':
        return GRASS if t.get('surface') == 'grass' else ISLAND
    if area in ('footway', 'pedestrian', 'path', 'steps') or t.get('place') == 'square' or a == 'marketplace':
        return PLAZA
    if area:
        return ASPHALT
    if l == 'pitch':
        return PITCH if t.get('surface') not in ('asphalt', 'concrete') else ASPHALT
    if l in ('park', 'garden', 'common', 'golf_course', 'dog_park', 'sports_centre') or a == 'grave_yard':
        return PARK
    return GROUND_BY_TAG.get(t.get('landuse'))


def number(value, default):
    match = re.match(r'^\s*(\d+(?:[.,]\d+)?)', value or '')
    return float(match[1].replace(',', '.')) if match else default


def custom_path(g,t):
    """Paths and staircases already drawn by dedicated bridge models."""
    kind=t.get('highway')
    if kind not in ('cycleway','footway','steps'):
        return False
    if kind=='steps' and any(g.distance(sh.Point(x,z))<.32 for x,z in
                              [(-6776.57,-3736.37),(-7073.31,-3847.79),
                               (59711.12,-15291.48),(59726.35,-15289.95)]):
        return True
    if kind=='cycleway':
        return (t.get('bridge')=='yes' and
                g.distance(sh.LineString([(-2036.2,1005.2),(-1950.2,925.4),(-1827.2,837),(-1729.8,744.3)]))<10)
    if g.length>32:
        return False
    return any(g.distance(sh.Point(x,z))<.32 for x,z in
               [(-1879.43,866),(-1871.41,878.39),(-1868.34,867.81)])


def road(t):
    """Width is the whole carriageway. Sidewalks are added outside it."""
    k = t.get('highway', '')
    surface = t.get('surface')
    if k not in STREETS or t.get('area') == 'yes':
        return None
    one = t.get('oneway') in ('yes', '1', 'true', '-1') or t.get('junction') == 'roundabout'
    major = k.split('_')[0] in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')
    lanes = min(7, int(number(t.get('lanes'), 1 if one or k.endswith('_link') else 2)))
    flags = 0
    if major:
        kind, width = ARTERIAL, max(3.55, lanes * (3.55 if k in ('motorway', 'trunk') else 3.25))
    elif k in ('service', 'busway', 'bus_guideway'):
        kind, width = ACCESS, 3.35 if t.get('service') != 'driveway' else 2.6
    elif k in ('track', 'bridleway'):
        kind, width = DIRT, 2.85
    elif k == 'pedestrian':
        kind, width = PAVERS, 5.2
    elif k in ('path', 'footway', 'steps'):
        shared = t.get('bicycle') == 'designated'
        kind, width = FOOT, 2.6 if shared else 1.65
    elif k == 'cycleway':
        kind, width = CYCLE, 1.85 if one else 2.55
    else:
        kind, width = LOCAL, 3.9 if one else 5.6
    if surface in ('gravel', 'dirt', 'ground', 'fine_gravel', 'sand', 'earth', 'grass', 'unpaved', 'woodchips'):
        kind = DIRT
    elif kind == DIRT and surface in ('asphalt', 'paving_stones', 'concrete'):
        kind = ACCESS
    elif kind in (ACCESS, LOCAL) and surface in ('paving_stones', 'cobblestone', 'sett', 'unhewn_cobblestone'):
        kind = PAVERS
    if major or kind == LOCAL:
        flags = lanes if major or 'lanes' in t else 0
        sidewalk = t.get('sidewalk', t.get('sidewalk:both', 'both' if k in ('residential', 'living_street') else 'no'))
        for i, side in enumerate(('left', 'right')):
            if t.get('sidewalk:' + side, sidewalk) in ('both', 'yes', side):
                flags |= 8 << i
            if t.get('cycleway:' + side, t.get('cycleway:both', t.get('cycleway'))) in ('lane', 'opposite_lane'):
                flags |= 32 << i
                width += 1.48
        widths = [number(v, 0) for v in t.get('width:lanes', '').split('|')]
        if all(widths) and len(widths) >= lanes:
            width = sum(widths) + 1.48 * max(0, lanes + (flags & 96).bit_count() - len(widths))
    if t.get('embedded_rails') in ('tram', 'light_rail', 'rail') or t.get('footway') == 'sidewalk':
        flags |= 128
    return kind, round(max(.6, min(25.5, number(t.get('width'), width))) * 10), flags


# The two rail centre lines cross the mapped tunnel portals here. Project
# these averages onto the actual simulator route, including the southern bend.
MOUTHS = {
    ('eu', 'mu'): ((-809.48, -798.92), (-931.42, -806.35)),
    ('du', 'go'): ((1622.34, -545.51), (1804.43, -491.18)),
    ('ko', 'au'): ((338.21, 242.02), (353.58, 415.70)),
}


def openings(paths):
    parts = []
    for (a, b), ends in MOUTHS.items():
        key = a + '/' + b
        line = sh.LineString(paths[key] if key in paths else paths[b + '/' + a])
        start, end = sorted(line.project(sh.Point(p)) for p in ends)
        log('Cutting', key, round(end - start, 1), 'm')
        parts.append(substring(line, max(0, start - 1.5), end + 1.5).buffer(5.18, cap_style='flat'))
    return sh.union_all(parts)


def simulated_rails():
    """Include offsets and smoothing at stops, junctions and sharp bends.

    Sample both directions using the simulator's actual alignment code.
    Rendering itself only reads the results baked into the object positions.
    """
    script = """
        import {Track,lines,route} from './src/simulation/simulation.js'
        import {choices,makeService} from './src/network/network.js'
        const seen=new Set()
        function trace(service){
          let track=new Track(service)
          for(let k=1;k<service.stops.length;k++){
            const a=service.stops[k-1],b=service.stops[k]
            if(k>track.high)track=new Track(service,null,undefined,k-1)
            if(!a.surface&&!b.surface)continue
            const key=[service.ids[k-2],a.id,b.id,service.ids[k+1]].join('/')
            if(seen.has(key))continue
            seen.add(key)
            for(const side of [0,-2]){
              const points=[]
              for(let s=a.pos;s<=b.pos;s++){
                const [x,,z]=track.at(s,track.singleAt(s)?0:side*track.railOffset(s))
                if(track.level(s)>=4.65)points.push([Math.round(x*100),Math.round(z*100)])
              }
              if(points.length>1)console.log(JSON.stringify(points))
            }
          }
        }
        for(let i=0;i<lines.length;i++)for(const reverse of [false,true])trace(route(i,reverse))
        // Free driving allows turns not found on a scheduled through service.
        const junctions=new Set(lines.flatMap(line=>[...line.stops,...line.back]))
        for(const stop of junctions){
          const links=choices(null,stop)
          if(links.length<3)continue
          for(const {id:prev} of links)for(const {id:next,services} of choices(prev,stop)){
            trace(makeService([prev,stop,next],services[0]))
          }
        }
    """
    raw = subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=ROOT)
    segments = set()
    for data in raw.splitlines():
        line = sh.LineString(np.asarray(orjson.loads(data)) / 100)
        line = line.simplify(.035, preserve_topology=False)
        segments.add(line.wkb)
    return sh.from_wkb(sorted(segments))


def lines_or_polygons(shape, kind):
    if shape.is_empty:
        return
    if shape.geom_type == kind:
        yield shape
    elif hasattr(shape, 'geoms'):
        for part in shape.geoms:
            yield from lines_or_polygons(part, kind)


def pack_number(out, n):
    while n > 127:
        out.append((n & 127) | 128)
        n >>= 7
    out.append(n)


def pack_point(out, x, z):
    # Two unsigned twelve-bit local coordinates. 1/16 m leaves ample
    # precision at the road edges, with no floating-point drift at seams.
    out.extend((x & 255, (x >> 8) | ((z & 15) << 4), z >> 4))


def pack_path(out, coords, ix, iz):
    pack_number(out, len(coords))
    for x, z in coords:
        pack_point(out, round((x - ix * TILE) * 16), round((z - iz * TILE) * 16))


class Tiles:
    """Retain every 192 m square that touches the 140 m rail corridor."""

    def __init__(self, corridor, cut):
        self.cut = cut
        sh.prepare(cut)
        x0, z0, x1, z1 = np.floor(sh.bounds(corridor) / TILE).astype(int)
        x, z = np.mgrid[x0:x1 + 1, z0:z1 + 1].reshape(2, -1)
        boxes = sh.box(TILE * x, TILE * z, (x + 1) * TILE, (z + 1) * TILE)
        sh.prepare(corridor)
        select = sh.intersects(corridor, boxes)
        self.index = sh.STRtree(boxes[select])
        self.keys = list(zip(x[select].tolist(), z[select].tolist()))
        self.data = {k: bytearray([GROUND]) for k in self.keys}
        self.count = collections.Counter()
        self.cost = collections.Counter()
        for i in self.index.query(cut, predicate='intersects'):
            key = self.keys[i]
            self.data[key][0] = 255
            self.area(key, GROUND, self.index.geometries[i].difference(cut))
        log(len(self.data), 'tiles,', round(corridor.area / 1e6, 1), 'km² in corridor')

    def area(self, key, kind, shape):
        out = self.data[key]
        for poly in lines_or_polygons(shape, 'Polygon'):
            if poly.area < .25:
                continue
            start = len(out)
            out.append(kind)
            pack_number(out, len(poly.interiors))
            pack_path(out, poly.exterior.coords[:-1], *key)
            for hole in poly.interiors:
                pack_path(out, hole.coords[:-1], *key)
            self.count[kind] += 1
            self.cost[kind] += len(out) - start

    def line(self, key, props, shape):
        out = self.data[key]
        for part in lines_or_polygons(shape, 'LineString'):
            if part.length < .18:
                continue
            start = len(out)
            out.extend(props)
            pack_path(out, part.coords, *key)
            self.count[props[0]] += 1
            self.cost[props[0]] += len(out) - start

    def shapes(self, shapes, props, area=False):
        # Vectorized, spatially indexed clip. Interior features need no overlay.
        if not len(shapes):
            return
        shapes = np.asarray(shapes, dtype=object)
        src, tile = self.index.query(shapes, predicate='intersects')
        bounds = self.index.geometries[tile]
        clipped = shapes[src]
        crossing = ~sh.covers(bounds, clipped)
        clipped[crossing] = sh.intersection(bounds[crossing], clipped[crossing])
        for i, j, shape in zip(src, tile, clipped):
            key = self.keys[j]
            if area:
                self.area(key, props[i], shape)
            else:
                self.line(key, props[i], shape)

    def point(self, x, z, kind, *params):
        i, j = math.floor(x / TILE), math.floor(z / TILE)
        out = self.data.get((i, j))
        if out is not None:
            out.append(kind)
            pack_point(out, round((x - i * TILE) * 16), round((z - j * TILE) * 16))
            out.extend(params)
            self.count[kind] += 1
            self.cost[kind] += 4 + len(params)

    def save(self, path):
        data = {}
        for (x, z), tile in self.data.items():
            raw = zlib.compress(tile, level=9)
            data[f'{x},{z}'] = base64.b64encode(raw).decode('ascii')
        raw = orjson.dumps(data)
        path.write_bytes(raw)
        log('Records by type (count, uncompressed bytes)')
        for k in sorted(self.count):
            print(f'  {k:2}: {self.count[k]:8,}  {self.cost[k]:10,}')
        log(path.name, f'{len(raw):,} bytes, {len(data):,} tiles')


def nearest(index, shapes):
    pairs, distances = index.query_nearest(shapes, all_matches=False, return_distance=True)
    order = np.argsort(pairs[0])
    return pairs[1, order], distances[order]


def vector_angle(line, point):
    at = line.project(point)
    a = line.interpolate(max(0, at - 1.5))
    b = line.interpolate(at + 1.5)
    return math.atan2(b.y - a.y, b.x - a.x)


def bearing(radians):
    return round(radians * 256 / math.tau) % 256


class Landscape:
    def __init__(self, paths, routes, city, geo, tags):
        rail = geo[[t.get('railway') in LINES['railway'] for t in tags]]
        # Include every mapped Karlsruhe railway. Elsewhere only actual KVV
        # journeys should draw roads, including the stop pairs in adjacent states.
        local = sh.intersection(rail[sh.intersects(city, rail)], city)
        corridor = sh.union_all(sh.buffer(np.concatenate((routes, local)), 142, quad_segs=5))
        self.tiles = Tiles(corridor, openings(paths))
        self.rails = sh.STRtree(np.concatenate((routes, rail, simulated_rails())))
        self.cut = self.tiles.cut
        # Retain entire intersecting features, including their far ends up to
        # the outer tile boundary. Small features outside the strip fall away.
        enabled = sh.intersects(corridor, geo)
        # A divided road can have just one carriageway inside the strip.
        # Complete major roads to the outer tile edges on both sides.
        outside = np.flatnonzero(~enabled & (sh.get_type_id(geo) == 1))
        main, styles = [], []
        for i in outside:
            t = tags[i]
            if t.get('highway', '').split('_')[0] not in ('motorway', 'trunk', 'primary', 'secondary'):
                continue
            if t.get('tunnel') == 'yes' or t.get('location') == 'underground':
                continue
            if (props := road(t)):
                main.append(geo[i])
                styles.append(props)
        self.tiles.shapes(sh.simplify(main, .22, preserve_topology=False), styles)
        geo, tags = geo[enabled], tags[enabled]
        shape = sh.get_type_id(geo)
        self.landcovers(geo[shape == 6], tags[shape == 6])
        self.lines(geo[shape == 1], tags[shape == 1])
        self.nodes = geo[shape == 0]
        self.node_tags = tags[shape == 0]

    def landcovers(self, geo, tags):
        kinds = np.array([land(t) or -1 for t in tags])
        keep = (kinds >= 0) & (sh.area(geo) > .9)
        geo, kinds, tags = geo[keep], kinds[keep].astype(int), tags[keep]
        broken = ~sh.is_valid(geo)
        geo[broken] = sh.make_valid(geo[broken])
        # Preserve waterways, small grass islands and individual parking bays.
        detail = np.isin(kinds, (WATER, GRASS, PARKING, ISLAND, PLAZA, BAY))
        geo = sh.simplify(geo, np.where(detail, .24, .58))
        near = sh.intersects(self.cut, geo)
        geo[near] = sh.difference(geo[near], self.cut)
        self.water = sh.STRtree(geo[kinds == WATER])
        self.woods = geo[np.isin(kinds, (WOOD, SCRUB))]
        self.is_scrub = kinds[np.isin(kinds, (WOOD, SCRUB))] == SCRUB
        self.parking = [(g, t) for g, k, t in zip(geo, kinds, tags) if k in (PARKING, BAY)]
        self.tiles.shapes(geo, kinds, area=True)
        log(len(geo), 'land polygons,', len(self.parking), 'parking areas and spaces')

    def lines(self, geo, tags):
        labels, features, roads, road_props, road_tags = [], [], [], [], []
        self.rows = []
        streams = {'stream': 2.15, 'river': 9, 'ditch': .94, 'drain': 1.2, 'canal': 7}
        barriers = {'hedge': (HEDGE, 1.53), 'wall': (WALL, 1.32),
                    'fence': (FENCE, 1.29), 'railing': (FENCE, .93)}
        for g, t in zip(geo, tags):
            if t.get('tunnel') in ('yes', 'culvert') or t.get('location') == 'underground' or t.get('indoor') == 'yes':
                continue
            if custom_path(g,t):
                continue
            if (props := road(t)):
                roads.append(g)
                road_props.append(props)
                road_tags.append(t)
            elif (w := t.get('waterway')) in streams:
                width = round(10 * min(25.5, max(.6, number(t.get('width'), streams[w]))))
                features.append(g)
                labels.append((STREAM, width, 0))
            elif t.get('natural') == 'tree_row':
                self.rows.append(g)
            elif t.get('barrier') in barriers:
                kind, h = barriers[t['barrier']]
                features.append(g)
                labels.append((kind, round(min(3.2, max(.48, number(t.get('height'), h))) * 10), 0))

        self.roads = sh.simplify(np.array(roads), .22, preserve_topology=False)
        self.widths = np.array([p[1] for p in road_props]) / 10
        self.road_index = sh.STRtree(self.roads)
        veh = np.array([p[0] in (ARTERIAL, LOCAL, ACCESS) for p in road_props])
        self.driving = sh.STRtree(self.roads[veh])
        self.driving_width = self.widths[veh]
        self.road_parking = [(g, p, t) for g, p, t in zip(self.roads, road_props, road_tags)
                             if p[0] in (ARTERIAL, LOCAL) and g.length > 12]
        # A painted centreline alone cannot clip a road's shoulders. At the
        # three cuttings expand just the affected roads into flat polygons,
        # then cut all ground layers to precisely the same footprint.
        labels.extend(road_props)
        features.extend(self.roads)
        features = np.array(features)
        kinds = np.array([p[0] for p in labels])
        physical = kinds >= HEDGE
        features[physical] = sh.simplify(features[physical], .33, preserve_topology=False)
        for i in np.flatnonzero(physical):
            nearby = self.rails.query(features[i], predicate='dwithin', distance=7.1)
            if len(nearby):
                guard = sh.union_all(sh.buffer(self.rails.geometries[nearby], 7.1, quad_segs=5))
                features[i] = features[i].difference(guard)
        strips, fills = [], []
        near = sh.dwithin(self.cut, features, 25) & ~physical
        for i in np.flatnonzero(near):
            kind, width, flags = labels[i]
            radius = width * .05
            if features[i].distance(self.cut) > radius * 1.6 + 7:
                continue
            if flags & 24:
                strips.append(features[i].buffer(radius + 1.8, quad_segs=3).difference(self.cut))
                fills.append(PLAZA)
            strips.append(features[i].buffer(radius, quad_segs=3).difference(self.cut))
            fills.append({STREAM: WATER, CYCLE: CYCLE_AREA, PAVERS: PLAZA, FOOT: PATH_AREA,
                          DIRT: SAND}.get(kind, ASPHALT))
            features[i] = features[i].difference(self.cut.buffer(radius * 1.6 + 7))
        self.tiles.shapes(strips, fills, area=True)
        # Preserve the physical layer on shared maps. The same x,z can
        # contain both the Rhine bridge and a path on the bank below it.
        first = len(labels)-len(road_tags)
        for i,t in enumerate(road_tags,first):
            if t.get('bridge','no')!='no':
                kind,w,f = labels[i]
                labels[i] = (kind+16,w,f)
        self.tiles.shapes(features, labels)
        self.turn_arrows(road_props, road_tags)
        log(len(roads), 'streets and paths,', len(features) - len(roads), 'waterways and barriers')

    def turn_arrows(self, properties, tags):
        """Only mark turns explicitly recorded on the OSM approach lanes."""
        for line, (kind, width, flags), t in zip(self.roads, properties, tags):
            if kind not in (ARTERIAL, LOCAL) or t.get('oneway') not in ('1', 'true', 'yes'):
                continue
            turns = t.get('turn:lanes', '')
            n = flags & 7
            if line.length < 15 or not turns or not n or line.distance(self.cut) < 18:
                continue
            lanes = turns.split('|')
            # Cycle lanes may be present in turn:lanes but omitted in lanes.
            if len(lanes) > n:
                access = t.get('access:lanes', '').split('|')
                if len(access) == len(lanes):
                    lanes = [turn for turn, a in zip(lanes, access) if a != 'no']
            if len(lanes) != n:
                continue
            center = line.interpolate(line.length - min(12, line.length * .45))
            a = vector_angle(line, center)
            c, s = math.cos(a), math.sin(a)
            left = -width / 20 + (1.45 if flags & 32 else 0)
            right = width / 20 - (1.45 if flags & 64 else 0)
            for i, directions in enumerate(lanes):
                mark = sum(bit for value, bit in (('left', 1), ('through', 2), ('right', 4))
                           if value in directions.split(';'))
                if not mark:
                    continue
                v = left + (i + .5) * (right - left) / n
                x, z = center.x - s * v, center.y + c * v
                # The short vector determines the direction of the arrow.
                key = math.floor(x / TILE), math.floor(z / TILE)
                if key not in self.tiles.data or not (1 < x % TILE < TILE - 1 and 1 < z % TILE < TILE - 1):
                    continue
                axis = sh.LineString([(x - c, z - s), (x + c, z + s)])
                self.tiles.line(key, (ARROW, 0, mark), axis)


    def furniture(self):
        obstacles = []
        tree_positions = []
        roads, road_dist = nearest(self.driving, self.nodes)
        _, rail_dist = nearest(self.rails, self.nodes)
        rng = np.random.default_rng(8149)
        # Draw sizes before filtering. A changed alignment in one town should
        # not reshuffle the tree heights or parked cars in another town.
        estimates = rng.random((len(self.nodes), 2))
        for p, t, j, dr, distance, (rh, rw) in zip(self.nodes, self.node_tags, roads, road_dist, rail_dist, estimates):
            if distance < 6.75:
                continue
            x, z = p.x, p.y
            if t.get('natural') == 'tree':
                if distance < 7.7:
                    continue
                pine = t.get('leaf_type') == 'needleleaved'
                h = min(23, max(3.2, number(t.get('height'), 6.7 + 6.8 * rh)))
                crown = number(t.get('diameter_crown'), h * (.47 + .30 * rw))
                width = min(max(1.2, crown), 12.6, 1.9 * (distance - 6.3))
                self.tiles.point(x, z, PINE if pine else TREE, round(h * 10),
                                 round(width * 10) | (128 if distance > 38 else 0))
                tree_positions.append(p)
                obstacles.append(p)
                continue
            line = self.driving.geometries[j]
            nearest_point = line.interpolate(line.project(p))
            a = math.atan2(nearest_point.y - z, nearest_point.x - x)
            if t.get('highway') == 'street_lamp':
                if distance > 112:
                    continue
                reach = min(2, distance - 6.62, dr * .36)
                self.tiles.point(x, z, LAMP, bearing(a), round(reach * 10))
            elif t.get('amenity') in ('bench', 'waste_basket'):
                if distance < 7.45 or distance > 65:
                    continue
                # The hand-modelled stair parapets at Europaplatz,
                # Durlacher Tor and Kongresszentrum cover these bin anchors.
                if t['amenity'] == 'waste_basket' and any(
                    abs(x - u) < .15 and abs(z - v) < .15 for u, v in
                    [(-271.125, -727.1875), (1364.125, -659.625), (333.3125, 137.375)]
                ):
                    continue
                if t.get('direction', '').isdigit():
                    a = math.radians(int(t['direction']) - 90)
                self.tiles.point(x, z, BENCH if t['amenity'] == 'bench' else BIN, bearing(a))
            elif dr < 1.2 and t.get('highway') in ('crossing', 'traffic_signals'):
                width = self.driving_width[j]
                a = vector_angle(line, p)
                traffic = t.get('highway') == 'traffic_signals' or t.get('crossing') == 'traffic_signals'
                zebra = t.get('crossing') == 'zebra' or 'zebra' in t.get('crossing:markings', '')
                crossing = t.get('highway') == 'crossing' and t.get('crossing') not in ('unmarked', 'no', 'informal')
                if (crossing or traffic) and distance > width / 2 + 8.5:
                    mark = ZEBRA if zebra else CROSSING if crossing else STOP_LINE
                    self.tiles.point(x, z, mark, bearing(a), round(width * 10))
                if traffic and distance < 97:
                    for side in (-1, 1) if crossing else (1,):
                        step = side * (width * .5 + .52)
                        tx, tz = x - step * math.sin(a), z + step * math.cos(a)
                        post = sh.Point(tx, tz)
                        if self.rails.query(post, predicate='dwithin', distance=6.9).size:
                            continue
                        self.tiles.point(tx, tz, SIGNAL, bearing(a + (math.pi if side < 0 else 0)))
                        obstacles.append(post)
                continue
            else:
                continue
            obstacles.append(p)

        # A tree row is a surveyed linear feature. Interpolate positions only
        # where there isn't already an individually mapped tree.
        samples = []
        for line in self.rows:
            n = max(1, round(line.length / 8))
            samples.extend(sh.line_interpolate_point(line, (np.arange(n) + .5) / n, normalized=True))
        if samples:
            samples = np.array(samples)
            _, distance = nearest(self.rails, samples)
            keep = (distance >= 9.5) & (distance < 135)
            if tree_positions:
                keep &= nearest(sh.STRtree(tree_positions), samples)[1] > 4
            keep &= nearest(self.road_index, samples)[1] > 1.75
            for p, d in zip(samples[keep], distance[keep]):
                self.tiles.point(p.x, p.y, TREE, int(rng.integers(70, 114)), 55 | (128 if d > 38 else 0))
                tree_positions.append(p)
                obstacles.append(p)
        self.trees = sh.STRtree(tree_positions)
        self.obstacles = sh.STRtree(obstacles)
        log(len(tree_positions), 'mapped and tree-row positions')

    def woods_and_shrubs(self):
        # A 24 x 24 array with two bits per cell is cheaper than thousands of
        # explicit points. roads.js repeats this exact sub-cell jitter. Testing
        # the jittered coordinates here preserves the six metre rail clearance.
        cells = 24
        u, v = np.mgrid[0:cells, 0:cells].reshape(2, -1)
        polygons = collections.defaultdict(list)
        wood_index, tile_index = self.tiles.index.query(self.woods, predicate='intersects')
        for i, j in zip(wood_index, tile_index):
            polygons[j].append(i)
        sh.prepare(self.woods)
        candidates = []
        for j, members in polygons.items():
            ix, iz = self.tiles.keys[j]
            gx, gz = ix * cells + u, iz * cells + v
            h = ((gx * 73856093) ^ (gz * 19349663)).astype(np.uint32)
            h = (h ^ (h >> 13)) * np.uint32(0x7feb352d)
            x = gx * 8 + 4 + ((h & 255) - 127.5) * .019
            z = gz * 8 + 4 + (((h >> 8) & 255) - 127.5) * .019
            kinds = np.zeros(len(x), dtype=np.uint8)
            for i in members:
                kinds[sh.contains_xy(self.woods[i], x, z)] = 3 if self.is_scrub[i] else 1
            keep = np.flatnonzero(kinds)
            if len(keep):
                candidates.append(np.column_stack((x[keep], z[keep], kinds[keep], keep, np.full(len(keep), j))))
        if not candidates:
            return
        x, z, kind, cell, tile = np.concatenate(candidates).T
        points = sh.points(x, z)
        _, d = nearest(self.rails, points)
        kind[(kind == 1) & (d > 43)] = 2
        keep = (d > np.where(kind == 3, 8.65, 11.6)) & (d < 225)
        keep &= (d < 72) | (np.random.default_rng(7921).random(len(d)) < np.where(d < 142, .61, .26))
        selected = np.flatnonzero(keep)
        points = points[selected]
        i, dist = nearest(self.road_index, points)
        usable = dist > self.widths[i] / 2 + .75
        usable[self.water.query(points, predicate='intersects')[0]] = False
        usable[self.trees.query(points, predicate='dwithin', distance=3.6)[0]] = False
        indices = selected[usable]
        forest = np.zeros((len(self.tiles.keys), cells * cells), dtype=np.uint8)
        forest[tile[indices].astype(int), cell[indices].astype(int)] = kind[indices].astype(np.uint8)
        masks = forest[:, 0::4] | (forest[:, 1::4] << 2) | (forest[:, 2::4] << 4) | (forest[:, 3::4] << 6)
        for j in np.flatnonzero(np.any(masks, axis=1)):
            out = self.tiles.data[self.tiles.keys[j]]
            out.append(80)
            out.extend(masks[j].tobytes())
        log(len(indices), 'trees and bushes inferred inside mapped woodland and scrub')

    def parking_lots(self):
        # A mapped bay takes precedence over an inferred bay. On larger lots
        # alternate two back-to-back rows of cars with a clear driving aisle.
        rng = np.random.default_rng(3079)
        for shape, t in sorted(self.parking, key=lambda a: a[1].get('amenity') != 'parking_space'):
            single = t.get('amenity') == 'parking_space'
            if t.get('parking_space') in ('motorcycle', 'disabled', 'charging'):
                continue
            for poly in lines_or_polygons(shape, 'Polygon'):
                if poly.area < 6:
                    continue
                rect = np.array(poly.minimum_rotated_rectangle.exterior.coords)
                e, f = rect[1] - rect[0], rect[2] - rect[1]
                if np.linalg.norm(e) < np.linalg.norm(f):
                    e, f = f, e
                length, width = np.linalg.norm(e), np.linalg.norm(f)
                if width < 1.55 or length < 3.7:
                    continue
                center = rect[:4].mean(axis=0)
                angle = math.atan2(e[1], e[0])
                if single:
                    if rng.random() < .72:
                        yield *center, angle + math.pi * rng.integers(2)
                    continue
                along = width < 4.5 or t.get('orientation') == 'parallel'
                step = 5.85 if along else 2.71
                count = max(1, int(length / step))
                if along or width < 9:
                    rows = [0]
                else:
                    rows = np.arange(2.6, width - 2, 15.6) - width * .5
                    rows = np.concatenate((rows, rows[rows + 5.1 < width * .5 - 2] + 5.1))
                u, v = np.meshgrid(np.linspace(-.5, .5, count, endpoint=False) * length + length / (2 * count), rows)
                u, v = u.ravel(), v.ravel()
                centers = center + np.outer(u, e / length) + np.outer(v, f / width)
                orientation = angle if along else angle + math.pi / 2
                offset = 1.85 * np.array([math.cos(orientation), math.sin(orientation)])
                inside = sh.contains_xy(poly, *(centers + offset).T) & sh.contains_xy(poly, *(centers - offset).T)
                for x, z in centers[inside & (rng.random(len(u)) < (.57 if len(rows) == 1 else .27))]:
                    yield x, z, orientation + math.pi * rng.integers(2)

    def kerbside(self):
        rng = np.random.default_rng(5819)
        for line, (kind, width, flags), t in self.road_parking:
            if width < 36 or t.get('access') == 'no' or t.get('bridge') == 'yes':
                continue
            for side, sign in (('left', -1), ('right', 1)):
                parking = t.get('parking:' + side, t.get('parking:both', t.get('parking:lane:' + side,
                                t.get('parking:lane:both', t.get('parking')))))
                if parking not in ('lane', 'yes', 'parallel', 'on_street', 'half_on_kerb', 'marked', 'on_lane'):
                    continue
                if flags & (32 if sign < 0 else 64):
                    continue
                for d in np.arange(6.2 + rng.uniform(0, 3.4), line.length - 5, 6):
                    if rng.random() > .61:
                        continue
                    p = line.interpolate(d)
                    a = vector_angle(line, p)
                    step = sign * (width / 20 - 1.04)
                    yield p.x - step * math.sin(a), p.y + step * math.cos(a), a + (math.pi if sign < 0 else 0)

    def cars(self):
        lots = list(self.parking_lots())
        candidates = np.array([*lots, *self.kerbside()])
        if not len(candidates):
            return
        points = sh.points(candidates[:, :2])
        _, distance = nearest(self.rails, points)
        usable = (distance > 8.8) & (distance < 106)
        usable[self.obstacles.query(points, predicate='dwithin', distance=2.3)[0]] = False
        usable[self.water.query(points, predicate='intersects')[0]] = False
        # Large parking polygons often contain service roads. Do not scatter
        # vehicles into the access aisles, even when a bay centre would fit.
        if lots:
            x, z, a = candidates[:len(lots)].T
            c, s = np.cos(a), np.sin(a)
            footprint = sh.polygons(np.stack([
                np.column_stack((x + c * u - s * v, z + s * u + c * v))
                for u, v in ((-2.22, -.87), (2.22, -.87), (2.22, .87), (-2.22, .87))
            ], axis=1))
            i, j = self.driving.query(footprint, predicate='dwithin', distance=12.8)
            overlap = sh.distance(footprint[i], self.driving.geometries[j]) < self.driving_width[j] / 2 - .28
            usable[i[overlap]] = False
        # Reject overlapping rectangles, including cars suggested by both a
        # street-side parking polygon and the way's parking tags.
        occupied = collections.defaultdict(list)
        counts = collections.Counter()
        for i in np.flatnonzero(usable):
            x, z, a = candidates[i]
            # Keep the paved forecourt and its ramps free of parked cars.
            angle = math.atan2(.355, .935)
            dx, dz = x - 134.78, z - 1009.765
            u = dx * math.cos(angle) - dz * math.sin(angle)
            v = dx * math.sin(angle) + dz * math.cos(angle)
            if -132.4 <= u <= 118.4 and -64.4 <= v <= 4.3:
                continue
            key = math.floor(x / TILE), math.floor(z / TILE)
            if counts[key] >= 26:
                continue
            gx, gz = math.floor(x / 6), math.floor(z / 6)
            c, s = math.cos(a), math.sin(a)
            def overlaps(other):
                ox, oz, u, v = other
                dx, dz = x - ox, z - oz
                dot, cross = abs(u * c + v * s), abs(u * s - v * c)
                hx, hz = 2.44 * (1 + dot) + cross, 1 + dot + 2.44 * cross
                return (abs(dx * c + dz * s) < hx and abs(dx * s - dz * c) < hz
                        and abs(dx * u + dz * v) < hx and abs(dx * v - dz * u) < hz)
            if any(overlaps(car) for r in range(gx - 1, gx + 2) for q in range(gz - 1, gz + 2)
                   for car in occupied.get((r, q), ())):
                continue
            occupied[gx, gz].append((x, z, c, s))
            counts[key] += 1
            self.tiles.point(x, z, CAR, bearing(a), int(distance[i] < 44))
        log(sum(counts.values()), 'parked vehicles in mapped parking')


def main():
    args = options()
    paths = orjson.loads((args.paths or args.source / 'paths.json').read_bytes())
    routes = np.array([sh.LineString(v) for v in paths.values()])
    city = sh.from_geojson(args.city.read_text()) if args.city else sh.box(-8900, -9800, 10500, 7050)
    geo, tags = load_features(args, routes, city)
    scene = Landscape(paths, routes, city, geo, tags)
    scene.furniture()
    scene.woods_and_shrubs()
    scene.cars()
    scene.tiles.save(args.out)


if __name__ == '__main__':
    main()
