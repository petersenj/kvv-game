"""Rebuild DB platform dimensions, without modifying the geometry or the game.

    python3 scripts/build-db-platforms.py .cache/db [--refresh]
    python3 scripts/build-db-platforms.py .cache/db --offline --check

DB InfraGO Stationsausstattung publishes physical heights, not usable lengths.
Only the separate public infrastructure register (ISR, timetable year 2026)
supplies MAX__BAHNSTEIGNUTZLAENGEN_IN_M. See the DB notice, for example at
https://www.dbinfrago.com/web/bahnhoefe/leistungen/stationsnutzung/stationshalt/stationsausstattung/Bretten-12675070
and the map at https://geoviewer.deutschebahn.com/maps/#/context/ISR/275618 .

The local source cache also gets a list of the exact source URLs by stop.
Python 3.9+ and curl are sufficient. No account or API key required.
"""
import argparse
from collections import defaultdict
from html import unescape
import json
import math
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
SITES = 'https://www.dbinfrago.com/web/bahnhoefe/leistungen/stationsnutzung/stationshalt/stationsausstattung'
WFS = 'https://geoviewer.deutschebahn.com/geoviewer-geoserver/wfs'
YEAR = 2026
OUTPUT = ROOT / 'scripts/db-platform-heights.json'

# The simulation's passenger names sometimes differ from DB's station names.
CATALOG_NAMES = {
    '07334:1741': 'Wörth Zügelstraße',
    '08125:1598': 'Weinsberg/Ellhofen Gewerbegebiet',
    '08211:35113': 'Baden-Baden Rebland',
    '08215:1840': 'Ettlingen West',
    '08216:1820': 'Bietigheim (Baden)',
    '08216:32227': 'Bühl (Baden)',
    '08216:35111': 'Sinzheim Nord',
    'k90': 'Karlsruhe Hbf',
}
ISR_NAMES = {
    '07334:1747': ['Germersheim Süd'],
    # Platforms 1/2 and 3 have two distinct operating points.
    '07334:1748': ['Germersheim Mitte', 'Germersheim Mitte (Hoch)'],
    '08125:1598': ['Ellhofen Gewerbegebiet'],
    '08126:19602': ['Cappel'],
    '08216:35112': ['Sinzheim (b Bühl)'],
    '08237:8006': ['Eutingen im Gäu Nord'],
}

# Surveyed, physically separate height sections. OSM platform/edge tags locate
# each section. Require DB to confirm its height on every adjoining track.
# A full track's usable length does not describe any one of these sections.
SECTIONS = {
    # Rastatt
    'r19340913.0': (55, ('2', '3')), 'r3145324.0': (76, ('2', '3')),
    'r3145325.0': (55, ('4', '5a')), 'r19340914.0': (76, ('4', '5a')),
    # Sinsheim Hbf
    'w108130400': (76, ('2', '3')), 'w166419046': (76, ('1',)),
    'w552233805': (55, ('2', '3')), 'w552233806': (55, ('1',)),
    # Karlsruhe-Durlach. Edges w318100243/4 and w1411479710/1.
    'r19381647.0': (55, ('2', '5')), 'r4292305.0': (76, ('2', '5')),
}
# These two polygons carry a local_ref but their individual edges don't.
UNLABELLED_ISLANDS = {
    'w280743035': {'2', '3'},  # Bondorf
    'w127478673': {'1', '2'},  # Schopfloch
}


def fetch(path, url, args):
    if path.exists() and not args.refresh:
        return path.read_text(encoding='utf-8')
    if args.offline:
        raise FileNotFoundError(f'Missing cached DB source: {path}')
    path.parent.mkdir(parents=True, exist_ok=True)
    time.sleep(.2)
    raw = subprocess.check_output([
        'curl', '--fail', '--location', '--silent', '--show-error', '--compressed',
        '--max-time', '45', '--retry', '2', url,
    ]).decode('utf-8')
    if path.suffix == '.json':
        if not json.loads(raw).get('features'):
            raise ValueError(f'No ISR data at {url}')
    elif 'stationsausstattung' not in raw or (path.name != 'index.html' and '<article' not in raw):
        raise ValueError(f'Unexpected DB page at {url}')
    path.write_text(raw, encoding='utf-8')
    return raw


def name_key(name):
    name = re.sub(r' (?:Bahnhof(?:/ZOB)?|ZOB/Bahnhof|Bf\.?)$', '', name)
    return re.sub('[^a-z0-9äöü]', '', name.casefold())


