// Stadt Karlsruhe, Fachpläne – Baumkataster (dl-de/by-2-0).
// Trees along line 4 from Europäische Schule to Durlacher Tor and along
// Kapellenstraße, where lines 2 and 3 run. The register lists
// the trees of the city only. Bands of trees right beside the track that it
// lacks were read from the aerial photo DOP20 (LGL Baden-Württemberg,
// dl-de/by-2-0). The source and command are in scripts/README.md.
import {readFileSync,writeFileSync} from 'node:fs'
import {Raycaster} from 'three'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {catenaryInventory} from '../src/track/infrastructure/catenary-data.js'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'

// One or more downloads, as the server limits the number of points.
const features=new Map()
for(const file of process.argv.slice(2)){
  const data=JSON.parse(readFileSync(file,'utf8'))
  if(data.spatialReference?.wkid!==25832||data.exceededTransferLimit||!data.features?.length)
    throw Error('Expected the complete point layer in ETRS89 / UTM 32N')
  for(const f of data.features)features.set(f.geometry.x+','+f.geometry.y,f)
}
// West of Durlacher Tor the trees come from build-inner-city-trees.mjs.
const planted=Object.entries(JSON.parse(readFileSync('src/data/inner-city-trees.json','utf8')).tiles).flatMap(([key,rows])=>{
  const [ix,iz]=key.split(',').map(Number)
  return rows.map(([x,z])=>[ix*192+x/10,iz*192+z/10])
})

// Everything a passenger can see up to sight metres from the track.
const sight=80,tile=192,at=v=>Math.floor(v/tile)
const track=new Track(route(lines.findIndex(l=>l.id==='4'),false))
const halts=['k3012','k411','k3017','k409','k408','k407','k406','k405','k404','k403','k402','k401'].map(id=>track.route.stops.find(s=>s.id===id))
const axis=[]
for(let s=-90;s<track.route.stops.find(s=>s.id==='k3').pos-60;s+=2){
  const f=track.frame(s)
  axis.push({s,f,x:f.x-f.offset*f.c,y:track.height(s)+2.4,z:f.z-f.offset*f.b})
}
// Kapellenstraße, from the curve off Kriegsstraße to Durlacher Tor.
const street=new Track(route(lines.findIndex(l=>l.id==='3 Lessingstraße'),false)),tor=street.route.stops.find(s=>s.id==='k3').pos
const kapellen=[]
for(let s=tor-610;s<tor-130;s+=2){
  const f=street.frame(s)
  kapellen.push({x:f.x-f.offset*f.c,y:street.height(s)+2.4,z:f.z-f.offset*f.b})
}
const eyes=[axis,kapellen].flatMap(path=>path.filter((_,i)=>i%4===0))
const mat={uniforms:{},shared:new Set()},cities=new Map(),ray=new Raycaster()
const city=key=>{
  if(!cities.has(key)){
    const root=buildCityTile(...key.split(',').map(Number),mat)
    root.updateMatrixWorld()
    cities.set(key,root)
  }
  return cities.get(key)
}
function visible(x,z){
  return eyes.some(({x:u,y,z:v})=>{
    const dx=x-u,dz=z-v,length=Math.hypot(dx,dz)
    if(length>sight)return false
    ray.ray.origin.set(u,y,v)
    ray.ray.direction.set(dx/length,0,dz/length)
    ray.far=length
    const tiles=new Set()
    for(let t=0;t<=1;t+=.1)tiles.add(at(u+t*dx)+','+at(v+t*dz))
    return ![...tiles].some(key=>ray.intersectObject(city(key),true).length)
  })
}

// Typical height and crown of a full-grown street tree in metres, as in
// build-durlacher-allee-trees.mjs. The register names the species only.
const sizes=[[/Platane/,19,13],[/Kastanie|kastanie/,15,10],[/Linde/,16,9.5],[/Esche|Eiche|Buche(?!n)/,17,10],
  [/Berg-Ahorn|Spitz-Ahorn|Tulpenbaum|Pappel/,16,9.5],[/Hainbuche|Feld-Ahorn/,11,7],[/Amberbaum|Birke|Hasel/,13,7],
  [/Eibe/,7,5],[/dorn|Pflaume|Kirsche|Magnolie/,6.5,5]]
