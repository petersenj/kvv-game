"""Pack OSM buildings along the KVV track paths, outside Karlsruhe city.

Run after scripts/rails.py from the project root. It connects KVV stops
using railway=tram, light_rail and rail ways from the same five extracts.
    python -m pip install osmium pyproj 'shapely>=2.1' numpy orjson
    python scripts/build-region.py raw-data
    python scripts/build-region.py --check
    python scripts/build-region.py --check --city /path/to/karlsruhe.geojson

Use matching Geofabrik extracts from https://download.geofabrik.de/europe/germany/
(baden-wuerttemberg/{karlsruhe,stuttgart,freiburg,tuebingen}-regbez and
rheinland-pfalz). Name them <district>.osm.pbf as listed in DISTRICTS.
For the bundled data, include cityjson.zip from build-city.py in that
directory. It excludes buildings already surveyed beyond the city limits.
Karlsruhe LoD2, Stadt Karlsruhe, Liegenschaftsamt, CC BY 4.0:
https://transparenz.karlsruhe.de/dataset/3d-gebaudemodell-der-stadt-karlsruhe
The bundled snapshot is from 2026-12-11. OSM data © OpenStreetMap contributors,
ODbL 1.0, https://www.openstreetmap.org/copyright.
"""
import argparse
import base64
from collections import Counter, defaultdict
from hashlib import sha256
from itertools import pairwise
import math
from pathlib import Path
import re
import struct
import subprocess
from zipfile import ZipFile
import zlib

import numpy as np
import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src/data'
OUTPUT = SRC / 'region-data.json'
DISTRICTS = ('karlsruhe', 'stuttgart', 'freiburg', 'tuebingen', 'rheinland-pfalz')
CITY_RELATION = 62518
TILE = 192
RADIUS = 175
CLEARANCE = 2.2  # Regional rail and buildings share one ground plane.
SCALE = 20  # 5 cm per integer coordinate
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True)

# Open-sided platform roofs and bridges must not turn into solid buildings.
SKIP = {'no', 'roof', 'canopy', 'carport', 'bridge', 'construction', 'demolished',
        'proposed', 'ruins', 'underground', 'tunnel', 'shelter'}
TYPICAL_HEIGHT = {
    'garage': 2.8, 'garages': 3, 'shed': 2.6, 'hut': 3, 'greenhouse': 3.5,
    'barn': 7, 'farm_auxiliary': 5, 'stable': 5, 'outbuilding': 3.5,
    'house': 7.5, 'detached': 7.5, 'semidetached_house': 7.5, 'terrace': 8,
    'residential': 9, 'apartments': 12, 'dormitory': 12, 'hotel': 12,
    'industrial': 8, 'warehouse': 8, 'retail': 6, 'commercial': 10, 'office': 12,
    'train_station': 10, 'school': 10, 'hospital': 15, 'church': 18, 'chapel': 8,
    'tower': 20, 'silo': 18, 'transformer_tower': 6, 'service': 3.5,
}


def height(kind, measured, levels, area):
    """Return decimetres and which field provided the estimate."""
    if measured:
        match = re.fullmatch(r"([0-9]+(?:[.,][0-9]+)?)\s*(m|metres?|meters?|ft|')?",
                             measured.strip().lower())
        if match:
            metres = float(match[1].replace(',', '.'))
            if match[2] in ('ft', "'"):
                metres *= 0.3048
            if 0.5 <= metres <= 400:
                return round(10 * metres), 'height'
    if levels:
        try:
            floors = float(levels.replace(',', '.'))
            if 0.5 <= floors <= 100:
                return round(floors * 32), 'levels'
        except ValueError:
            pass
    # Many buildings are tagged only building=yes. Small outbuildings and
    # larger houses need different defaults even within that one category.
    fallback = 3 if area < 40 else 5 if area < 70 else 7.5 if area < 160 else 9
    return round(10 * TYPICAL_HEIGHT.get(kind, fallback)), 'type/area'


def tracks(path):
    network = orjson.loads((SRC / 'network-data.json').read_bytes())
    pairs = {tuple(sorted(pair)) for ids in [*network['lines'].values(),*network.get('returns',{}).values()] for pair in pairwise(ids)}
    raw = path.read_bytes()
    paths = orjson.loads(raw)
    lines = []
    for a, b in sorted(pairs):
        coords = paths.get(a + '/' + b) or paths.get(b + '/' + a)
        if not coords or len(coords) < 2:
            raise ValueError(f'Missing track path for {a}/{b}')
        line = geo.LineString(coords)
        if not line.is_valid or not line.length:
            raise ValueError(f'Invalid track path for {a}/{b}')
        lines.append(line)
    print(f"{len(lines)} track paths for {len(network['lines'])} KVV patterns", flush=True)
    return geo.STRtree(lines), sha256(raw).hexdigest()


