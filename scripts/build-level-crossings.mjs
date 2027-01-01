// Level crossings with barriers, lights, St Andrew's crosses and barrier
// railings for pedestrians. © OpenStreetMap contributors, ODbL 1.0.
//
// Add a crossing by listing its OSM nodes (railway=level_crossing or crossing)
// below, one passage per road or footpath. Then download and run:
//   curl -A osm-import/1.0 --data-urlencode "data@query.txt" \
//     https://overpass-api.de/api/interpreter -o crossings-osm.json
//   node scripts/build-level-crossings.mjs crossings-osm.json
// `node scripts/build-level-crossings.mjs --query` prints the query.
//
// OSM has the kind of protection, the captions and some of the railings. The
// positions of masts, arms and the other railings are not mapped. They are derived from the road width, the
// pavements and the clearance to the tracks and are estimates.
import {readFileSync,writeFileSync} from 'node:fs'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {catenaryInventory} from '../src/track/infrastructure/catenary-data.js'

const sites=[
  {name:'Neuwiesenreben',passages:[{nodes:[1832146189,1695257270]}]},
  {name:'Hermann-Löns-Weg',passages:[{nodes:[29126400,1695257247]}]},
  {name:'Fußweg südlich Hermann-Löns-Weg',passages:[{nodes:[29791591,995051374]}]},
  // The pavements have their own railings here, the arms only span the road.
  {name:'Wasenstraße',passages:[{nodes:[29126398,798150505],roadOnly:true},{nodes:[1211873327,1211873502]},
    {nodes:[1211873211,8118720623],railings:true}]},
  {name:'Rheinstraße',passages:[{nodes:[29126399,798150559]}]},
  {name:'Karl-Friedrich-Straße',passages:[{nodes:[29124492,798150549]}]},
  // The branch line to Ettlingen West crosses the same street 23 m away.
  // Both are secured together, there is no room to wait in between.
  {name:'Schleinkoferstraße',passages:[{nodes:[30088318,29027990,798150519]}]},
  {name:'Rastatter Straße',passages:[{nodes:[1211873330,1211873631]},{nodes:[30088304,798150531]},
    {nodes:[30088305,782769109]},{nodes:[1211873663,1211873532]}]},
  {name:'Türkenlouisstraße',passages:[{nodes:[30085735,784066926]}]},
  {name:'Dachrebenweg',passages:[{nodes:[1211873646,1211873363,29417490,1211873611,1211873526]}]},
  // Only the two through tracks of the footpath have lights.
  {name:'Wilhelmstraße',passages:[{nodes:[1211873649,29027938,1211873428,1211873506]},
    {nodes:[3830026008,3830026010]}]},
  // Beside Zündhütle. Each carriageway of the Südtangente is a passage.
  {name:'Südtangente',passages:[{nodes:[1513176625,1513176637]},{nodes:[1513176801,1513176825]}]},
  {name:'Zufahrt Zündhütle',passages:[{nodes:[1657478305,1657478308]}]},
  {name:'Weg nördlich der Südtangente',passages:[{nodes:[1657705041,1657705053]}]},
  // Further along line 2, with lights and St Andrew's crosses only.
  {name:'Feldweg südlich Schindweg',passages:[{nodes:[1659009584,1659009586]}]},
  {name:'Schindweg',passages:[{nodes:[1656175965,1656175969]}]},
  {name:'Steiermärker Straße',passages:[{nodes:[1655131584,1660518524]}]},
  {name:'Killisfeldstraße',passages:[{nodes:[1640420489,1640420498]},{nodes:[1640420513,1640420526]}]},
  {name:'Gritznerstraße',passages:[{nodes:[1482201961,1482201972]},{nodes:[1662385307,1662385308]},
    {nodes:[1662385311,1482202079]}]}
]
const line2=new Set(sites.slice(sites.findIndex(s=>s.name==='Südtangente')).map(s=>s.name))
const signArea='48.925,8.375,48.962,8.425'
const ids=sites.flatMap(s=>s.passages.flatMap(p=>p.nodes))
if(process.argv[2]==='--query'){
  console.log(`[out:json][timeout:50];
(node(id:${ids});node["railway:signal:crossing_info"="DE-ESO:bü-kennzeichentafel"](${signArea});)->.n;
way(bn.n)["highway"]->.h;way(bn.n)["railway"]->.r;node(around.n:12)["barrier"="cycle_barrier"]->.b;
(.n;.h;.r;.b;);out body geom;`)
  process.exit()
}

