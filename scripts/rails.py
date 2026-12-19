"""Reconstruct local rail corridors from public OpenStreetMap ways and KVV stop pairs."""
import sys, os, math, pickle, heapq
from pathlib import Path
import orjson,osmium
from pyproj import Transformer
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString,Point
from shapely import STRtree
import networkx as nx
area=Path(sys.argv[1])
project=Transformer.from_crs(4326,25832,always_xy=True).transform
def xyz(lon,lat):
    x,y=project(lon,lat)
    return x-456000,5428000-y
def extract(src):
    dst=src.with_suffix('.allways' if 'karlsruhe' in src.name else '.ways')
    if dst.exists():return pickle.load(open(dst,'rb'))
    result=[]
    railway=osmium.filter.TagFilter(*[('railway',k) for k in ('light_rail','rail','tram','construction','disused','abandoned')])
    for w in osmium.FileProcessor(str(src)).with_locations().with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(railway):
        if not w.nodes or not w.nodes[0].location.valid():continue
        if w.tags.get('railway') in ('construction','disused','abandoned') and w.tags.get('construction',w.tags.get('disused:railway')) not in ('tram','rail','light_rail'):continue
        if not (7.99<w.nodes[0].lon<9.70 and 48.26<w.nodes[0].lat<49.48):continue
        p=[(n.ref,*xyz(n.lon,n.lat)) for n in w.nodes if n.location.valid()]
        if len(p)<2:continue
        result.append((w.id,w.tags.get('railway'),w.tags.get('tunnel')=='yes',w.tags.get('service'),p))
    pickle.dump(result,open(dst,'wb'))
    print(src.name,len(result),'ways',flush=True)
    return result
ways={}
for f in sorted(area.glob('*.osm.pbf'),key=lambda f:f.name!='karlsruhe.osm.pbf'):
    for w in extract(f):ways[w[0]]=w
net=orjson.loads(Path('src/data/network-data.json').read_bytes())
stations=net['stops']
coords={k:xyz(v[2],v[1]) for k,v in stations.items()}
# The parent of Betriebshof West is a point in the yard. The arrival
# stopping place is OSM node 9997944891, IFOPT de:08212:990:0:1.
if 'k990' in coords:coords['k990']=(-4518.37,-2278.77)
operational=set(net.get('technical',[]))
underground={'du','kr','ka','py','ko','et','eu'}
g=nx.Graph()
nodes={};segments=[];geo=[]
for wid,kind,under,service,points in ways.values():
    for a,b in zip(points,points[1:]):
        ia,ib=a[0],b[0];pa=a[1:];pb=b[1:]
        if ia==ib or pa==pb:continue
        nodes[ia]=pa;nodes[ib]=pb
        length=math.dist(pa,pb)
        weight=length*(1.9 if service in ('siding','spur','yard') else 1)
        g.add_edge(ia,ib,weight=weight)
        segments.append((ia,ib,kind,under,service))
        geo.append(LineString((pa,pb)))
tree=STRtree(geo)
def candidates(k):
    x,z=coords[k]
    p=Point(x,z)
    opts=[]
    for i in tree.query(p.buffer(145)):
        a,b,kind,under,service=segments[i]
        if k=='k802' and kind=='rail':continue
        if k in underground and (kind=='rail' or not under):continue
        q=geo[i].interpolate(geo[i].project(p))
        d=q.distance(p)
        if d>145:continue
        score=d+(50 if under and k not in underground else 0)
        if service=='yard' and k not in operational:score+=70
        if kind=='rail' and k.startswith('k') and k not in ['k801','k90','k89','k1201','k802']:score+=10
        opts.append((score,i,q.coords[0]))
    opts.sort()
    out=[]
    for d,i,p in opts:
        if len(out)>=12 or d>opts[0][0]+29:break
        if not any(math.dist(q,p)<.12 for _,_,q in out):out.append((d,i,p))
    return out
opts={k:candidates(k) for k in coords}
def through_route(a,b):
    """Keep the incoming direction in the search state at a switch.

    The geographically shortest link from Heilbronn Hbf to Trappensee
    crosses a facing turnout backwards. The run around the north curve
    is longer but follows the through railway without a change of ends.
    """
    costs,parents,queue={},{},[]
    def push(d,u,v,prior):
        if d>=costs.get((u,v),math.inf):return
        costs[u,v]=d;parents[u,v]=prior
        heapq.heappush(queue,(d,u,v))
    for d,i,p in opts[a]:
        for j in segments[i][:2]:
            push(math.dist(p,nodes[j])+3*d,-1,j,p)
    ends={}
    for d,i,p in opts[b]:
        for j in segments[i][:2]:
            ends.setdefault(j,[]).append((3*d+math.dist(p,nodes[j]),p))
    best=math.inf
    while queue:
        cost,u,v=heapq.heappop(queue)
        if cost>=best:break
        if cost>costs[u,v]:continue
        prior=nodes[u] if u!=-1 else parents[u,v]
        x,z=nodes[v]
        def forward(q):
            return (x-prior[0])*(q[0]-x)+(z-prior[1])*(q[1]-z)>=.65*math.dist(prior,nodes[v])*math.dist(nodes[v],q)
        for final,q in ends.get(v,[]):
            if cost+final<best and forward(q):
                last=(u,v,q);best=cost+final
        for w in g[v]:
            if w!=u and forward(nodes[w]):
                push(cost+g[v][w]['weight'],v,w,(u,v))
    if best==math.inf:return []
    u,v,q=last
    path=[q,nodes[v]]
    while u!=-1:
        path.append(nodes[u]);u,v=parents[u,v]
    path.append(parents[u,v])
    return list(LineString(path[::-1]).simplify(.32,preserve_topology=False).coords)