def project(geometries):
    def world(lon, lat):
        east, north = PROJECT.transform(lon, lat)
        return east - 456000, 5428000 - north
    return geo.transform(geometries, world, interleaved=False)


def nearby(wkb, attributes, index):
    # Split OSM multipolygons before the distance check. A distant second
    # building on the same relation must qualify in its own right.
    polygons, owners = geo.get_parts(geo.from_wkb(wkb), return_index=True)
    polygons = project(polygons)
    hits, _ = index.query(polygons, predicate='dwithin', distance=RADIUS)
    for i in np.unique(hits):
        yield polygons[i], attributes[owners[i]]


def extract(path, index):
    """Read closed ways and assembled multipolygons in bounded batches."""
    keys = ('building', 'de:amtlicher_gemeindeschluessel')
    areas = (osm.FileProcessor(path).with_areas(osm.filter.KeyFilter(*keys))
             .with_filter(osm.filter.EntityFilter(osm.osm.AREA))
             .with_filter(osm.filter.KeyFilter(*keys)))
    factory = osm.geom.WKBFactory()
    wkb, attributes, selected = [], [], []
    city = None
    for area in areas:
        if not area.from_way() and area.orig_id() == CITY_RELATION:
            raw = geo.from_wkb(factory.create_multipolygon(area))
            city = geo.transform(project(raw), lambda xy: xy.round(2))
        kind = area.tags.get('building')
        if not kind or kind in SKIP or area.tags.get('location') == 'underground':
            continue
        wkb.append(bytes.fromhex(factory.create_multipolygon(area)))
        attributes.append((kind, area.tags.get('height'), area.tags.get('building:levels')))
        if len(wkb) == 16384:
            selected.extend(nearby(wkb, attributes, index))
            wkb.clear()
            attributes.clear()
    if wkb:
        selected.extend(nearby(wkb, attributes, index))
    return selected, city


def footprints(selected, city, index):
    # The renderer consumes one exterior ring per footprint. Round to the
    # encoded precision before checking topology and excluding the city.
    if not selected:
        return
    polygons, attributes = zip(*selected)
    shells = geo.polygons(geo.get_exterior_ring(polygons))
    valid = geo.is_valid(shells)
    # Reset GEOS precision afterwards so it won't round the centroid across
    # a tile boundary, or snap a distance when checking track clearance.
    clean = geo.set_precision(geo.set_precision(shells[valid], 1 / SCALE), 0)
    clean, owners = geo.get_parts(clean, return_index=True)
    owners = np.flatnonzero(valid)[owners]
    keep = (geo.area(clean) > 0) & ~geo.intersects(city, clean)
    # Some real rail lines run underneath buildings. In the flat simulation,
    # extruding those outlines at grade would put walls across the tracks.
    hits, _ = index.query(clean, predicate='dwithin', distance=CLEARANCE)
    keep[hits] = False
    # Normalize starting vertices and winding for cross-extract duplicates.
    rings = geo.reverse(geo.normalize(clean[keep]))
    for geom, owner in zip(rings, owners[keep]):
        yield geom, height(*attributes[owner], geom.area)


def surveyed(polygons, archive):
    """Find OSM buildings covered by CityJSON outside the municipal boundary.

    The city's survey also includes part of KIT Campus Nord. Use ground
    polygons for exclusion only, never a whole tile or a campus bounding box.
    """
    index = geo.STRtree(polygons)
    covered = set()
    with ZipFile(archive) as source:
        for name in source.namelist():
            if not name.endswith('.json'):
                continue
            data = orjson.loads(source.read(name))
            if data['metadata']['referenceSystem'] != 'EPSG:25832' or 'transform' in data:
                raise ValueError(f'Unexpected CityJSON coordinates in {name}')
            x0, y0, _, x1, y1, _ = data['metadata']['geographicalExtent']
            bounds = geo.box(x0 - 456000, 5428000 - y1, x1 - 456000, 5428000 - y0)
            if not index.query(bounds).size:
                continue
            xy = [(x - 456000, 5428000 - y) for x, y, _ in data['vertices']]
            for obj in data['CityObjects'].values():
                for face in obj['geometry']:
                    if face['semantics']['surfaces'][0]['type'] != 'GroundSurface':
                        continue
                    rings = [[xy[i] for i in ring] for ring in face['boundaries'][0]]
                    ground = geo.Polygon(rings[0], rings[1:])
                    if not ground.is_valid:
                        ground = geo.make_valid(ground)
                    for i in index.query(ground, predicate='intersects'):
                        if ground.intersection(polygons[i]).area > 0:
                            covered.add(i)
    return covered


