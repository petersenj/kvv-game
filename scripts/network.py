"""Rebuild the simulation graph from the 20261211 KVV CC0 feed, after extract-gtfs.py."""
import json,sys,re,math
from collections import defaultdict
data=json.load(open(sys.argv[1]))
assert data['version']=='20261211', 'Pattern numbers must be selected afresh for a new feed.'
patterns=data['patterns']
# One representative through working per line, plus branches. Remove duplicate
# timed stops and insert intermediate stops where a chosen train skips one.
selection={'1':1,'2':4,'3':9,'4':1,'5':2,'6':0,'8':1,'9':0,'17':2,'18':0,'19':0,
           'S1':7,'S2':0,'S4':9,'S5':1,'S6':1,'S7':0,'S8':4,'S11':0,'S12':5,
           'S31':0,'S32':0,'S41':0,'S42':0,'S51':4,'S52':0,'S53':1,'S71':3,'S81':1}
alias={'6':'go','1001':'du','1002':'kr','1003':'ka','1004':'eu','39':'mu','1011':'py','1012':'et','1013':'ko','74':'au'}
stops={};lines={}
def add(s):
    name,lat,lon=data['coords'][s]
    name=re.sub(r'^(?:Karlsruhe |KA )','',name)
    key=s.replace('Pde:','').replace('08212:','k')
    if key.startswith('k'): key=alias.get(key[1:],key)
    stops[key]=[name,round(lat,6),round(lon,6)]
    return key
def find(name):
    for line in patterns.values():
        for path,_ in line:
            for i in path:
                if i in data['coords'] and re.sub(r'^(?:Karlsruhe |KA )','',data['coords'][i][0])==name: return add(i)
    raise KeyError(name)
def ids(path):
    out=[]
    for sid in path:
        k=add(sid)
        if not out or (out[-1]!=k and stops[out[-1]][0]!=stops[k][0]):out.append(k)
    return out
for l,i in selection.items():
    line=ids(patterns[l][i][0])
    if l=='S8':line.reverse()
    lines[l]=line
def insert(l,at,*seq):
    i=lines[l].index(find(at))+1
    lines[l][i:i]=[find(n) for n in seq]
insert('3','Daxlanden Waidweg','Daxlanden Tierheim')
insert('4','Durlacher Tor/KIT-Campus Süd','Kronenplatz')
insert('18','Tullastraße/Alter Schlachthof','Weinweg','Durlach Untermühlstraße')
insert('S12','Albtalbahnhof','Dammerstock','Schloss Rüppurr','Rüppurr Ostendorfplatz','Rüppurr Tulpenstraße','Rüppurr Battstraße','Ettlingen Neuwiesenreben')
insert('S12','Ettlingen Albgaubad','Ettlingen Spinnerei')
insert('S4','Durlach Bahnhof','Durlach Hubstraße')
insert('S52','Karlsruhe-Knielingen','Maxau')
lines['S1 Nord']=[find('KIT-Campus Nord'),find('Leopoldshafen Frankfurter Straße')]
lines['4E']=[find(a) for a in ('Konzerthaus','Kongresszentrum','Rüppurrer Tor')]
lines['1E']=[find(a) for a in ('Durlach Pfinztalstraße','Durlach Gritznerstraße')]
# Actual through workings at the mainline station. The adjacent local stop
# is a separate platform group. Its pedestrian transfer is not a rail edge.
for key,n in [('S4',130),('S5',20)]:
    lines[key+' Eilzug']=ids(patterns[key][n][0])[::-1]