def find(a,b):
    if not opts[a] or not opts[b]:return []
    if {a,b}=={'08121:26','08121:8170'}:return through_route(a,b)
    for k in [a,b]:
        for d,i,p in opts[k]:
            u,v,*_=segments[i]
            for j in [u,v]:
                weight=math.dist(p,nodes[j])+d*(32 if k in operational else 3)
                if g.has_edge(k,j) and g[k][j]['weight']<weight:continue
                g.add_edge(k,j,weight=weight,proj=p)
    try:
        path=nx.shortest_path(g,a,b,weight='weight')
        pts=[g[a][path[1]]['proj']]+[nodes[i] for i in path[1:-1]]+[g[b][path[-2]]['proj']]
        line=LineString(pts).simplify(.32,preserve_topology=False)
        return list(line.coords)
    except nx.NetworkXNoPath:return []
    finally:
        g.remove_nodes_from([a,b])
historical=area/'old'/'paths.json'
old=orjson.loads(historical.read_bytes()) if historical.exists() else {}
paths={}; endpoints={k:[] for k in stations};fallback=[]
for key,ids in [*net['lines'].items(),*net.get('returns',{}).items()]:
    for a,b in zip(ids,ids[1:]):
        # These legs have separate running rails. Keep them out of the
        # median that joins ordinary stops on their neighbours' centreline.
        if a.startswith('special:') or b.startswith('special:'):continue
        if (b,a) in paths or (a,b) in paths:continue
        pts=find(a,b)
        direct=math.dist(coords[a],coords[b])
        if not pts or LineString(pts).length>max(direct*2.35,direct+350) or LineString(pts).length<direct*.52:
            previous=old.get(a+'/'+b)
            if previous and len(previous)>2:
                pts=previous
                endpoints[a].append(pts[0]);endpoints[b].append(pts[-1])
                print('historic',a,b)
            else:
                fallback.append((a,b));pts=[coords[a],coords[b]]
        else:
            endpoints[a].append(pts[0]);endpoints[b].append(pts[-1])
        paths[a,b]=pts
# Special service workings use surveyed paths that do not correspond to an
# ordinary OSM railway edge. Keep these in the generated rail geometry.
special_paths={
    ('08215:212','special:hallenbad-turn'): [
        [-5951.9,2694.13],[-5969.1,2706.9],[-6009.8,2736.89],[-6021.59,2745.79],
        [-6030.4,2752.47],[-6056.24,2775.93],[-6075.24,2792.95],[-6080.05,2798.01],
        [-6085.25,2804.43],[-6101.855,2824.9325],[-6118.46,2845.435],[-6135.065,2865.9375]],
    ('special:hallenbad-turn','08215:212'): [
        [-6135.065,2865.9375],[-6118.46,2845.435],[-6101.855,2824.9325],
        [-6085.25,2804.43],[-6080.05,2798.01],[-6075.24,2792.95],
        [-6056.24,2775.93],[-6038.085,2762.015],[-6019.93,2748.1],[-5950.0713,2696.5199]],
    ('08215:212','special:leichtsand-siding'): [
        [-5950.0713,2696.5199],[-5901.09,2657.8],[-5893.5,2651.74],
        [-5814.46,2584.79],[-5777.86,2553.89],[-5715.24,2500.74],
        [-5707.79,2495.83],[-5702.23,2492.67],[-5697.31,2489.13],
        [-5691.79,2485.06],[-5684.55,2478.79],[-5662.832,2459.478],[-5619.396,2420.854]],
    ('special:leichtsand-siding','08215:210'): [
        [-5619.396,2420.854],[-5597.678,2401.542],[-5575.96,2382.23],
        [-5567.2,2374.44],[-5561.11,2368.03],[-5557.68,2364.08],
        [-5554.34,2359.75],[-5548.37,2352.9],[-5542.09,2347.13],
        [-5539.94,2345.18],[-5500.9888,2310.18]],
}
# The same platform centre anchors both directions and all lines at a stop.
centers={k:np.median(points,axis=0).tolist() if points else coords[k] for k,points in endpoints.items()}
result={}
for (a,b),pts in paths.items():
    line=LineString([centers[a],*pts[1:-1],centers[b]])
    result[a+'/'+b]=[[round(x,2),round(z,2)] for x,z in line.simplify(.31,preserve_topology=False).coords]
# Keep each surveyed endpoint and the unsimplified curve in both directions.
for (a,b),pts in special_paths.items():
    if a in stations and b in stations:result[a+'/'+b]=pts
# The surveyed Entenfang southeast island lies on the 19 through route.
# Preserve that same double-track axis when line 9 calls there.
if 'k51s' in stations:
    path=result['k51w/k503']
    at=[-2848.19,-758.04]
    result['k503/k51s']=[*reversed(path[1:]),at]
    result['k51s/k51w']=[at,path[0]]
print('Edges',len(paths),'direct',len(fallback))
for a,b in fallback:print('direct',a,b,stations[a][0],stations[b][0])
(area/'paths.json').write_bytes(orjson.dumps(result))
if area.name!='old':Path('src/data/rail-data.json').write_bytes(orjson.dumps(result))
