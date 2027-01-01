// Stadt Karlsruhe, Fachpläne – Baumkataster (dl-de/by-2-0).
// Trees along the Alb valley line between Albtalbahnhof and Battstraße. The
// source and command are in scripts/README.md.
import {readFileSync,writeFileSync} from 'node:fs'
import {Raycaster} from 'three'
import {treeSurvey} from '../src/world/terrain/entenfang-woods.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {hallAt} from '../src/world/roads/schwarzwald-underpass.js'
import {roadTunnelPortalAt} from '../src/world/roads/road-tunnels-profile.js'
import {regionalSurvey} from '../src/stations/regional/regional-platforms-data.js'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import nordstadt from '../src/data/nordstadt-trees.json' with {type:'json'}
import innerCity from '../src/data/inner-city-trees.json' with {type:'json'}

const data=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(data.spatialReference?.wkid!==25832||data.exceededTransferLimit||!data.features?.length)
  throw Error('Expected the complete point layer in ETRS89 / UTM 32N')

const tile=192,reach=60,graph=getRailGraph(),nearby=new Map()
const mat={uniforms:{},shared:new Set()},ray=new Raycaster()
function surroundings(ix,iz){
  const key=ix+','+iz
  if(!nearby.has(key)){
    const city=buildCityTile(ix,iz,mat)
    city.updateMatrixWorld()
    nearby.set(key,{city,streets:deckStreets(ix,iz),trees:treeSurvey(ix,iz).trees.map(t=>[...t]),areas:treeSurvey(ix,iz).areas})
  }
  return nearby.get(key)
}
const around=(x,z)=>[-1,0,1].flatMap(i=>[-1,0,1].map(j=>surroundings(Math.floor(x/tile)+i,Math.floor(z/tile)+j)))

const service=route(lines.findIndex(l=>l.id==='S1')),track=new Track(service)
const stop=id=>service.stops.find(s=>s.id===id),axis=[]
for(let s=stop('k1201').pos-60;s<stop('k1210').pos+120;s+=2){
  const f=track.frame(s)
  axis.push([f.x-f.offset*f.c,f.z-f.offset*f.b])
}
// Within 60 m of the line and in view of it. Courtyards are left out.
function visible(x,z){
  let near=0,best=Infinity
  for(const [i,[u,v]] of axis.entries()){
    const d=Math.hypot(u-x,v-z)
    if(d<best){best=d;near=i}
  }
  if(best>reach)return false
  return [0,-14,14].some(step=>{
    const p=axis[near+step]
    if(!p)return false
    const dx=x-p[0],dz=z-p[1],length=Math.hypot(dx,dz)
    ray.ray.origin.set(p[0],14.5,p[1])
    ray.ray.direction.set(dx/length,0,dz/length)
    ray.far=length
    const tiles=new Set()
    for(let t=0;t<=1;t+=.1)tiles.add(Math.floor((p[0]+t*dx)/tile)+','+Math.floor((p[1]+t*dz)/tile))
    const hidden=[...tiles].some(key=>ray.intersectObject(surroundings(...key.split(',').map(Number)).city,true).length)
    ray.far=Infinity
    return !hidden
  })
}

