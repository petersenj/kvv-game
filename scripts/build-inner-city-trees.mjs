// Stadt Karlsruhe, Fachpläne – Baumkataster (dl-de/by-2-0).
// Street trees around Kaiserstraße, Karlstraße and Rüppurrer Straße. The source and command are
// in scripts/README.md.
import {readFileSync,writeFileSync} from 'node:fs'
import {Raycaster} from 'three'
import {treeSurvey} from '../src/world/terrain/entenfang-woods.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {onBoulevard} from '../src/world/roads/boulevard.js'
import {onKaiserstrasse} from '../src/world/roads/kaiserstrasse.js'
import {onRueppurrer} from '../src/world/roads/rueppurrer-strasse.js'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'
import nordstadt from '../src/data/nordstadt-trees.json' with {type:'json'}

const data=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(data.spatialReference?.wkid!==25832||data.exceededTransferLimit||!data.features?.length)
  throw Error('Expected the complete point layer in ETRS89 / UTM 32N')

// Streets and squares which can be seen from the trams, as [west, north, east,
// south] on the local grid. Courtyards are left out. Kaiserplatz is separate.
const areas=[
  [-250,-770,200,-725],  // Kaiserstraße east of Europaplatz
  [-355,-625,-205,-470], // Stephanplatz and the corner of Amalienstraße
  [-250,-275,200,-215],  // Karlstor and Kriegsstraße
  [-490,20,-150,125]     // Mathystraße and the green to its north
]
const tile=192,graph=getRailGraph(),nearby=new Map(),mat={uniforms:{},shared:new Set()},ray=new Raycaster()
ray.ray.direction.set(0,-1,0)
function surroundings(ix,iz){
  const key=ix+','+iz
  if(!nearby.has(key)){
    const city=buildCityTile(ix,iz,mat)
    city.updateMatrixWorld()
    nearby.set(key,{city,streets:deckStreets(ix,iz),trees:treeSurvey(ix,iz).trees.filter(([x,z])=>!onBoulevard(x,z))})
  }
  return nearby.get(key)
}
function offRoad(s,x,z){
  const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz)),dx=x-s.x-t*s.dx,dz=z-s.z-t*s.dz
  const d=Math.hypot(dx,dz)
  return {inside:s.reach+.25-d,dx:dx/d,dz:dz/d}
}
// Some roads are drawn a little wider than they are. Move a tree at their
// edge to the kerb, by 1.8 m at most.
function beside(x,z){
  let [u,v]=[x,z]
  const ix=Math.floor(x/tile),iz=Math.floor(z/tile)
  for(let pass=0;pass<3;pass++)for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++)
    for(const s of surroundings(i,j).streets){
      if(s.reach<=2)continue
      const {inside,dx,dz}=offRoad(s,u,v)
      if(inside>0&&inside<1.8){u+=dx*(inside+.06);v+=dz*(inside+.06)}
    }
  return Math.hypot(u-x,v-z)<=1.8?[Math.round(u*10),Math.round(v*10)]:[Math.round(x*10),Math.round(z*10)]
}
// East of the centre, everything within sight of the street between Durlacher
// Tor and Poststraße counts, except courtyards behind the houses.
const service=route(lines.findIndex(l=>l.id==='3')),track=new Track(service),eastern=[]
const stop=id=>service.stops.find(s=>s.id===id)
for(let s=stop('k3').pos-90;s<stop('k98').pos-60;s+=2){
  const f=track.frame(s)
  eastern.push([f.x-f.offset*f.c,f.z-f.offset*f.b])
}
// The same for Kriegsstraße from Karlstor to Tullastraße and for the line in
// Philipp-Reis-Straße.
const reverse=id=>{
  const service=route(lines.findIndex(l=>l.id===id),true)
  return {track:new Track(service),halt:id=>service.stops.find(s=>s.id===id)}
}
const allee=reverse('5'),arm=reverse('17')
const rides=[[allee.track,allee.halt('k61e').pos-30,allee.halt('k7').pos],[arm.track,arm.halt('k621').pos-70,arm.halt('k622').pos]]
for(const [track,from,to] of rides)for(let s=from;s<to;s+=2){
  const f=track.frame(s)
  eastern.push([f.x-f.offset*f.c,f.z-f.offset*f.b])
}
const inEast=(x,z)=>x>400||x>-232&&z>-300&&z<-180
function visible(x,z){
  let near=0,best=Infinity
  for(const [i,[u,v]] of eastern.entries()){
    const d=Math.hypot(u-x,v-z)
    if(d<best){best=d;near=i}
  }
  if(best>60)return false
  return [0,-14,14].some(step=>{
    const p=eastern[near+step]
    if(!p)return false
    const dx=x-p[0],dz=z-p[1],length=Math.hypot(dx,dz)
    ray.ray.origin.set(p[0],14.5,p[1])
    ray.ray.direction.set(dx/length,0,dz/length)
    ray.far=length
    const tiles=new Set()
    for(let t=0;t<=1;t+=.1)tiles.add(Math.floor((p[0]+t*dx)/tile)+','+Math.floor((p[1]+t*dz)/tile))
    const hidden=[...tiles].some(key=>ray.intersectObject(surroundings(...key.split(',').map(Number)).city,true).length)
    ray.ray.direction.set(0,-1,0)
    ray.far=Infinity
    return !hidden
  })
}
// Trees beside a platform stand behind its rear edge, clear of the fence.
const platforms=[...['k3','k80','k85','k83','k84'].map(id=>[track,stop(id)]),
  ...['k61e','k71','k85','k622','k623','k624','k7'].map(id=>[allee.track,allee.halt(id)]),[arm.track,arm.halt('k621')]]
  .flatMap(([track,stop])=>Object.values(stationProfiles(track,stop,false))
  .filter(p=>p?.outer!==undefined).map(p=>{
    const rows=[]
    for(let d=p.minZ-p.frontRamp;d<p.maxZ+p.backRamp;d++)rows.push(track.frame(stop.pos-d))
    return {edge:p.edge,outer:p.outer,dir:Math.sign(p.outer-p.edge),rows}
  }))
