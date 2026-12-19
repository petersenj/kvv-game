"""Station catenary inventory. See build-sidetracks.py and build-surfaces.py.

    python scripts/build-catenary.py raw-data --cache .cache/catenary --surfaces .cache/surfaces

Requires osmium, orjson, pyproj, shapely >= 2.1 and Pillow.
Sources: © OpenStreetMap contributors, ODbL 1.0.
DOP20 imagery credits and extents are stored in src/data/surface-data.json.
"""
from pathlib import Path
import math
import argparse
import base64
import zlib
from PIL import Image
from collections import Counter, defaultdict

import osmium as osm
import orjson
from pyproj import Transformer
import shapely as geo

SRC = Path(__file__).resolve().parents[1] / 'src/data'
OUTPUT = SRC / 'catenary-data.json'
DISTRICTS = ('karlsruhe','stuttgart','freiburg','tuebingen','rheinland-pfalz')
PROJECT = Transformer.from_crs(4326,25832,always_xy=True).transform


def read(name):
    return orjson.loads((SRC/(name+'.json')).read_bytes())


def extract(path,cache):
    if cache and cache.exists() and cache.stat().st_mtime>path.stat().st_mtime:
        return orjson.loads(cache.read_bytes())
    match=osm.filter.TagFilter(('power','catenary_mast'),('railway','catenary_mast'),
            ('railway','catenary'),('railway','mast'),('support','catenary_mast'),
            ('railway','catenary_support'),('power','catenary_support'),
            ('power','catenary'),('mast:type','catenary'))
    features={}
    stream=(osm.FileProcessor(str(path)).with_locations()
            .with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.NODE))
            .with_filter(match))
    for obj in stream:
        points=[]
        for node in [obj] if obj.is_node() else obj.nodes:
            if node.location.valid():
                x,z=PROJECT(node.lon,node.lat)
                points.append([round(x-456000,3),round(5428000-z,3)])
        if points:
            features[obj.type_str()+str(obj.id)]=[points,dict(obj.tags)]
    if cache:
        cache.write_bytes(orjson.dumps(features))
    return features


def sources(folder,cache):
    if cache:
        cache.mkdir(parents=True,exist_ok=True)
    records={}
    for district in DISTRICTS:
        source=folder/(district+'.osm.pbf')
        part=extract(source,cache/(district+'.json') if cache else None)
        print(district,len(part),'items',flush=True)
        records.update(part)
    return records


# Sidetracks flags, with no change to the original graph.
TRAM,LIGHT,WIRE,EMBEDDED,BRIDGE,HIGH,PAVED,COVERED=1,2,8,16,32,1024,8192,16384
LATTICE,BEAM,CONCRETE,PIPE,FRAME=range(5)
DOP=-1
INFERRED=0
CLEARANCE=2.09
BRETTEN_ID='08215:1551'
# Additional positions read from the southeast ends of the lattice-mast
# shadows on the LGL DOP20. These are estimates, not OSM node positions.
# Metres relative to the OSM station origin, EPSG:25832 with +Z south.
# Images DOP_20_RGB at 0.20 m/px with top-left (-120,-51), (-328,-45),
# and (107,-88). Short shadows by the street are deliberately omitted.
BRETTEN=[
    (-300,25.9),(-298,51.9),(-296,76.4),
    (-228.5,17.4),(-229.6,46.8),(-226.8,71.2),
    (-162.3,7.6),(-160.4,40.4),(-158.1,64.7),
    (-12.2,5.8),(-10.2,24.6),(-15.9,41.6),(37.9,34.4),
    (61.8,-19.8),(63.1,-3.6),(64.4,16.9),(98.7,-9.3),(102.1,28.1),
    (141.5,-21.6),(141.7,-9.1),(128.4,9.3),(153.5,10.5),
    (242.8,4.8),(250.7,12.9),(262.4,33.2),
]


def magnitude(a):
    return math.hypot(*a)


def minus(a,b):
    return a[0]-b[0],a[1]-b[1]


def add(a,u,d):
    return a[0]+u[0]*d,a[1]+u[1]*d


def dot(a,b):
    return a[0]*b[0]+a[1]*b[1]


