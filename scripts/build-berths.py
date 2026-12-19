"""Clip mapped rail centrelines to useful passenger platform lengths.

Run after build-platforms.py and build-sidetracks.py. Only derived OSM
data from the local project is required. Distances are ETRS89 / UTM 32N
metres. A stop_position in OSM need not mark the nose of a 37 m vehicle.
"""
from pathlib import Path
from itertools import accumulate
from collections import Counter
import math
import shapely as geo
import orjson

src = Path(__file__).resolve().parents[1] / 'src/data'
records = orjson.loads((src/'regional-platforms-data.json').read_bytes())['stops']
graph = orjson.loads((src/'sidetracks-data.json').read_bytes())


def decode(row):
    x = accumulate(row[1::2])
    z = accumulate(row[2::2])
    return geo.LineString([(a / graph['scale'], b / graph['scale']) for a, b in zip(x, z)])


rails = [decode(p) for p in graph['paths'] if not p[0] & 1]
tree = geo.STRtree(rails)


def runs(key,stop):
    ox, oz = stop['origin']
    edges, labels = [], []
    for p in stop['platforms']:
        ring = [(x+ox, z+oz) for x, z in p['outline']]
        for i, ref in p['edges']:
            a, b = ring[i], ring[(i+1) % len(ring)]
            if math.dist(a, b) > .05:
                edges.append(geo.LineString([a, b]))
                labels.append(ref)
    # The rail and platform surveys can be offset. Include all of the
    # opposing edge at these sites, without picking up a third through rail.
    reach = {
        'de:08215:1550:1:1':3.65, '08215:1123':3.6, '08215:1152':3.6,
        '08215:8301':3.6, '08215:32009':3.2,
    }.get(key, 2.58)
    bound = geo.MultiLineString(edges).buffer(reach, quad_segs=3)
    fragments = []
    for i in sorted(tree.query(bound, predicate='intersects')):
        part = rails[i].intersection(bound)
        fragments.extend(r for r in geo.get_parts(part) if r.geom_type=='LineString' and r.length>.01)
    if not fragments:
        return []
    out = []
    edge_tree = geo.STRtree(edges)
    for line in geo.get_parts(geo.line_merge(geo.MultiLineString(fragments))):
        if line.length < 10:
            continue
        votes = Counter()
        for i in range(1, math.ceil(line.length)):
            p = line.interpolate(i)
            j = edge_tree.nearest(p)
            a, b = edges[j].coords
            u, v = line.interpolate(i-.5), line.interpolate(i+.5)
            dot = ((u.x-v.x)*(a[0]-b[0])+(u.y-v.y)*(a[1]-b[1])) / math.dist(a,b)
            if abs(dot) > .92 and .6 < p.distance(edges[j]) < reach:
                votes[labels[j]] += 1
        if sum(votes.values()) < .42 * line.length:
            continue
        ref = votes.most_common(1)[0][0]
        if len(votes)>1 and len({label.rstrip('abc') for label in votes if label})==1:
            ref=ref.rstrip('abc')
        points = [[round(x,2),round(z,2)] for x,z in line.simplify(.04).coords]
        out.append([ref,points])
    return sorted(out)


if __name__ == '__main__':
    data = {k:runs(k,v) for k,v in records.items()}
    for key,candidates in data.items():
        if not candidates:
            print('No mapped platform track:', key)
    print(len(data), 'stations,',sum(map(len,data.values())),'usable platform tracks')
    assert set(x[0] for x in data['08215:1551']) >= {'1','2','3','5','6'}
    (src/'berths.json').write_bytes(orjson.dumps(data))

