#!/usr/bin/env python3
"""Import the streets that carry tram rails, with their surface, from OSM.

    python scripts/build-street-rails.py durlach.osm --within 4800 330 5900 620
    python scripts/build-street-rails.py zuendhuetle.osm --level-crossings --within 4440 2250 4490 2300
    python scripts/build-street-rails.py --check

The input is any extract osmium can read (.osm, .osm.pbf). These ways
count, and nothing is added or corrected by hand:
  highway=*    with embedded_rails=tram|light_rail|yes
  railway=tram with a paved surface=* of its own
  railway=tram with psv=yes or bus=yes and no surface: buses drive on the
               track, so it lies in asphalt
  railway=tram without a surface, as far as it runs along inside the
               carriageway of a highway=*: that road's surface applies
  railway=tram without a surface between two crossings with a highway=* not
               more than 60 m apart along the rails, one of them a road:
               the track lies in the junction and is paved like that road
The last two also apply to a track with a paved surface, which then counts.
--within limits the last two rules to a rectangle (west north east south).
Where a surface is missing or wrong, change it in OSM and run this again.
--level-crossings keeps the file and only renews the level crossings inside
the rectangle: nodes railway=level_crossing|tram_level_crossing with barriers
(crossing:barrier=*, not no) on a road. There the rails lie level with the
road from edge to edge, by its lanes=* and the angle between the two. A
narrow island between two carriageways is paved like them.

ways[i] = [OSM id, kind, x, z, dx, dz, ...] in centimetres, local EPSG:25832.
kind: 1 = asphalt or similar, 2 = setts. +4 = the way is the rail itself,
+8 = it runs inside the carriageway of an ordinary road, +16 = it lies in a
junction, +32 = it runs across a level crossing and ends 2 m short of its edges. Such a way can appear more
than once, with one entry for every part.
paving[i] = [OSM id, kind, x, z, dx, dz, ...]: the stone streets, footpaths
and squares within 300 m of a street with rails in setts. kind: 1 = setts,
2 = paving stones, 3 = compacted gravel. +4 = the way outlines a square or
the area of a street (area:highway).
lanes[i] = [OSM id, km/h, x, z, dx, dz, ...]: rails that cars follow, in the
direction of travel. These are the tram ways with railway:preferred_direction
that lie for the most part in such a street, if it is open to cars. The speed
is the street's maxspeed. Pass an extract with only the area to be renewed:
the shared lanes in street-tracks.js are not in this file.
crossings[i] = [OSM node id, kind, x, z]: marked pedestrian crossings of the
roads (highway=crossing with crossing:markings). kind: 1 = dashes, 2 = zebra.
build-roads.py leaves out those beside the rails, such as at a tram stop.
stairs[i] = [OSM id, step_count, width, x, z, dx, dz, ...]: open stairs from
an underpass (tunnel=yes) up to the street, from the bottom to the top. The
width is in centimetres. Both numbers are 0 where the tag is missing.
© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
"""
import argparse
import heapq
import math
from pathlib import Path

import orjson
import osmium as osm
from pyproj import Transformer

OUTPUT = Path(__file__).resolve().parents[1] / 'src/data/street-rails.json'
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
RAILS = ('tram', 'light_rail', 'yes')
SETTS = ('sett', 'cobblestone', 'unhewn_cobblestone')
SMOOTH = ('asphalt', 'paved', 'concrete', 'concrete:plates', 'paving_stones')
RAIL = 4
CARRIAGEWAY = 8
JUNCTION = 16
CROSSING = 32
ACROSS = 60
ISLAND = 12
# As far as the surroundings of a stored line belong to it, see street-rails.js.
REACH = 2
AREA = 4
PAVING = dict.fromkeys(SETTS, 1) | dict(paving_stones=2, compacted=3, fine_gravel=3)
ROADS = ('primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street')
MARKINGS = dict(dashes=1, zebra=2)
DRIVE = ('primary', 'secondary', 'tertiary', 'unclassified', 'residential')


def surface(value):
    return 2 if value in SETTS else 1 if value in SMOOTH else 0


