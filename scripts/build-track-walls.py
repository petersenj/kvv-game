"""Import the walls along the Hagsfeld tramway and the Rhine valley railway.

    python scripts/build-track-walls.py raw-data/hagsfeld-walls.json
    python scripts/build-track-walls.py --check

build-roads.py drops every barrier within 7.1 m of a rail, which removes the
walls standing between two railways. This adds them for the section from
Hagsfeld Jenaer Straße to Hagsfeld Bahnhof. The input is the answer of the
Overpass API to this query:

    [out:json];(way[barrier~"^(wall|retaining_wall)$"]
      (49.0240,8.4480,49.0380,8.4600);
      way[highway][name~"^Bruchsaler Stra"]
      (49.0240,8.4480,49.0380,8.4600););out geom;

A wall is used if it stands between a tram track and a main line track. A
second row stands on the far side of the railway, from Bruchsaler Straße to
the bridge over Beuthener Straße. Course, height, material and colour are
taken from OSM. The renderer supplies the missing tags, see
src/world/track-walls.js. Openings in the second row are closed parallel to
the railway. These parts name the wall they continue and are not in OSM.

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
# Half a platform beyond the outer stops.
MARGIN = 75
# Greatest distance from the tram and from the main line track.
TRAM, MAIN = 10, 32
# Loading gauge beside the centre of a track.
CLEAR = 1.7
# Greatest distance of the far row from the outer main line track.
FAR = 9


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


def far_row(ways):
    """Walls beyond the main line, ordered from Bruchsaler Straße northwards."""
    street = sh.union_all([line for tags, line, _ in ways if 'highway' in tags])
    rails, flags, _ = railways()
    near = sh.intersects(rails, sh.union_all([line for _, line, _ in ways]).envelope)
    tram, main = (sh.union_all(rails[near & (flags % 2 == k)]) for k in (1, 0))
    south = street.bounds[3]
    # The retaining walls of the underpass cross below the railway.
    north = max(line.intersection(main).bounds[3] for tags, line, _ in ways
                if tags.get('barrier') == 'retaining_wall' and line.intersects(main)
                and line.bounds[3] < street.bounds[1])
    row = []
    for tags, line, wall in ways:
        if tags.get('barrier') != 'wall' or line.intersects(main):
            continue
        p = line.interpolate(.5, normalized=True)
        if not north < p.y < south or p.distance(main) > FAR:
            continue
        (_, a), (_, b) = (sh.shortest_line(p, rails).coords for rails in (tram, main))
        if (a[0]-p.x)*(b[0]-p.x)+(a[1]-p.y)*(b[1]-p.y) < 0 or p.distance(tram) < p.distance(main):
            continue
        if wall['points'][0][1] < wall['points'][-1][1]:
            wall['points'].reverse()
        row.append((p.distance(main), p.y, wall | {'row': 'railway'}))
    # Leave out the garden walls behind the first one beside the railway.
    front = []
    for _, z, wall in sorted(row, key=lambda q: q[0]):
        if not any(w['points'][-1][1] < z < w['points'][0][1] for w in front):
            front.append(wall)
    row = sorted(front, key=lambda w: -w['points'][0][1])
    result = []
    for i, wall in enumerate(row):
        result.append(wall)
        a = wall['points'][-1]
        offset = sh.Point(a).distance(main)
        if i+1 < len(row):
            b = row[i+1]['points'][0]
            last = sh.Point(b).distance(main)
        else:
            b, last = (a[0], north), offset
        if math.dist(a, b) < .5:
            continue
        # Follow the outer track, keeping the distance of the mapped ends.
        points, n = [a], max(1, round((a[1]-b[1])/8))
        x = a[0]
        for k in range(1, n+1):
            z = a[1]+(b[1]-a[1])*k/n
            for _ in range(4):
                q = sh.shortest_line(sh.Point(x, z), main).coords[1]
                x = q[0]+offset+(last-offset)*k/n
            points.append((round(x, 2), round(z, 2)))
        if i+1 < len(row):
            points[-1] = b
        result.append({key: v for key, v in wall.items() if key != 'points'}
                      | {'id': f"{wall['id']}+", 'points': points})
    return result


def build(source):
    data = orjson.loads(source.read_bytes())
    section, tram, main = tracks()
    walls, ways = [], []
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
        ways.append((tags, line, wall))
        if (tags.get('barrier') in ('wall', 'retaining_wall') and between(line, tram, main)
                and section.contains(line.interpolate(.5, normalized=True))):
            walls.append(wall)
    walls.sort(key=lambda w: w['points'][0][1])
    walls += far_row(ways)
    return {'source': 'OpenStreetMap contributors, ODbL 1.0',
            'timestamp': data['osm3s']['timestamp_osm_base'], 'walls': walls}


def check(data):
    _, tram, main = tracks()
    assert len({w['id'] for w in data['walls']}) == len(data['walls']) > 0
    for wall in data['walls']:
        line = sh.LineString(wall['points'])
        assert ('row' in wall) != between(line, tram, main), wall['id']
        assert line.distance(tram) > CLEAR and line.distance(main) > CLEAR, wall['id']
        assert .3 <= wall.get('height', 1) <= 6, wall['id']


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