// ETRS89 / UTM 32N, Krüger's series, relative to the origin of the project.
function project({lat,lon}){
  const n=1/(2*298.257222101-1),a=6378137/(1+n)*(1+n*n/4+n**4/64),rad=Math.PI/180
  const e=2*Math.sqrt(n)/(1+n),l=(lon-9)*rad,sin=Math.sin(lat*rad)
  const t=Math.sinh(Math.atanh(sin)-e*Math.atanh(e*sin))
  const xi=Math.atan2(t,Math.cos(l)),eta=Math.atanh(Math.sin(l)/Math.hypot(1,t))
  const k=[n/2-2*n*n/3+5*n**3/16,13*n*n/48-3*n**3/5,61*n**3/240]
  let east=eta,north=xi
  for(const [i,q] of k.entries()){
    const j=2*(i+1)
    east+=q*Math.cos(j*xi)*Math.sinh(j*eta)
    north+=q*Math.sin(j*xi)*Math.cosh(j*eta)
  }
  return [500000+.9996*a*east-456000,5428000-.9996*a*north]
}

const {elements}=JSON.parse(readFileSync(process.argv[2],'utf8'))
const nodes=new Map(),ways=[]
for(const e of elements){
  if(e.type==='node')nodes.set(e.id,{...e,tags:e.tags||{},p:project(e)})
  else ways.push({...e,p:e.geometry.map(project)})
}
const missing=ids.filter(id=>!nodes.has(id))
if(missing.length)throw Error('Missing OSM nodes '+missing)

const graph=getRailGraph(),sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],unit=v=>{const l=Math.hypot(...v);return [v[0]/l,v[1]/l]}
const railGap=(x,z)=>Math.min(20,...graph.nearby(x,z,20).map(e=>graph.project(e,x,z).distance))
const round=(v,n=100)=>Math.round(v*n)/n
const turn=v=>[-v[1],v[0]] // to the right of the direction v

// The path leads away from the tracks, starting at the outermost crossing node.
function approach(passage,outer,inner){
  const way=ways.find(w=>w.tags.highway&&w.nodes.includes(outer.id)&&
    (inner===outer||w.nodes.includes(inner.id)))||ways.find(w=>w.tags.highway&&w.nodes.includes(outer.id))
  const i=way.nodes.indexOf(outer.id),out=inner===outer?passage.out:unit(sub(outer.p,inner.p))
  const points=[outer.p]
  for(const step of [-1,1]){
    const next=way.p[i+step]
    if(!next)continue
    const d=sub(next,outer.p)
    if(d[0]*out[0]+d[1]*out[1]<=0)continue
    for(let j=i+step;way.p[j];j+=step)points.push(way.p[j])
    break
  }
  return {way,at(distance){
    let left=distance
    for(let j=1;j<points.length;j++){
      const d=sub(points[j],points[j-1]),l=Math.hypot(...d)
      if(l<.01)continue
      const v=[d[0]/l,d[1]/l]
      if(left<=l||j===points.length-1)return {p:[points[j-1][0]+v[0]*left,points[j-1][1]+v[1]*left],v}
      left-=l
    }
    return {p:[outer.p[0]+out[0]*distance,outer.p[1]+out[1]*distance],v:out}
  }}
}

function streetAt(p,v){
  const size=192,ix=Math.floor(p[0]/size),iz=Math.floor(p[1]/size)
  let best
  for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++)for(const s of deckStreets(ix+a,iz+c)){
    const u=Math.max(0,Math.min(s.length,(p[0]-s.x)*s.dx+(p[1]-s.z)*s.dz))
    const d=Math.hypot(s.x+u*s.dx-p[0],s.z+u*s.dz-p[1]),along=s.dx*v[0]+s.dz*v[1]
    if(Math.abs(along)<.8||d>3||best&&d>=best.d)continue
    best={d,width:s.street.width,flags:s.street.flags,along}
  }
  return best
}