const platforms=['k1206','k1207','k1208','k1209','k1210'].flatMap(id=>{
  const {origin:[x,z],platforms}=regionalSurvey({id})
  return platforms.map(p=>p.outline.map(([u,v])=>[u+x,v+z]))
})
function gap(x,z,ring){
  let inside=false,best=Infinity
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i],u=c-a,v=d-b
    if((b>z)!==(d>z)&&x<a+(z-b)/v*u)inside=!inside
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
    best=Math.min(best,Math.hypot(x-a-t*u,z-b-t*v))
  }
  return inside?-best:best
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
  for(let pass=0;pass<3;pass++)for(const {streets} of around(x,z))for(const s of streets){
    if(s.reach<=2)continue
    const {inside,dx,dz}=offRoad(s,u,v)
    if(inside>0&&inside<1.8){u+=dx*(inside+.06);v+=dz*(inside+.06)}
  }
  return Math.hypot(u-x,v-z)<=1.8?[u,v]:[x,z]
}
const railAt=(x,z)=>Math.min(99,...graph.nearby(x,z,20).map(e=>graph.project(e,x,z).distance))
// A row of columnar maples stands right beside the track north of Battstraße.
// Their slim crowns need 2.6 m to the rails. Move them by 0.65 m at most.
function slim(x,z){
  const e=graph.nearby(x,z,20).map(e=>graph.project(e,x,z)).sort((a,b)=>a.distance-b.distance)[0]
  if(!e||e.distance<2||e.distance>=3.4)return
  const d=Math.max(0,2.65-e.distance)/e.distance
  return [x+(x-e.x)*d,z+(z-e.z)*d]
}
function obstacle(x,z,space=3.4){
  if(railAt(x,z)<space)return 'track'
  if(hallAt(x,z,2.5)||roadTunnelPortalAt(x,z,2.4))return 'underpass'
  if(platforms.some(p=>gap(x,z,p)<.6))return 'platform'
  let road=false
  for(const {trees,streets,city,areas} of around(x,z)){
    // Ponds and sports pitches. The register has trees on their banks.
    if(areas.some(([outline,holes])=>gap(x,z,outline)<.5&&!holes.some(h=>gap(x,z,h)<-.5)))return 'water'
    if(trees.some(([u,v])=>Math.hypot(u-x,v-z)<3))return 'tree'
    // Footpaths may touch a trunk, carriageways may not.
    road||=streets.some(s=>s.reach>2&&offRoad(s,x,z).inside>0)
    for(const [u,v] of [[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]){
      ray.ray.origin.set(x+u,200,z+v)
      ray.ray.direction.set(0,-1,0)
      if(ray.intersectObject(city,true).length)return 'house'
    }
  }
  return road?'road':undefined
}

const points=data.features.filter(({attributes:a})=>a.genutzt==='mit Baum').map(({attributes,geometry})=>
  [Math.round((geometry.x-456000)*10)/10,Math.round((5428000-geometry.y)*10)/10,Number(attributes.baumart_allgemein==='Nadelbaum')])
  .sort(([x,z,p],[u,v,q])=>z-v||x-u||p-q).filter(([x,z])=>visible(x,z))
const split=(x,z)=>{
  const ix=Math.floor(x/tile),iz=Math.floor(z/tile)
  return {ix,iz,key:ix+','+iz,u:Math.round((x-ix*tile)*10),v:Math.round((z-iz*tile)*10)}
}
const tiles={},moved={},skipped={}
let count=0,corrected=0,kept=0

// Pair the older positions with the register, nearest first. Trees which are
// off by 1.5 to 6 m move, provided the place is free. The scattered trees of
// a wood have no position of their own and stay.
const pairs=[],taken=new Set(),done=new Set()
const single=([x,z])=>[x,z].every(v=>Math.abs(v*10-Math.round(v*10))<.001)
for(const [i,[x,z]] of points.entries()){
  for(const old of surroundings(Math.floor(x/tile),Math.floor(z/tile)).trees){
    const d=Math.hypot(old[0]-x,old[1]-z)
    if(d<6)pairs.push({d,i,old})
  }
}
for(const {d,i,old} of pairs.sort((a,b)=>a.d-b.d)){
  if(taken.has(old)||done.has(i))continue
  taken.add(old);done.add(i)
  if(d<1.5||!single(old)){kept++;continue}
  const from=[old[0],old[1]],a=split(...from)
  old[0]=old[1]=1e6
  const at=beside(points[i][0],points[i][1]),b=split(...at)
  if(a.key!==b.key||innerCity.moved[a.key]||obstacle(...at)){[old[0],old[1]]=from;kept++;continue}
  ;[old[0],old[1]]=at
  ;(moved[a.key]??=[]).push([a.u,a.v,b.u,b.v])
  corrected++
}
for(const [i,[e,n,pine]] of points.entries()){
  if(done.has(i))continue
  const narrow=slim(e,n),[x,z]=narrow||beside(e,n),why=obstacle(x,z,narrow?2.6:3.4)
  if(why){(skipped[why]??=[]).push([e,n]);continue}
  const {ix,iz,key,u,v}=split(x,z)
  if(nordstadt[key]||innerCity.tiles[key])throw Error('Tile '+key+' already has trees')
  surroundings(ix,iz).trees.push([x,z,2.8])
  // 1: conifer, 2: detailed trunk for trees next to the track, 8: slim tree.
  ;(tiles[key]??=[]).push([u,v,narrow?8:pine+2*Number(railAt(x,z)<16)])
  count++
}
if(!count)throw Error('No trees selected')
// Older trees standing in a track, a platform or a carriageway.
const wrong=[]
for(const {trees} of nearby.values())for(const old of trees){
  if(!single(old)||old[2]===2.8||!axis.some(([x,z])=>Math.hypot(x-old[0],z-old[1])<reach))continue
  const at=[old[0],old[1]]
  old[0]=old[1]=1e6
  const why=obstacle(...at)
  ;[old[0],old[1]]=at
  if(why&&why!=='tree')wrong.push([why,...at.map(v=>+v.toFixed(1)),taken.has(old)])
}
const block=tiles=>'{\n'+Object.entries(tiles).sort().map(([key,trees])=>'    "'+key+'":'+JSON.stringify(trees)).join(',\n')+'\n  }'
writeFileSync('src/data/albtal-trees.json','{\n  "tiles":'+block(tiles)+',\n  "moved":'+block(moved)+'\n}\n')
console.log(points.length,'in view,',count,'added in',Object.keys(tiles).length,'tiles,',corrected,'moved,',kept,'already there; left out:',
  Object.entries(skipped).map(([k,v])=>k+' '+v.length).join(', '))
if(process.argv.includes('--list'))console.log(JSON.stringify({skipped,wrong}))
