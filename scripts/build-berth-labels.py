"""Match timetable platform codes to physical tracks where the labels differ.

The GTFS stop point can be on the platform or on the track. Fit both
directions together, instead of snapping each to the same nearest rail.
Keep mapped infrastructure labels, even if a public stop code differs.
"""
from pathlib import Path
from collections import defaultdict
import io
import csv
import re
import runpy
import sys
import zipfile
import orjson
from pyproj import Transformer
from scipy.optimize import linear_sum_assignment
from shapely import Point, LineString

src = Path(__file__).resolve().parents[1] / 'src/data'
platform_code = runpy.run_path(str(Path(__file__).with_name('build-platform-codes.py')))['platform_code']


def crosswalk(archive):
    tracks = orjson.loads((src/'berths.json').read_bytes())
    codes = orjson.loads((src/'platform-codes.json').read_bytes())
    network = orjson.loads((src/'network-data.json').read_bytes())
    with zipfile.ZipFile(archive) as feed:
        def rows(table):
            return csv.DictReader(io.TextIOWrapper(feed.open(table+'.txt'), encoding='utf-8-sig'))

        assert next(rows('feed_info'))['feed_version'] == network['version']
        transform = Transformer.from_crs(4326, 25832, always_xy=True).transform
        stops = defaultdict(dict)
        for row in rows('stops'):
            id = (row['parent_station'] or row['stop_id']).replace('Pde:', '').replace('08212:', 'k')
            code = platform_code(row)
            if id in tracks and re.fullmatch(r'\d+[a-z]?',code):
                x, y = transform(float(row['stop_lon']), float(row['stop_lat']))
                stops[id][code] = Point(x-456000, 5428000-y)
    matches = {}
    for id, choices in tracks.items():
        labels = {c for rule in codes.get(id, {}).values()
                  for c in ([rule] if isinstance(rule,str) else rule.values()) if c in stops[id]}
        refs = {ref for ref,_ in choices if ref}
        if len(labels)!=2 or labels<=refs:
            continue
        if {c.rstrip('abc') for c in labels} <= refs:
            continue
        # Both mapped centrelines must run alongside a real passenger edge.
        # Turnouts at Alte Bahnmeisterei also yield short rail fragments.
        # Only pair full berths, retaining their original survey indices.
        rails = {i:LineString(points) for i,(_,points) in enumerate(choices)}
        indices = [i for i,line in rails.items() if line.length>=29]
        if len(indices)!=2:
            continue
        labels = sorted(labels)
        distances = [[rails[j].distance(stops[id][code]) for j in indices] for code in labels]
        ii, jj = linear_sum_assignment(distances)
        if max(distances[i][j] for i,j in zip(ii,jj))>42:
            continue
        matches[id] = {labels[i]:indices[j] for i,j in zip(ii,jj)}
    # At Kirchfeld one feed point is outside the end of the platform.
    # Nearest end matching would cross both parallel tracks without a
    # turnout. Carry the northbound rail through from Adolf-Ehrmann-Bad.
    assert tracks['k1115'][0][1][0][0] < -711
    matches['k1115'] = {'1':0, '2':1}
    # Neckarsulm Süd has one island. The OSM stop on the eastern rail
    # is labelled 1. The KVV feed omits both numbers at this stop.
    assert tracks['08125:31502'][1][1][0][0] > tracks['08125:31502'][0][1][0][0]
    matches['08125:31502'] = {'1':1, '2':0}
    return matches


if __name__ == '__main__':
    data = crosswalk(sys.argv[1])
    target = src/'berth-labels.json'
    target.write_bytes(orjson.dumps(data, option=orjson.OPT_SORT_KEYS))
    print(len(data), 'stations with directional crosswalks,',target.stat().st_size,'bytes')