def kind(tags):
    if tags.get('tunnel', 'no') != 'no' or tags.get('layer', '0').startswith('-'):
        return 0
    if tags.get('highway') and tags.get('embedded_rails') in RAILS:
        return surface(tags.get('surface', 'asphalt'))
    if tags.get('railway') == 'tram' and surface(tags.get('surface')):
        return surface(tags['surface']) | RAIL
    return 0


def shared_with_buses(tags):
    return (tags.get('railway') == 'tram' and not tags.get('surface') and tags.get('tunnel', 'no') == 'no'
            and any(tags.get(key) in ('yes', 'designated') for key in ('psv', 'bus')))


def beside(p, line, reach=3):
    for a, b in zip(line, line[1:]):
        u, v = b[0]-a[0], b[1]-a[1]
        t = ((p[0]-a[0])*u+(p[1]-a[1])*v)/(u*u+v*v or 1)
        if 0 <= t <= 1 and math.hypot(p[0]-a[0]-t*u, p[1]-a[1]-t*v) < reach:
            return True


def local(n):
    east, north = PROJECT(n.location.lon, n.location.lat)
    return east-456000, 5428000-north


def inside_road(line, roads):
    """The parts of a tram way inside a carriageway, with its surface."""
    dense = [line[0]]
    for a, b in zip(line, line[1:]):
        n = max(1, math.ceil(math.dist(a, b)))
        dense += [(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n) for i in range(1, n+1)]

    def road_at(a, b):
        x, z = (a[0]+b[0])/2, (a[1]+b[1])/2
        dx, dz = b[0]-a[0], b[1]-a[1]
        best, code = math.inf, 0
        for half, surf, road in roads:
            for p, q in zip(road, road[1:]):
                u, v = q[0]-p[0], q[1]-p[1]
                size = math.hypot(u, v)
                t = ((x-p[0])*u+(z-p[1])*v)/(size*size or 1)
                if not 0 <= t <= 1 or abs(u*dx+v*dz) < .94*size*math.hypot(dx, dz):
                    continue
                d = math.hypot(x-p[0]-t*u, z-p[1]-t*v)
                if d < half and d < best:
                    best, code = d, surf
        return code

    codes = [road_at(a, b) for a, b in zip(dense, dense[1:])]
    start = 0
    for i in range(1, len(codes)+1):
        if i < len(codes) and codes[i] == codes[start]:
            continue
        # A few metres are a crossing or a corner, not a shared street.
        if codes[start] and sum(map(math.dist, dense[start:i], dense[start+1:i+1])) >= 12:
            yield codes[start], dense[start:i+1]
        start = i


def in_junction(trams, crossings, inside):
    """The spans of track on a way of up to ACROSS metres between crossings."""
    links = {}
    for id, refs, line in trams:
        for i, (a, b) in enumerate(zip(refs, refs[1:])):
            size = math.dist(line[i], line[i+1])
            links.setdefault(a, []).append((b, size))
            links.setdefault(b, []).append((a, size))
    reached = {}
    for start in sorted(crossings.keys() & links.keys()):
        near, todo = {}, [(0, start)]
        while todo:
            d, ref = heapq.heappop(todo)
            if ref in near:
                continue
            near[ref] = d
            for other, size in links[ref]:
                if d+size <= ACROSS and other not in near:
                    heapq.heappush(todo, (d+size, other))
        for ref, d in near.items():
            reached.setdefault(ref, {})[start] = d
    for id, refs, line in trams:
        codes = []
        for i, (a, b) in enumerate(zip(refs, refs[1:])):
            size = math.dist(line[i], line[i+1])
            pairs = [(p, q) for p, d in reached.get(a, {}).items() for q, e in reached.get(b, {}).items()
                     if p != q and d+size+e <= ACROSS]
            centre = [(p+q)/2 for p, q in zip(line[i], line[i+1])]
            codes.append(max((crossings[ref] for pair in pairs for ref in pair), default=0) if inside(centre) else 0)
        start = 0
        for i in range(1, len(codes)+1):
            if i < len(codes) and codes[i] == codes[start]:
                continue
            if codes[start]:
                yield id, codes[start], line[start:i+1]
            start = i


