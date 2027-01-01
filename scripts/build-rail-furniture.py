"""Supplement the regional platform survey from the same five OSM extracts.

After build-platforms.py, run
    python scripts/build-rail-furniture.py raw-data
After build-platforms.py --stations ID..., pass the same --stations here.
The optional --cache DIR keeps local OSM point queries for re-running the
layout checks. Existing source extracts and platform data stay unchanged.
"""
import argparse
from collections import Counter
import hashlib
import math
from pathlib import Path
import re
from statistics import median

import orjson
import osmium as osm
from pyproj import Transformer
import shapely as geo
from shapely.affinity import affine_transform
from shapely.ops import substring

ROOT = Path(__file__).resolve().parents[1]
SURVEY = ROOT / 'src/data/regional-platforms-data.json'
OUTPUT = ROOT / 'src/data/rail-furniture.json'
DISTRICTS = ('karlsruhe','stuttgart','freiburg','tuebingen','rheinland-pfalz')
PROJECT = Transformer.from_crs(4326,25832,always_xy=True).transform
ROADS = ('primary','secondary','tertiary','unclassified','residential','service','cycleway')
TAGS = {
    'railway': ('stop','station','halt','train_station_entrance','rail','light_rail','tram'),
    'public_transport': ('stop_position','station','platform_section_sign','departures_board',
                         'destination_display','info_board','stop_request_button','on_demand_button'),
    'highway': ('street_lamp','steps','elevator','footway','pedestrian','path',*ROADS),
    'man_made': ('column','loudspeaker'),
    'amenity': ('bench','vending_machine','waste_basket','clock','ticket_validator'),
    'information': ('timetable','board','map'),
    'departures_board': ('yes','realtime'),
    'bridge': ('yes',),
}


def point(node):
    x,z = PROJECT(node.lon,node.lat)
    return round(x-456000,2),round(5428000-z,2)


def extract(path,tree,approaches,cache):
    # Ways are needed for stair flights, connections, ramps and footbridges.
    wanted = osm.filter.TagFilter(*[(k,v) for k,values in TAGS.items() for v in values])
    objects = (osm.FileProcessor(path).with_locations()
               .with_filter(osm.filter.EntityFilter(osm.osm.WAY|osm.osm.NODE)).with_filter(wanted))
    result = {}
    for obj in objects:
        node = obj.is_node()
        if not node and not obj.nodes:
            continue
        p = obj if node else obj.nodes[0]
        if not p.location.valid() or not (7.99<p.lon<9.70 and 48.26<p.lat<49.48):
            continue
        road=not node and obj.tags.get('highway') in ROADS
        if road and not any(k in obj.tags for k in ('bridge','incline','layer','name')):
            continue
        pt = point(p)
        access=not node and (obj.tags.get('railway') in ('rail','light_rail','tram') or
              obj.tags.get('highway') in ('footway','path','pedestrian','steps','cycleway') or 'bridge' in obj.tags)
        corridor=(access or road) and len(approaches.query(geo.Point(pt),predicate='dwithin',distance=275))
        if road and not corridor:
            continue
        if not corridor and not node and obj.tags.get('highway') in ('footway','path','pedestrian'):
            if not any(k in obj.tags for k in ('tunnel','layer','level','covered','ramp','incline','bridge','indoor')):
                continue
        if not corridor and not len(tree.query(geo.Point(pt),predicate='dwithin',distance=49 if not node else 4)):
            continue
        pts = [pt] if node else [point(n) for n in obj.nodes if n.location.valid()]
        if len(pts)<(1 if node else 2):
            continue
        g = geo.Point(pts[0]) if node else geo.LineString(pts)
        if not (corridor and len(approaches.query(g,predicate='dwithin',distance=132))) and not len(tree.query(g,predicate='dwithin',distance=4)):
            continue
        result[('n' if node else 'w')+str(obj.id)] = [dict(obj.tags),pts]
    if cache:
        cache.write_bytes(orjson.dumps(result))
    return result