function behindPlatform(x,z){
  for(const {edge,outer,dir,rows} of platforms)for(const f of rows){
    const u=(x-f.x)*f.c+(z-f.z)*f.b
    if(Math.abs((x-f.x)*f.b-(z-f.z)*f.c)>.6||(u-edge)*dir<-1||(u-outer)*dir>2.2)continue
    const shift=Math.max(0,(outer-u)*dir+.6)*dir
    return Math.abs(shift)>2.8?null:[x+shift*f.c,z+shift*f.b]
  }
}
// The lanes cars really use. Some roads are drawn across the green strip
// beside the tracks, although no car comes near the trees there.
const lanes=new Map(),flow=new TrafficFlow()
for(let s=stop('k3').pos-90;s<stop('k98').pos;s+=60){
  flow.update({track,s,v:0,time:s,travel:s})
  for(const {lane} of flow.streams.values())lanes.set(lane.id,lane)
}
for(const [track,from,to] of rides)for(let s=from+30;s<to;s+=60){
  flow.update({track,s,v:0,time:s,travel:s})
  for(const {lane} of flow.streams.values())lanes.set(lane.id,lane)
}
function clearOfCars(x,z){
  for(const {points:q,width} of lanes.values())for(let i=3;i<q.length;i+=3){
    const u=q[i]-q[i-3],v=q[i+1]-q[i-2],t=Math.max(0,Math.min(1,((x-q[i-3])*u+(z-q[i-2])*v)/(u*u+v*v||1)))
    if(Math.hypot(x-q[i-3]-t*u,z-q[i-2]-t*v)<width/2+.35)return false
  }
  return true
}
// [x, z, form] of a free place in the east. Form 4 adds a pit in the asphalt.
function place(x,z){
  const spots=[],platform=behindPlatform(x,z)
  if(platform===null)return null
  if(platform)spots.push([platform,4])
  else if(onBoulevard(x,z)){
    // Young trees are slim and stand close to the track. Where the road is
    // drawn too wide they move towards the rails, by 2.4 m at most.
    const e=graph.nearby(x,z,20).filter(e=>e.flags&1).map(e=>graph.project(e,x,z)).sort((a,b)=>a.distance-b.distance)[0]
    if(!e||!e.distance)return null
    for(let d=0;d<=2.4;d+=.3)spots.push([[x+(e.x-x)*d/e.distance,z+(e.z-z)*d/e.distance],0])
  }
  else spots.push([beside(x,z).map(v=>v/10),0],[[x,z],4])
  for(const [spot,form] of spots){
    const [u,v]=spot.map(q=>Math.round(q*10)/10),why=obstacle(u,v,railAt(u,v))
    if(!why||why==='road'&&form&&clearOfCars(u,v))return [u,v,why?form:0]
  }
  return null
}
// The rail distance keeps trunks and most of the crown out of the trams.
function obstacle(x,z,rail){
  if(rail<(onBoulevard(x,z)?2.5:3.4))return 'track'
  let road=false
  const ix=Math.floor(x/tile),iz=Math.floor(z/tile)
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
    const {trees,streets,city}=surroundings(i,j)
    if(trees.some(([u,v])=>Math.hypot(u-x,v-z)<3))return 'tree'
    // Footpaths may touch a trunk, carriageways may not.
    road||=streets.some(s=>s.reach>2&&offRoad(s,x,z).inside>0)
    for(const [u,v] of [[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]){
      ray.ray.origin.set(x+u,200,z+v)
      if(ray.intersectObject(city,true).length)return 'house'
    }
  }
  return road?'road':undefined
}