def over_roads(line, refs, barriers, roads):
    """The parts of a tram way on level crossings, over the full width of the roads."""
    chain = [0]
    for a, b in zip(line, line[1:]):
        chain.append(chain[-1]+math.dist(a, b))
    spans = []
    for i, ref in enumerate(refs):
        if ref not in barriers:
            continue
        a, b = line[max(0, i-1)], line[min(len(line)-1, i+1)]
        for width, surf, road_refs, road in roads:
            if ref not in road_refs:
                continue
            j = road_refs.index(ref)
            p, q = road[max(0, j-1)], road[min(len(road)-1, j+1)]
            u, v, dx, dz = b[0]-a[0], b[1]-a[1], q[0]-p[0], q[1]-p[1]
            sine = abs(u*dz-v*dx)/(math.hypot(u, v)*math.hypot(dx, dz))
            if sine < .3:
                continue
            half = width/2/sine-REACH
            spans.append((max(0, chain[i]-half), min(chain[-1], chain[i]+half), surf))
    joined = []
    for low, high, surf in sorted(spans):
        if joined and low-joined[-1][1] <= ISLAND+2*REACH:
            joined[-1] = (joined[-1][0], max(high, joined[-1][1]), joined[-1][2])
        else:
            joined.append((low, high, surf))

    def at(s):
        i = next(i for i in range(1, len(chain)) if s <= chain[i] or i == len(chain)-1)
        t = (s-chain[i-1])/(chain[i]-chain[i-1])
        return tuple(p+t*(q-p) for p, q in zip(line[i-1], line[i]))

    for low, high, surf in joined:
        yield surf, [at(low), *(p for p, s in zip(line, chain) if low+.01 < s < high-.01), at(high)]


def level_crossings(path, within=None):
    west, north, east, south = within or (-math.inf, -math.inf, math.inf, math.inf)
    barriers, trams, roads = set(), [], []
    for item in osm.FileProcessor(str(path)).with_locations():
        tags = item.tags
        if item.is_node():
            if (tags.get('railway') in ('level_crossing', 'tram_level_crossing')
                    and tags.get('crossing:barrier', 'no') != 'no'):
                x, z = local(item)
                if west <= x <= east and north <= z <= south:
                    barriers.add(item.id)
        elif item.is_way() and all(n.location.valid() for n in item.nodes):
            refs, line = [n.ref for n in item.nodes], [local(n) for n in item.nodes]
            if tags.get('railway') == 'tram':
                trams.append((item.id, refs, line))
            elif tags.get('highway') in ROADS and surface(tags.get('surface')):
                lanes = tags.get('lanes', '')
                count = int(lanes) if lanes.isdigit() else 1 if tags.get('oneway') == 'yes' else 2
                roads.append((count*3.25, surface(tags['surface']), refs, line))
    return [[id, surf | RAIL | CROSSING, *packed(part)]
            for id, refs, line in trams for surf, part in over_roads(line, refs, barriers, roads)]


def renew_crossings(data, rows, within):
    west, north, east, south = within or (-math.inf, -math.inf, math.inf, math.inf)

    def renewed(row):
        x, z = unpacked(row[2:])[0]
        return row[1] & CROSSING and west-30 <= x <= east+30 and north-30 <= z <= south+30

    data['ways'] = sorted([row for row in data['ways'] if not renewed(row)]+rows)
    return data


def packed(points):
    row, x, z = [], 0, 0
    for a, b in points:
        u, v = round(a*100), round(b*100)
        if not row or (u, v) != (x, z):
            row += [u-x, v-z]
        x, z = u, v
    return row


def unpacked(row):
    x = z = 0
    line = []
    for u, v in zip(row[::2], row[1::2]):
        x, z = x+u, z+v
        line.append((x/100, z/100))
    return line


def close_to(line, others, reach):
    def near(p, a, b):
        dx, dz = b[0]-a[0], b[1]-a[1]
        t = ((p[0]-a[0])*dx + (p[1]-a[1])*dz) / (dx*dx + dz*dz or 1)
        t = max(0, min(1, t))
        return math.dist(p, (a[0]+t*dx, a[1]+t*dz)) < reach

    return any(near(p, a, b) for other in others for points, path in ((line, other), (other, line))
               for p in points for a, b in zip(path, path[1:]))


