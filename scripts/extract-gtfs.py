"""Convert the KVV CC0 GTFS download to compact ordered line patterns for review."""
import csv, io, json, zipfile, sys, collections
z=zipfile.ZipFile(sys.argv[1])
def read(k): return csv.DictReader(io.TextIOWrapper(z.open(k+'.txt'),encoding='utf-8-sig'))
routes={r['route_id']:r['route_short_name'] for r in read('routes') if r['route_type'] in ('0','2') and r['agency_id'] in ('01','02')}
trips={r['trip_id']:r['route_id'] for r in read('trips') if r['route_id'] in routes}
stops={s['stop_id']:s for s in read('stops')}
order=collections.defaultdict(list)
for s in read('stop_times'):
    trip=s['trip_id']
    if trip not in trips: continue
    sid=stops[s['stop_id']]['parent_station'] or s['stop_id']
    order[trip].append((int(s['stop_sequence']),sid))
patterns={line:collections.Counter() for line in routes.values()}
for trip,data in order.items():
    line=routes[trips[trip]]
    path=tuple(p[1] for p in sorted(data))
    patterns[line][path]+=1
coords={k:[s['stop_name'],float(s['stop_lat']),float(s['stop_lon'])] for k,s in stops.items()}
with open(sys.argv[2],'w') as f:json.dump(dict(version=next(read('feed_info'))['feed_version'],patterns={k:v.most_common() for k,v in patterns.items()},coords=coords),f)