def polar(a,b):
    x,z=minus(b,a)
    h=max(.001,math.hypot(x,z))
    return x/h,z/h


def normal(u):
    return -u[1],u[0]


def nearby(tree,p,d):
    return tree.query(p,predicate='dwithin',distance=d)


def tangent(line,s):
    return polar(line.interpolate(max(0,s-1)).coords[0],line.interpolate(min(line.length,s+1)).coords[0])


class Tracks:
    def __init__(self):
        raw=read('sidetracks-data')
        scale=raw['scale']
        lines=[]
        def points(path):
            x,z=path[1:3]
            yield x/scale,z/scale
            for dx,dz in zip(path[3::2],path[4::2]):
                x+=dx
                z+=dz
                yield x/scale,z/scale
        for seq in raw['paths']:
            lines.append(geo.LineString(list(points(seq))))
        self.all=geo.STRtree(lines)
        # The AVG route 9421 contact-line tag is absent on w291698157
        # only. The DOP20 shows the support rows on the double-track
        # section at Ittersbach Industrie. The services use both tracks.
        self.overrides=[]
        actual=[]
        for i,(g,s) in enumerate(zip(lines,raw['paths'])):
            f=s[0]
            x0,z0,x1,z1=g.bounds
            if (not f&WIRE and raw['links'][i][2:]==['1'] and 7819<x0<=x1<8111
                    and 13234<z0<=z1<13258):
                self.overrides.append(i)
                f|=WIRE
            if f&WIRE and not f&(TRAM|EMBEDDED|COVERED):
                actual.append((g,f))
        self.index=geo.STRtree([g for g,f in actual])
        self.flags=[f for g,f in actual]

    def closest(self,p):
        i=self.index.nearest(p)
        line=self.index.geometries[i]
        s=line.project(p)
        q=line.interpolate(s)
        return q.coords[0],tangent(line,s),self.flags[i],q.distance(p)

    def across(self,a,b):
        cross=geo.LineString([a,b])
        u=polar(a,b)
        found=[]
        for i in self.index.query(cross,predicate='intersects'):
            rail=self.index.geometries[i]
            for p in geo.get_parts(rail.intersection(cross)):
                if p.geom_type!='Point':
                    continue
                q=p.coords[0]
                v=tangent(rail,rail.project(p))
                if abs(dot(u,v))<.46:
                    found.append((dot(minus(q,a),u),q,self.flags[i]))
        result=[]
        for row in sorted(found):
            if not result or row[0]-result[-1][0]>1.35:
                result.append(row)
        return result


# Decode just the occupied surfaces. The dimensions are the ones used by
# roads.js, so equipment cannot block the simulated footpaths and streets.
def roads(stations):
    tiles=read('roads-data')
    keys=set()
    for rec in stations.values():
        x,z=rec['origin']
        keys.update((i,j)for i in range(math.floor((x-430)/192),math.floor((x+430)/192)+1)
                    for j in range(math.floor((z-430)/192),math.floor((z+430)/192)+1))
    objects=[]
    for ix,iz in sorted(keys):
        raw=tiles.get(f'{ix},{iz}')
        if not raw:
            continue
        data=iter(zlib.decompress(base64.b64decode(raw)))
        next(data)
        def number():
            n=k=0
            while True:
                byte=next(data)
                n|=(byte&127)<<k
                if byte<128:
                    return n
                k+=7
        def point():
            x,y,z=next(data),next(data),next(data)
            return ix*192+(x+((y&15)<<8))/16,iz*192+((y>>4)+(z<<4))/16
        def path():
            return [point()for _ in range(number())]
        for kind in data:
            if kind<32:
                n=number()
                edge=path()
                holes=[path()for _ in range(n)]
                if kind in (12,13,14,16,18,19,20) and len(edge)>2:
                    objects.append(geo.Polygon(edge,holes).buffer(0))
            elif kind<64:
                radius=next(data)/20
                next(data)
                coords=path()
                if len(coords)>1 and kind!=43:
                    objects.append(geo.LineString(coords).buffer(radius,cap_style='flat',quad_segs=2))
            elif kind==80:
                for _ in range(144):
                    next(data)
            else:
                p=point()
                next(data)
                if kind not in (71,72,75):
                    next(data)
                if kind in (64,65,69,70,71,72,75):
                    objects.append(geo.Point(p).buffer(.52 if kind!=69 else 2.2,quad_segs=2))
    return geo.STRtree(objects)