def pack(buildings):
    tiles = defaultdict(bytearray)
    counts = Counter()
    for polygon, (dm, source) in buildings.items():
        counts[source] += 1
        center = polygon.centroid
        ix, iz = math.floor(center.x / TILE), math.floor(center.y / TILE)
        out = tiles[f'{ix},{iz}']
        coords = polygon.exterior.coords[:-1]
        # Each record starts with vertex count and height in decimetres.
        out.extend(struct.pack('<HH', len(coords), dm))
        x, z = ix * TILE * SCALE, iz * TILE * SCALE
        for east, south in coords:
            nx, nz = round(east * SCALE), round(south * SCALE)
            out.extend(struct.pack('<hh', nx - x, nz - z))
            x, z = nx, nz
    print('Height sources:', dict(counts))
    return {key: base64.b64encode(zlib.compress(value, 9)).decode('ascii')
            for key, value in sorted(tiles.items())}


def build(directory, path, archive):
    files = [directory / (name + '.osm.pbf') for name in DISTRICTS]
    for file in files:
        if not file.is_file():
            raise FileNotFoundError(file)
    timestamps = {osm.FileProcessor(f).header.get('osmosis_replication_timestamp') for f in files}
    if len(timestamps) != 1:
        raise ValueError('Use PBF extracts from the same OSM snapshot')
    index, digest = tracks(path)
    buildings = {}
    city = None
    for file in files:
        print(f'Reading {file.name} ...', flush=True)
        selected, boundary = extract(file, index)
        if file == files[0]:
            city = boundary
            if city is None or not city.is_valid or not city.contains(geo.Point(0, 0)):
                raise ValueError(f'Karlsruhe OSM boundary {CITY_RELATION} missing or invalid')
            geo.prepare(city)
        before = len(buildings)
        for geom, estimate in footprints(selected, city, index):
            buildings.setdefault(geom, estimate)
        print(f'  {len(buildings) - before:,} new footprints', flush=True)
    if archive:
        polygons = list(buildings)
        covered = surveyed(polygons, archive)
        for i in covered:
            del buildings[polygons[i]]
        print(f'Excluded {len(covered)} overlapping CityJSON footprints outside the city')
    else:
        print('No cityjson.zip supplied. Only the Karlsruhe administrative boundary was excluded.')
    tiles = pack(buildings)
    data = dict(source='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
                snapshot=timestamps.pop(), pathsSHA256=digest, tileSize=TILE, radius=RADIUS,
                count=len(buildings), tiles=tiles)
    content = orjson.dumps(data)
    if sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('Track paths changed during extraction. Rebuild with the new paths.')
    if not OUTPUT.exists() or OUTPUT.read_bytes() != content:
        OUTPUT.write_bytes(content)
    else:
        print('Rebuild matches the existing tiles byte for byte')
    print(f'{len(buildings):,} buildings in {len(tiles):,} tiles, {len(content):,} bytes')


