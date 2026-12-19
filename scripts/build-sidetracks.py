#!/usr/bin/env python3
"""Build the surface rail graph and its visual geometry.

Run after rails.py with osmium, pyproj, orjson and shapely >= 2.1:
    python scripts/build-sidetracks.py raw-data
    python scripts/build-sidetracks.py --check

Use the five matching Geofabrik extracts named in DISTRICTS, from
https://download.geofabrik.de/europe/germany/ (rheinland-pfalz and
baden-wuerttemberg/{karlsruhe,stuttgart,freiburg,tuebingen}-regbez).
© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright

paths[i] = [flags, x, z, dx, dz, ...], signed integer centimetres.
links[i] = [node, node, optional railway:track_ref]. Node IDs are dense,
local to this file. Only a shared graph ID represents a connection.
stops[networkKey] = [[node, local_ref or ref or ''], ...].
"""
import argparse
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from itertools import accumulate, pairwise
import math
from pathlib import Path
import re

import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo

SRC = Path(__file__).resolve().parents[1] / 'src/data'
OUTPUT = SRC / 'sidetracks-data.json'
DISTRICTS = ('karlsruhe', 'stuttgart', 'freiburg', 'tuebingen', 'rheinland-pfalz')
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
SCALE = 100
RADIUS, STATION_RADIUS = 380, 1000
TRAM, LIGHT_RAIL, SERVICE, WIRE, EMBEDDED, BRIDGE = 1, 2, 4, 8, 16, 32
BUFFER_A, BUFFER_B, SWITCH_A, SWITCH_B = 64, 128, 256, 512
HIGH_VOLTAGE, ELEVATED, GRASS, PAVED, COVERED = 1024, 2048, 4096, 8192, 16384
BORE = 32768
# Only add links that have a modelled portal. The dedicated city tunnel
# uses separate height profiles, rail centres and underground junctions.
BORE_WAYS = {
    4281502,4283113,4283119,4283129,4283136,4283138,4283140,4283142,4283150,4283152,
    5223070,23096339,23096857,30695009,55314868,55314875,55314878,90118013,97116102,
    98241445,98241447,100447181,100447186,116214552,126608604,135777546,144112026,
    144112031,145125863,150824854,150824862,150824863,152908948,152908950,188736669,
    188736671,228464294,251151157,251151162,340469739,374721295,374721296,
    426169647,687224681,687224686,
}
RAIL = {'rail': 0, 'tram': TRAM, 'light_rail': LIGHT_RAIL}
# Standard panel half lengths where OSM marks only the crossing centre.
PANELS = {'level_crossing': 3.5, 'tram_level_crossing': 3.5,
          'crossing': 1.45, 'tram_crossing': 1.45}
STOP_TYPES = ('stop', 'tram_stop', 'halt')
NODE_TYPES = ('switch', 'railway_crossing', 'buffer_stop', *STOP_TYPES, *PANELS)
UNDERGROUND = {'du', 'kr', 'ka', 'py', 'ko', 'et', 'eu'}


def world(lon, lat):
    east, north = PROJECT(lon, lat)
    return east - 456000, 5428000 - north


def network():
    legs = orjson.loads((SRC / 'rail-data.json').read_bytes())
    stops = orjson.loads((SRC / 'network-data.json').read_bytes())['stops']
    sites = {k: geo.Point(world(lon, lat)) for k, (_, lat, lon, *_) in stops.items()
             if k not in UNDERGROUND}
    return geo.STRtree([geo.LineString(p) for p in legs.values()]), sites


def above_ground(t):
    # A relative layer of -1 is also used for open sections of AVG branch
    # lines in cuttings. Do not lose those when suppressing the tram ramps.
    layer = t.get('layer', '0')
    if layer.startswith('-') and not (layer == '-1' and t.get('railway') == 'rail'
            and t.get('usage') == 'branch' and t.get('covered', 'no') == 'no'):
        return False
    return t.get('location') != 'underground' and all(t.get(k, 'no') == 'no' for k in (
        'tunnel', 'indoor', 'disused', 'abandoned', 'construction',
        'disused:railway', 'abandoned:railway', 'construction:railway'))


