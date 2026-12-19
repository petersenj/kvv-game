"""Create direction-specific KVV terminal tracks from OSM route relations.

Input is the same Karlsruhe .osm.pbf and projected way cache as rails.py.
Source © OpenStreetMap contributors (ODbL), Geofabrik 2026-12-11.
Only ordered, node-connected rails are accepted. Markers are front couplers,
in metres from the relation endpoints, matched to the boarding edges.
"""
import argparse
import math
import pickle
from pathlib import Path
import orjson
import osmium
from shapely.geometry import LineString, Point
from shapely.ops import substring

SRC=Path(__file__).resolve().parents[1]/'src/data'
OUTPUT=SRC/'terminal-rails.json'
# neighbour, inbound and outbound relations, shared deadhead track ways,
# front positions, join distance in the original undirected approach
SITES={
    'k18':('k17',176700,176607,[],-25,-25,196),
    # Tram 8 and 18 share the outer track. Its relation boundary is
    # 34.75 m west of that of track 1, but the two stop marks line up.
    'k18/2':('k17',175191,175190,[],9.75,9.75,196),
    'k240':('k239',174425,174426,[],-20,-20,130),
    'k314':('k313',165332,165331,[],-2,-2,143),
    'k308':('k307',165331,165332,[],-9,-9,435),
    'k611':('k610',174631,174632,[],-9,128,134),
    # Line 6 uses the curved platform on the north side of Tivoliplatz.
    # The last door is still beside the kerb when the front has reached
    # the western end of the platform, 6 m past the relation boundary.
    'k84':('k98',18925146,18931612,[],6,6,145),
    '08215:1157':('08215:1156',169137,169136,[],15,15,134),
    '08215:1501':('08215:1500',177452,177453,[],-16,-16,151),
    'k13':('k7009',176607,176700,[445996344,445996345],17,149,168),
    'k3012':('k411',6061799,6061800,[428936254,156776885],14,39,132),
    'k4500':('k4492',174426,174425,[],17,17,166),
    '08215:32296':('08215:32052',177453,177452,[],7,7,160)
}

def source(area):
    wanted={x for site in SITES.values() for x in site[1:3]}
    relations={}
    files=osmium.FileProcessor(str(area/'karlsruhe.osm.pbf'))
    for rel in files.with_filter(osmium.filter.EntityFilter(osmium.osm.RELATION)):
        if rel.id in wanted:
            relations[rel.id]=[m.ref for m in rel.members if m.type=='w' and m.role in ('','forward','backward')]
    # Locally extracted UTM coordinates, built directly from the input PBF.
    with open(area/'karlsruhe.osm.allways','rb') as f:
        ways={k:p for k,r,u,s,p in pickle.load(f) if r in ('tram','light_rail','rail')}
    return relations,ways

def ordered(ways,ids,reverse=False):
    edges=[ways[k] for k in ids if k in ways]
    if reverse:edges.reverse()
    if edges[0][0][0] in [edges[1][0][0],edges[1][-1][0]]:edges[0]=edges[0][::-1]
    out=edges[0].copy()
    for points in edges[1:]:
        if out[-1][0]==points[-1][0]:points=points[::-1]
        if out[-1][0]!=points[0][0]:break
        out.extend(points[1:])
        if len(out)>380:break
    return out

def coords(line):
    return [[round(x,2),round(z,2)] for x,z in line.coords]

def harbour(rail,ways,ref):
    # Rheinhafen. The loop proper (3) and the two departures (4 and 2)
    # share the approach and the points on Honsellstraße. Relation
    # 22230288 passes the join between its last and first ways on 4.
    # The outer return via 2 is a separate connected chain for line 17.
    entry=[849209674,444297015]
    route=[444297017,849209671,397790495] if ref==4 else [1091644393,100118000,397790496,849209673]
    p=ordered(ways,entry+[100100835]+route+[97387431])
    assert p[0]==ways[entry[0]][0] and p[-1]==ways[97387431][-1]
    full=LineString([q[1:] for q in p])
    incoming=LineString([q[1:] for q in ordered(ways,entry)])
    outgoing=LineString([q[1:] for q in ways[97387431]])
    join=102
    point=LineString(rail['k58/k501'][::-1]).interpolate(join)
    start=incoming.project(point)
    end=full.length-outgoing.length+outgoing.project(point)
    mark=full.project(Point(-3711.93,-1379.0) if ref==4 else Point(-3715.58,-1376.1))
    assert 255<mark-start<265 and 82<end-mark<91
    return {'previous':'k58','next':'k58','join':join,'ref':str(ref),
            'arrive':coords(substring(full,mark,start)),'leave':coords(substring(full,mark,end)),
            'link':[],'length':0,'relations':[22230288] if ref==4 else []}

def europahalle(rail,ways):
    # GTFS de:08212:605:3:3 lies on the separate turning loop north of
    # the main station. Both switches split an existing through way.
    loop=ways[161074838]
    inbound=ordered(ways,[534077074,534077075])
    outbound=ways[3531927]
    entry=next(i for i,p in enumerate(inbound) if p[0]==loop[0][0])
    exit=next(i for i,p in enumerate(outbound) if p[0]==loop[-1][0])
    def line(points):
        return LineString([p[1:] for p in points])
    a,b=inbound[:entry+1],outbound[exit:]
    full=line(a+loop[1:]+b[1:])
    join=201
    point=LineString(rail['k604/k605'][::-1]).interpolate(join)
    mark=full.project(Point(-1568.04,371.91))
    start=line(a).project(point)
    end=full.length-line(b).length+line(b).project(point)
    assert 218<mark-start<221 and 73<end-mark<76
    return {'previous':'k604','next':'k604','join':join,'ref':'3',
            'arrive':coords(substring(full,mark,start)),'leave':coords(substring(full,mark,end)),
            'link':[],'length':0,'relations':[]}