def shared_lanes(rails, streets):
    lanes = []
    for id, forward, row in rails:
        x = z = 0
        line = []
        for u, v in zip(row[::2], row[1::2]):
            x, z = x+u, z+v
            line.append((x/100, z/100))
        speeds, total, shared = [], 0, 0
        for a, b in zip(line, line[1:]):
            n = max(1, round(math.dist(a, b)))
            length = math.dist(a, b)
            total += length
            for i in range(n):
                t = (i+.5)/n
                p = a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])
                speed = next((s for s, street in streets if beside(p, street)), 0)
                if speed:
                    speeds.append(speed)
                    shared += length/n
        if shared*2 <= total:
            continue
        points = line if forward else line[::-1]
        lanes.append([id, min(speeds), [(round(u*100), round(v*100)) for u, v in points]])
    # OSM splits a rail wherever a tag changes. Cars drive on.
    i = 0
    lanes.sort()
    while i < len(lanes):
        after = next((q for q in lanes if q is not lanes[i] and q[2][0] == lanes[i][2][-1]), None)
        if after:
            lanes[i] = [lanes[i][0], min(lanes[i][1], after[1]), lanes[i][2]+after[2][1:]]
            lanes = [q for q in lanes if q is not after]
            i = 0
        else:
            i += 1
    result = []
    for id, speed, points in lanes:
        out, x, z = [id, speed], 0, 0
        for u, v in points:
            out += [u-x, v-z]
            x, z = u, v
        result.append(out)
    return result