const size=(name,pine)=>{
  const [,h,w]=sizes.find(([key])=>key.test(name||''))||[,12,pine?6:7.5]
  return [h,w]
}
const platforms=halts.flatMap(halt=>stationProfiles(track,halt,false).platforms.map(p=>{
  const rows=[]
  for(let d=p.minZ-p.frontRamp-1;d<p.maxZ+p.backRamp+1;d++)rows.push(track.frame(halt.pos-d))
  return {dir:p.dir,from:Math.min(p.edge,p.outer)-.5,to:Math.max(p.edge,p.outer)+.5,rows}
}))
const line=JSON.parse(readFileSync('src/data/waldstadt-line.json','utf8'))
const spans=Object.entries(line.barriers).flatMap(([key,rows])=>{
  const [ix,iz]=key.split(',').map(Number)
  // Trees do stand in the untrimmed hedges, which are of kind 7.
  return rows.filter(([kind])=>kind!==7).flatMap(([,,...p])=>Array.from({length:p.length/2-1},(_,i)=>
    [.45,...p.slice(2*i,2*i+4).map((v,k)=>(k%2?iz:ix)*tile+v/100)]))
}).concat(line.paths.map(([w,...p])=>[w/2+.3,...p]))
const blocked=(x,z)=>spans.some(([r,a,b,c,d])=>{
  const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2)))
  return Math.hypot(x-a-t*(c-a),z-b-t*(d-b))<r
})
const graph=getRailGraph(),masts=catenaryInventory().posts.filter(p=>p.form!==5)
const railAt=(x,z)=>Math.min(99,...graph.nearby(x,z,60).map(e=>graph.project(e,x,z).distance))
const streetsAt=(x,z)=>[-1,0,1].flatMap(i=>[-1,0,1].flatMap(j=>deckStreets(at(x)+i,at(z)+j)))
function offRoad(s,x,z){
  const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz)),dx=x-s.x-t*s.dx,dz=z-s.z-t*s.dz
  const d=Math.hypot(dx,dz)||.01
  return {inside:s.reach+.25-d,dx:dx/d,dz:dz/d}
}
// Some roads are drawn a little wider than they are. Move a tree at their
// edge to the kerb, by 2.5 m at most.
function beside(x,z){
  let u=x,v=z
  const streets=streetsAt(x,z).filter(s=>s.reach>2&&!s.raised)
  for(let pass=0;pass<4;pass++)for(const s of streets){
    const {inside,dx,dz}=offRoad(s,u,v)
    if(inside>0&&inside<2.5){u+=dx*(inside+.1);v+=dz*(inside+.1)}
  }
  return Math.hypot(u-x,v-z)<=2.5?[u,v]:[x,z]
}
function obstacle(x,z){
  if(railAt(x,z)<3.6)return 'track'
  if(streetsAt(x,z).some(s=>s.reach>2&&offRoad(s,x,z).inside>0))return 'road'
  if(platforms.some(({dir,from,to,rows})=>rows.some(f=>{
    // The left platform counts from the other track.
    const u=dir*((x-f.x)*f.c+(z-f.z)*f.b+(dir<0?2*f.offset:0))
    return u>from&&u<to&&Math.abs((x-f.x)*f.b-(z-f.z)*f.c)<1
  })))return 'platform'
  if(masts.some(p=>Math.hypot(p.x-x,p.z-z)<1))return 'mast'
  if(blocked(x,z))return 'fence or path'
  ray.ray.direction.set(0,-1,0)
  ray.far=Infinity
  for(const [u,v] of [[0,0],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]]){
    ray.ray.origin.set(x+u,200,z+v)
    if(ray.intersectObject(city(at(x+u)+','+at(z+v)),true).length)return 'house'
  }
}