def sources(folder,stops,cache):
    shapes = [geo.Polygon([(x+s['origin'][0],z+s['origin'][1]) for x,z in p['outline']])
              for s in stops.values() for p in s['platforms']]
    tree = geo.STRtree(shapes)
    approaches=geo.STRtree([geo.Point(s['origin'][0]+x,s['origin'][1]+z)
          for s in stops.values() for p in s['platforms'] for x,z,u,v,w,n,_ in p.get('stairs',[]) if n>=27])
    signature = hashlib.sha256(SURVEY.read_bytes()+orjson.dumps(TAGS)+orjson.dumps(sorted(stops))).hexdigest()[:10]
    if cache:
        cache.mkdir(parents=True,exist_ok=True)
    records,features = {},{}
    for district in DISTRICTS:
        for ext in ('.platforms','.platform-relations'):
            raw = folder / (district+ext)
            if not raw.exists():
                raise SystemExit('Run build-platforms.py first. Missing '+str(raw))
            records.update(orjson.loads(raw.read_bytes()))
        path = folder / (district+'.osm.pbf')
        saved = cache / (district+'-'+signature+'.json') if cache else None
        if saved and saved.exists() and saved.stat().st_mtime>path.stat().st_mtime:
            filtered = orjson.loads(saved.read_bytes())
        else:
            filtered = extract(path,tree,approaches,saved)
        features.update(filtered)
        print(district,len(filtered),'features near platform polygons',flush=True)
    return records,features