function onRoad([x,z]){
  const size=192
  return deckStreets(Math.floor(x/size),Math.floor(z/size)).some(({x:a,z:b,dx,dz,length,street})=>{
    const u=(x-a)*dx+(z-b)*dz
    return street.kind>=32&&street.kind<=34&&u>-1&&u<length+1&&Math.abs((z-b)*dx-(x-a)*dz)<street.width/2+.2
  })
}

// Tram platforms of line 2 and masts of the overhead line leave no room for a
// mast of the crossing.
const line=new Track(route(lines.findIndex(l=>l.id==='2'),false)),wirePosts=catenaryInventory().posts
function occupied([x,z]){
  if(onRoad([x,z])||wirePosts.some(p=>Math.hypot(p.x-x,p.z-z)<1))return true
  return line.route.stops.some(stop=>{
    const at=line.frame(stop.pos)
    return Math.hypot(at.x-x,at.z-z)<120&&stationProfiles(line,stop,false).platforms.some(p=>{
      for(let d=p.minZ-p.frontRamp-.5;d<=p.maxZ+p.backRamp+.5;d+=.5){
        const f=line.frame(stop.pos-d),along=(x-f.x)*f.b-(z-f.z)*f.c
        const u=p.dir*((x-f.x)*f.c+(z-f.z)*f.b+(p.dir<0?2*f.offset:0))
        if(Math.abs(along)<.3&&u>Math.min(p.edge,p.outer)-.4&&u<Math.max(p.edge,p.outer)+.4)return true
      }
    })
  })
}

