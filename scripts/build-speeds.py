"""Transfer static OSM rail speed limits to the simulator's oriented rail spans.

Run after build-sidetracks.py with the same Geofabrik extracts. The data
contains two speeds per span in the order used by getRailGraph(). Each
unmapped direction stays zero. The separate city tunnel is stored as a
small set of additional projected segments in centimetres.
"""
import argparse
import base64
import hashlib
from pathlib import Path
import re
import subprocess
import zlib

import numpy as np
import orjson
import osmium
from pyproj import Transformer
import shapely as geo

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src/data'
OUT = SRC / 'speeds-data.json'
REGIONS = ('karlsruhe', 'stuttgart', 'freiburg', 'tuebingen', 'rheinland-pfalz')
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform


def speed(tags, direction):
    """Keep the Stadtbahn value when different classes use the same track."""
    for key in ('maxspeed:light_rail:' + direction, 'maxspeed:light_rail',
                'maxspeed:' + direction, 'maxspeed'):
        if key not in tags:
            continue
        match = re.fullmatch(r'(\d+(?:\.\d+)?)\s*(km/h|mph)?', tags[key].strip())
        if not match:
            return 0
        n = round(float(match[1]) * (1.609344 if match[2] == 'mph' else 1))
        return n if 0 < n <= 350 else 0
    return 0


def read_rails(folder, bounds):
    seen, dates = set(), set()
    rails, values = [], []
    kinds = [('railway', t) for t in ('rail', 'tram', 'light_rail', 'subway')]
    for region in REGIONS:
        src = str(folder / (region + '.osm.pbf'))
        with osmium.io.Reader(src) as reader:
            dates.add(reader.header().get('osmosis_replication_timestamp'))
        ways = (osmium.FileProcessor(src).with_locations()
                .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
                .with_filter(osmium.filter.TagFilter(*kinds)))
        for w in ways:
            if w.id in seen or len(w.nodes) < 2:
                continue
            tags = dict(w.tags)
            if any(tags.get(k, 'no') != 'no' for k in (
                    'area', 'construction', 'disused', 'abandoned', 'disused:railway',
                    'abandoned:railway')):
                continue
            # Active Rheintalbahn way with a stale construction:railway tag.
            if w.id != 1230923510 and tags.get('construction:railway', 'no') != 'no':
                continue
            if any(not n.location.valid() for n in w.nodes):
                continue
            seen.add(w.id)
            x, y = PROJECT(*zip(*[(n.lon, n.lat) for n in w.nodes]))
            if max(x) < bounds[0] or min(x) > bounds[2] or max(y) < bounds[1] or min(y) > bounds[3]:
                continue
            if tags.get('landuse') == 'railway' and w.is_closed():
                continue
            coords = [(a - 456000, 5428000 - b) for a, b in zip(x, y)]
            # The central tram tunnel is outside the surface graph. It
            # runs directly under active tracks at several junctions.
            city_tunnel = (tags['railway'] == 'tram' and tags.get('tunnel') == 'yes'
                           and -1000 < coords[0][0] < 1800 and -1000 < coords[0][1] < 450)
            limits = (speed(tags, 'forward'), speed(tags, 'backward'), city_tunnel)
            for a, b in zip(coords, coords[1:]):
                if a != b:
                    rails.append((a, b))
                    values.append(limits)
        print(region, len(rails), 'segments', flush=True)
    return np.array(rails), np.array(values, dtype='<u2'), sorted(dates)


def graph():
    # Include exactly the cuts at crossings, subdivisions and corrections
    # used by the game. A graph change must invalidate the old speed file.
    js = """import {getRailGraph} from './src/network/sidetracks-graph.js'
    console.log(JSON.stringify(getRailGraph().edges.map(e=>e.points)))"""
    paths = orjson.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', js], cwd=ROOT))
    spans = np.array([(a, b) for points in paths for a, b in zip(points, points[1:])])
    digest = hashlib.sha256(np.rint(spans * 100).astype('<i4').tobytes()).hexdigest()
    return spans, digest