def platform_layout(p,station,records,near,city):
    """Match individual mapped objects to a platform, in its local frame."""
    tags = records[p['osm']][0]
    ox,oz = station['origin']
    yaw = p['yaw']
    rx,rz = math.cos(yaw),-math.sin(yaw)
    dx,dz = rz,-rx
    def uv(x,z):
        return rx*x+rz*z, dx*x+dz*z
    def xz(a,s):
        return [round(rx*a+dx*s,2),round(rz*a+dz*s,2)]
    def local(g):
        return affine_transform(g,[rx,rz,dx,dz,-rx*ox-rz*oz,-dx*ox-dz*oz])
    area = geo.Polygon([uv(*q) for q in p['outline']])
    if not area.is_valid:
        area = area.buffer(0)
    geo.prepare(area)
    bounds = area.bounds
    edges = [([],[]),([],[])]
    ring = p['outline']
    for i,ref in p['edges']:
        a,b = uv(*ring[i]),uv(*ring[(i+1)%len(ring)])
        if abs(b[1]-a[1])<.03:
            continue
        lines,refs = edges[int(a[1]>b[1])]
        segment = geo.LineString([a,b])
        lines.append(segment)
        if ref:
            refs.append((ref,segment))
    known = list(dict.fromkeys(r for i,r in p['edges'] if r))
    # A missing rail tag may still have an explicit number on its stop node.
    # A station where no number is surveyed keeps only the name sign.
    near = [(key,t,local(g)) for key,t,g in near]
    if tags.get('noref')!='yes':
        for k,t,g in near:
            if t.get('railway')!='stop' or t.get('tram')=='yes' or g.geom_type!='Point':
                continue
            ref = t.get('local_ref') or t.get('ref') or ''
            if not re.fullmatch('[0-9]{1,3}[a-zA-Z]?',ref):
                continue
            choices = [(g.distance(line),j,line) for j,(ls,_) in enumerate(edges) for line in ls]
            if not choices:
                continue
            dist,j,line = min(choices,key=lambda item:item[0])
            if .87<dist<2.7 and not edges[j][1]:
                edges[j][1].append((ref,line))
                if ref not in known:
                    known.append(ref)
        if not known:
            label = re.fullmatch(r'Gleis\s+(\d+[a-zA-Z]?)',tags.get('ref:IFOPT:description',''))
            if label:
                # IFOPT describes the physical platform as "Gleis 1" even
                # when the adjacent stop position carries no local_ref.
                lines,refs = max(edges,key=lambda side:sum(g.length for g in side[0]))
                if lines:
                    refs.append((label.group(1),max(lines,key=lambda g:g.length)))
                    known.append(label.group(1))
    def numbers(a,s):
        point = geo.Point(a,s)
        return [min(items,key=lambda q:q[1].distance(point))[0] if items else '' for _,items in edges]
    def adjacent(a,s):
        q = geo.Point(a,s)
        return min(((ref,line) for _,refs in edges for ref,line in refs),
                   key=lambda r:r[1].distance(q),default=('',None))[0]
    roofs = [(geo.Polygon([uv(*q)for q in r['outline']]),r) for r in station.get('roofs',[])]
    base = p.get('fixtures',[])
    occupied,extra,omit = [],[],set()
    result = {}
    if tags.get('surface'):
        result['surface'] = tags['surface']
    if known:
        result['refs'] = known
    stairs = []
    projections=[]
    for x,z,u,v,width,steps,flags in p.get('stairs',[]):
        start,end = uv(x,z),uv(u,v)
        path = geo.LineString([start,end])
        occupied.append(path.buffer(width/2+.24,cap_style='flat'))
        # Recover a measured landing between separate OSM ways if available.
        parts = []
        detail = {}
        projection=path.buffer(width/2,cap_style='flat')
        # A staircase folded back on the next storey can map to the same
        # footprint twice. Only one entrance is visible at platform height.
        if not p.get('openings') and any(projection.intersection(prev).area>projection.area*.78 for prev in projections):
            detail['overlay']=True
        projections.append(projection)
        if steps<=11 and area.distance(geo.Point(end))>1 and area.distance(geo.Point(start))<1.24:
            if not any(geo.Polygon([uv(*q)for q in ring]).covers(path.centroid) for ring in p.get('openings',[])):
                detail['forecourt']=True
        if not p.get('openings') and area.distance(geo.Point(end))>path.length*.83:
            # At the very end of a platform a footway node may be on the
            # kerb instead of the centre of its flight. Keep a full-width
            # stair inside the extension of a numbered boarding edge.
            for ls,refs in edges:
                for ref,segment in refs:
                    if segment.distance(geo.Point(start))>width/2 or segment.length<2:
                        continue
                    (a,s),(b,t)=segment.coords
                    ex,ez=(b-a)/segment.length,(t-s)/segment.length
                    if abs(ex*(end[0]-start[0])+ez*(end[1]-start[1]))<path.length*.955:
                        continue
                    dist=(start[0]-a)*ez-(start[1]-s)*ex
                    shift=min(1.42,width/2+.24-dist)
                    if shift>.03:
                        detail['offset']=xz(ez*shift,-ex*shift)
                        break
        for k,t,g in near:
            if t.get('highway')!='steps' or g.geom_type!='LineString':
                continue
            if g.distance(path)>.2 or path.buffer(.28).intersection(g).length<g.length*.79:
                continue
            lo,hi = sorted([path.project(geo.Point(g.coords[0])),path.project(geo.Point(g.coords[-1]))])
            parts.append((lo,hi,t))
        if len(parts)==2:
            parts.sort(key=lambda i:i[0])
            d = parts[1][0]-parts[0][1]
            split = parts[0][2].get('step_count','')
            if .33<d<2.7 and split.isdigit() and 0<int(split)<steps:
                detail.update(split=int(split),landing=round(d,2))
        if parts and parts[0][2].get('conveying'):
            detail['up'] = (parts[0][2].get('incline')=='up') == (parts[0][2]['conveying']!='backward')
        stairs.append(detail)
    if any(stairs):
        result['stairs'] = stairs
    for x,z,w,d in p.get('lifts',[]):
        a,s = uv(x,z)
        occupied.append(geo.box(a-w/2-.16,s-d/2-.18,a+w/2+.16,s+d/2+.18))

    def footprint(a,s,kind,opt):
        width,length = {
            'name':(.18,opt.get('length',3.8)), 'track':(.21,.23), 'lamp':(.25,.25),
            'section':(.23,.24),'clock':(.24,.23),'exit':(2.05,.23),
            'display':(opt.get('width',2.38),.22), 'ticket':(.66,.91),
            'validator':(.28,.29),'request':(.2,.2),'timetable':(.17,1.56),
            'bench':(.68,.66*opt.get('seats',3)+.08),'shelter':(opt.get('width',2),opt.get('length',4.6)),
            'bin':(.46,.46),'column':(.33,.33),
        }[kind]
        return geo.box(a-width/2,s-length/2,a+width/2,s+length/2)

    # The physical footprints above protect the bases of the poles. For a
    # passenger looking along the platform, reserve the full width of each
    # clock or sign at the height of the text on a departure board as well.
    wings={'section':.258,'track':.8,'clock':.34,'name':.036,'lamp':.018,'display':0}
    signs=[]
    def obscured(kind,shape):
        if kind not in wings:
            return False
        l,b,r,t=shape.bounds
        for other,(x,y,u,v) in signs:
            if (kind=='display')==(other=='display'):
                continue
            margin=wings[other]+wings[kind]
            depth=4.8 if 'track' in (kind,other) else 1.33
            if x<r+margin and u>l-margin and b<v+depth and t>y-depth:
                return True
        return False

    original = {}
    for i,(kind,x,z,*opts) in enumerate(base):
        if kind in ('lamp','display','timetable','name','track'):
            continue
        if tags.get(kind)=='no' and kind in ('bin','bench','shelter'):
            omit.add(i)
            continue
        original[i] = footprint(*uv(x,z),kind,opts[0] if opts else {})
        if kind in wings:
            signs.append((kind,original[i].bounds))
        occupied.append(original[i].buffer(.05,quad_segs=1))
    by_kind = Counter(base[i][0] for i in original)
    def put(kind,a,s,properties,source=None,margin=.13):
        shape = footprint(a,s,kind,properties)
        if not area.covers(shape) or obscured(kind,shape):
            return False
        if any(shape.intersects(other) for other in occupied):
            return False
        if any(line.distance(shape)<margin for ls,_ in edges for line in ls):
            return False
        opts = dict(properties)
        roof = next((r for g,r in roofs if g.covers(geo.Point(a,s)) and not r.get('hall')),None)
        if roof and kind=='lamp':
            return False
        if roof and kind in ('track','display','section','exit') and not opts.get('pole'):
            opts['ceiling'] = round(roof['height']-.13,2)
        if kind=='track':
            left,right = numbers(a,s)
            if not left and not right:
                return False
            opts.update(left=left,right=right)
            if city in ('k90','08215:1551','08121:26'):
                opts['squares']=True
        if source:
            opts['osm']=source
        extra.append([kind,*xz(a,s),opts])
        if kind in wings:
            signs.append((kind,shape.bounds))
        occupied.append(shape.buffer(.098,quad_segs=1))
        by_kind[kind]+=1
        return True

    # Place measured equipment before representative lamps and boards.
    candidates = []
    for key,t,g in near:
        if g.geom_type!='Point' or not area.covers(g):
            continue
        if t.get('layer')=='-1' or t.get('level')=='-1':
            continue
        pt = t.get('public_transport')
        opts = {}
        if pt=='platform_section_sign':
            name = t.get('platform_section_sign') or t.get('railway:platform:section') or t.get('ref')
            if not name or len(name)>5:
                continue
            opts['text']=name
            kind,priority='section',1
        elif pt in ('departures_board','destination_display'):
            kind,priority='display',0
            ref = t.get('platforms','')
            opts['ref'] = ref if ref in known else adjacent(g.x,g.y)
            opts['blue'] = t.get('display:background')=='blue'
            opts['width'] = 1.92 if city=='08215:1551' else 2.26
        elif pt in ('stop_request_button','on_demand_button'):
            kind,priority='request',2
        elif t.get('amenity')=='ticket_validator':
            kind,priority='validator',2
        elif t.get('highway')=='street_lamp':
            kind,priority='lamp',4
            if city=='08215:1551':
                opts['cap']=True
        elif t.get('man_made')=='column' and 'power' not in t:
            kind,priority='column',1
            if not any(r.covers(g) for r,_ in roofs):
                continue
        elif pt=='info_board' and t.get('support') not in ('wall_mounted','street_furniture:transit_shelter'):
            kind,priority='timetable',3
        else:
            continue
        if t.get('support')=='pole' and kind in ('section','display'):
            opts['pole']=True
        candidates.append((priority,key,kind,g.x,g.y,opts))
    for _,key,kind,a,s,opts in sorted(candidates):
        if kind=='display':
            variants=[opts,{**opts,'width':1.72},{**opts,'width':1.43}]
        else:
            variants=[opts]
        displacements = [(0,0),(0,.22),(0,-.22),(.26,0),(-.26,0),(0,.53),(0,-.53),
                         (.48,0),(-.48,0),(.68,0),(-.68,0),(0,2.1),(0,-2.1)]
        any(put(kind,a+u,s+v,opt,key,.19 if kind!='display' else .23)
            for u,v in displacements for opt in variants)
    mapped = by_kind.copy()
    for i,(kind,x,z,*opts) in enumerate(base):
        if i in original or i in omit:
            continue
        opt=opts[0] if opts else {}
        if (kind=='lamp' and tags.get('lit')=='no' or kind=='display' and
            (tags.get('passenger_information_display')=='no' or tags.get('departures_board')=='no')):
            omit.add(i)
            continue
        if mapped[kind] and kind in ('lamp','display','timetable'):
            if kind!='lamp' or any(e[0]==kind and math.hypot(e[1]-x,e[2]-z)<18 for e in extra):
                omit.add(i)
                continue
        a,s=uv(x,z)
        footprint0=footprint(a,s,kind,opt)
        if any(footprint0.intersects(q) for q in occupied) or obscured(kind,footprint0):
            omit.add(i)
            options=[opt]
            if kind=='display':
                options+=[{**opt,'width':v} for v in (1.72,1.43)]
            for d in (1,-1,2,-2,3.8,-3.8,5.7,-5.7):
                if any(put(kind,a,s+d,v) for v in options):
                    break
            continue
        if kind in wings:
            signs.append((kind,footprint0.bounds))
        occupied.append(footprint0)
        by_kind[kind]+=1

    def free(kind,options,margin):
        # A compact mast also fits the short section of a divided island.
        lo,start,hi,end=bounds
        n=max(1,math.ceil((end-start)/.58))
        for i in sorted(range(n),key=lambda j:abs(j-(n-1)/2)):
            s=start+(end-start)*(i+.5)/n
            cuts=area.intersection(geo.LineString([(lo-1,s),(hi+1,s)]))
            for line in geo.get_parts(cuts):
                if line.length<.51:
                    continue
                left,_,right,_=line.bounds
                for f in (.5,.25,.75,.12,.88):
                    x=left+(right-left)*f
                    if any(put(kind,x,s,opts,None,margin) for opts in options):
                        return True
        return False

    if not by_kind['name']:
        free('name',[{'length':w} for w in (3.23,2.52,1.69,1.08)],.24)
    shown={r for i,entry in enumerate(base+extra) if entry[0]=='track' and i not in omit
           for r in (entry[3].get('left'),entry[3].get('right')) if r}
    if set(known)-shown:
        free('track',[{'compact':True}],.42)
    surveyed=any(e[0]=='display' for e in base)
    tagged=tags.get('passenger_information_display')=='yes' or 'realtime' in tags.get('departures_board','')
    excluded=tags.get('passenger_information_display')=='no' or tags.get('departures_board')=='no'
    if not by_kind['display'] and not excluded and (tagged or surveyed):
        free('display',[{'width':w}for w in (2.12,1.63,1.34)],.18)
    if omit:
        result['omit']=sorted(omit)
    if extra:
        result['extra']=extra
    return result


