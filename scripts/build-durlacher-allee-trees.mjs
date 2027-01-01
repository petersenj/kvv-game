// Stadt Karlsruhe, Fachpläne – Baumkataster (dl-de/by-2-0).
// Trees along Durlacher Allee in Durlach, from the bridge over the railway to
// the junction at Auer Straße, and on through the old town to Turmberg. The source and command are in scripts/README.md.
// With "wolfartsweier" as the second argument: line 2 from Gritznerstraße to
// Wolfartsweier Nord.
import {readFileSync,writeFileSync} from 'node:fs'
import {Raycaster} from 'three'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {roadTunnelPortalAt} from '../src/world/roads/road-tunnels-profile.js'
import {stairwells} from '../src/world/roads/underpass-stairs-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {catenaryInventory} from '../src/track/infrastructure/catenary-data.js'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'

const data=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(data.spatialReference?.wkid!==25832||data.exceededTransferLimit||!data.features?.length)
  throw Error('Expected the complete point layer in ETRS89 / UTM 32N')

// Everything a passenger can see between these eastings, up to sight metres
// from the track. Trees in courtyards are hidden by the houses.
const south=process.argv[3]==='wolfartsweier'
const [west,east,north,end]=south?[3840,4830,430,2790]:[4440,5960,90,800],sight=south?90:110,tile=192
const output='src/data/'+(south?'wolfartsweier':'durlacher-allee')+'-trees.json'
const track=new Track(route(lines.findIndex(l=>l.id===(south?'2':'1')),!south))
const halts=(south?['k4499','k4497','k4495','k4494','k4493','k4496','k4492','k4500']:['k11','k16','k17','k18'])
  .map(id=>track.route.stops.find(s=>s.id===id))
// Trees of the other import, and the fences and hedges beside the track.
const taken=south?Object.entries(JSON.parse(readFileSync('src/data/durlacher-allee-trees.json','utf8'))).flatMap(([key,rows])=>
  rows.map(([x,z])=>[key.split(',')[0]*tile+x/10,key.split(',')[1]*tile+z/10])):[]
const fences=south?Object.entries(JSON.parse(readFileSync('src/data/wolfartsweier-line.json','utf8')).barriers).flatMap(([key,rows])=>{
  const [ix,iz]=key.split(',').map(Number),spans=[]
  for(const [,,...p] of rows)for(let i=2;i<p.length;i+=2)
    spans.push([p[i-2],p[i-1],p[i],p[i+1]].map((v,k)=>(k%2?iz:ix)*tile+v/100))
  return spans
}):[]
const fenced=(x,z)=>fences.some(([a,b,c,d])=>{
  const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2)))
  return Math.hypot(x-a-t*(c-a),z-b-t*(d-b))<.45
})
const eyes=[]
const ends=halts.map(h=>h.pos)
for(let s=Math.min(...ends)-400;s<Math.max(...ends)+400;s+=8){
  if(s<0||s>=track.route.stops.at(-1).pos+60)continue
  const f=track.frame(s),x=f.x-f.offset*f.c,z=f.z-f.offset*f.b
  if(x>west-10&&x<east+10)eyes.push([x,track.height(s)+2.4,z])
}
const mat={uniforms:{},shared:new Set()},cities=new Map(),ray=new Raycaster()
const city=(ix,iz)=>{
  const key=ix+','+iz
  if(!cities.has(key)){
    const root=buildCityTile(ix,iz,mat)
    root.updateMatrixWorld()
    cities.set(key,root)
  }
  return cities.get(key)
}
const at=v=>Math.floor(v/tile)
function visible(x,z){
  return eyes.some(([u,y,v])=>{
    const dx=x-u,dz=z-v,length=Math.hypot(dx,dz)
    if(length>sight)return false
    ray.ray.origin.set(u,y,v)
    ray.ray.direction.set(dx/length,0,dz/length)
    ray.far=length
    const tiles=new Set()
    for(let t=0;t<=1;t+=.1)tiles.add(at(u+t*dx)+','+at(v+t*dz))
    return ![...tiles].some(key=>ray.intersectObject(city(...key.split(',').map(Number)),true).length)
  })
}

// Typical height and crown of a full-grown street tree in metres. The
// register names the species but not the size.
const sizes=[[/Platane/,19,13],[/Kastanie|kastanie/,15,10],[/Linde/,16,9.5],[/Esche|Eiche|Buche(?!n)/,17,10],
  [/Berg-Ahorn|Spitz-Ahorn|Tulpenbaum|Pappel/,16,9.5],[/Hainbuche|Feld-Ahorn/,11,7],[/Amberbaum|Birke|Hasel/,13,7],
  [/Eibe/,7,5],[/dorn|Pflaume|Kirsche|Magnolie/,6.5,5]]