def match(spans, rails, limits):
    # Span endpoints can be cuts inside an OSM segment. Use the midpoint
    # and tangent, never just the closest node in a yard or at a crossing.
    tree = geo.STRtree(geo.linestrings(rails))
    centers = spans.mean(axis=1)
    i, j = tree.query(geo.points(centers), predicate='dwithin', distance=.15)
    v = rails[j, 1] - rails[j, 0]
    length = np.linalg.norm(v, axis=1)
    v /= length[:, None]
    u = spans[i, 1] - spans[i, 0]
    cosine = (v * u).sum(axis=1) / np.linalg.norm(u, axis=1)
    delta = centers[i] - rails[j, 0]
    along = np.clip((delta * v).sum(axis=1), 0, length)
    distance = np.linalg.norm(delta - along[:, None] * v, axis=1)
    score = distance + 2 * (1 - abs(cosine))
    score[limits[j, 2] != 0] = np.inf
    order = np.lexsort((j, score, i))
    order = order[np.r_[True, np.diff(i[order]) != 0]]
    pick = order[score[order] < .15]
    ids, refs = i[pick], j[pick]
    result = np.zeros((len(spans), 2), dtype='<u2')
    result[ids] = limits[refs, :2]
    reverse = ids[cosine[pick] < 0]
    result[reverse] = result[reverse, ::-1]
    print(len(ids), 'of', len(spans), 'oriented graph spans matched')
    if len(ids) < len(spans) * .995:
        raise ValueError('Check rail geometry and OSM extract dates')
    # Several underground and portal sections use dedicated alignments
    # outside the surface graph. Retain the original geometry there.
    used = np.zeros(len(rails), dtype=bool)
    used[refs] = True
    legs = orjson.loads((SRC / 'rail-data.json').read_bytes())
    _, rest = tree.query([geo.LineString(p) for p in legs.values()],
                         predicate='dwithin', distance=20)
    missing = np.unique(rest[~used[rest]])
    extra = np.column_stack((np.rint(rails[missing].reshape(-1, 4) * 100), limits[missing]))
    return result, extra.astype('<i4')


def pack(array):
    return base64.b64encode(zlib.compress(array.tobytes(), 9)).decode()


def build(folder, spans, digest):
    x, z = spans.reshape(-1, 2).T
    bounds = (456000 + x.min() - 500, 5428000 - z.max() - 500,
              456000 + x.max() + 500, 5428000 - z.min() + 500)
    rails, limits, dates = read_rails(folder, bounds)
    if dates != orjson.loads((SRC / 'sidetracks-data.json').read_bytes())['dates']:
        raise ValueError('Use the same OSM snapshot as the rail graph')
    values, extra = match(spans, rails, limits)
    return dict(source='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
                extracts='Geofabrik', dates=dates, graph=digest, count=len(values),
                speeds=pack(values), extra=pack(extra))


def check(data, spans, digest):
    def decode(name, dtype, width):
        blob = zlib.decompress(base64.b64decode(data[name]))
        return np.frombuffer(blob, dtype=dtype).reshape(-1, width)

    values = decode('speeds', '<u2', 2)
    extra = decode('extra', '<i4', 7)
    assert data['graph'] == digest and len(spans) == len(values) == data['count']
    assert values.max() <= 350 and np.all((extra[:, 4:6] >= 0) & (extra[:, 4:6] <= 350))
    assert set(extra[:, 6]) == {0, 1}
    assert np.count_nonzero(values[:, 0] != values[:, 1]) > 0
    assert speed({'maxspeed:forward': '45'}, 'backward') == 0
    assert speed({'maxspeed:backward': '50', 'maxspeed': '60'}, 'backward') == 50
    assert speed({'maxspeed': 'signals'}, 'backward') == 0
    assert speed({'maxspeed:train': '50', 'maxspeed:light_rail': '80'}, 'forward') == 80
    print(len(values), 'spans,', len(extra), 'additional segments,',
          np.count_nonzero(values), 'tagged directions,', len(orjson.dumps(data)), 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, nargs='?')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if not args.check and not args.folder:
        parser.error('specify the PBF directory or --check')
    spans, digest = graph()
    data = orjson.loads(OUT.read_bytes()) if args.check else build(args.folder, spans, digest)
    check(data, spans, digest)
    if not args.check:
        OUT.write_bytes(orjson.dumps(data))