def footbridge(station,near,records):
    """Find the above-track route from a surveyed stair head to its lifts.

    The OSM level alone is ambiguous: an elevated station can use 0;1 for
    stairs up from a pedestrian subway as well as for a bridge. Require the
    stair head to be joined to a mapped pedestrian bridge, on the same layer.
    """
    ox,oz=station['origin']
    def local(q):
        return [round(q[0]-ox,2),round(q[1]-oz,2)]
    ways=[(k,t,g) for k,t,g in near if t.get('bridge')=='yes' and
          t.get('highway') in ('path','footway','pedestrian') and g.geom_type=='LineString']
    if not ways:
        return
    flights,links,levels=[],set(),[]
    gates=[]
    for i,p in enumerate(station['platforms']):
        for j,(x,z,u,v,width,n,_) in enumerate(p.get('stairs',[])):
            head=geo.Point(ox+x,oz+z)
            meets={k for k,t,g in ways if g.distance(head)<.15}
            if n<27 or not meets:
                continue
            flights.append([i,j])
            links.update(meets)
            levels.append(n*.169+.07+p['height'])
            gates.append(geo.LineString([head,(ox+u,oz+v)]).buffer(width/2+.065,cap_style='flat'))
    if not links:
        return
    pending=True
    while pending:
        pending=False
        for k,t,g in ways:
            if k in links:
                continue
            if any(k2 in links and t.get('layer')==t2.get('layer') and g.distance(g2)<.06
                   for k2,t2,g2 in ways):
                links.add(k)
                pending=True
    selected=[(k,t,g)for k,t,g in ways if k in links]
    road=None
    accesses=[]
    # A sidewalk on a road bridge shares its deck and abutments with the
    # carriageway. Match two parallel ways, not a road just crossing a path.
    for k,t,g in near:
        if t.get('highway') not in ROADS[:5] or t.get('bridge')!='yes' or g.geom_type!='LineString':
            continue
        neighbours=[]
        for key,tag,shape in ways:
            if not .76*g.length<shape.length<1.24*g.length:
                continue
            gaps=[g.distance(shape.interpolate(x,normalized=True)) for x in (.09,.5,.91)]
            if min(gaps)>2.38 and max(gaps)<10 and max(gaps)-min(gaps)<2.45:
                neighbours.append((key,tag,shape,median(gaps)))
        if not any(key in links for key,*_ in neighbours):
            continue
        for key,tag,shape,gap in neighbours:
            if key not in links:
                links.add(key)
                selected.append((key,tag,shape))
        roadway=min(item[3] for item in neighbours)*2-1.94
        half=max(item[3] for item in neighbours)+1.16
        road={'osm':k,'width':round(max(5,min(9.9,roadway)),2),'outer':round(half,2),
              'axis':[local(pt)for pt in g.coords]}
        for end in (g.coords[0],g.coords[-1]):
            for key,tag,part in near:
                if key==k or tag.get('name')!=t.get('name') or tag.get('highway')!=t['highway']:
                    continue
                if part.geom_type!='LineString':
                    continue
                if math.dist(end,part.coords[-1])<.04:
                    part=geo.reverse(part)
                if math.dist(end,part.coords[0])<.04 and part.length>3:
                    approach=substring(part,0,min(part.length,78))
                    accesses.append([local(q)for q in approach.coords])
                    break
        road['approaches']=accesses
        road['supports']=[]
        obstacles=geo.union_all([shape for _,props,shape in near if
                  (props.get('railway')in ('rail','light_rail','tram') or
                  props.get('highway')in ROADS and props.get('bridge')!='yes' and props.get('name')!=t.get('name'))
                  and shape.geom_type=='LineString'])
        for f in ((.04,.235,.759,.96)if g.length>60 else (.071,.929)):
            for d in (0,-1.7,1.7,-3.3,3.3):
                position=g.length*f+d
                if position<.78 or position>g.length-.78:
                    continue
                a=g.interpolate(position-.17)
                b=g.interpolate(position+.17)
                mid=g.interpolate(position)
                yaw=round(math.atan2(b.x-a.x,b.y-a.y),5)
                ends=[(mid.x+s*half*.71*math.cos(yaw),mid.y-s*half*.71*math.sin(yaw)) for s in (-1,1)]
                if not obstacles.is_empty and obstacles.distance(geo.LineString(ends))<2.8:
                    continue
                road['supports'].append([*local(mid.coords[0]),yaw])
                break
        break
    paths=geo.union_all([g for _,_,g in selected])
    height=round(max(6.76,min(9.4,median(levels))),2)
    exterior=[]
    for k,t,g in near:
        if t.get('highway')!='steps' or g.geom_type!='LineString' or g.length<5:
            continue
        if '1' not in t.get('level','').split(';'):
            continue
        high,low=(g.coords[0],g.coords[-1]) if t.get('incline')=='down' else (g.coords[-1],g.coords[0])
        if paths.distance(geo.Point(high))>.11:
            continue
        if any(door.distance(geo.Point(high))<.32 for door in gates):
            continue
        n=t.get('step_count','')
        w=t.get('width','')
        n=int(n)if n.isdigit() else round(g.length/.3)
        w=float(w)if re.fullmatch(r'\d+(?:\.\d+)?',w) else 2.4
        exterior.append([*local(high),*local(low),round(w,2),n])
        gates.append(geo.LineString([high,low]).buffer(w/2+.065,cap_style='flat'))
    lifts,added=[],[]
    for k,t,g in near:
        if t.get('highway')!='elevator' or g.geom_type!='Point' or paths.distance(g)>2.05:
            continue
        if t.get('level') and '1' not in t['level'].split(';'):
            continue
        x,z=local(g.coords[0])
        known=[(i,j,w,l) for i,p in enumerate(station['platforms'])
               for j,(u,v,w,l) in enumerate(p.get('lifts',[])) if math.hypot(u-x,v-z)<.28]
        if known:
            i,j,w,l=known[0]
            yaw=station['platforms'][i]['yaw']
            lifts.append([i,j])
        else:
            # Lifts just outside a platform are absent from its original
            # polygon. Keep the surveyed node, facing the connecting path.
            neighbours=[(math.dist(p,g.coords[0]),q) for _,_,way in selected
                        for p,q in ((way.coords[0],way.coords[1]),(way.coords[-1],way.coords[-2]))]
            _,(u,v)=min(neighbours)
            w,l=2.15,2.95
            yaw=round(math.atan2(u-g.x,v-g.y),5)
            added.append([x,z,w,l,yaw,k])
        def corner(a,b):
            return (g.x+a*math.cos(yaw)+b*math.sin(yaw),g.y-a*math.sin(yaw)+b*math.cos(yaw))
        gates.append(geo.Polygon([corner(d*(w/2+.08),s*(l/2+.064))for d,s in ((-1,-1),(1,-1),(1,1),(-1,1))]))
    def polygon_lines(g):
        result=[]
        for p in geo.get_parts(g):
            if p.geom_type=='Polygon' and p.area>.18:
                result.append([local(q) for q in list(p.exterior.coords)[:-1]])
        return result
    def dimensions(t):
        m=re.match(r'(\d+(?:\.\d+)?)',t.get('width',''))
        return max(1.64,min(4,float(m[1]))) if m else 2.45
    floor,roofs,ramps=[],[],[]
    if road:
        centre=geo.LineString([(x+ox,z+oz)for x,z in road['axis']])
        floor.append(centre.buffer(road['outer'],cap_style='flat',join_style='mitre'))
    for k,t,g in selected:
        width=dimensions(t)
        if t.get('level')=='0;1' and t.get('incline','').endswith('%') and g.length>30:
            slope=abs(float(t['incline'][:-1]))*.01
            if slope>.06:
                ramps.append([local(g.coords[-1]),local(g.coords[0]),width,round(max(.03,height-g.length*slope),2)])
                continue
        piece=g.buffer(width/2,cap_style='square',join_style='mitre')
        floor.append(piece)
        if t.get('covered')=='yes':
            roofs.append(piece)
    if not floor:
        return
    replaced=[]
    # A canopy above a footbridge can also be mapped as building=roof.
    # Prefer those exact outlines to the buffered centreline. In Sinsheim
    # the lower 'roof' is the bridge deck itself, above the track.
    footprint=geo.union_all(floor)
    for r in station.get('roofs',[]):
        area=geo.Polygon([(x+ox,z+oz)for x,z in r['outline']])
        tags=records[r['osm']][0]
        if area.intersection(footprint).area<.48*area.area or r['height']<5:
            continue
        replaced.append(r['osm'])
        if tags.get('roof:material')=='glass':
            roofs=[area]
        else:
            floor.append(area)
    # Unify junctions before outlining the railings. The stair and lift
    # footprints punch actual openings in the walkable perimeter.
    holes=geo.union_all(gates)
    slab=geo.union_all(floor).difference(holes).simplify(.034)
    rail=slab.boundary.difference(holes.buffer(.115))
    if road:
        rail=rail.difference(centre.buffer(road['outer']-.29))
    for start,end,w,_ in ramps:
        line=geo.LineString([(x+ox,z+oz)for x,z in (start,end)])
        rail=rail.difference(line.buffer(w/2+.1))
    result={'osm':sorted(links),'flights':flights,'height':height,'deck':polygon_lines(slab),
            'rails':[[local(q) for q in line.coords] for line in geo.get_parts(rail)
                     if line.geom_type=='LineString' and line.length>.15]}
    if roofs:
        result['cover']=polygon_lines(geo.union_all(roofs).simplify(.034))
    if replaced:
        result['replaced']=replaced
    if lifts:
        result['lifts']=lifts
    if added:
        result['extra']=added
    if ramps:
        result['ramps']=ramps
    if exterior:
        result['exterior']=exterior
    if road:
        result['road']=road
    # Sinsheim: the cable-stayed bridge polygon w552220054 has its pylon
    # mapped separately as a building. Keep its actual centre, colour and
    # estimated OSM height instead of rendering a generic square building.
    if 'w111809692' in links and 'w1495002718' in links:
        hull=geo.Polygon([(3.29,12.21),(3.63,12.69),(4.21,12.64),
                          (4.46,12.10),(4.12,11.63),(3.54,11.68)])
        pylon=hull.centroid
        spans=[]
        for key,tag,shape in selected:
            if key not in ('w111809692','w1495002718'):
                continue
            ends=sorted([local(shape.coords[0]),local(shape.coords[-1])],
                        key=lambda pt:pylon.distance(geo.Point(pt)))
            spans.append([*ends,dimensions(tag)])
        result['pylon']={'osm':'w1495002721','x':round(pylon.x,2),'z':round(pylon.y,2),
                         'radius':round(hull.length/6,2),'height':15,'colour':0x739bd0,
                         'spans':spans}
    return result


