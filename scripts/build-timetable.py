"""Build the offline departure board index from the local KVV GTFS archive.

Run python3 scripts/build-timetable.py raw-data/kvv.zip after the network
import. Timetables include service exceptions and dates beyond midnight.
No live data or external services are used in the simulator.
"""
import argparse
import base64
from collections import defaultdict
import csv
from datetime import date,timedelta
import io
import itertools
import json
from pathlib import Path
import re
import runpy
import zipfile
import zlib

ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'src/data/timetable-data.json'
# Share the platform importer's station ID handling and local aliases.
codes=runpy.run_path(str(ROOT/'scripts/build-platform-codes.py'))
NETWORK=codes['NETWORK']
station_id=codes['key']


def parse(text):
    return date(int(text[:4]),int(text[4:6]),int(text[6:8]))


def calendar(read,start,days):
    weekdays=('monday','tuesday','wednesday','thursday','friday','saturday','sunday')
    masks=defaultdict(int)
    for row in read('calendar'):
        lo=max(0,(parse(row['start_date'])-start).days)
        hi=min(days,(parse(row['end_date'])-start).days+1)
        for i in range(lo,hi):
            if row[weekdays[(start.weekday()+i)%7]]=='1':
                masks[row['service_id']]|=1<<i
    for row in read('calendar_dates'):
        i=(parse(row['date'])-start).days
        if 0<=i<days:
            if row['exception_type']=='1':
                masks[row['service_id']]|=1<<i
            elif row['exception_type']=='2':
                masks[row['service_id']]&=~(1<<i)
    return masks


def minute(clock):
    # GTFS allows service times such as 25:17 on the preceding day.
    h,m,_=clock.split(':')
    return int(h)*60+int(m)


def index(table,value):
    return table.setdefault(value,len(table))


def build(archive):
    def text(name):
        return io.TextIOWrapper(archive.open(name+'.txt'),encoding='utf-8-sig',newline='')
    def read(name):
        return csv.DictReader(text(name))
    info=next(read('feed_info'))
    version=info['feed_version']
    if version!=NETWORK['version']:
        raise ValueError(f'GTFS {version} does not match the network version {NETWORK["version"]}')
    start=parse(info['feed_start_date'])
    days=(parse(info['feed_end_date'])-start).days+1
    initial=max(0,min(days-1,(parse(version)-start).days))
    calendars=calendar(read,start,days)
    routes=[r for r in read('routes') if r['agency_id'] in ('01','02') and r['route_type'] in ('0','2')]
    lines={r['route_id']:r['route_short_name'] for r in routes}
    colours={r['route_short_name']:['#'+r['route_color'],'#'+(r['route_text_color'] or 'ffffff')]
             for r in routes if r['route_color']}
    trips={t['trip_id']:(lines[t['route_id']],t['trip_headsign'].strip(),calendars[t['service_id']])
           for t in read('trips') if t['route_id'] in lines}
    ids=sorted({re.sub(r'^(k\d+)[wens]$',r'\1',k) for k in NETWORK['stops']})
    stations={k:i for i,k in enumerate(ids)}
    refs={'':0}
    stops={}
    for s in read('stops'):
        key=station_id(s)
        if key in stations:
            ref=codes['platform_code'](s).strip()
            stops[s['stop_id']]=(stations[key],index(refs,ref),s['stop_name'])

    patterns=defaultdict(lambda:defaultdict(int))
    targets={}
    seen=set()
    skipped=set()
    visits=0
    # This KVV export groups stop_times by trip. Read one group at a time
    # to avoid retaining the bus records or millions of stop tuples in RAM.
    visits_csv=csv.reader(text('stop_times'))
    header=next(visits_csv)
    cols=[header.index(k) for k in ('stop_sequence','stop_id','departure_time','arrival_time',
                                   'stop_headsign','pickup_type')]
    trip_col=header.index('trip_id')
    rail_rows=(row for row in visits_csv if row[trip_col] in trips)
    for trip,group in itertools.groupby(rail_rows,lambda row:row[trip_col]):
        if trip in seen:
            raise ValueError('Reorder stop_times.txt by trip_id before packing the timetable')
        seen.add(trip)
        line,headsign,mask=trips[trip]
        if not mask:
            continue
        sequence=[]
        for row in group:
            seq,key,departure,arrival,sign,pickup=(row[c]for c in cols)
            if key not in stops:
                skipped.add(key)
                continue
            station,ref,name=stops[key]
            sequence.append((int(seq),station,ref,minute(departure or arrival),sign,pickup,name))
        sequence.sort()
        if len(sequence)<2:
            continue
        base=sequence[0][3]
        path=[]
        last=sequence[-1][-1]
        for i,(_,station,ref,at,sign,pickup,name) in enumerate(sequence):
            target=(sign.strip() or headsign or last).removeprefix(line+' ').strip()
            # Keep pass-through stops for direction matching. A drop-off only
            # or final visit never becomes a departure on a passenger board.
            board=i<len(sequence)-1 and pickup!='1'
            dest=index(targets,target) if board else -1
            visits+=int(board)
            path.extend((station,ref,at-base,dest))
        # Identical runs can be repeated under different calendar IDs. Union
        # their actual dates, and store the sequence + offsets just once.
        patterns[line,tuple(path)][base]|=mask
    if skipped:
        raise ValueError('Unmapped rail stops: '+str(sorted(skipped)[:8]))
    if not patterns:
        raise ValueError('No matching services in GTFS archive')
    masks={}
    groups=[]
    runs=0
    for (line,path),times in sorted(patterns.items()):
        departures=[]
        for at,mask in sorted(times.items()):
            departures.extend((at,index(masks,mask)))
            runs+=1
        groups.append([line,path,departures])
    encoded=[base64.b64encode(mask.to_bytes((days+7)//8,'little')).decode() for mask in masks]
    packed={'stations':ids,'refs':list(refs),'targets':list(targets),'masks':encoded,'groups':groups}
    contents=json.dumps(packed,ensure_ascii=False,separators=(',',':')).encode()
    payload=base64.b64encode(zlib.compress(contents,9)).decode()
    print(len(trips),'trips,',visits,'boarding events,',len(patterns),'patterns,',runs,'distinct departures')
    print(len(masks),'calendars,',days,'days,',len(ids),'station groups,',len(targets),'headsigns')
    print('Simulation start',start+timedelta(days=initial),'08:12')
    return {'version':version,'source':info['feed_publisher_name'],'start':start.isoformat(),
            'days':days,'initial':initial,'colours':colours,'payload':payload}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data/kvv.zip'))
    args=parser.parse_args()
    with zipfile.ZipFile(args.source) as archive:
        data=build(archive)
    OUTPUT.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(OUTPUT.name,OUTPUT.stat().st_size,'bytes')