def catalog(index):
    # Only match stations named by InfraGO as DB passenger facilities. The
    # ISR also lists AVG platforms where DB operates just the railway line.
    pages = defaultdict(set)
    pattern = (r'href="[^"]*stationsausstattung/([^"?]*?-(\d+))[^"]*"\s+id="\2"\s*>'
               r'.*?<h3[^>]*>\s*([^<>]*)<span')
    for slug, number, name in re.findall(pattern, index, re.S):
        pages[name_key(unescape(name).strip())].add((number, f'{SITES}/{slug}'))
    if len(pages) < 5000:
        raise ValueError('The DB station catalogue is incomplete')
    return pages


def physical_heights(page, article):
    """Keep actual sections only. Some sites list retired heights at 0 m."""
    body = page.split('<article', 1)[1]
    if not re.match(r'\s+id="[^"]+-' + article + '"', body):
        raise ValueError(f'DB article {article} has moved')
    table = re.search(r'<table\b[^>]*>(.*?)</table>', body, re.S).group(1)
    if not all(word in table for word in ('Gleisnummer', 'Bahnsteighöhe', 'Nettobaulänge')):
        raise ValueError(f'Unexpected DB table in {article}')
    result = defaultdict(set)
    rows = table.split('<tbody>')[1].split('</tbody>')[0]
    for row in re.split(r'<br\s*/?>|</tr\s*>', rows, flags=re.I):
        text = ' '.join(unescape(re.sub('<[^>]*>', ' ', row)).split())
        if not text:
            continue
        match = re.match(r'([^|]+)\|\s*(\d+)\s*cm\s*\|\s*([0-9,]+)\s*m\s*\|', text)
        if not match:
            raise ValueError(f'Unexpected DB row in {article}: {text[:50]}')
        ref, height, built = match.groups()
        if float(built.replace(',', '.')) > 0:
            result[ref.strip()].add(int(height))
    if not result:
        raise ValueError(f'No heights in DB article {article}')
    return result


def wfs_url(layer, station=None):
    params = dict(service='WFS', version='1.1.0', request='GetFeature',
                  typeName='ISR:ISR_V_GEO_' + layer, outputFormat='application/json')
    view = f'LANG:DE;JAHR:{YEAR};'
    if station is None:
        params.update(srsName='EPSG:4326',
                      CQL_FILTER="BBOX(GEOMETRIE_PUNKT,8.0,48.35,9.7,49.5,'EPSG:4326')",
                      propertyName='BST_STELLE_NAME,STEL_ID,BST_RL100,JAHR,BST_STELLENART,'
                                   'ALG_REGELBAHNST_HOEHEN,GEOMETRIE_PUNKT')
        view += 'STRECKENAUSWAHL:DB Strecken'
    else:
        view += f'STEL_ID:{station}'
    return WFS + '?' + urlencode(dict(params, viewParams=view))


def sites_by_name(raw):
    records = json.loads(raw)
    if int(records['totalFeatures']) != len(records['features']):
        raise ValueError('Truncated ISR station list')
    index = defaultdict(set)
    for feature in records['features']:
        p = feature['properties']
        if p['JAHR'] != YEAR:
            raise ValueError('Wrong timetable year in ISR station list')
        name = name_key(p['BST_STELLE_NAME'])
        for lon, lat in feature['geometry']['coordinates']:
            index[name].add((lat, lon, p['STEL_ID']))
    return index


def platform_records(index, sid, station, args, sources):
    name, lat, lon = station[:3]
    groups = ISR_NAMES.get(sid, [name, CATALOG_NAMES.get(sid, name)])
    result = defaultdict(list)
    ids = set()
    for group in groups:
        matches = {k for y, x, k in index[name_key(group)]
                   if math.hypot((lat-y)*111100, (lon-x)*73100) < 250}
        if sid in ISR_NAMES and len(matches) != 1:
            raise ValueError(f'Missing or ambiguous ISR station: {group}')
        ids.update(matches)
    if len(ids) != len(ISR_NAMES.get(sid, [name])):
        raise ValueError(f'Unconfirmed ISR location for {sid} {name}: {ids}')
    for k in sorted(ids):
        url = wfs_url('BAHNSTEIG_ISR', k)
        sources.append(url)
        response = json.loads(fetch(args.cache / 'isr' / f'{k}.json', url, args))
        if int(response['totalFeatures']) != len(response['features']):
            raise ValueError(f'Truncated ISR report at {url}')
        for feature in response['features']:
            p = feature['properties']
            if p['INFRASTRUKTURBETREIBER'] != 'DB InfraGO AG' and p['INFRASTRUKTURBETREIBER__CODE'] != '0080':
                continue
            result[p['GLEISNUMMER__VERKEHR']].append(p)
    return result