const clearance=2.9
const result=sites.map(({name,passages})=>{
  const site={name,nodes:[],masts:[],arms:[],railings:[]}
  let bell=false
  for(const passage of passages){
    const list=passage.nodes.map(id=>nodes.get(id)),tags=Object.assign({},...list.map(n=>n.tags))
    const barrier=tags['crossing:barrier'],light=tags['crossing:light']==='yes',cross=tags['crossing:saltire']==='yes'
    const chicane=tags['crossing:chicane']==='yes'||passage.railings
    bell||=tags['crossing:bell']==='yes'
    if(!passage.railings)site.nodes.push(...list.map(n=>n.p.map(v=>round(v))))
    for(const [outer,inner] of [[list[0],list.at(-1)],[list.at(-1),list[0]]]){
      const path=approach(passage,outer,inner),{highway,oneway}=path.way.tags
      const car=!['path','footway','cycleway'].includes(highway)
      const near=path.at(4),street=streetAt(near.p,near.v)
      const width=street?.width||(car?5.6:2.5)
      // Pavements as drawn in the game, seen by somebody heading for the tracks.
      const flags=car&&street&&!passage.roadOnly?street.flags:0,same=street?.along<0
      const foot=[flags&(same?8:16)?1.95:0,flags&(same?16:8)?1.95:0]
      const entry=oneway!=='yes'||path.way.nodes.indexOf(outer.id)<path.way.nodes.indexOf(inner.id)
      const armed=barrier==='half'||barrier==='full'
      if(car&&!entry)continue
      // Move away from the tracks until the arm and the mast are clear of them.
      const kerb=width/2+foot[1]+.45,half=armed&&car&&oneway!=='yes'&&barrier==='half'
      const reach=half?-.15:-width/2-.1
      let distance=2.2,q,right
      const fits=()=>{
        q=path.at(distance);right=turn([-q.v[0],-q.v[1]])
        const spans=[kerb,reach,...(half&&foot[0]?[-width/2-foot[0]-.45]:[])]
        for(let u=Math.min(...spans);u<=Math.max(...spans);u+=.3)
          if(railGap(q.p[0]+right[0]*u,q.p[1]+right[1]*u)<clearance)return false
        return railGap(q.p[0]+right[0]*kerb,q.p[1]+right[1]*kerb)>=clearance+.15
      }
      while(!fits()&&distance<16)distance+=.1
      const place=u=>[round(q.p[0]+right[0]*u),round(q.p[1]+right[1]*u)]
      // The heading of the road user, with the clockwise angle from -Z.
      const angle=round(Math.atan2(-q.v[0],q.v[1]),1000)
      if(armed){
        site.arms.push({at:place(kerb),angle,side:-1,length:round(kerb-reach),...(car&&{road:round(width)})})
        if(half&&foot[0])site.arms.push({at:place(-width/2-foot[0]-.45),angle,side:1,length:round(foot[0]+.3)})
      }
      if(light||cross||armed&&car){
        // Beside the drive of the barrier, or on its own at a footpath.
        let at=place(kerb+(armed?.55:0))
        if(!armed&&line2.has(name)&&occupied(at)){
          const spots=[]
          for(let out=0;out<=5;out+=.25)for(let back=-2;back<=5;back+=.25){
            const u=kerb+out,spot=[round(q.p[0]+right[0]*u+q.v[0]*back),round(q.p[1]+right[1]*u+q.v[1]*back)]
            spots.push([Math.hypot(out,back),spot])
          }
          at=spots.sort((a,b)=>a[0]-b[0]).find(([,spot])=>railGap(...spot)>=clearance+.15&&!occupied(spot))?.[1]
          if(!at)throw Error('No clear place for a mast at '+name)
        }
        site.masts.push({at,angle,light:light||armed,cross:cross||armed&&car})
      }
      if(chicane){
        // Two overlapping railings, one from each side of the path.
        const mapped=[...nodes.values()].filter(n=>n.tags.barrier==='cycle_barrier').map(n=>sub(n.p,outer.p))
          .filter(d=>d[0]*near.v[0]+d[1]*near.v[1]>0).map(d=>Math.hypot(...d)).filter(d=>d<12)
        const middle=mapped.length?Math.max(distance+.75,Math.min(...mapped)):distance+1.95
        for(const [d,side] of [[-.75,1],[.75,-1]]){
          const r=path.at(middle+d),w=turn([-r.v[0],-r.v[1]]),spot=u=>[round(r.p[0]+w[0]*u),round(r.p[1]+w[1]*u)]
          // The game's carriageway can cover the end of a mapped path.
          const railing=[spot(side*(width/2+.35)),spot(-side*.25)]
          if(!railing.some(onRoad))site.railings.push(railing)
        }
      }
    }
  }
  site.bell=bell
  return site
})

// A crossing in a single node has no direction of its own.
const signs=[...nodes.values()].filter(n=>n.tags['railway:signal:crossing_info']).flatMap(n=>{
  const t=n.tags,direction=t['railway:signal:direction']
  const way=ways.find(w=>w.tags.railway&&w.nodes.includes(n.id))
  if(!way||direction!=='forward'&&direction!=='backward')return []
  const i=way.nodes.indexOf(n.id),a=way.p[Math.max(0,i-1)],b=way.p[Math.min(way.p.length-1,i+1)]
  const v=unit(direction==='forward'?sub(b,a):sub(a,b))
  const caption=(t['railway:signal:crossing_info:caption']||'').replace(/^Bü\s*/,'')
  const left=t['railway:signal:position']==='left'
  return [[n.id,Math.round(n.p[0]*100),Math.round(n.p[1]*100),Math.round(Math.atan2(v[0],-v[1])*10000),
    // A sign below a light signal shares its mast.
    t['railway:signal:main']?278:left?-240:240,0,'bü',caption,t['railway:signal:crossing_info:height']==='dwarf'?1:0]]
}).sort((a,b)=>a[2]-b[2])

writeFileSync(new URL('../src/data/level-crossings.json',import.meta.url),
  '{"attribution":"© OpenStreetMap contributors, ODbL 1.0",\n"sites":[\n'+result.map(s=>JSON.stringify(s)).join(',\n')+
  '\n],"signs":[\n'+signs.map(s=>JSON.stringify(s)).join(',\n')+'\n]}\n')
console.log(result.length,'crossings,',result.reduce((n,s)=>n+s.arms.length,0),'arms,',signs.length,'signs')