# Several through workings call twice at the same GTFS parent. Keep the
# separate boarding points on either side of the junction. Coordinates are
# the centres of the two OSM platform edges in each direction group.
groups={
    'k37':['Europaplatz / Karlstraße',49.0093894,8.3949480],
    'k37w':['Europaplatz / Kaiserstraße',49.0100471,8.3941140],
    'k7':['Tullastraße/Alter Schlachthof',49.0061441,8.4323794],
    'k7n':['Tullastraße / Nord',49.0070138,8.4314206],
    'k61':['Karlstor / Karlstraße',49.0047960,8.3945743],
    'k61e':['Karlstor / Kriegsstraße',49.0054853,8.3958102],
    'k62':['Mathystraße / Karlstraße',49.0019473,8.3942807],
    'k62w':['Mathystraße / West',49.0026348,8.3932879],
    'k402':['Hauptfriedhof / West',49.0137141,8.4296745],
    'k402s':['Hauptfriedhof / Süd',49.0133159,8.4309987],
    'k51':['Entenfang / Ost',49.0107554,8.3595351],
    'k51w':['Entenfang / West',49.0107985,8.3580713],
    'k51s':['Entenfang / Südost',49.0099362,8.3593652],
    'k80':['Kronenplatz',49.0084726,8.4100460],
    'k64':['Arbeitsagentur',49.0035881,8.3864412],
}
def group(line,key,*sequence):
    p=lines[line]
    i=p.index(key)
    p[i:i+1]=sequence
for line in ['2','3','4']:group(line,'k37','k37','k37w')
group('S12','k37','k37w','k37')
group('3','k402','k402s','k402')
for line in ['17','18','S2']:group(line,'k402','k402s')
group('18','k7','k7n','k7')
for line in ['17','S2']:group(line,'k7','k7n')
group('4','k61','k61e')
group('5','k61','k61e','k61')
for line in ['2','5']:group(line,'k62','k62w')
group('17','k62','k62','k62w')
for line in ['5','17']:group(line,'k51','k51','k51w')
group('9','k51','k51w','k51')
group('19','k51','k51w')
# The two circular workings use different sides of Entenfang on their
# return. Only line 9 calls at the southeast platform before track 3.
# Keep the surveyed diversion available, and use the standard tracks
# via Hübschstraße for line 5. The southeast platform is westbound only.
detour=lines['5']
lines['5']=detour[:detour.index('k603')+1]+['k505','k504','k503','k51s','k51w','k58','k501']
returns={'5':[s for s in reversed(lines['5']) if s!='k51s']}
for key,parts in [('9',['k51s','k51w']),('19',['k51','k51w'])]:
    seq=ids(patterns[key][1][0])
    i=seq.index('k51')
    seq[i:i+1]=parts
    returns[key]=seq
# Additional service families in the two operator feeds. Pattern numbers
# refer to the same snapshot as the regular lines. Consecutive platforms
# at a shared GTFS parent are expanded only where the working calls twice.
def extra(key,index,**replacements):
    line=key.split()[0]
    lines[key]=ids(patterns[line][index][0])
    for stop,sequence in replacements.items():
        group(key,stop,*sequence.split())