class Site:
    def __init__(self,stations,tracks,folder):
        self.stations=stations
        self.tracks=tracks
        self.roads=roads(stations)
        self.imagery=read('surface-data')
        self.pictures={}
        for sid in stations:
            f=next(folder.glob(sid.replace(':','_')+'-*.jpg'),None)
            if f and sid in self.imagery['index']:
                self.pictures[sid]=f
        self.photos={}
        print(len(self.pictures),'matching DOP20 reference tiles',flush=True)
        self.sites=list(stations)
        self.origins=geo.STRtree([geo.Point(s['origin'])for s in stations.values()])
        furniture=read('rail-furniture')
        obstacles,paths,floors,covers,tall=[],[],[],[],[]
        for sid,station in stations.items():
            ox,oz=station['origin']
            def ring(q):
                return [(x+ox,z+oz)for x,z in q]
            for roof in station.get('roofs',[]):
                cover=geo.Polygon(ring(roof['outline'])).buffer(0)
                covers.append(cover)
                if roof.get('hall') or roof.get('height',0)>5.92:
                    tall.append(cover)
            for section in station['platforms']:
                outline=ring(section['outline'])
                floors.append(geo.Polygon(outline).buffer(0))
                edges=geo.MultiLineString([(outline[i],outline[(i+1)%len(outline)])for i,_ in section['edges']])
                paths.append((edges,round(section['height']*100)+27,.76 if sid==BRETTEN_ID else .60))
                patch=furniture['platforms'].get(section['osm'],{})
                fixtures=[row for i,row in enumerate(section.get('fixtures',[]))if i not in patch.get('omit',[])]
                for kind,x,z,*_ in fixtures+patch.get('extra',[]):
                    w={'display':1.32,'bench':1.26,'lamp':.35,'shelter':2,'name':1.34}.get(kind,.79)
                    obstacles.append(geo.Point(x+ox,z+oz).buffer(w,quad_segs=3))
                for x,z,*_ in section.get('lifts',[]):
                    obstacles.append(geo.Point(x+ox,z+oz).buffer(2))
                for x,z,u,v,width,*_ in section.get('stairs',[]):
                    obstacles.append(geo.LineString([(x+ox,z+oz),(u+ox,v+oz)]).buffer(width/2+.39))
                bridge=furniture['bridges'].get(section['osm'])
                if bridge:
                    tall.extend(geo.Polygon(ring(path)).buffer(0) for path in bridge['deck'])
        # Keep spans out of the surveyed concourses and high station buildings.
        for key,models in read('depot-buildings-data')['tiles'].items():
            ix,iz=map(int,key.split(','))
            for model in models:
                v=model['vertices']
                hull=geo.MultiPoint([(ix*192+x/100,iz*192+z/100)for x,z in zip(v[::3],v[2::3])]).convex_hull
                tall.append(hull)
        for _,x,z,a,l,_,kind,*_ in read('rail-signals-data')['items']:
            q=(x+l*math.cos(a/10000))/100,(z+l*math.sin(a/10000))/100
            obstacles.append(geo.Point(q).buffer(.81,quad_segs=4))
            if kind in ('hp','ks','vr','vks'):
                tall.append(geo.Point(q).buffer(.53,quad_segs=4))
        self.paths=paths
        self.floors=geo.STRtree(floors)
        self.fixtures=geo.STRtree(obstacles)
        self.tall=geo.STRtree(tall)
        self.covers=geo.STRtree(covers)
        self.poles=defaultdict(list)
        self.accepted=[]
        self.rows=[]
        self.hangers=defaultdict(list)
        self.used=set()

    def station(self,p):
        i=self.origins.nearest(p)
        return self.sites[i],p.distance(self.origins.geometries[i])

    def image_penalty(self,sid,q):
        # The archive is sampled at 0.63 to 0.95 m. It distinguishes open
        # ballast from a canopy of trees, but cannot resolve a 20 cm pole.
        # Only use it to rank alternatives, never to claim an observed mast.
        if sid not in self.pictures:
            return 0
        ox,oz,r,*_=self.imagery['index'][sid]
        x,z=minus(q,(ox,oz))
        if max(abs(x),abs(z))>r-2:
            return 0
        if sid not in self.photos:
            self.photos[sid]=Image.open(self.pictures[sid]).convert('RGB')
        im=self.photos[sid]
        u,v=int((.5+x/(2*r))*im.width),int((.5+z/(2*r))*im.height)
        penalty=0
        for dx in [-1,0,1]:
            for dz in [-1,0,1]:
                red,green,blue=im.getpixel((u+dx,v+dz))
                if green>red*1.11 and green>blue*1.22:
                    penalty+=.21
                elif max(red,green,blue)>217:
                    penalty+=.08
        return penalty

    def valid(self,q,source):
        p=geo.Point(q)
        if len(nearby(self.tracks.all,p,CLEARANCE)):
            return
        if len(nearby(self.fixtures,p,.44)) or len(nearby(self.roads,p,.354)):
            return
        if len(nearby(self.covers,p,.57)) or len(nearby(self.tall,p,.59)):
            return
        ix,iz=math.floor(q[0]/8),math.floor(q[1]/8)
        sep=3.12 if source==INFERRED else 1.24
        for i in range(ix-1,ix+2):
            for j in range(iz-1,iz+2):
                if any(math.dist(q,self.accepted[k]['q'])<sep for k in self.poles.get((i,j),[])):
                    return
        intersect=nearby(self.floors,p,.39)
        if len(intersect):
            index=intersect[0]
            outline=self.floors.geometries[index]
            edge,level,inset=self.paths[index]
            if not outline.contains(p) or p.distance(outline.boundary)<.34:
                return
            if p.distance(edge)<inset+.287+.39:
                return
            return level
        return 0

    def pole(self,q,source=INFERRED,tag=None):
        q=tuple(round(float(a),2)for a in q)
        h=self.valid(q,source)
        if h is None:
            return
        i=len(self.accepted)
        self.poles[math.floor(q[0]/8),math.floor(q[1]/8)].append(i)
        self.accepted.append(dict(q=q,base=h,source=source,tag=tag or {},height=0))
        return i

    def alternative(self,sid,p,normal):
        choices=[]
        for d in (3.15,2.87,3.5,2.56,2.30,2.13,3.96,4.4,4.95,5.55):
            q=tuple(round(a,2)for a in add(p,normal,d))
            base=self.valid(q,INFERRED)
            if base is None:
                continue
            score=abs(d-3.15)*.71+(1.15 if base else 0)+self.image_penalty(sid,q)
            if score<.001:
                return q
            choices.append((score,q))
        if choices:
            return min(choices)[1]

    def occupied(self,q,axis,distance):
        ix,iz=math.floor(q[0]/32),math.floor(q[1]/32)
        r=math.ceil(distance/32)
        for i in range(ix-r,ix+r+1):
            for j in range(iz-r,iz+r+1):
                for pt in self.hangers.get((i,j),[]):
                    delta=minus(pt,q)
                    if abs(dot(delta,axis))<distance and abs(dot(delta,normal(axis)))<1.91:
                        return True
        return False

    def add(self,kind,left,right,a,b,hits):
        if not hits or len(nearby(self.tall,geo.LineString([a,b]),.14)) and kind!='hall':
            return False
        for _,q,_ in hits:
            self.hangers[math.floor(q[0]/32),math.floor(q[1]/32)].append(q)
        length=math.dist(a,b)
        if kind!='hall':
            high=any(f&HIGH for _,_,f in hits)
            height=(7.11 if high else 6.42) if kind=='arm' else min(13.45,8.95+.065*length)
            for k in [left,right]:
                if k is None:
                    continue
                pole=self.accepted[k]
                pole['height']=max(pole['height'],height)
                if kind!='arm':
                    pole['span']=True
                self.used.add(k)
        self.rows.append((kind,left,right,a,b,hits))
        return True

    def field(self,left,right,kind='span'):
        a,b=self.accepted[left]['q'],self.accepted[right]['q']
        hits=self.tracks.across(a,b)
        if not hits or math.dist(a,b)>105:
            return False
        return self.add(kind,left,right,a,b,hits)

    def arm(self,i,q,f):
        a=self.accepted[i]['q']
        distance=math.dist(a,q)
        if distance>6.36 or distance<CLEARANCE-.01:
            return False
        return self.add('arm',i,None,a,q,[(distance,q,f)])

    def hall(self):
        # Reuse the same truss rhythm as trainHall(). Do not drive an
        # outdoor pole through Karlsruhe's five glazed arches.
        s=self.stations['k90']
        roof=next(r for r in s['roofs']if r.get('hall'))
        a,b=[add(s['origin'],p,1) for p in roof['axis']]
        u=polar(a,b)
        v=normal(u)
        sides=[dot(minus(p,roof['axis'][0]),v) for p in roof['outline']]
        bays=round(math.dist(a,b)/9.6)
        for j in range(0,bays+1,4):
            q=add(a,u,j*math.dist(a,b)/bays)
            first,last=add(q,v,min(sides)),add(q,v,max(sides))
            self.add('hall',None,None,first,last,self.tracks.across(first,last))

    def roof_post(self,sid,q,osm,source):
        # A roof fitting starts on the surveyed slab. There is deliberately
        # no second floor-to-ceiling column blocking access below the canopy.
        q=tuple(round(v,2)for v in q)
        p=geo.Point(q)
        if len(nearby(self.tracks.all,p,CLEARANCE)) or len(nearby(self.tall,p,.59)):
            return
        rec=self.stations[sid]
        roof=next(r for r in rec['roofs'] if r['osm']==osm)
        local=minus(q,rec['origin'])
        if not geo.Polygon(roof['outline']).contains(geo.Point(local).buffer(.44)):
            return
        a,b=roof['axis']
        # The three plain roofs here use the shallow central gutter profile
        # in regional-platforms-structures.js. Stay on that actual surface.
        slope=.038*abs(dot(minus(local,a),normal(polar(a,b))))
        height=rec['platforms'][roof['platform']]['height']+.27+roof['height']+slope
        idx=len(self.accepted)
        self.poles[math.floor(q[0]/8),math.floor(q[1]/8)].append(idx)
        self.accepted.append(dict(q=q,base=round(height*100),source=source,
                             tag={'structure':'frame'},height=0))
        return idx

    def covered_stations(self):
        # Baden-Baden. Four transverse rows are visible on the LGL DOP20
        # centred on the station, 208 x 240 m at 20 cm per pixel. The four
        # central supports lie at image coordinates (271,888), (425,678),
        # (601,430), (775,180). Fit the opposite ends on the same row.
        sid='08211:1847'
        origin,u,v,*_=self.extent(sid)
        for px,pz in [(271,888),(425,678),(601,430),(775,180)]:
            q=add(origin,((px-520)/5,(pz-600)/5),1)
            station=add(origin,u,dot(minus(q,origin),u))
            i=self.roof_post(sid,q,'w233518178',DOP)
            if i is None:
                i=self.pole(q,DOP)
            if i is None:
                continue
            j=self.roof_post(sid,add(station,v,9.52),'w233518177',INFERRED)
            if j is not None:
                self.field(i,j)
            hits=self.tracks.across(q,add(q,v,-50))
            if hits:
                p=self.alternative(sid,hits[-1][1],(-v[0],-v[1]))
                if p:
                    j=self.pole(p)
                    if j is not None:
                        self.field(i,j)
        # Böckingen Sonnenbrunnen. The photovoltaic canopy and the
        # pedestrian crossing leave no space on the inner edge.
        sid='08121:77'
        origin,u,v,*_=self.extent(sid)
        for s in [-32,-72]:
            for delta in [0,-5,5,-10,10]:
                q=add(origin,u,s+delta)
                hits=self.tracks.across(add(q,v,-10),add(q,v,10))
                if len(hits)!=2:
                    continue
                p=self.alternative(sid,hits[-1][1],v)
                if not p:
                    continue
                i=self.roof_post(sid,add(q,v,-8.77),'w1409248807',INFERRED)
                if i is None:
                    continue
                j=self.pole(p)
                if j is not None and self.field(i,j):
                    break
        # The transverse rows at Ittersbach Industrie are visible by their
        # shadows. Fit two clear termini, avoiding the narrow island paths.
        sid='08215:1408'
        origin,u,v,*_=self.extent(sid)
        for s in [-63,-33,9,49,89]:
            for delta in [0,2,-2,4,-4,7,-7,11,-11]:
                q=add(origin,u,s+delta)
                hits=self.tracks.across(add(q,v,-12),add(q,v,10))
                if len(hits)!=2:
                    continue
                start=self.alternative(sid,hits[0][1],(-v[0],-v[1]))
                end=self.alternative(sid,hits[1][1],v)
                if not start or not end:
                    continue
                i,j=self.pole(start),self.pole(end)
                if i is not None and j is not None and self.field(i,j):
                    break

    def surveyed(self,features):
        for key,(points,tags) in sorted(features.items()):
            if not key.startswith('n') or tags.get('power')!='catenary_mast':
                continue
            q=points[0]
            p=geo.Point(q)
            sid,distance=self.station(p)
            if distance>355 or math.dist(q,(85,995))<79:
                continue
            centre,u,f,gap=self.tracks.closest(p)
            # The transverse wire can start across a tram platform or a
            # wide island, e.g. the northern support line at Durlach.
            if gap>19.5 or f&BRIDGE:
                continue
            if gap>5.85 and 'head_span' not in tags.get('catenary_mast:supporting',''):
                continue
            self.pole(q,int(key[1:]),tags)
        for p in BRETTEN:
            q=add(self.stations[BRETTEN_ID]['origin'],p,1)
            self.pole(q,DOP,{'catenary_mast:supporting':'head_span','structure':'lattice'})
        pairs=[]
        metadata=[]
        for i,pole in enumerate(self.accepted):
            q,tag=pole['q'],pole['tag']
            centre,u,f,gap=self.tracks.closest(geo.Point(q))
            style=tag.get('catenary_mast:supporting','')
            structure=tag.get('structure')
            full='head_span' in style or style=='portal' or structure=='lattice' and not style
            metadata.append((q,u,full,centre,f,style))
            if not full:
                continue
            for j,(p,v,other,*_) in enumerate(metadata[:-1]):
                if not other or abs(q[0]-p[0])>105:
                    continue
                length=math.dist(q,p)
                if length<6.1 or length>105:
                    continue
                normal=polar(q,p)
                slope=abs(dot(normal,u))+abs(dot(normal,v))
                if slope>.47:
                    continue
                # Shorter adjacent spans take precedence over a direct
                # connection that would pass through an intermediate tower.
                pairs.append((length*.013+slope*2,i,j))
        connected=defaultdict(list)
        for _,i,j in sorted(pairs):
            a,b=self.accepted[i]['q'],self.accepted[j]['q']
            if any(dot(d,polar(a,b))>0 for d in connected[i]):
                continue
            if any(dot(d,polar(b,a))>0 for d in connected[j]):
                continue
            kind='portal' if 'portal' in (metadata[i][-1],metadata[j][-1]) else 'span'
            if self.field(i,j,kind):
                connected[i].append(polar(a,b))
                connected[j].append(polar(b,a))
        for i,(q,u,full,centre,f,style) in enumerate(metadata):
            if i in self.used:
                continue
            if full:
                # The opposite terminal is sometimes not mapped. Continue
                # along the perpendicular only across adjacent wired tracks.
                for side in [1,-1]:
                    v=add((0,0),(-u[1],u[0]),side)
                    hits=self.tracks.across(q,add(q,v,72))
                    group=[]
                    for dist,p,flags in hits:
                        if dist-(group[-1][0] if group else 0)>14:
                            break
                        group.append((dist,p,flags))
                    if len(group)<2 or self.occupied(group[0][1],u,14):
                        continue
                    sid=self.station(geo.Point(q))[0]
                    target=self.alternative(sid,group[-1][1],v)
                    if target:
                        j=self.pole(target)
                        if j is not None and self.field(i,j):
                            break
            if i in self.used:
                continue
            if self.arm(i,centre,f) and style!='lateral':
                v=polar(centre,q)
                opposite=self.tracks.across(q,add(q,v,5.1))
                if opposite:
                    _,p,flags=opposite[0]
                    self.arm(i,p,flags)

    def beams(self,sid,hits,u,v):
        # Divide broad yards at gaps between the track groups. Endpoints
        # must both be clear before a new transverse cable is committed.
        if len(hits)>=3:
            a=self.alternative(sid,hits[0][1],(-v[0],-v[1]))
            b=self.alternative(sid,hits[-1][1],v)
            if a and b and math.dist(a,b)<81:
                span=geo.LineString([a,b])
                if not len(nearby(self.tall,span,.14)):
                    left=self.pole(a)
                    right=self.pole(b)
                    if left is not None and right is not None and self.field(left,right):
                        return
            if len(hits)>5:
                mid=len(hits)//2
                self.beams(sid,hits[:mid],u,v)
                self.beams(sid,hits[mid:],u,v)
                return
        for n,(_,p,f) in enumerate(hits):
            if self.occupied(p,u,20):
                continue
            directions=[1,-1] if n>=len(hits)/2 else [-1,1]
            for sign in directions:
                q=self.alternative(sid,p,(v[0]*sign,v[1]*sign))
                if not q:
                    continue
                i=self.pole(q)
                if i is not None and self.arm(i,p,f):
                    break

    def extent(self,sid):
        rec=self.stations[sid]
        platform=max(rec['platforms'],key=lambda p:geo.Polygon(p['outline']).length)
        angle=platform['yaw']
        u=math.sin(angle),math.cos(angle)
        v=normal(u)
        points=[p for section in rec['platforms']for p in section['outline']]
        extent=[dot(p,u) for p in points]
        reach=max(abs(dot(p,v))for p in points)
        return rec['origin'],u,v,max(-387,min(-125,min(extent)-77)),min(387,max(125,max(extent)+77)),max(27,reach+18)

    def sections(self,sid,step):
        origin,u,v,lo,hi,reach=self.extent(sid)
        n=math.ceil((hi-lo)/step)
        for i in range(n+1):
            q=add(origin,u,lo+(hi-lo)*i/n)
            a,b=add(q,v,-reach),add(q,v,reach)
            yield u,v,[h for h in self.tracks.across(a,b) if not h[2]&BRIDGE]

    def fill(self):
        for sid in self.stations:
            for u,v,hits in self.sections(sid,49):
                groups=[]
                for row in hits:
                    if self.occupied(row[1],u,30):
                        continue
                    if not groups or row[0]-groups[-1][-1][0]>15:
                        groups.append([])
                    groups[-1].append(row)
                for group in groups:
                    self.beams(sid,group,u,v)
        # A first cross-section can hit a staircase or a signal. Search
        # once more away from both. Never force a roadside support.
        for sid in self.stations:
            for u,v,hits in self.sections(sid,16):
                for _,p,f in hits:
                    if self.occupied(p,u,44):
                        continue
                    self.beams(sid,[(0,p,f)],u,v)

    def stats(self):
        held=Counter()
        shown,untouched=[],[]
        for sid in self.stations:
            count,ok=0,0
            for u,v,hits in self.sections(sid,10):
                for _,p,_ in hits:
                    count+=1
                    ok+=self.occupied(p,u,50)
            if not count:
                untouched.append(sid)
                continue
            if ok:
                shown.append(sid)
            held['all']+=count
            held['nearby']+=ok
        print(len(shown),'stations served,',len(untouched),'without eligible wires',untouched,flush=True)
        print('10 m station cross-section samples with hanger within 50 m',held,flush=True)

    def output(self):
        masts,rows=[],[]
        keys={}
        cm=lambda p:[round(v*100)for v in p]
        for idx in sorted(self.used):
            pole=self.accepted[idx]
            tag=pole['tag']
            shape=tag.get('structure','')
            style={'lattice':LATTICE,'h-beam':BEAM,'frame':FRAME,'pipe':PIPE,'spun':CONCRETE,
                   'polygonal':PIPE}.get(shape,LATTICE if pole.get('span') else BEAM)
            if tag.get('material')=='concrete':
                style=CONCRETE
            if pole.get('span') and pole['source']==INFERRED and not shape:
                style=LATTICE
            height=pole['height']
            if tag.get('height','').replace('.','',1).isdecimal():
                height=max(height,min(16,float(tag['height'])))
            flags=(1 if tag.get('tensioning')=='weights' else 0)+(2 if tag.get('switch')=='yes' else 0)
            row=[*cm(pole['q']),round(height*100),style,pole['base'],pole['source']]
            if flags:
                row.append(flags)
            keys[idx]=len(masts)
            masts.append(row)
        for kind,i,j,a,b,hits in self.rows:
            if kind=='arm':
                rows.append([0,keys[i],*cm(b),int(bool(hits[0][2]&HIGH))])
                continue
            offsets=[round(d*100)*(1 if f&HIGH else -1)for d,p,f in hits]
            if kind=='hall':
                rows.append([3,*cm(a),*cm(b),offsets])
                continue
            rows.append([2 if kind=='portal' else 1,keys[i],keys[j],offsets])
        return {'source':['© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
                *self.imagery['credits'][:3],'DOP20, EPSG:25832. Abgelesene Maststandorte und Abschätzung des Bodenbelags.'],
                'masts':masts,'spans':rows,'wireOverrides':self.tracks.overrides}