def build(records,features,stops):
    entries = [(k,t,geo.Point(q[0]) if len(q)==1 else geo.LineString(q))
               for k,(t,q) in sorted(features.items())]
    tree = geo.STRtree([g for _,_,g in entries])
    platforms,roofs,bridges,names = {},{},{},{}
    for sid,station in stops.items():
        ox,oz=station['origin']
        if any(p.get('stairs') for p in station['platforms']):
            near=[entries[i] for i in sorted(tree.query(geo.Point(ox,oz),predicate='dwithin',distance=420))]
            bridge=footbridge(station,near,records)
            if bridge:
                bridges[station['platforms'][0]['osm']]=bridge
        titles=set()
        for p in station['platforms']:
            shape=geo.Polygon([(x+ox,z+oz)for x,z in p['outline']])
            near=[entries[i] for i in sorted(tree.query(shape,predicate='dwithin',distance=27))]
            for key,tag,g in near:
                if tag.get('railway') not in ('stop','halt','station') or tag.get('tram')=='yes':
                    continue
                title=tag.get('uic_name') or tag.get('name')
                if title and g.geom_type=='Point' and shape.distance(g)<4.2:
                    titles.add(title.replace('Hauptbahnhof','Hbf'))
            patch=platform_layout(p,station,records,near,sid)
            if patch:
                platforms[p['osm']]=patch
        # Use the local railway label if all of the stop nodes agree. A
        # passenger timetable can include the town prefix or the bus station.
        if len(titles)==1:
            names[sid]=titles.pop()
        for r in station.get('roofs',[]):
            tags=records[r['osm']][0]
            options={k:tags['roof:'+k] for k in ('shape','material','colour','angle') if 'roof:'+k in tags}
            if 'min_height' in tags:
                options['minimum']=tags['min_height']
            if options:
                roofs[r['osm']]=options
    return {'source':'© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
            'platforms':platforms,'roofs':roofs,'bridges':bridges,'names':names}