extra('NL1',1,k402='k402s',k7='k7n')
extra('NL2',0,k37='k37w k37')
extra('FEX Menzingen',0)
extra('FEX Odenheim',2)
extra('S41 Hafenmarkt',1)
extra('S42 Hafenmarkt',1)
extra('S42 Heilbronn Hbf',10)
extra('S42 Lauffen',34)
extra('S4 Weinsberg',108)
extra('5 Europaplatz',0,k61='k61e',k37='k37 k37w')
extra('5 Wende',9,k51='k51w k51')
# From the west, passengers alight at Mühlburger Tor. The tram then turns on
# the ring at Kaiserplatz, without a stop on the western link.
if lines['5 Wende'][-1]=='k38':lines['5 Wende'].pop()
extra('1 Auer Straße',8)
extra('E',0)
extra('E Betriebshof West',116)
extra('E Betriebshof Ost',59,k7='k7n')
extra('E Gerwigstraße',117,k7='k7 k7n')
extra('E Gleis 88',118,k7='k7n')
extra('E Tullastraße',2)
extra('E Rintheim',3)
extra('5 Gleis 43',5,k7='k7n',k61='k61e',k37='k37 k37w')
extra('5 Gleis 44',13,k61='k61e',k37='k37 k37w')
extra('5 Einrückfahrt',4,k61='k61e',k37='k37w k37')
# Real diversions and short workings. A selected service can use a
# separate arm at the same stop even if both arms share a GTFS parent.
extra('1 Oberirdisch',4,k37='k37w k37',k61='k61e')
extra('4 Kriegsstraße',0,k37='k37w k37',k61='k61e')
extra('E Händelstraße',9,k51='k51 k51w')
extra('3 Lessingstraße',14,k402='k402 k402s')
extra('S5 Rheinhafen',30)
extra('S4 Grötzingen',6)
extra('S42 Harmonie',12)
extra('S41 Harmonie',26)
extra('2 Tivoli',12)
extra('S52 Karlsruhe Hbf',3)
extra('S8 Karlsruhe Hbf',39)
extra('4 Konzerthaus',13,k37='k37w k37')
extra('1 Pfinztalstraße',11)
extra('5 Hauptfriedhof',15)
extra('E Ostmarkstraße',97,k37='k37w k37',k61='k61e')
extra('E Vorplatz',51,k37='k37w')
extra('E Südweststadt',65,k7='k7n',k62='k62w')
extra('E Betriebsfahrt',155,k7='k7n')
extra('S42 Hauptbahnhof Lauffen',32)
extra('S2 Rheinbergstraße',6,k402='k402s',k7='k7n',k51='k51 k51w')
# These short workings follow contiguous sections of the existing routes.
# Preserve their order so the line picker and precomputed distances agree.
def short_workings(lines):
    variants={
        'S1':[
            ('Hochstetten - Ettlingen Albgaubad','08215:1157','08215:1235'),
            ('Neureut - Ettlingen Albgaubad','k1115','08215:1235'),
            ('Neureut - Bad Herrenalb','k1115','08235:9558')],
        'S4':[
            ('Albtalbahnhof - Bretten','k1201','08215:1551'),
            ('Albtalbahnhof - Flehingen','k1201','08215:32092')],
        'S5':[
            ('Rheinbergstraße - Berghausen','k107','08215:2008'),
            ('Rheinbergstraße - Wörth','k107','07334:1731'),
            ('Rheinbergstraße - Söllingen','k107','08215:1617'),
            ('Wörth Badepark - Berghausen','07334:1738','08215:2008'),
            ('Wörth Badepark - Söllingen','07334:1738','08215:1617')],
        'S7':[('Baden-Baden','k7','08211:1847')],
        'S8':[('Freudenstadt Hbf','k7','08237:1050')],
        'S31':[('Bruchsal - Odenheim','08215:1856','08215:31008')],
        'S32':[('Bruchsal - Menzingen','08215:1856','08215:32009')],
        'S11':[('Neureut - Ittersbach','k1115','08215:1410')],
        'S2':[
            ('Reitschulschlag - Rheinstrandsiedlung','k3013','k206'),
            ('Reitschulschlag - Mörsch Bach-West','k3013','08215:1501'),
            ('Blankenloch Nord - Rheinstrandsiedlung','08215:32033','k206'),
            ('Blankenloch Nord - Mörsch Bach-West','08215:32033','08215:1501')]
    }
    out={}
    for key,path in lines.items():
        out[key]=path
        base='S2' if key=='S2 Rheinbergstraße' else key
        if key=='S2':continue
        for label,start,end in variants.get(base,[]):
            route=lines[base]
            if route.index(end)<route.index(start):
                route=route[::-1]
            start_index=route.index(start)
            out[base+' '+label]=route[start_index:route.index(end,start_index+1)+1]
        if key=='S6':
            # Through services from Karlsruhe turn back in Pforzheim.
            s5=lines['S5']
            out['S6 Rheinbergstraße - Bad Wildbad Kurpark']=s5[s5.index('k107'):]+path[1:]
            out['S6 Hauptbahnhof - Bad Wildbad Kurpark']=(
                ['k90','k801','k1521']+s5[s5.index('08215:1617'):]+path[1:])
    return out

lines=short_workings(lines)
# Event service: return from the Hallenbad crossover via the mapped siding.
event='S2 Hauptbahnhof - Messe'
outbound=list(reversed(lines['S1']))
s2=lines['S2']
back=list(reversed(s2))
line3=list(reversed(lines['3']))
lines[event]=(outbound[outbound.index('k89'):outbound.index('mu')+1]+
              s2[s2.index('k41'):s2.index('08215:212')+1]+['special:hallenbad-turn'])
returns[event]=(['special:hallenbad-turn','08215:212','special:leichtsand-siding']+
                back[back.index('08215:210'):back.index('mu')+1]+
                line3[line3.index('k37w'):line3.index('k89')+1])
