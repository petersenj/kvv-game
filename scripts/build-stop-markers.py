"""Export OSM stopping signs and vehicle-specific stop positions for review.

Run with the five Geofabrik extracts used by build-platforms.py:
    python scripts/build-stop-markers.py raw-data
    python scripts/build-stop-markers.py --check

The output is a survey, not an automatic selection of game stop targets or
proof that a stop position has a physical sign. Coordinates are centimetres
in the project's local EPSG:25832 frame. Track neighbours retain OSM way
orientation so direction can be checked during station-by-station review.
© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
"""
import argparse
from pathlib import Path

import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src' / 'data'
OUTPUT = SRC / 'stop-markers-data.json'
DISTRICTS = ('karlsruhe', 'stuttgart', 'freiburg', 'tuebingen', 'rheinland-pfalz')
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
RADIUS = 420
RAIL = ('rail', 'light_rail', 'tram')
SIGNS = {'DE-BOStrab:sh7': 'sh7', 'DE-ESO:ne5': 'ne5'}
NODE_TAGS = {
    'railway', 'public_transport', 'tram', 'light_rail', 'train', 'bus',
    'name', 'description', 'ref', 'local_ref', 'ref:IFOPT', 'ref:IFOPT:description',
    'railway:ref', 'railway:track_ref',
    'direction', 'layer', 'level', 'location', 'covered', 'tunnel',
}
WAY_TAGS = {
    'railway', 'railway:track_ref', 'oneway', 'service', 'usage',
    'layer', 'level', 'location', 'covered', 'tunnel',
}


def point(node):
    east, north = PROJECT(node.lon, node.lat)
    return [round((east-456000)*100), round((5428000-north)*100)]


def station_index():
    stops = orjson.loads((SRC / 'network-data.json').read_bytes())['stops']
    return geo.STRtree([geo.Point(*PROJECT(lon, lat)) for _, lat, lon, *_ in stops.values()])


def kind(tags):
    sign = SIGNS.get(tags.get('railway:signal:stop'))
    if sign:
        return sign
    if tags.get('public_transport') == 'stop_position' and any(
            tags.get(mode) == 'yes' for mode in ('tram', 'light_rail', 'train')):
        return 'stop_position'


def extract(path, stations):
    wanted = osm.filter.TagFilter(
        *[('railway', value) for value in RAIL],
        *[('railway:signal:stop', value) for value in SIGNS],
        ('public_transport', 'stop_position'))
    objects = (osm.FileProcessor(str(path)).with_locations()
               .with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.NODE))
               .with_filter(wanted))
    nodes = {}
    for obj in objects:
        if obj.is_node():
            tags = dict(obj.tags)
            category = kind(tags)
            if not category or not obj.location.valid():
                continue
            east, north = PROJECT(obj.lon, obj.lat)
            if not len(stations.query(geo.Point(east, north), predicate='dwithin', distance=RADIUS)):
                continue
            kept = {key: value for key, value in tags.items()
                    if key in NODE_TAGS or key.startswith('railway:signal:')}
            nodes[obj.id] = {'id': obj.id, 'xy': point(obj), 'kind': category,
                             'tags': kept, 'tracks': []}
            continue
        if obj.tags.get('railway') not in RAIL:
            continue
        tags = {key: value for key, value in dict(obj.tags).items() if key in WAY_TAGS}
        for i, node in enumerate(obj.nodes):
            if node.ref not in nodes:
                continue
            before = obj.nodes[i-1] if i else None
            after = obj.nodes[i+1] if i+1 < len(obj.nodes) else None
            nodes[node.ref]['tracks'].append({
                'id': obj.id, 'index': i, 'tags': tags,
                'before': point(before) if before and before.location.valid() else None,
                'after': point(after) if after and after.location.valid() else None,
            })
    return nodes


def collect(paths, stations):
    records = {}
    extracts = []
    for path in paths:
        with osm.io.Reader(str(path)) as reader:
            timestamp = reader.header().get('osmosis_replication_timestamp') or None
        extracts.append({'file': path.name, 'timestamp': timestamp})
        nodes = extract(path, stations)
        print(path.name, len(nodes), 'stop marker candidates', flush=True)
        for key, row in nodes.items():
            if key not in records:
                records[key] = row
                continue
            previous = records[key]
            if any(previous[field] != row[field] for field in ('xy', 'kind', 'tags')):
                raise ValueError(f'Conflicting OSM node {key} in {path}')
            tracks = {(track['id'], track['index']): track for track in previous['tracks']}
            for track in row['tracks']:
                way = track['id'], track['index']
                if way in tracks and tracks[way] != track:
                    raise ValueError(f'Conflicting OSM way {track["id"]} at node {key} in {path}')
                tracks[way] = track
            previous['tracks'] = list(tracks.values())
    items = sorted(records.values(), key=lambda row: row['id'])
    for row in items:
        row['tracks'].sort(key=lambda track: (track['id'], track['index']))
    return {
        'source': '© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
        'extracts': extracts, 'scale': 100, 'station_radius_m': RADIUS, 'items': items,
    }


def check(data):
    if data['scale'] != 100 or data['station_radius_m'] != RADIUS:
        raise ValueError('Unexpected stop-marker coordinate scale or station radius')
    seen = set()
    for row in data['items']:
        category = kind(row['tags'])
        if row['id'] in seen or row['id'] <= 0 or not category or category != row['kind']:
            raise ValueError(f'Invalid or duplicate stop marker: {row}')
        if len(row['xy']) != 2 or not all(isinstance(value, int) for value in row['xy']):
            raise ValueError(f'Invalid stop-marker coordinates: {row}')
        seen.add(row['id'])
        for track in row['tracks']:
            if track['tags'].get('railway') not in RAIL:
                raise ValueError(f'Invalid track at stop marker {row["id"]}')
            for side in ('before', 'after'):
                xy = track[side]
                if xy is not None and (len(xy) != 2 or not all(isinstance(v, int) for v in xy)):
                    raise ValueError(f'Invalid track coordinates at stop marker {row["id"]}')
    print(len(seen), 'stop marker candidates checked')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', default=Path('raw-data'))
    parser.add_argument('--output', type=Path, default=OUTPUT)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.check:
        check(orjson.loads(args.output.read_bytes()))
    else:
        paths = [args.source / (district+'.osm.pbf') for district in DISTRICTS]
        data = collect(paths, station_index())
        check(data)
        args.output.write_bytes(orjson.dumps(data))