def flags(t):
    f = RAIL[t['railway']]
    if t.get('service') in ('yard', 'spur', 'siding', 'crossover'):
        f |= SERVICE
    if t.get('electrified') == 'contact_line':
        f |= WIRE
        if t.get('voltage', '').isdigit() and int(t['voltage']) >= 10000:
            f |= HIGH_VOLTAGE
    if t.get('bridge', 'no') != 'no':
        f |= BRIDGE
    if t.get('layer', '0').isdigit() and int(t.get('layer', '0')) > 0:
        f |= ELEVATED
    if t.get('covered', 'no') != 'no':
        f |= COVERED
    if t.get('landcover') == 'grass' or t.get('surface') == 'grass':
        f |= GRASS
    elif t.get('grooved') == 'yes' or t.get('highway'):
        f |= EMBEDDED
    elif t.get('surface') in ('asphalt', 'concrete', 'paving_stones', 'sett'):
        f |= PAVED
    return f


def station_code(key):
    # scripts/network.py shortens the Karlsruhe IFOPT stop identifiers.
    key = {'go': 'k6', 'mu': 'k39', 'au': 'k74'}.get(key, key)
    if key.startswith('k'):
        return '08212:' + key[1:]
    return ':'.join(key.removeprefix('de:').split(':')[:2])


def stop_positions(sites, points, candidates):
    """Prefer station IDs to distance, especially for tram/rail interchange pairs."""
    stations = geo.STRtree(list(sites.values()))
    keys = list(sites)
    codes = {station_code(k): k for k in keys}
    names = orjson.loads((SRC / 'network-data.json').read_bytes())['stops']
    matched = {}

    def normalized(name):
        s = name.casefold().replace('hauptbahnhof', 'hbf').replace('bahnhof', '').replace('bf.', '')
        return re.sub(r'\W', '', s)

    for n in sorted(candidates.keys() & points.keys()):
        ref, ifopt, name = candidates[n]
        p = geo.Point(points[n])
        key = codes.get(station_code(ifopt))
        if key:
            if p.distance(sites[key]) > 300:
                continue
        else:
            key = keys[stations.nearest(p)]
            dist = p.distance(sites[key])
            # A nearby platform can belong to a different line or even a
            # different station (e.g. Bretten-Rechberg vs Bretten Stadtmitte).
            a, b = normalized(name), normalized(names[key][0])
            if ifopt:
                if dist > 100 or (dist > 12 and a != b):
                    continue
            elif dist > 95 and (dist > 240 or not a or a not in b):
                continue
        matched[n] = key, ref
    return matched


def extract(source, legs, sites):
    """Keep entire ways at the perimeter and follow service tracks to their ends."""
    stations = geo.STRtree(list(sites.values()))
    ways, points, nodes, candidates, roads, grass = {}, {}, {}, {}, [], []
    selected, dates = set(), set()
    extra = defaultdict(list)
    wanted = [('railway', k) for k in (*RAIL, *NODE_TYPES)]
    wanted += [('embedded_rails', k) for k in (*RAIL, 'yes')]
    wanted.append(('public_transport', 'stop_position'))
    for district in DISTRICTS:
        src = source / f'{district}.osm.pbf'
        with osm.io.Reader(str(src)) as reader:
            dates.add(reader.header().get('osmosis_replication_timestamp'))
        objects = (osm.FileProcessor(str(src)).with_locations()
                   .with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.NODE))
                   .with_filter(osm.filter.TagFilter(*wanted)))
        before = len(selected)
        for obj in objects:
            kind = obj.tags.get('railway')
            if obj.is_node():
                if kind in NODE_TYPES:
                    nodes[obj.id] = kind
                if kind in STOP_TYPES or obj.tags.get('public_transport') == 'stop_position':
                    t = obj.tags
                    if (kind not in STOP_TYPES and t.get('bus') == 'yes' and
                            not any(t.get(k) == 'yes' for k in ('train', 'tram', 'light_rail'))):
                        continue
                    ref = t.get('local_ref') or t.get('ref', '')
                    if ref.startswith('de:'):
                        ref = ''
                    candidates[obj.id] = ref, t.get('ref:IFOPT', ''), t.get('name', '')
                continue
            if obj.id in ways or len(obj.nodes) < 2:
                continue
            t = dict(obj.tags)
            road = t.get('highway') and t.get('embedded_rails')
            bore = obj.id in BORE_WAYS
            # This active Rheintalbahn way retains a stale construction:railway tag.
            active_tags = {k: v for k, v in t.items() if k != 'construction:railway'} \
                if obj.id == 1230923510 and kind == 'rail' else t
            if (kind not in RAIL and not road) or not (bore or above_ground(active_tags)):
                continue
            # Never jump across a missing reference or join on rounded coordinates.
            if any(not n.location.valid() for n in obj.nodes):
                continue
            coords = [world(n.lon, n.lat) for n in obj.nodes]
            line = geo.LineString(coords)
            # Some tram reservations are mapped as closed landuse polygons
            # with railway=tram. Drawing their outline invents extra rails.
            if t.get('area') == 'yes' or (line.is_closed and t.get('landuse') == 'railway'):
                if t.get('landcover') == 'grass' and len(coords) >= 4:
                    grass.append(geo.Polygon(coords))
                continue
            close = (len(legs.query(line, predicate='dwithin', distance=RADIUS)) or
                     len(stations.query(line, predicate='dwithin', distance=STATION_RADIUS)))
            if road and close:
                for a, b in pairwise(coords):
                    if a != b:
                        roads.append(geo.LineString([a, b]))
            if kind not in RAIL:
                continue
            f = flags(t) | (BORE if bore else 0)
            if not close and not (f & SERVICE and len(
                    stations.query(line, predicate='dwithin', distance=3000))):
                continue
            ids = [n.ref for n in obj.nodes]
            points.update(zip(ids, coords))
            ways[obj.id] = f, t.get('railway:track_ref'), ids
            if close:
                selected.add(obj.id)
            else:
                for n in ids:
                    extra[n].append(obj.id)
        print(district, len(selected) - before, 'new ways', flush=True)
    todo = list(selected)
    while todo:
        for n in ways[todo.pop()][2]:
            for other in extra.pop(n, ()):
                if other not in selected:
                    selected.add(other)
                    todo.append(other)
    # Retain covered through tracks and canopy links. Drop ambiguous ends
    # in industrial sheds unless the terminal buffer is explicitly mapped.
    active = [ways[i] for i in sorted(selected)]
    open_nodes = {n for f, _, ids in active if not f & COVERED for n in ids}
    active = [(f, track, ids) for f, track, ids in active
              if not (f & COVERED and f & SERVICE) or
              all(n in open_nodes or nodes.get(n) == 'buffer_stop' for n in (ids[0], ids[-1]))]
    platforms = stop_positions(sites, points, candidates)
    return active, points, nodes, platforms, geo.STRtree(roads), geo.STRtree(grass), sorted(dates)