const size=(name,pine)=>{
  const [,h,w]=sizes.find(([key])=>key.test(name||''))||[,12,pine?6:7.5]
  return [h,w]
}

const platforms=halts.flatMap(halt=>stationProfiles(track,halt,false).platforms.map(p=>{
  const rows=[]
  const separation=2*track.railOffset(halt.pos)
  for(let d=p.minZ-p.frontRamp-1;d<p.maxZ+p.backRamp+1;d++){
    const f=track.frame(halt.pos-d)
    const offset=x=>(p.fit?.(p.at(x),d)??p.at(x))+(p.dir===1?0:separation-2*f.offset)
    const a=offset(p.edge),b=offset(p.outer)
    rows.push({...f,from:Math.min(a,b)-.5,to:Math.max(a,b)+.5})
  }
  return rows
}))
const graph=getRailGraph(),masts=catenaryInventory().posts.filter(p=>p.form!==5)
const railAt=(x,z)=>Math.min(99,...graph.nearby(x,z,60).filter(e=>e.flags&1).map(e=>graph.project(e,x,z).distance))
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
  if(platforms.some(rows=>rows.some(f=>{
    const u=(x-f.x)*f.c+(z-f.z)*f.b
    return u>f.from&&u<f.to&&Math.abs((x-f.x)*f.b-(z-f.z)*f.c)<1
  })))return 'platform'
  if(roadTunnelPortalAt(x,z,.8)||stairwells.some(w=>{
    const s=(x-w.x)*w.dx+(z-w.z)*w.dz,a=(z-w.z)*w.dx-(x-w.x)*w.dz
    return s>0&&s<w.length+2&&Math.abs(a)<w.half+1
  }))return 'underpass'
  if(masts.some(p=>Math.hypot(p.x-x,p.z-z)<1))return 'mast'
  if(fenced(x,z))return 'fence'
  ray.ray.direction.set(0,-1,0)
  ray.far=Infinity
  for(const [u,v] of [[0,0],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]]){
    ray.ray.origin.set(x+u,200,z+v)
    if(ray.intersectObject(city(at(x+u),at(z+v)),true).length)return 'house'
  }
}

const trees=[],skipped={}
let hidden=0
for(const {attributes:a,geometry:g} of data.features){
  if(a.genutzt!=='mit Baum')continue
  const x=g.x-456000,z=5428000-g.y
  if(x<west||x>east||z<north||z>end||taken.some(([u,v])=>Math.hypot(u-x,v-z)<3))continue
  if(!visible(x,z)){hidden++;continue}
  const [u,v]=beside(x,z),why=obstacle(u,v)
  if(why){(skipped[why]??=[]).push([Math.round(x),Math.round(z)]);continue}
  const pine=a.baumart_allgemein==='Nadelbaum',[h,w]=size(a.artdeut,pine)
  trees.push({x:u,z:v,h,w,pine})
}
const tiles={}
trees.sort((a,b)=>a.z-b.z||a.x-b.x)
let grove=0,near=0
for(const t of trees){
  const others=trees.filter(o=>o!==t).map(o=>Math.hypot(o.x-t.x,o.z-t.z)).sort((a,b)=>a-b),rail=railAt(t.x,t.z)
  // Crowns in a group share the space and stay clear of trams.
  const width=Math.max(3.4,Math.min(t.w,1.7*(others[0]??99)+1.5,2*(rail-2)))
  const height=Math.max(6,t.h*(.55+.45*width/t.w))
  // Many trees in one place: the simplest form. 1: conifer, 2: detailed
  // trunk and branches beside the street, 4: part of a grove.
  const dense=others.filter(d=>d<16).length>=4&&(!south||rail>9)
  const form=Number(t.pine)|(dense?4:rail<(south?9:24)?2:0)
  if(dense)grove++
  else if(form&2)near++
  const ix=at(t.x),iz=at(t.z)
  ;(tiles[ix+','+iz]??=[]).push([Math.round((t.x-ix*tile)*10),Math.round((t.z-iz*tile)*10),Math.round(height*10),Math.round(width*10),form])
}
if(!trees.length)throw Error('No trees selected')
writeFileSync(output,'{\n'+Object.entries(tiles).sort().map(([key,rows])=>'  "'+key+'":'+JSON.stringify(rows)).join(',\n')+'\n}\n')
console.log(trees.length,'trees,',grove,'in groves,',near,'detailed;',hidden,'out of sight; left out:',JSON.stringify(skipped))