def dimensions(platform, refs, heights, records):
    key = platform['osm']
    if key in SECTIONS:
        height, tracks = SECTIONS[key]
        if (refs and refs != set(tracks)) or not all(height in heights.get(t, ()) for t in tracks):
            raise ValueError(f'Recheck DB heights for section {key}')
        return {'height': height}
    if not refs or not refs.issubset(heights):
        return None
    values = set().union(*(heights[t] for t in refs))
    if len(values) != 1:
        return None
    # ISR system classes can differ from actual construction heights. A
    # difference *between sides* (Germersheim) rules out one common plane.
    systems = {str(row['SYSTEMHÖHE_IN_CM']) for t in refs for row in records[t]
               if str(row['SYSTEMHÖHE_IN_CM']).isdigit()}
    if len(systems) > 1:
        return None
    height, = values
    if not 10 <= height <= 100:
        raise ValueError(f'Check height at {key}')
    result = {'height': height}
    lengths = {}
    for t in sorted(refs):
        options = {str(row['MAX__BAHNSTEIGNUTZLAENGEN_IN_M']) for row in records[t]}
        if len(options) == 1:
            value = options.pop()
            if value.isdigit() and int(value) > 0:
                lengths[t] = int(value)
    if len(lengths) == len(refs) and len(set(lengths.values())) == 1:
        result['length'] = next(iter(lengths.values()))
    elif lengths:
        result['lengths'] = lengths
    return result


def assign(platforms, heights, records, avg):
    # Keep separate DB track labels such as 5a/5b. Join section suffixes
    # only if the DB table itself lists a single passenger track instead.
    def track(r):
        return r if r in heights else re.sub('[ab]$', '', r)

    refs = {}
    for p in platforms:
        key = p['osm']
        labels = {track(r) for _, r in p['edges'] if r}
        refs[key] = labels or UNLABELLED_ISLANDS.get(key, set())
    used = set().union(*refs.values())
    remaining = set(heights) - used
    result = {}
    for p in platforms:
        key = p['osm']
        if key in avg:
            continue
        tracks = refs[key]
        # With no remaining DB edge a temporary stop like Karlsruhe West's
        # Behelfsbahnsteig cannot inherit a different platform's dimensions.
        if not tracks and remaining and len({frozenset(heights[t]) for t in remaining}) == 1:
            tracks = remaining
        spec = dimensions(p, tracks, heights, records)
        if spec:
            if not refs[key]:
                # Only a common length is safe on truly unnumbered slabs.
                spec.pop('lengths', None)
            result[key] = spec
    return result


def load(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))['stops']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path, help='local cache for official HTML and WFS responses')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--offline', action='store_true', help='never contact DB')
    mode.add_argument('--refresh', action='store_true', help='replace cached source files')
    parser.add_argument('--check', action='store_true', help='verify instead of replacing the catalogue')
    args = parser.parse_args()
    stations = load('src/data/network-data.json')
    outlines = load('src/data/regional-platforms-data.json')
    avg = load('scripts/avg-platform-heights.json')
    pages = catalog(fetch(args.cache / 'sites/index.html', SITES, args))
    url = wfs_url('BETRIEBSSTELLEN_PUNKT')
    sites = sites_by_name(fetch(args.cache / 'facilities.json', url, args))
    sources, stops = {}, {}
    for sid, stop in outlines.items():
        name = CATALOG_NAMES.get(sid, stations[sid][0])
        options = pages.get(name_key(name))
        if not options:
            continue
        if len(options) != 1:
            raise ValueError(f'Ambiguous DB station name: {name}')
        number, address = next(iter(options))
        sources[sid] = [address]
        page = fetch(args.cache / 'sites' / f'{number}.html', address, args)
        heights = physical_heights(page, number)
        records = platform_records(sites, sid, stations[sid], args, sources[sid])
        mapped = assign(stop['platforms'], heights, records, avg.get(sid, {}))
        if mapped:
            stops[sid] = mapped

    source = (f'DB InfraGO AG, Bahnsteighöhen: {SITES} | Maximale Bahnsteignutzlängen {YEAR}: '
              f'{WFS}?service=WFS&version=1.1.0&request=DescribeFeatureType&typeName=ISR:ISR_V_GEO_BAHNSTEIG_ISR')
    output = {'source': source, 'stops': stops}
    if args.check:
        if json.loads(OUTPUT.read_text(encoding='utf-8')) != output:
            raise SystemExit('DB platform catalogue is out of date')
    else:
        (args.cache / 'source-urls.json').write_text(json.dumps(sources, indent=2), encoding='utf-8')
        OUTPUT.write_text(json.dumps(output, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    specs = [spec for stop in stops.values() for spec in stop.values()]
    print(f'{len(sources)} official DB entries, {len(stops)} matched stations, {len(specs)} sections, '
          f'{sum("length" in s for s in specs)} common lengths, '
          f'{sum(len(s.get("lengths", {})) for s in specs)} side-specific lengths')


if __name__ == '__main__':
    main()