def direction(a, b):
    length = math.dist(a, b)
    return (b[0] - a[0]) / length, (b[1] - a[1]) / length


def dot(u, v):
    return u[0]*v[0] + u[1]*v[1]


def tram_surface(a, b, roads, grass):
    """Use only roads explicitly tagged embedded_rails, parallel to the rail."""
    middle = geo.Point((a[0]+b[0])/2, (a[1]+b[1])/2)
    if len(grass.query(middle, predicate='within')):
        return GRASS
    for i in roads.query(middle, predicate='dwithin', distance=3.45):
        road = roads.geometries[i]
        if abs(dot(direction(a, b), direction(*road.coords))) > .94:
            return EMBEDDED
    return 0


def graph(ways, points, nodes, platforms, roads, grass):
    neighbors = defaultdict(dict)
    crossings = {n: PANELS[k] for n, k in nodes.items() if k in PANELS}
    for f, track, ids in ways:
        for a, b in pairwise(ids):
            if points[a] == points[b] or b in neighbors[a]:
                continue
            attr = f
            if f & TRAM and not f & (GRASS | PAVED | EMBEDDED | ELEVATED):
                attr |= tram_surface(points[a], points[b], roads, grass)
            neighbors[a][b] = neighbors[b][a] = (attr, track)

    # A shared few centimetres between a switch and a tagged crossing can
    # put the branch on the crossing node. Keep the actual switch as its root.
    for n in list(neighbors):
        if nodes.get(n) != 'switch' or len(neighbors[n]) != 2:
            continue
        for k in list(neighbors[n]):
            if k in crossings and len(neighbors[k]) == 3 and math.dist(points[n], points[k]) < .1:
                del neighbors[n][k], neighbors[k][n]
                for other, attr in neighbors.pop(k).items():
                    neighbors[n][other] = attr
                    neighbors[other][n] = neighbors[other].pop(k)
                crossings[n] = crossings.pop(k)
                break

    # A railway crossing can have one OSM node but no switch. Separate each
    # straight-through pair there, even when both ways end at that node.
    synthetic = -1
    for n, incident in list(neighbors.items()):
        if len(incident) < 3 or nodes.get(n) == 'switch':
            continue
        if len(incident) == 3 and nodes.get(n) != 'railway_crossing':
            continue
        directions = {k: direction(points[n], points[k]) for k in incident}
        while len(incident) > 2:
            a, b = min(((i, j) for i in incident for j in incident if i < j),
                       key=lambda pair: dot(directions[pair[0]], directions[pair[1]]))
            points[synthetic] = points[n]
            for k in (a, b):
                neighbors[synthetic][k] = incident.pop(k)
                neighbors[k][synthetic] = neighbors[k].pop(n)
            synthetic -= 1

    # OSM often includes a few metres of rail beyond the fixed buffer on
    # a stub. A train must stop at the buffer, not the last survey point.
    for n in sorted(neighbors):
        if nodes.get(n) != 'buffer_stop' or len(neighbors[n]) != 2:
            continue
        for nxt in list(neighbors[n]):
            tail = [n, nxt]
            while (len(neighbors[nxt]) == 2 and nxt not in platforms
                   and nodes.get(nxt) not in ('switch', 'buffer_stop')):
                nxt = next(k for k in neighbors[nxt] if k != tail[-2])
                tail.append(nxt)
            if len(neighbors[nxt]) == 1 and nxt not in platforms and nodes.get(nxt) != 'buffer_stop':
                del neighbors[n][tail[1]]
                for k in tail[1:]:
                    del neighbors[k]
                break
        else:
            # Opposing tracks on both sides of a buffer are not connected.
            k = next(iter(neighbors[n]))
            points[synthetic] = points[n]
            neighbors[synthetic][k] = neighbors[n].pop(k)
            neighbors[k][synthetic] = neighbors[k].pop(n)
            synthetic -= 1
    return neighbors, crossings