def check(data,site):
    masts=data['masts']
    types=Counter()
    ids=set()
    min_gap=100
    for row in masts:
        x,z,h,kind,y,source,*_=row
        p=geo.Point(x/100,z/100)
        nearest=site.tracks.all.nearest(p)
        d=site.tracks.all.geometries[nearest].distance(p)
        min_gap=min(min_gap,d)
        assert d>=CLEARANCE,(row,d)
        assert not len(nearby(site.tall,p,.59)),row
        if y>400:
            assert len(nearby(site.covers,p,0)),row
            assert 451<=y<525,row
        else:
            assert not len(nearby(site.covers,p,.57)),row
            assert not len(nearby(site.fixtures,p,.44)) and not len(nearby(site.roads,p,.354)),row
            assert 0<=y<=135,row
        assert 600<h<=1600 and 0<=kind<=4,row
        if source>0:
            assert source not in ids,source
            ids.add(source)
        types['OSM' if source>0 else 'image' if source==DOP else 'inferred']+=1
    print(len(masts),'supports',types,'minimum axis distance',round(min_gap,3),flush=True)
    types=Counter()
    attached=set()
    for row in data['spans']:
        mode=row[0]
        if mode==3:
            a,b=row[1:3],row[3:5]
        else:
            attached.add(row[1])
            a=masts[row[1]][:2]
            if mode==0:
                b=row[2:4]
            else:
                attached.add(row[2])
                b=masts[row[2]][:2]
            line=geo.LineString([(x/100,z/100)for x,z in (a,b)])
            assert not len(nearby(site.tall,line,.12)),row
        distance=math.dist(a,b)
        if mode==0:
            assert 200<distance<638,row
        else:
            assert len(row[-1]) and all(0<=abs(v)<=distance+2 for v in row[-1]),row
        types[['arm','head span','portal','hall'][mode]]+=1
    assert len(attached)==len(masts)
    print(len(data['spans']),'assemblies',types,flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--surfaces',type=Path,default=Path('.cache/surfaces'))
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    site=Site(read('regional-platforms-data')['stops'],Tracks(),args.surfaces)
    if args.check:
        check(read('catenary-data'),site)
    else:
        site.hall()
        site.surveyed(sources(args.source,args.cache))
        print(len(site.used),'measured / inferred supports before gap filling',flush=True)
        site.covered_stations()
        site.fill()
        site.stats()
        data=site.output()
        check(data,site)
        OUTPUT.write_bytes(orjson.dumps(data))