def check(path, boundary, archive, *, geometry_only=False):
    """Run the actual JS decoder and verify all returned rings in world metres."""
    data = orjson.loads(OUTPUT.read_bytes())
    index, digest = tracks(path)
    if data['pathsSHA256'] != digest:
        if not geometry_only:
            raise ValueError('Rebuild for the current route geometry')
        print('Warning: regional buildings were imported for a different rail-data.json. '
              'Checking the building geometry against today’s tracks.', flush=True)
    assert data['tileSize'] == TILE and data['radius'] == RADIUS
    assert height('house', '12,5 m', '8', 100) == (125, 'height')
    assert height('garage', 'unknown', '2', 30) == (64, 'levels')
    assert height('garage', None, None, 30) == (28, 'type/area')

    # Keep these tests in the generator so they never enter the game bundle.
    decoded = subprocess.run(['node', '--input-type=module', '-e', """
        import assert from 'node:assert/strict'
        import {deflateSync} from 'node:zlib'
        import {regionalBuildings} from './src/world/buildings/region.js'
        import data from './src/data/region-data.json' with {type:'json'}
        assert.deepEqual(regionalBuildings(0,0), [])
        assert.deepEqual(regionalBuildings(-9999,9999), [])
        const rows=[]
        for(const key of Object.keys(data.tiles)){
          const [ix,iz]=key.split(',').map(Number)
          const tile=regionalBuildings(ix,iz)
          assert.ok(tile.length)
          for(const [h,xy] of tile){
            assert.ok(h>0 && h<=400 && xy.length>=6 && xy.length%2===0)
            assert.ok(xy[0]!==xy.at(-2) || xy[1]!==xy.at(-1))
            const ring=[]
            for(let i=0;i<xy.length;i+=2)ring.push([xy[i]+ix*192,xy[i+1]+iz*192])
            rows.push([ix,iz,ring])
          }
        }
        const sample=Buffer.alloc(16)
        ;[3,123,-20,40,120,-80,-100,200].forEach((v,i)=>sample.writeInt16LE(v,2*i))
        data.tiles['-9999,9999']=deflateSync(Buffer.concat([sample,sample])).toString('base64')
        const expected=[12.3,[-1,2,5,-2,0,8]]
        assert.deepEqual(regionalBuildings(-9999,9999),[expected,expected])
        process.stdout.write(JSON.stringify(rows))
    """], cwd=ROOT, check=True, stdout=subprocess.PIPE)
    rows = orjson.loads(decoded.stdout)
    assert len(rows) == data['count'] > 0
    ix, iz, rings = zip(*rows)
    indices = np.repeat(np.arange(len(rings)), list(map(len, rings)))
    polys = geo.polygons(geo.linearrings(np.concatenate(rings), indices=indices))
    assert np.all(geo.is_valid(polys)) and np.all(geo.area(polys) > 0)
    assert np.all(geo.is_ccw(geo.get_exterior_ring(polys)))
    assert len(set(polys)) == len(polys), 'Duplicate footprint'
    centers = geo.get_coordinates(geo.centroid(polys))
    assert np.array_equal(np.floor(centers / TILE), np.column_stack((ix, iz))), 'Wrong tile'
    # Quantisation moves a point by at most half the diagonal of one grid cell.
    hits, edges = index.query(polys, predicate='dwithin', distance=RADIUS + math.sqrt(.5) / SCALE)
    assert len(np.unique(hits)) == len(rows), 'Footprint outside the route corridor'
    assert not index.query(polys, predicate='dwithin', distance=CLEARANCE).size, 'Track obstructed'
    if boundary:
        city = geo.from_geojson(boundary.read_bytes())
        assert city.is_valid and city.contains(geo.Point(0, 0))
        geo.prepare(city)
        assert not geo.intersects(city, polys).any(), 'Building overlaps the Karlsruhe layer'
        regional = np.flatnonzero(~geo.covers(city, index.geometries))
        covered = np.intersect1d(regional, edges)
        print(f'{len(covered)}/{len(regional)} regional tracks have nearby buildings')
        assert len(covered) == len(regional), 'Missing regional route coverage'
    if archive:
        assert not surveyed(polys, archive), 'Overlap with CityJSON outside Karlsruhe'
        print('No overlap with CityJSON ground surfaces')
    print(f"Checked {len(rows):,} buildings in {len(data['tiles']):,} tiles")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('directory', nargs='?', type=Path, default=Path('raw-data'))
    parser.add_argument('--paths', type=Path, default=SRC / 'rail-data.json')
    checks = parser.add_mutually_exclusive_group()
    checks.add_argument('--check', action='store_true', help='Verify the import fingerprint and the geometry')
    checks.add_argument('--check-geometry', action='store_true', help='Check clearance and coverage against the current routes')
    parser.add_argument('--city', type=Path, help='Also verify against the projected city GeoJSON from build-city.py')
    parser.add_argument('--cityjson', type=Path, help='LoD2 archive, defaults to cityjson.zip in the input directory')
    args = parser.parse_args()
    default_archive = args.directory / 'cityjson.zip'
    archive = args.cityjson or (default_archive if default_archive.is_file() else None)
    if not (args.check or args.check_geometry):
        build(args.directory, args.paths, archive)
    if args.check or args.check_geometry or args.city:
        check(args.paths, args.city, archive, geometry_only=args.check_geometry)