service_options={
    event:{'vehicle':'ET2010','counter':'same-service','counterWeight':4,'turnaround':True},
    '1 Pfinztalstraße':{'counter':False},
    '1 Auer Straße':{'counter':False},
}
# Direction signs can differ from the physical name at the last stop.
destination_names={
    '1':{'forward': 'Heide', 'reverse': 'Durlach'},
    '3':{'forward': 'Rappenwört'},
    'S1':{'forward': 'Bad Herrenalb'},
    'S1 Neureut - Bad Herrenalb':{'forward': 'Bad Herrenalb'},
    'S4 Albtalbahnhof - Bretten':{'forward':'Bretten'},
    'S4 Albtalbahnhof - Flehingen':{'forward':'Flehingen'},
    'S7 Baden-Baden':{'forward':'Baden-Baden'},
    'FEX Menzingen':{'forward': 'Bad Herrenalb'},
    'FEX Odenheim':{'forward': 'Bad Herrenalb'},
    'S2':{'forward': 'Rheinstetten', 'reverse': 'Spöck'},
    'S2 Rheinbergstraße':{'reverse': 'Spöck'},
    'S2 Reitschulschlag - Rheinstrandsiedlung':{'forward': 'Rheinstrandsiedlung', 'reverse': 'Reitschulschlag'},
    'S2 Reitschulschlag - Mörsch Bach-West':{'forward': 'Rheinstetten', 'reverse': 'Reitschulschlag'},
    'S2 Blankenloch Nord - Rheinstrandsiedlung':{'forward': 'Rheinstrandsiedlung'},
    'S2 Blankenloch Nord - Mörsch Bach-West':{'forward': 'Rheinstetten'},
    event:{'forward':'Messe/Leichtsandstraße','reverse':'Hauptbahnhof'},
}
lines['5 Yorckstraße']=detour
stops.update(groups)
stops.update({
    'special:hallenbad-turn':['Forchheim Hallenbad Wende',48.97708028,8.31486862],
    'special:leichtsand-siding':['Forchheim Leichtsandstraße Abstellgleis',48.98112545,8.32186077],
})
stops['k6017'][0]='Karlsruhe West'
# The feed lists a dot in place of a name for this non-public depot point.
stops['k9009'][0]='Betriebspunkt 9009'
# The feed places the turning point in the road. Use the western link of the ring.
stops['k38']=['Europaplatz (Wende)',49.010194,8.388335]
stops['08121:24'][0]='Harmonie / Hafenmarktpassage'
# KVV 20261211 lists Pfinztalstraße only as a last or no-pickup point.
# It is distinct from the Pforzheimer Straße siding (de:k799:3:3).
technical=[k for k in stops if k in ('k38','k798','k9009','k990','de:k799:3:3') or k.startswith(('de:k90','special:'))]
itineraries=[*lines.values(),*returns.values()]
stops={k:stops[k] for k in sorted({i for line in itineraries for i in line})}
graph=defaultdict(set)
for l,path in [*lines.items(),*returns.items()]:
    for a,b in zip(path,path[1:]):
        graph[a].add(b);graph[b].add(a)
        if a==b:print('duplicate',l,a)
visited=set()
def visit(k):
    if k in visited:return
    visited.add(k)
    for v in graph[k]: visit(v)
visit('du')
print(len(stops),'stations',len(lines),'patterns',sum(len(v)>2 for v in graph.values()),'junctions')
print('unreachable:',[stops[k][0] for k in set(stops)-visited])
print('branches:',[stops[k][0] for k,v in graph.items() if len(v)>2])
for a,l in graph.items():
    for b in l:
        if a>b: continue
        d=math.hypot((stops[a][1]-stops[b][1])*111000,(stops[a][2]-stops[b][2])*73000)
        if d<125 or d>7500:print('distance',a,b,stops[a][0],stops[b][0],round(d))
with open('src/data/network-data.json','w') as f:json.dump(dict(version=data['version'],stops=stops,lines=lines,serviceOptions=service_options,destinationNames=destination_names,returns=returns,technical=technical),f,ensure_ascii=False,indent=1)
