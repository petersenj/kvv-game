"""Import the walls between the Hagsfeld tramway and the Rhine valley railway.

    python scripts/build-track-walls.py raw-data/hagsfeld-walls.json
    python scripts/build-track-walls.py --check

build-roads.py drops every barrier within 7.1 m of a rail, which removes the
walls standing between two railways. This adds them for the section from
Hagsfeld Jenaer Straße to Hagsfeld Bahnhof. The input is the answer of the
Overpass API to this query:

    [out:json];way[barrier~"^(wall|retaining_wall)$"]
      (49.0255,8.4490,49.0380,8.4600);out geom;

A wall is used if it stands between a tram track and a main line track. Its
course, height, material and colour are taken from OSM. The renderer supplies
the missing tags, see src/world/track-walls.js.

OSM data © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
"""
import argparse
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


def build(source):
    data = orjson.loads(source.read_bytes())
    section, tram, main = tracks()
    walls = []
    for way in data['elements']:
        tags = way.get('tags', {})
        if way['type'] != 'way' or tags.get('barrier') not in ('wall', 'retaining_wall'):
            continue
        points = [project(p['lon'], p['lat']) for p in way['geometry']]
        line = sh.LineString(points)
        if not section.contains(line.interpolate(.5, normalized=True)) or not between(line, tram, main):
            continue
        wall = {'id': way['id']}
        for key in ('wall', 'material', 'colour'):
            if key in tags:
                wall[key] = tags[key]
        if 'height' in tags:
            wall['height'] = float(tags['height'].removesuffix('m'))
        walls.append(wall | {'points': points})
    walls.sort(key=lambda w: w['points'][0][1])
    return {'source': 'OpenStreetMap contributors, ODbL 1.0',
            'timestamp': data['osm3s']['timestamp_osm_base'], 'walls': walls}


def check(data):
    _, tram, main = tracks()
    assert len({w['id'] for w in data['walls']}) == len(data['walls']) > 0
    for wall in data['walls']:
        line = sh.LineString(wall['points'])
        assert between(line, tram, main), wall['id']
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
