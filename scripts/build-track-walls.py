"""Import the walls along the tramway and the Rhine valley railway in Hagsfeld
and Friedrichstal.

    python scripts/build-track-walls.py raw-data/track-walls.json
    python scripts/build-track-walls.py --check

build-roads.py drops every barrier within 7.1 m of a rail, which removes the
walls beside the tracks. The input is the answer of the Overpass API to this
query:

    [out:json];(way[barrier~"^(wall|retaining_wall)$"]
      (49.0240,8.4480,49.0380,8.4600);
      way[highway][name~"^Bruchsaler Stra"]
      (49.0240,8.4480,49.0380,8.4600);
      way[barrier~"^(wall|retaining_wall)$"]
      (49.0950,8.4680,49.1160,8.4860););out geom;

Walls between a tram track and a main line track have no row. The row
'railway' stands on the far side of the main line. In Hagsfeld it begins at
Bruchsaler Straße and ends before Beuthener Straße. A high hedge closes the
rest of the way. It is not in OSM, so it continues the wall parallel to the
track up to the retaining wall of the underpass. The row 'tram' stands on
the far side of the tramway in Friedrichstal. Course, height, material and
colour are taken from OSM. The renderer supplies the missing tags, see
src/world/track-walls.js.

OSM data © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
"""
import argparse
import math
from pathlib import Path

import orjson
from pyproj import Transformer
import shapely as sh

from height_raster import ROOT, railways

OUTPUT = ROOT/'src/data/track-walls.json'
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
STATIONS = ('k3301', 'k3102')
# The second area of the query: south, west, north, east.
FRIEDRICHSTAL = 49.0950, 8.4680, 49.1160, 8.4860
# Half a platform beyond the outer stops.
MARGIN = 75
# Greatest distance from the tram and from the main line track.
TRAM, MAIN = 10, 32
# Loading gauge beside the centre of a track.
CLEAR = 1.7
# Greatest distance of the far row from the outer main line track.
FAR = 9
# Ends of neighbouring walls closer than this are joined at a corner.
JOINT = 4


def project(lon, lat):
    east, north = PROJECT(lon, lat)
    return round(east-456000, 2), round(5428000-north, 2)


def tracks():
    stops = orjson.loads((ROOT/'src/data/network-data.json').read_bytes())['stops']
    ends = [project(*stops[k][:0:-1]) for k in STATIONS]
    section = sh.LineString(ends).buffer(MARGIN, cap_style='square')
    rails, flags, _ = railways()
    near = sh.intersects(rails, section)
    tram = flags % 2 == 1
    return section, sh.union_all(rails[near & tram]), sh.union_all(rails[near & ~tram])


def between(line, tram, main):
    """True if the nearest tram and main line tracks are on opposite sides."""
    # Walls of the street underpass run below the tracks, across all of them.
    if line.intersects(tram) or line.intersects(main):
        return False
    p = line.interpolate(.5, normalized=True)
    if p.distance(tram) > TRAM or p.distance(main) > MAIN:
        return False
    (_, a), (_, b) = (sh.shortest_line(p, rails).coords for rails in (tram, main))
    return (a[0]-p.x)*(b[0]-p.x)+(a[1]-p.y)*(b[1]-p.y) < 0


def rails_near(ways):
    rails, flags, _ = railways()
    near = sh.intersects(rails, sh.union_all([line for _, line, _ in ways]).envelope.buffer(100))
    return (sh.union_all(rails[near & (flags % 2 == k)]) for k in (1, 0))


