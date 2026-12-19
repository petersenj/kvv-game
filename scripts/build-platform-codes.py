"""Pack observed directional platform codes from the KVV GTFS feed.

Line exceptions matter at four-track junctions. If a direction is equally
often assigned two different codes, leave the mapped platform label intact.
"""
import csv
import io
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NETWORK = json.loads((ROOT/'src/data/network-data.json').read_text())
ALIASES = {'k6':'go','k1001':'du','k1002':'kr','k1003':'ka','k1004':'eu',
           'k39':'mu','k1011':'py','k1012':'et','k1013':'ko','k74':'au'}


def key(stop):
    parent = stop['parent_station'] or stop['stop_id']
    code = parent.replace('Pde:', '').replace('08212:', 'k')
    return ALIASES.get(code, code)


def platform_code(stop):
    code = stop['platform_code'].removesuffix('(U)')
    # At Bürgerpark, Bienwaldhalle and Alte Bahnmeisterei only the IFOPT
    # quay identifies the directional stop. Do not generalise this to the
    # station at Wörth Bahnhof, where both directions share the same ID.
    if not code and key(stop) in ('07334:1735', '07334:1734', '07334:1714'):
        quay = stop['stop_id'].rsplit(':', 1)[-1]
        if quay in ('1', '2'):
            return quay
    return code


def build(source):
    archive = zipfile.ZipFile(source)

    def read(name):
        return csv.DictReader(io.TextIOWrapper(archive.open(name+'.txt'), encoding='utf-8-sig'))

    assert next(read('feed_info'))['feed_version'] == NETWORK['version']
    routes = {r['route_id']:r['route_short_name'] for r in read('routes')
              if r['agency_id'] in ('01','02') and r['route_type'] in ('0','2')}
    trips = {t['trip_id']:routes[t['route_id']] for t in read('trips') if t['route_id'] in routes}
    stops = {s['stop_id']:(key(s), platform_code(s)) for s in read('stops')}
    sequences = defaultdict(list)
    for visit in read('stop_times'):
        trip = visit['trip_id']
        if trip in trips:
            sequences[trip].append((int(visit['stop_sequence']), *stops[visit['stop_id']]))

    counts = defaultdict(lambda: defaultdict(Counter))
    ids = set()
    for trip, sequence in sequences.items():
        sequence.sort()
        line = trips[trip]
        for j, (_, station, code) in enumerate(sequence):
            ids.add(station)
            if not code or not re.fullmatch(r'\d+[a-z]?',code):
                continue
            for sign, k in [('<',j-1),('>',j+1)]:
                if not 0 <= k < len(sequence):
                    continue
                other = sequence[k][1]
                # Split boarding points with the same parent are resolved
                # by the adjacent different stop in the itinerary.
                if station == other:
                    continue
                rec = counts[station][sign+other]
                rec['',code] += 1
                rec[line,code] += 1
    assert ids == {re.sub(r'^(k\d+)[wens]$',r'\1',k) for k in NETWORK['stops']}
    packed = {}
    for station, keys in sorted(counts.items()):
        row = {}
        for direction, votes in sorted(keys.items()):
            values = {}
            for line in sorted({k for (k,c) in votes}):
                ordered = sorted(((n,c) for (k,c),n in votes.items() if k==line),reverse=True)
                values[line] = ordered[0][1] if len(ordered)==1 or ordered[0][0]>ordered[1][0] else ''
            overrides = {l:c for l,c in values.items() if l and c != values['']}
            row[direction] = {'':values[''], **overrides} if overrides else values['']
        packed[station] = row
    dest=ROOT/'src/data/platform-codes.json'
    dest.write_text(json.dumps(packed, separators=(',',':'), ensure_ascii=False))
    print(len(ids),'KVV groups,',len(set(trips.values())),'line names,',len(packed),'stops with platform labels,',dest.stat().st_size,'bytes')


if __name__ == '__main__':
    build(sys.argv[1])