def rheinberg(rail,ways):
    # S2 detours turn at Knielingen Rheinbergstraße. The GTFS split is
    # at arrival on track 1 and at departure on track 3. The loop connects
    # to an interior node of the mainline way towards Wörth.
    loop=ways[183800592]
    inbound=ordered(ways,[532568286,1294951570,325504554])
    entry=next(i for i,p in enumerate(inbound) if p[0]==loop[0][0])
    outbound=ordered(ways,[1359568341,532568288,325504524])
    assert loop[-1][0]==outbound[0][0]
    def line(points):
        return LineString([p[1:] for p in points])
    incoming=inbound[:entry+1]
    full=line(incoming+loop[1:]+outbound[1:])
    join=151
    point=LineString(rail['k107/k106']).interpolate(join)
    start=line(incoming).project(point)
    end=full.length-line(outbound).length+line(outbound).project(point)
    arrival=full.project(Point(-4520.48,-3596.64))
    departure=full.project(Point(-4484.79,-3547.22))
    assert 180<arrival-start<183 and 171<departure-arrival<174 and 119<end-departure<122
    return {'previous':'k106','next':'k106','join':join,
            'arrive':coords(substring(full,arrival,start)),
            'leave':coords(substring(full,departure,end)),
            'link':coords(substring(full,arrival,departure)),
            'length':round(departure-arrival,2),'relations':[]}

def check(data):
    entries={**data,'k18/2':data['k18']['second'],'k501/2':data['k501']['alternate']}
    for k,item in entries.items():
        for arm in ['arrive','leave']:
            p=item[arm]
            assert len(p)>=2 and LineString(p).length>45
            assert all(math.isfinite(x) for pair in p for x in pair)
        if item['link']:
            assert item['arrive'][0]==item['link'][0]
            assert item['leave'][0]==item['link'][-1]
            assert abs(LineString(item['link']).length-item['length'])<.1
        else:assert item['arrive'][0]==item['leave'][0]
    assert set(entries)==set(SITES)|{'k501','k501/2','k605','k107'}
    for k in ['k18','k501']:
        first,second=entries[k],entries[k+'/2']
        assert 4 < math.dist(first['arrive'][0],second['arrive'][0]) < 4.75
        for arm in ['arrive','leave']:
            assert first[arm][-1]==second[arm][-1]
            assert set(map(tuple,first[arm][:-1])).intersection(map(tuple,second[arm][:-1]))

def main(area):
    rail=orjson.loads((SRC/'rail-data.json').read_bytes())
    relations,ways=source(area)
    data={}
    for berth,(b,rin,rout,bridge,arrival,departure,join) in SITES.items():
        k=berth.split('/')[0]
        p=ordered(ways,relations[rin],True)
        q=ordered(ways,relations[rout])
        middle=[p[0]]
        for way in bridge:
            points=ways[way]
            if middle[-1][0]==points[-1][0]:points=points[::-1]
            assert middle[-1][0]==points[0][0],(k,way)
            middle.extend(points[1:])
        assert middle[-1][0]==q[0][0],k
        raw=LineString(rail[k+'/'+b] if k+'/'+b in rail else rail[b+'/'+k][::-1])
        point=raw.interpolate(join)
        # Turmberg lies on a one-way street circuit. Only the departing
        # trams use the railway via Karl-Weysser-Straße.
        following='k19' if k=='k18' else b
        other=point
        if following!=b:
            path=rail[k+'/'+following] if k+'/'+following in rail else rail[following+'/'+k][::-1]
            other=LineString(path).interpolate(join)
        inp=LineString([v[1:] for v in p])
        out=LineString([v[1:] for v in q])
        full=LineString([v[1:] for v in p[::-1]+middle[1:]+q[1:]])
        a=inp.length+arrival
        d=full.length-out.length+departure if bridge else inp.length+departure
        start=inp.length-inp.project(point)
        end=full.length-out.length+out.project(other)
        assert start<a<=d<end,(k,a,d,start,end)
        assert max(point.distance(inp),other.distance(out))<=5,(k,point)
        meta={'previous':b,'next':following,'join':join,'arrive':coords(substring(full,a,start)),
              'leave':coords(substring(full,d,end)),
              'link':coords(substring(full,a,d)) if d>a else [],
              'length':round(d-a,2),'relations':[rin,rout]}
        if berth=='k18/2':data[k]['second']=meta
        else:data[k]=meta
        print(berth,'arrival',round(a-start),'turn',round(d-a),'departure',round(end-d))
    data['k501']=harbour(rail,ways,4)
    data['k501']['alternate']=harbour(rail,ways,2)
    data['k605']=europahalle(rail,ways)
    data['k107']=rheinberg(rail,ways)
    check(data)
    OUTPUT.write_bytes(orjson.dumps(data))

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('area',type=Path,nargs='?')
    args.add_argument('--check',action='store_true')
    ns=args.parse_args()
    if ns.check:check(orjson.loads(OUTPUT.read_bytes()))
    elif ns.area:main(ns.area)
    else:args.error('Pass the directory used for rails.py or --check')