def build(path, within=None):
    ways, rails, streets, trams, roads, stones = [], [], [], [], [], []
    crossings, marked = {}, []
    steps, below, own = [], set(), {}
    objects = (osm.FileProcessor(str(path)).with_locations()
               .with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.NODE)))
    for way in objects:
        if way.is_node():
            mark = MARKINGS.get(way.tags.get('crossing:markings'))
            if way.tags.get('highway') == 'crossing' and mark:
                marked.append([way.id, mark, *(round(v*100) for v in local(way))])
            continue
        tags = dict(way.tags)
        if tags.get('highway') and tags.get('tunnel') == 'yes':
            below.update(n.ref for n in way.nodes)
        elif tags.get('highway') == 'steps' and all(n.location.valid() for n in way.nodes):
            steps.append((way.id, tags, [n.ref for n in way.nodes], [local(n) for n in way.nodes]))
        code = kind(tags)
        heading = tags.get('railway') == 'tram' and tags.get('railway:preferred_direction')
        directed = heading in ('forward', 'backward')
        tram = (tags.get('railway') == 'tram' and (code or not tags.get('surface'))
                and tags.get('tunnel', 'no') == 'no')
        level = tags.get('tunnel', 'no') == 'no' and tags.get('bridge', 'no') == 'no'
        road = level and tags.get('highway') in ROADS and surface(tags.get('surface'))
        stone = level and (tags.get('highway') or tags.get('area:highway')) and PAVING.get(tags.get('surface'))
        # A path crossing the rails marks the edge of a junction, not its surface.
        if level and tags.get('highway'):
            for n in way.nodes:
                crossings[n.ref] = max(crossings.get(n.ref, 0), road or 0)
        if not code and not directed and not tram and not road and not stone or any(not n.location.valid() for n in way.nodes):
            continue
        row, x, z = [way.id, code], 0, 0
        for n in way.nodes:
            east, north = PROJECT(n.lon, n.lat)
            u, v = round((east-456000)*100), round((5428000-north)*100)
            if len(row) == 2 or (u, v) != (x, z):
                row += [u-x, v-z]
            x, z = u, v
        if len(row) < 6:
            continue
        if code:
            ways.append(row)
        elif shared_with_buses(tags):
            ways.append([way.id, 1 | RAIL, *row[2:]])
        line = unpacked(row[2:])
        if tram:
            refs = [n.ref for n in way.nodes]
            trams.append((way.id, refs, [local(n) for n in way.nodes]))
            if code:
                own[way.id] = code & 3
        if road:
            # Lane widths as in build-roads.py. The rail may lie as far out as
            # the edge line, cars pass on its inner side there.
            count = int(tags['lanes']) if tags.get('lanes', '').isdigit() else 1 if tags.get('oneway') == 'yes' else 2
            roads.append((count*3.25/2+.75, road, line))
        closed = len(way.nodes) > 3 and way.nodes[0].ref == way.nodes[-1].ref
        area = closed and (tags.get('area') == 'yes' or 'area:highway' in tags)
        if stone and (area or stone < 3 and tags.get('highway')):
            stones.append([way.id, stone | (AREA if area else 0), *row[2:]])
        if directed:
            rails.append((way.id, heading == 'forward', row[2:]))
        if code and tags.get('highway') in DRIVE and tags.get('oneway', 'no') == 'no':
            streets.append((int(tags['maxspeed']) if tags.get('maxspeed', '').isdigit() else 50, line))
    west, north, east, south = within or (-math.inf, -math.inf, math.inf, math.inf)
    streets_with_rails = [unpacked(row[2:]) for row in ways if not row[1] & RAIL]

    def inside(p):
        return west <= p[0] <= east and north <= p[1] <= south

    def open_track(p):
        return inside(p) and not any(beside(p, street, 3.45) for street in streets_with_rails)

    for id, surf, part in in_junction(trams, crossings, open_track):
        ways.append([id, own.get(id, surf) | RAIL | JUNCTION, *packed(part)])
    for id, _, line in trams:
        for surf, part in inside_road(line, roads):
            if inside(part[len(part)//2]):
                ways.append([id, own.get(id, surf) | RAIL | CARRIAGEWAY, *packed(part)])
    stairs = []
    for id, tags, refs, line in steps:
        if (refs[0] in below) == (refs[-1] in below):
            continue
        count, width = tags.get('step_count', ''), tags.get('width', '')
        stairs.append([id, int(count) if count.isdigit() else 0,
                       round(float(width)*100) if width.replace('.', '', 1).isdigit() else 0,
                       *packed(line if refs[0] in below else line[::-1])])
    setts = [unpacked(row[2:]) for row in ways if row[1] == 2]
    paving = [row for row in stones if close_to(unpacked(row[2:]), setts, 300)]
    return dict(source='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
                scale=100, ways=sorted(ways), lanes=shared_lanes(rails, streets), paving=sorted(paving),
                crossings=sorted(marked), stairs=sorted(stairs))


def check(data):
    assert data['scale'] == 100 and data['ways']
    ids = [row[0] for row in data['ways'] if not row[1] & (CARRIAGEWAY | JUNCTION | CROSSING)]
    assert len(set(ids)) == len(ids), 'duplicate way'
    for row in data['ways']:
        assert row[1] & 3 in (1, 2) and len(row) >= 6 and len(row) % 2 == 0, row[0]
    for row in data['paving']:
        assert row[1] & 3 and len(row) >= 6 and len(row) % 2 == 0, row[0]
    for row in data['crossings']:
        assert len(row) == 4 and row[1] in MARKINGS.values(), row[0]
    for row in data['stairs']:
        assert 0 <= row[1] < 100 and len(row) >= 7 and len(row) % 2, row[0]
    for row in data['lanes']:
        assert 5 <= row[1] <= 70 and len(row) >= 6 and len(row) % 2 == 0, row[0]


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument('extract', type=Path, nargs='?')
    args.add_argument('--within', type=float, nargs=4, metavar=('WEST', 'NORTH', 'EAST', 'SOUTH'))
    args.add_argument('--level-crossings', action='store_true')
    args.add_argument('--check', action='store_true')
    ns = args.parse_args()
    if ns.check:
        check(orjson.loads(OUTPUT.read_bytes()))
    elif ns.extract:
        if ns.level_crossings:
            rows = level_crossings(ns.extract, ns.within)
            print('\n'.join(f'{row[0]} {unpacked(row[2:])}' for row in rows))
            result = renew_crossings(orjson.loads(OUTPUT.read_bytes()), rows, ns.within)
        else:
            result = build(ns.extract, ns.within)
        check(result)
        OUTPUT.write_bytes(orjson.dumps(result) + b'\n')
        print(len(result['ways']), 'ways', len(result['lanes']), 'lanes', len(result['paving']), 'paved', len(result['crossings']), 'crossings', len(result['stairs']), 'stairs', OUTPUT.stat().st_size, 'bytes')
    else:
        args.error('Pass an OSM extract or --check')