const trees=[],skipped={}
let hidden=0
const lateral=(x,z)=>{
  let best,d=Infinity
  for(const p of axis){const q=Math.hypot(p.x-x,p.z-z);if(q<d){d=q;best=p}}
  return {s:best.s,side:Math.sign((x-best.x)*best.f.c+(z-best.z)*best.f.b),d}
}
for(const {attributes:a,geometry:g} of features.values()){
  if(a.genutzt!=='mit Baum')continue
  const x=g.x-456000,z=5428000-g.y,pine=a.baumart_allgemein==='Nadelbaum',[h,w]=size(a.artdeut,pine)
  if(![...axis,...kapellen].some(p=>Math.hypot(p.x-x,p.z-z)<sight)||planted.some(([u,v])=>Math.hypot(u-x,v-z)<3))continue
  // Felled for the wider platform at Glogauer Straße, as in the plan approval.
  const felled=lateral(x,z)
  if(felled.d<sight&&felled.s>1870&&felled.s<1952&&felled.side<0&&felled.d<6){(skipped.felled??=[]).push([Math.round(x),Math.round(z)]);continue}
  if(!visible(x,z)){hidden++;continue}
  const [u,v]=beside(x,z),why=obstacle(u,v)
  if(why){(skipped[why]??=[]).push([Math.round(x),Math.round(z)]);continue}
  trees.push({x:u,z:v,h,w,pine})
}
const registered=trees.length
// Self-sown trees and shrubs between the track and the gardens, as
// [first and last metre from Europäische Schule, distance from the middle of
// the track (left is negative), spacing, height, crown].
const bands=[[2031,2104,-8.2,5.5,7.5,5.4],[2110,2147,-8.2,6,8.5,6],[2152,2216,-8,5.5,6.5,5],[2222,2280,-8.3,6.5,8.5,6.2],
  [2286,2324,-8.5,7,10,7],[2328,2420,-8.3,7.5,11,7.4],[2425,2455,-7,5,5.5,4.4],
  [2110,2146,8.4,7.5,9,6.4],[2322,2366,8.8,8,10,7],[2553,2640,7.4,7,10,6.5],[2646,2855,7.8,8,12,7.4],[2862,2925,9.6,8,12,7.5],
  // Trees in the gardens and allotments beside the lane south of Fächerbad.
  [3084,3092,13,7,9,8],[3184,3205,15,8,11,8],[3232,3258,14,8,11,8],[3264,3300,13.5,8,9,7],[3304,3330,12.5,8,6,6],
  [3396,3434,13,8,12,8],[3464,3488,14,8,10,7],[3616,3630,16,7,8,6.5],[3697,3738,14,8,10,7.5],[3757,3848,13.5,7,12,8],
  [4074,4098,15,9,12,9],[4132,4166,24,8,12,9],[4220,4256,25,8,12,9],[4300,4342,13.5,8.5,14,10],[4356,4380,12.5,8,10,7],
  [4404,4446,13,10,9,7],[4468,4490,14,8,10,8],[4500,4534,14,9,10,8],[4556,4650,12.5,10,9,7.5],[4561,4650,17.5,10,9,7.5],
  [4700,4712,11,10,11,9],[4756,4768,16,10,15,12],[4790,4816,17,9,12,9]]
for(const [from,to,offset,step,h,w] of bands)for(let s=from,i=0;s<=to;s+=step,i++){
  const f=track.frame(s),vary=((i*37+Math.round(from))%11)/10-.5,o=offset+Math.sign(offset)*(vary+.5)*.9
  const x=f.x+(o-f.offset)*f.c,z=f.z+(o-f.offset)*f.b
  if(trees.some(t=>Math.hypot(t.x-x,t.z-z)<4)||obstacle(x,z))continue
  trees.push({x,z,h:h*(1+vary*.25),w:w*(1+vary*.2),band:true})
}
const tiles={}
const marked=trees.map(t=>({...t,rail:railAt(t.x,t.z)})).sort((a,b)=>a.z-b.z||a.x-b.x)
let grove=0,near=0
// The horse chestnuts around Karl-Wilhelm-Platz stand close together, but free
// and in full view of the platforms.
const square=track.frame(halts.at(-1).pos-17)
for(const t of marked){
  const others=marked.filter(o=>o!==t).map(o=>Math.hypot(o.x-t.x,o.z-t.z)).sort((a,b)=>a-b)
  // Crowns in a group share the space and stay clear of trams.
  const width=Math.max(3.4,Math.min(t.w,t.band?99:1.7*(others[0]??99)+1.5,2*(t.rail-1.9)))
  const height=Math.max(5,t.h*(.55+.45*width/t.w))
  // 1: conifer, 2: detailed trunk and branches beside the track, 4: part of a
  // grove, drawn in the simplest form.
  const free=Math.hypot(t.x-square.x,t.z-square.z)<45
  const dense=!free&&(t.band||others.filter(d=>d<16).length>=4&&t.rail>9)
  const form=Number(!!t.pine)|(dense?4:t.rail<9||free?2:0)
  if(dense)grove++
  else if(form&2)near++
  const ix=at(t.x),iz=at(t.z)
  ;(tiles[ix+','+iz]??=[]).push([Math.round((t.x-ix*tile)*10),Math.round((t.z-iz*tile)*10),Math.round(height*10),Math.round(width*10),form])
}
writeFileSync('src/data/waldstadt-trees.json','{\n'+Object.entries(tiles).sort().map(([key,rows])=>'  "'+key+'":'+JSON.stringify(rows)).join(',\n')+'\n}\n')
console.log(registered,'from the register,',trees.length-registered,'from the photo,',grove,'in groves,',near,'detailed;',hidden,'out of sight; left out:',JSON.stringify(skipped))