def runs(neighbors, platforms):
    """Join through degree-two nodes while preserving switches and track refs."""
    ends = set()
    for n, incident in neighbors.items():
        if len(incident) != 2 or n in platforms or len(set(incident.values())) > 1:
            ends.add(n)
    used = set()
    # Leftover components with only degree-two nodes are closed loops.
    for start in [*sorted(ends), *sorted(neighbors.keys() - ends)]:
        for nxt, attr in neighbors[start].items():
            if (start, nxt) in used:
                continue
            path = [start]
            while True:
                prev = path[-1]
                used.update(((prev, nxt), (nxt, prev)))
                path.append(nxt)
                if nxt in ends or nxt == start:
                    break
                nxt = next(k for k in neighbors[nxt] if k != prev)
            yield path, *attr


def pieces(path, points, crossings, f):
    """Split at mapped crossing panels. Both sides share a single cut coordinate."""
    coords = [points[n] for n in path]
    if f & (EMBEDDED | PAVED):
        yield coords, f
        return
    chain = list(accumulate((math.dist(a, b) for a, b in pairwise(coords)), initial=0))
    panels = []
    for n, s in zip(path, chain):
        r = crossings.get(n)
        if not r:
            continue
        lo, hi = max(0, s-r), min(chain[-1], s+r)
        if panels and lo - panels[-1][1] < .6:
            lo, prev_hi = panels.pop()
            hi = max(hi, prev_hi)
        panels.append((lo, hi))

    def at(s):
        i = min(len(coords)-1, max(1, bisect_left(chain, s)))
        u = (s-chain[i-1]) / (chain[i]-chain[i-1])
        a, b = coords[i-1], coords[i]
        return a[0]+u*(b[0]-a[0]), a[1]+u*(b[1]-a[1])

    def part(a, b):
        return [at(a), *coords[bisect_right(chain, a):bisect_left(chain, b)], at(b)]

    pos = 0
    for lo, hi in panels:
        if lo < .2:
            lo = 0
        if hi > chain[-1]-.2:
            hi = chain[-1]
        if lo > pos:
            yield part(pos, lo), f
        yield part(lo, hi), (f & ~GRASS) | PAVED
        pos = hi
    if pos < chain[-1]:
        yield part(pos, chain[-1]), f


def encode(coords, f):
    row = [f]
    x = z = 0
    for i, (a, b) in enumerate(coords):
        # Very short surveying kinks can swing the computed rail normal
        # by a right angle. Keep every link endpoint and genuine bend.
        if 0 < i < len(coords)-1:
            p, q, r = coords[i-1:i+2]
            step = min(math.dist(p, q), math.dist(q, r))
            if step < .06 or (step < .25 and dot(direction(p, q), direction(q, r)) < .75):
                continue
        u, v = round(SCALE*a), round(SCALE*b)
        if len(row) == 1 or (u, v) != (x, z):
            row.extend((u-x, v-z))
        x, z = u, v
    if len(row) < 5:
        raise ValueError(f'Zero-length link at {coords[0]}')
    return row


