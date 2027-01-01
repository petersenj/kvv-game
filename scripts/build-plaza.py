"""Extract OSM platforms and running ways at Karlsruhe Bahnhofsvorplatz."""
import sys
import osmium as os,orjson,math
from pyproj import Transformer
from pathlib import Path
src=sys.argv[1]
t=Transformer.from_crs(4326,25832,always_xy=True).transform
angle=math.atan2(.355,.935)
co,si=math.cos(angle),math.sin(angle)
def proj(n):
 x,z=t(n.lon,n.lat);x-=456134.78;z=5428000-z-1009.765
 return [round(x*co-z*si,2),round(x*si+z*co,2)]
def check(n):
 return n.location.valid() and 8.395<n.lon<8.405 and 48.991<n.lat<48.998
def near(p):
 return -200<=p[0]<=179 and -131<=p[1]<=70
a=[]
for o in os.FileProcessor(src).with_locations().with_filter(os.filter.EntityFilter(os.osm.WAY|os.osm.NODE)):
 if not o.tags:continue
 if o.is_node():
  if not check(o):continue
  p=proj(o)
  if near(p):a.append(['n',o.id,dict(o.tags),[p]])
 else:
  if len(o.nodes)==0 or not check(o.nodes[0]):continue
  p=[proj(n) for n in o.nodes if n.location.valid()]
  if any(near(k) for k in p):a.append(['w',o.id,dict(o.tags),p])
def build(a):
    ways={i:p for k,i,t,p in a if k=='w'}
    def chain(*ids):
        out=[]
        for i in ids:
            for pt in sorted(ways[i]):
                if not out or math.dist(pt,out[-1])>.06:out.append(pt)
        return out
    # Long axis is eastbound, the street (tram 2 and 3) is in the middle.
    tracks={
      21:chain(1217865620,1371147763,248464623,1371147760,250368139),
      22:chain(1217865620,150386097,1371147764,265020380,1217865618,1217865617,265020379,1441490782)[:-1],
      23:chain(150386093,1217870314,1371147762,243287249,167086212),
      24:chain(150386083,150386068,1371147761,167086212)
    }
    platforms={int(t['ref'][-2:]):p[:-1] for k,i,t,p in a if t.get('railway')=='platform' and t.get('ref','').startswith('Gleis 2') and t.get('ref')[-2:] in ['21','22','23','24']}
    roofs=[ways[i][:-1] for i in [270880476,270880478,270880480,270880481,270880484,270880485,270880487,270880488]]
    assert len(platforms)==4
    for points in tracks.values():
        assert all(p[0]<q[0] for p,q in zip(points,points[1:]))
    out={'tracks':tracks,'platforms':platforms,'roofs':roofs}
    Path('src/data/plaza-data.json').write_bytes(orjson.dumps(out,option=orjson.OPT_NON_STR_KEYS))
build(a)
