"""Match AVG's October 2026 station list to surveyed platform faces.

Use after building the station polygons. Run build-platforms.py --dimensions
to merge the small numeric catalogue into the standalone simulator.
"""
from pathlib import Path
import orjson
import re
import sys
import pypdf

SOURCE = 'https://www.avg.info/fileadmin/user_upload/avg/Dateien/Geschaeftskunden/Infrastruktur/AVG_Stationen_Ausstattungsmerkmale_Stand_261013.pdf'
ROOT = Path(__file__).resolve().parents[1]
stops = orjson.loads((ROOT/'src/data/network-data.json').read_bytes())['stops']
platforms = orjson.loads((ROOT/'src/data/regional-platforms-data.json').read_bytes())['stops']


def parse(text):
    stations = {}
    row = None
    for raw in text.splitlines():
        line = ' '.join(raw.split()).replace(' cm','cm')
        if 'Strecken' in line or 'Stationsname' in line:
            row = None
        if 'cm' not in line or ' m' not in line:
            continue
        result = re.search(r'^(.*?) \d{5} (?:.*?) K\d (.+)',line)
        if result:
            name,line = result.groups()
            row = stations.setdefault(name,{})
        elif row is None:
            continue
        # A combined height/length (Gernsbach) has no reliable position
        # for its transition, and cannot be assigned to an entire face.
        m = re.match(r'(\d+(?:(?:\+| bis | und )\d+)?) (\d+)cm (\d+(?:,\d+)?) m',line)
        if not m:
            continue
        a,h,d = m.groups()
        if 'bis' in a:
            start,end = map(int,a.split(' bis '))
            ids = list(map(str,range(start,end+1)))
        else:
            ids = re.split(r'\+| und ',a)
        for k in ids:
            row.setdefault(k,[]).append((int(h),float(d.replace(',','.'))))
    return stations


def norm(value):
    value=value.lower().replace("str.","straße").replace("ß","ss").replace("bahnhof","")
    value=re.sub(r' \([a-z .üöä]+\)|(^karlsruhe |^ka |^bad wildbad |^bb )',' ',value)
    return re.sub('[^a-z0-9äöü]','',value)

lookup={
    'Langensteinbach St. Babara':'08215:1404',
    'Ettlingen Erbprinz':'08215:1223',
    'Bruchsal Gewerbliches Bildungszentrum':'08215:1855',
    'Ubstadt Salzbrunnen':'08215:32001',
    'Unteröwisheim M.Luther-Str.':'08215:32002',
    'Ubstadt Uhlanstr.':'08215:32603',
    'Grötzingen Oberausstr. Hoch':'k1525',
    'Grötzingen Oberausstr. Tief':'k1525',
    'Rinklingen':'de:08215:1550:1:1',
    'Bad Rotenfels (Rotherma)':'08216:34762',
    'Freudenstadt Schulzentrum/Panoramabad':'08237:32983',
    'Freudenstadt Industriegebiet':'08237:1048',
    'Remchingen (Wilferdingen-Singen) AVG':'08236:1794',
    'Eyachbrücke':'08236:1493',
    'Bad Wildbad':'08235:8960',
    'Gernsbach':'08216:32142',
    'Neckarsulm (AVG)':'08125:620'
}
def match(name):
    if name in lookup:return lookup[name]
    matches=[key for key in platforms if norm(stops[key][0])==norm(name)]
    if len(matches)==1:return matches[0]


# Several OSM names use the public platform code instead of the
# engineering track number. Paired side platforms delimit the same track.
aliases = {
    '08215:31002': {'11':'111'},
    'k1600': {'1':'11','2':'12'},
    '08215:2008': {'1':'21','2':'22'},
}
shared = {
    # Two faces with a separate lower outer boarding pad. Match the island
    # to its used through edge. This does not model a cross slope.
    'w150824904': '3', 'w69067103': '3', 'w69067107': '2',
    'w175708383': '2', 'w175708386': '1',
}
same_height = {'08215:1223','08215:1235','08125:1110'}


def catalogue(records):
    entries = {}
    for name,rows in records.items():
        key = match(name)
        if key and rows:
            entries.setdefault(key,{}).update(rows)
    result = {}
    for k,rows in entries.items():
        for p in platforms[k]['platforms']:
            if p['osm'] in shared:
                refs = {shared[p['osm']]}
            else:
                refs = {aliases.get(k,{}).get(v,v) for _,v in p['edges'] if v}
            if not refs and any(ref for q in platforms[k]['platforms'] for _,ref in q['edges']):
                # Do not assume that a short ramp in the same OSM multipolygon
                # is a full boarding face.
                if max(max(t)-min(t) for t in zip(*p['outline'])) < 14:
                    continue
            assigned = bool(refs)
            if not refs or k in same_height and not refs.issubset(rows):
                refs = set(rows)
            matched = {ref for ref in refs if ref in rows}
            if not matched and p['height'] != .76:
                matched = {re.sub('[ab]$', '',r) for r in refs}.intersection(rows)
            values = [v for ref in sorted(matched) for v in rows[ref]]
            heights = {h for h,_ in values if h}
            if len(heights)!=1:
                continue
            height = heights.pop()
            if p['height']==.76 and height!=76:
                continue
            data = {'height':height}
            lengths = {d for h,d in values}
            if len(lengths)==1 and matched==refs and (assigned or len(rows)==1):
                data['length'] = lengths.pop()
            elif assigned and matched==refs and len(matched)>1:
                data['lengths'] = {ref:rows[ref][0][1] for ref in sorted(matched) if len(rows[ref])==1}
            result.setdefault(k,{})[p['osm']] = data
    return result


if __name__ == '__main__':
    text = '\n'.join(p.extract_text(extraction_mode='layout') for p in pypdf.PdfReader(sys.argv[1]).pages)
    records = parse(text)
    assert 'Ausstattungsmerkmale der AVG Stationen' in text and len(records)==192
    result = catalogue(records)
    assert result['k1700']['w160796701']['height']==38
    assert result['k1700']['w160796698']['height']==55
    assert result['k1210']['w150824904']['height']==38
    assert result['08215:1231']['w289565553']['height']==15
    output = {'source':SOURCE,'stops':result}
    (ROOT/'scripts/avg-platform-heights.json').write_bytes(orjson.dumps(output, option=orjson.OPT_INDENT_2))
    print(len(result),'AVG stations,',sum(len(p) for p in result.values()),'mapped platform sections')