def check(data,stops):
    missing=Counter()
    mapped=Counter()
    seen=set()
    for sid,s in stops.items():
        for p in s['platforms']:
            patch=data['platforms'].get(p['osm'],{})
            fixtures=[f for i,f in enumerate(p.get('fixtures',[])) if i not in patch.get('omit',[])]
            fixtures.extend(patch.get('extra',[]))
            area=geo.Polygon(p['outline'])
            for kind,x,z,opts in patch.get('extra',[]):
                assert area.covers(geo.Point(x,z)),(sid,p['osm'],kind,x,z)
                if opts.get('osm'):
                    mapped[kind]+=1
                    assert opts['osm'] not in seen,(sid,opts)
                    seen.add(opts['osm'])
            keys={f[0] for f in fixtures}
            if 'name' not in keys:
                missing['names']+=1
            shown={r for entry in fixtures if entry[0]=='track'
                   for r in (entry[3].get('left'),entry[3].get('right')) if r}
            if set(patch.get('refs',[]))-shown:
                missing['numbers']+=1
            c,sn=math.cos(p['yaw']),math.sin(p['yaw'])
            panels=[(x,z,(o[0] if o else {}).get('width',2.38)/2)
                    for kind,x,z,*o in fixtures if kind=='display']
            for kind,x,z,*opts in fixtures:
                if kind=='track':
                    r=opts[0]
                    assert {r.get('left',''),r.get('right','')}-{''}<=set(patch['refs']),(sid,p['osm'],r)
                half={'clock':.39,'track':.825,'section':.312,'lamp':.10}.get(kind)
                if half:
                    for a,b,w in panels:
                        across=abs((x-a)*c-(z-b)*sn)
                        along=abs((x-a)*sn+(z-b)*c)
                        assert across>w+half or along>1.3,(sid,p['osm'],'display blocked by',kind)
    print(len(stops),'stations,',len(data['platforms']),'enriched sections,',len(seen),'mapped items',mapped)
    print('Missing signs',missing)
    if missing:
        raise ValueError('Missing platform signs: '+str(missing))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,nargs='?',default=Path('raw-data'))
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--stations',nargs='+',metavar='ID',help='replace only these stations')
    args=parser.parse_args()
    stops=orjson.loads(SURVEY.read_bytes())['stops']
    if args.check or args.stations:
        data=orjson.loads(OUTPUT.read_bytes())
    if args.stations:
        only={sid:stops[sid] for sid in args.stations}
        fresh=build(*sources(args.source,only,args.cache),only)
        # Fixtures are addressed by index, so nothing of the old entry stays.
        for sid,s in only.items():
            data['names'].pop(sid,None)
            for p in s['platforms']:
                data['platforms'].pop(p['osm'],None)
                data['bridges'].pop(p['osm'],None)
            for r in s.get('roofs',[]):
                data['roofs'].pop(r['osm'],None)
        for key in ('platforms','roofs','bridges','names'):
            data[key].update(fresh[key])
    elif not args.check:
        data=build(*sources(args.source,stops,args.cache),stops)
    check(data,stops)
    if not args.check:
        OUTPUT.write_bytes(orjson.dumps(data))