def beyond(ways, rails, others, row):
    """The walls beside these rails, on the side turned away from the others."""
    found = []
    for tags, line, wall in ways:
        if 'barrier' not in tags or line.intersects(rails) or line.intersects(others):
            continue
        # Behind the railway, retaining walls belong to roads and gardens.
        if row == 'railway' and tags['barrier'] != 'wall':
            continue
        p = line.interpolate(.5, normalized=True)
        distance = p.distance(rails)
        if distance > FAR or p.distance(others) < distance:
            continue
        (_, a), (_, b) = (sh.shortest_line(p, r).coords for r in (rails, others))
        # Once the two railways have parted, both sides count.
        opposite = (a[0]-p.x)*(b[0]-p.x)+(a[1]-p.y)*(b[1]-p.y) < 0
        if opposite and (row == 'railway' or p.distance(others) < MAIN):
            continue
        # The rails are on the left of the way.
        points = wall['points']
        i = max(1, len(points)//2)
        (x, z), (u, v) = points[i-1], points[i]
        if (a[0]-p.x)*(v-z)-(a[1]-p.y)*(u-x) < 0:
            points = points[::-1]
        found.append((distance, p.y, a[0] > p.x, wall | {'points': points, 'row': row}))
    # Leave out the garden walls behind the first one.
    front = []
    for _, z, side, wall in sorted(found, key=lambda q: q[0]):
        ends = [(w['points'][0][1], w['points'][-1][1]) for s, w in front if s == side]
        if not any(min(e) < z < max(e) for e in ends):
            front.append((side, wall))
    return [wall for _, wall in front]


def hedge(start, north, main):
    """A line from here to the north at a constant distance from the track."""
    offset = sh.Point(start).distance(main)
    points, x = [start], start[0]
    count = round((start[1]-north)/8)
    for k in range(1, count+1):
        z = start[1]+(north-start[1])*k/count
        for _ in range(4):
            x = sh.shortest_line(sh.Point(x, z), main).coords[1][0]+offset
        points.append((round(x, 2), round(z, 2)))
    return {'points': points}


def hagsfeld(ways):
    section, tram, main = tracks()
    walls = [wall for tags, line, wall in ways if 'barrier' in tags and between(line, tram, main)
             and section.contains(line.interpolate(.5, normalized=True))]
    walls.sort(key=lambda w: w['points'][0][1])
    street = sh.union_all([line for tags, line, _ in ways if 'highway' in tags])
    tram, main = rails_near(ways)
    # The retaining walls of the underpass cross below the railway.
    north = max(line.intersection(main).bounds[3] for tags, line, _ in ways
                if tags.get('barrier') == 'retaining_wall' and line.intersects(main)
                and line.bounds[3] < street.bounds[1])
    row = [w for w in beyond(ways, main, tram, 'railway')
           if north < sh.LineString(w['points']).centroid.y < street.bounds[3]]
    row.sort(key=lambda w: -w['points'][0][1])
    for wall, after in zip(row, row[1:]):
        if 0 < math.dist(wall['points'][-1], after['points'][0]) < JOINT:
            wall['points'].append(after['points'][0])
    return walls+row, hedge(row[-1]['points'][-1], north, main)


def friedrichstal(ways):
    tram, main = rails_near(ways)
    walls = [wall for _, line, wall in ways if between(line, tram, main)]
    walls += beyond(ways, tram, main, 'tram')+beyond(ways, main, tram, 'railway')
    walls.sort(key=lambda w: (w.get('row', ''), -w['points'][0][1]))
    return [wall | {'place': 'friedrichstal'} for wall in walls]


def build(source):
    data = orjson.loads(source.read_bytes())
    south, west, north, east = FRIEDRICHSTAL
    areas = [], []
    for way in data['elements']:
        tags = way.get('tags', {})
        if way['type'] != 'way':
            continue
        points = [project(p['lon'], p['lat']) for p in way['geometry']]
        line = sh.LineString(points)
        wall = {'id': way['id']}
        for key in ('wall', 'material', 'colour'):
            if key in tags:
                wall[key] = tags[key]
        if 'height' in tags:
            wall['height'] = float(tags['height'].removesuffix('m'))
        wall['points'] = points
        inside = any(south < p['lat'] < north and west < p['lon'] < east for p in way['geometry'])
        areas[inside].append((tags, line, wall))
    walls, green = hagsfeld(areas[0])
    return {'source': 'OpenStreetMap contributors, ODbL 1.0',
            'timestamp': data['osm3s']['timestamp_osm_base'],
            'walls': walls+friedrichstal(areas[1]), 'hedges': [green]}


def check(data):
    assert len({w['id'] for w in data['walls']}) == len(data['walls']) > 0
    for place in (None, 'friedrichstal'):
        walls = [w for w in data['walls'] if w.get('place') == place]
        lines = [sh.LineString(w['points']) for w in walls]
        tram, main = rails_near([(None, line, None) for line in lines])
        for wall, line in zip(walls, lines, strict=True):
            assert ('row' in wall) != between(line, tram, main), wall['id']
            assert line.distance(tram) > CLEAR and line.distance(main) > CLEAR, wall['id']
            assert .3 <= wall.get('height', 1) <= 6, wall['id']
    for line in (sh.LineString(h['points']) for h in data['hedges']):
        assert all(r.is_empty or line.distance(r) > 3 for r in rails_near([(None, line, None)]))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('source', type=Path, nargs='?')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.check:
        check(orjson.loads(OUTPUT.read_bytes()))
        return
    if not args.source:
        parser.error('source is required')
    data = build(args.source)
    check(data)
    OUTPUT.write_bytes(orjson.dumps(data)+b'\n')
    print(len(data['walls']), 'walls')


if __name__ == '__main__':
    main()