const railAt=(x,z)=>Math.min(99,...graph.nearby(x,z,60).filter(e=>e.flags&1).map(e=>graph.project(e,x,z).distance))

const points=data.features.filter(({attributes:a})=>a.genutzt==='mit Baum').map(({attributes,geometry})=>
  [Math.round((geometry.x-456000)*10),Math.round((5428000-geometry.y)*10),Number(attributes.baumart_allgemein==='Nadelbaum'),Number(attributes.artdeut==='Gewöhnliche Platane')])
  .sort(([x,z,p],[u,v,q])=>z-v||x-u||p-q)
const kaiserstrasse=[],rueppurrer=[],tiles={},moved={},skipped={}
let count=0,corrected=0

// Pair the older, coarser positions with the register, nearest first. Trees
// which are off by 1.5 to 6 m move, provided the place is free.
const pairs=[],taken=new Set(),done=new Set()
const sight=points.filter(([e,n])=>inEast(e/10,n/10)&&!onRueppurrer(e/10,n/10)&&visible(e/10,n/10))
for(const [i,[e,n]] of sight.entries()){
  const x=e/10,z=n/10,ix=Math.floor(x/tile),iz=Math.floor(z/tile)
  for(const old of surroundings(ix,iz).trees){
    if(onRueppurrer(...old))continue
    const d=Math.hypot(old[0]-x,old[1]-z)
    if(d<6)pairs.push({d,i,old,key:ix+','+iz,ix,iz})
  }
}
for(const {d,i,old,key,ix,iz} of pairs.sort((a,b)=>a.d-b.d)){
  if(taken.has(old)||done.has(i))continue
  taken.add(old);done.add(i)
  if(d<1.5)continue
  const from=[old[0],old[1]]
  old[0]=old[1]=1e6
  const at=place(sight[i][0]/10,sight[i][1]/10)
  if(!at||at[2]||Math.floor(at[0]/tile)!==ix||Math.floor(at[1]/tile)!==iz){old[0]=from[0];old[1]=from[1];continue}
  const [x,z]=at
  old[0]=x;old[1]=z
  ;(moved[key]??=[]).push([from[0]-ix*tile,from[1]-iz*tile,x-ix*tile,z-iz*tile].map(v=>Math.round(v*10)))
  corrected++
}
const paired=new Set([...done].map(i=>sight[i])),inSight=new Set(sight)
for(const point of points){
  const [e,n,pine,plane]=point
  if(paired.has(point))continue
  let x=e/10,z=n/10
  if(onKaiserstrasse(x,z)){kaiserstrasse.push([x,z]);continue}
  // This street is modelled separately and draws all of its trees itself.
  if(onRueppurrer(x,z)){rueppurrer.push([x,z,plane]);continue}
  if(!inSight.has(point)&&!areas.some(([a,b,c,d])=>x>a&&x<c&&z>b&&z<d))continue
  let form=0
  if(inSight.has(point)){
    const free=place(x,z)
    if(!free){(skipped[obstacle(x,z,railAt(x,z))||'platform']??=[]).push([x,z]);continue}
    ;[x,z,form]=free
  }else{
    ;[x,z]=beside(x,z).map(v=>v/10)
    const why=obstacle(x,z,railAt(x,z))
    if(why){(skipped[why]??=[]).push([x,z]);continue}
  }
  const east=Math.round(x*10),south=Math.round(z*10),rail=railAt(x,z)
  const ix=Math.floor(x/tile),iz=Math.floor(z/tile),key=ix+','+iz
  if(nordstadt[key])throw Error('Tile '+key+' already has trees')
  surroundings(ix,iz).trees.push([x,z,2.8])
  // 1: conifer, 2: detailed trunk for trees next to the track, 4: tree pit, 8: young tree.
  ;(tiles[key]??=[]).push([east-ix*tile*10,south-iz*tile*10,onBoulevard(x,z)?8+form:pine+2*Number(rail<16)+form])
  count++
}
if(!count||!kaiserstrasse.length)throw Error('No trees selected')
const block=tiles=>'{\n'+Object.entries(tiles).sort().map(([key,trees])=>'    "'+key+'":'+JSON.stringify(trees)).join(',\n')+'\n  }'
writeFileSync('src/data/inner-city-trees.json','{\n  "kaiserstrasse":'+JSON.stringify(kaiserstrasse)+
  ',\n  "rueppurrer":'+JSON.stringify(rueppurrer)+',\n  "tiles":'+block(tiles)+',\n  "moved":'+block(moved)+'\n}\n')
console.log(kaiserstrasse.length,'on Kaiserstraße,',rueppurrer.length,'on Rüppurrer Straße,',count,'trees in',Object.keys(tiles).length,'tiles,',corrected,'moved; left out:',
  Object.entries(skipped).map(([k,v])=>k+' '+v.length).join(', '))
if(process.argv.includes('--list'))console.log(JSON.stringify(skipped))