def inactive_sidings(source):
    # Battstraße has the two numbered layover tracks and a return loop
    # alongside the through tracks. They are tagged both railway and
    # disused:railway. Retain the survey only for the visible railway.
    ids = {150824848,150824864,251151137,378056212,378056864}
    ways = (osm.FileProcessor(str(source/'karlsruhe.osm.pbf')).with_locations()
            .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
            .with_filter(osm.filter.IdFilter(list(ids))))
    inactive = []
    for way in ways:
        t = dict(way.tags)
        if t.get('disused:railway')=='light_rail' and t.get('railway')=='light_rail':
            inactive.append([t.get('railway:track_ref',''),encode(
                [world(n.lon, n.lat) for n in way.nodes], flags(t))])
    return inactive


def build(source):
    legs, sites = network()
    ways, points, nodes, platforms, roads, grass, dates = extract(source, legs, sites)
    neighbors, crossings = graph(ways, points, nodes, platforms, roads, grass)
    ids, paths, links = {}, [], []

    def key(n):
        return ids.setdefault(n, len(ids)+1)

    def end_flags(n, buffer, switch):
        if len(neighbors[n]) > 2:
            return switch
        return buffer if len(neighbors[n]) == 1 and nodes.get(n) == 'buffer_stop' else 0

    for path, f, track in runs(neighbors, platforms):
        sections = list(pieces(path, points, crossings, f))
        start = key(path[0])
        for i, (coords, attr) in enumerate(sections):
            last = i == len(sections)-1
            if not i:
                attr |= end_flags(path[0], BUFFER_A, SWITCH_A)
            if last:
                attr |= end_flags(path[-1], BUFFER_B, SWITCH_B)
            end = key(path[-1]) if last else key(('cut', len(paths)))
            paths.append(encode(coords, attr))
            links.append([start, end, track] if track else [start, end])
            start = end

    stops = defaultdict(list)
    for n in sorted(platforms.keys() & ids.keys()):
        station, ref = platforms[n]
        stops[station].append([ids[n], ref])
    return dict(scale=SCALE, paths=paths, links=links, stops=dict(stops),inactive=inactive_sidings(source),
                source='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
                extracts=DISTRICTS, dates=dates, radius=RADIUS, stationRadius=STATION_RADIUS)


def check(data):
    """Validate packed geometry and graph connectivity without any PBF files."""
    nodes, edges, counts = {}, set(), Counter()
    degree, switches, buffers = Counter(), Counter(), set()
    for row, link in zip(data['paths'], data['links'], strict=True):
        f = row[0]
        a, b = link[:2]
        pts = list(zip(accumulate(row[1::2]), accumulate(row[2::2]), strict=True))
        if len(pts) < 2 or f & 3 == 3:
            raise ValueError(f'Invalid geometry for {link}')
        for n, p, s, t in ((a, pts[0], SWITCH_A, BUFFER_A), (b, pts[-1], SWITCH_B, BUFFER_B)):
            if nodes.setdefault(n, p) != p:
                raise ValueError(f'Broken link at node {n}')
            degree[n] += 1
            if f & s:
                switches[n] += 1
            if f & t:
                buffers.add(n)
        for u, v in pairwise(pts):
            edge = (min(u, v), max(u, v))
            if u == v or edge in edges:
                raise ValueError(f'Zero or duplicate segment at {edge}')
            edges.add(edge)
            counts[f & 3] += math.dist(u, v) / data['scale']
    if switches != {n: d for n, d in degree.items() if d >= 3}:
        raise ValueError('Switch flags disagree with graph degree')
    if any(degree[n] != 1 for n in buffers):
        raise ValueError('Buffer stop on a through track')
    if any(n not in nodes for entries in data['stops'].values() for n, _ in entries):
        raise ValueError('Unlinked stop position')
    print(len(data['paths']), 'paths,', len(edges), 'segments,', len(nodes), 'nodes,',
          len(switches), 'junctions,', len(buffers), 'buffers,', len(data['stops']), 'stations')
    print('Track km:', {k: round(counts[v]/1000, 2) for k, v in RAIL.items()})
    print('Bretten Bahnhof:', data['stops'].get('08215:1551', []))
    print('OSM snapshots:', ', '.join(data['dates']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', nargs='?', type=Path, help='Geofabrik extract directory')
    parser.add_argument('--check', action='store_true', help='Validate the existing JSON')
    args = parser.parse_args()
    if args.check:
        check(orjson.loads(OUTPUT.read_bytes()))
    elif args.source:
        result = build(args.source)
        check(result)
        OUTPUT.write_bytes(orjson.dumps(result))
        print(OUTPUT.name, OUTPUT.stat().st_size, 'bytes')
    else:
        parser.error('specify an extract directory or --check')
