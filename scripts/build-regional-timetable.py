"""Pack the DB regional services that fit the simulator's opposing rails.

python3 scripts/build-regional-timetable.py raw-data/rbkarlsruhe.zip
NVBW / MobiData BW, dl-de/by-2-0, filtered and repacked from
https://www.nvbw.de/fileadmin/user_upload/service/open_data/fahrplandaten_ohne_liniennetz/rbkarlsruhe.zip
The download rotates. This selection uses feed 20261226, SHA-256
b110b5c4bab0ab95cc1604cff6bbcf894342f21e9c76ba6b9edcc3dded445ed7.
"""
import argparse
import base64
from collections import defaultdict
import csv
from datetime import date
import io
import json
import math
from pathlib import Path
import re
import runpy
import zipfile
import zlib

KVV = runpy.run_path(str(Path(__file__).with_name('build-timetable.py')))
DATA = KVV['ROOT'] / 'src/data'

# ddb-00 is a collective agency. Check the operator by line and corridor
# in the KVV Gemeinschaftstarif (December 2026, pp. 94–95) and
# https://www.s-bahn-rheinneckar.de/wir/daten_fakten for S3.
# Only take these exact NVBW rail route IDs. Replacement buses are separate.
ROUTES = {
    'de:rlp:s3:': ('S3', '109'),
    'de:rlp:rb51:': ('RB51', '106'),
    'de:nvbw:90T41_:': ('RB41', '106'),
    'de:nvbw:90T44_:': ('RB44', '106'),
    'de:nvbw:90T02_:': ('RE2', '106'),
    'de:nvbw:90T07_:': ('RE7', '106'),
}

# Blank platform_code. These four quay coordinates lie within 1.6 m of
# the numbered berth in EPSG:25832. The IFOPT suffix is not a track number.
QUAYS = {
    'de:08212:90:4:6': '6',
    'de:08212:801:4:52': '5',
    'de:07334:1731:2:3': '3',
    'de:07334:1731:3:5': '5',
}


def station(stop):
    parent = stop['parent_station'].removesuffix('_Parent')
    if not parent.startswith('de:'):
        return None
    key = KVV['station_id']({'parent_station': 'P' + parent, 'stop_id': stop['stop_id']})
    code = stop['platform_code'].removeprefix('Gleis ') or QUAYS.get(stop['stop_id'], '')
    if key in KVV['NETWORK']['stops'] and re.fullmatch(r'\d+[ab]?', code):
        return key, code


def on_track(point, points):
    # Counter rails and berth polylines are rounded to centimetres.
    for a, b in zip(points, points[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        x, y = point[0] - a[0], point[1] - a[1]
        t = min(1, max(0, (x * dx + y * dy) / (dx * dx + dy * dy or 1)))
        if math.hypot(x - t * dx, y - t * dy) < .05:
            return True
    return False


def shared_tracks():
    rails = json.loads((DATA / 'counter-rails.json').read_text())
    berths = json.loads((DATA / 'berths.json').read_text())

    def track(key, point):
        refs = {ref for ref, points in berths.get(key, []) if ref and on_track(point, points)}
        return refs.pop() if len(refs) == 1 else None

    edges = {}
    for edge, packed in rails.items():
        a, b = edge.split('/')
        delta = json.loads(zlib.decompress(base64.b64decode(packed)))
        start = delta[0] / 100, delta[1] / 100
        end = sum(delta[::2]) / 100, sum(delta[1::2]) / 100
        edges[a, b] = track(a, start), track(b, end)
    return edges


def build(archive):
    def text(table):
        return io.TextIOWrapper(archive.open(table + '.txt'), encoding='utf-8-sig', newline='')

    def read(table):
        return csv.DictReader(text(table))

    info = next(read('feed_info'))
    if info['feed_version'] != '20261226':
        raise ValueError('Recheck routes, quays and credits before updating the NVBW feed')
    feed = json.loads((DATA / 'timetable-data.json').read_text())
    origin, days = date.fromisoformat(feed['start']), feed['days']
    first = max(0, (KVV['parse'](info['feed_start_date']) - origin).days)
    end = min(days, (KVV['parse'](info['feed_end_date']) - origin).days + 1)
    valid = (1 << end) - (1 << first)
    calendar = KVV['calendar'](read, origin, days)
    routes = {r['route_id']: r['route_short_name'] for r in read('routes')
              if r['agency_id'] == 'ddb-00' and
              ROUTES.get(r['route_id']) == (r['route_short_name'], r['route_type'])}
    trips = {t['trip_id']: (routes[t['route_id']], t['trip_headsign'].strip(),
                            calendar[t['service_id']] & valid)
             for t in read('trips') if t['route_id'] in routes}
    stops = {s['stop_id']: station(s) for s in read('stops')}
    edges = shared_tracks()
    visits = defaultdict(list)
    reader = csv.reader(text('stop_times'))
    header = next(reader)
    trip = header.index('trip_id')
    cols = [header.index(k) for k in ('stop_sequence', 'stop_id', 'arrival_time',
                                     'departure_time', 'pickup_type', 'drop_off_type')]
    for row in reader:
        if row[trip] in trips:
            seq, key, arrival, departure, pickup, drop = (row[i] for i in cols)
            visits[row[trip]].append((int(seq), stops[key], arrival, departure, pickup, drop))

    runs = defaultdict(int)
    for key, sequence in visits.items():
        line, target, mask = trips[key]
        if not mask or not target:
            continue
        sequence.sort()
        legs = []
        # Pair before filtering. A missing stop or an unmodelled branch
        # must never create a new direct journey between two known stops.
        for a, b in zip(sequence, sequence[1:]):
            if not a[1] or not b[1] or a[4] != '0' or b[5] != '0':
                continue
            src, ref = a[1]
            dst, other = b[1]
            if edges.get((src, dst)) != (ref.rstrip('ab'), other.rstrip('ab')):
                continue
            start, finish = KVV['minute'](a[3]), KVV['minute'](b[2])
            if finish > start:
                legs.append((src, ref, start, dst, other, finish))
        if legs:
            runs[line, target, tuple(legs)] |= mask
    if {line for line, _, _ in runs} != set(routes.values()) or routes.keys() != ROUTES.keys():
        raise ValueError('Missing DB services. Check the source archive and counter rails')
    masks = {}
    records = [[line, target, KVV['index'](masks, dates), legs]
               for (line, target, legs), dates in sorted(runs.items())]
    encoded = [base64.b64encode(m.to_bytes((days + 7) // 8, 'little')).decode() for m in masks]
    raw = json.dumps({'masks': encoded, 'runs': records}, separators=(',', ':')).encode()
    print(len(records), 'runs,', len(masks), 'calendars')
    return {'version': info['feed_version'], 'kvv': feed['version'],
            'payload': base64.b64encode(zlib.compress(raw, 9)).decode()}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.source) as archive:
        result = build(archive)
    output = DATA / 'regional-timetable-data.json'
    output.write_text(json.dumps(result, separators=(',', ':')), encoding='utf-8')
    print(output.name, output.stat().st_size, 'bytes')
