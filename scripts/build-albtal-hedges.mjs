// A hedge lines both sides of the Alb valley line in Ettlingen, from the crossing
// at Hermann-Löns-Weg to the platforms at Erbprinz. Reported on site on
// 2026-12-27. The exact line is an estimate. Platforms, crossings, roads, paths and
// buildings stay clear: node scripts/build-albtal-hedges.mjs
import {writeFileSync} from 'node:fs'
import {Raycaster} from 'three'
import {lines,route} from '../src/network/network.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {Track} from '../src/track/track.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {trackWalls} from '../src/world/roads/track-walls.js'
import {hedgeWidth} from '../src/world/roads/track-hedges.js'
import {signalTiles} from '../src/track/infrastructure/rail-signals-route.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {regionalSurvey} from '../src/stations/regional/regional-platforms-data.js'

const size=192,spacing=2,half=hedgeWidth/2,graph=getRailGraph()
// Distance from the track centre. Signs stand up to 3.05 m away, in front of the
// hedge. It moves closer only where there is no room, and leaves out the signs.
const offsets=[3.6,3.3,3.1]
const line=(p,a,b)=>{
  const u=b[0]-a[0],v=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*u+(p[1]-a[1])*v)/(u*u+v*v||1)))
  return Math.hypot(p[0]-a[0]-t*u,p[1]-a[1]-t*v)
}
const path=(p,points,closed)=>Math.min(...points.map((q,i)=>i||closed?line(p,points.at(i-1),q):Infinity))
const inside=([x,z],ring)=>ring.reduce((odd,[a,b],i)=>{
  const [c,d]=ring.at(i-1)
  return (b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b)?!odd:odd
},false)

const outlines=['08215:1221','08215:1223'].flatMap(id=>{
  const {origin:[x,z],platforms}=regionalSurvey({id})
  return platforms.map(p=>p.outline.map(([u,v])=>[u+x,v+z]))
})
const signals=[...signalTiles().values()].flat()
const cities=new Map(),ray=new Raycaster()
function built(x,z){
  return [[0,0],[.7,0],[-.7,0],[0,.7],[0,-.7]].some(([a,b])=>{
    const ix=Math.floor((x+a)/size),iz=Math.floor((z+b)/size),key=ix+','+iz
    if(!cities.has(key)){
      const city=buildCityTile(ix,iz,{uniforms:{},shared:new Set()})
      city.updateMatrixWorld()
      cities.set(key,city)
    }
    ray.ray.origin.set(x+a,300,z+b);ray.ray.direction.set(0,-1,0)
    return ray.intersectObject(cities.get(key),true).length>0
  })
}
function onStreet(x,z){
  const ix=Math.floor(x/size),iz=Math.floor(z/size)
  for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++)for(const s of deckStreets(ix+a,iz+c)){
    // Kinds from 40 on are hedges, fences and walls. 8 is the pavement on the
    // left of the street, 16 the one on the right.
    if(s.street.kind>=39)continue
    const right=(z-s.z)*s.dx-(x-s.x)*s.dz>0
    const edge=s.street.width/2+(s.street.flags&(right?16:8)?1.95:0)
    if(line([x,z],[s.x,s.z],[s.x+s.dx*s.length,s.z+s.dz*s.length])<edge+half)return true
  }
  return false
}
const free=(x,z)=>graph.nearby(x,z,3.2).every(e=>graph.project(e,x,z).distance>=3)&&
  signals.every(s=>Math.hypot(s.x-x,s.z-z)>.7)&&
  outlines.every(o=>!inside([x,z],o)&&path([x,z],o,true)>half+.2)&&trackWalls.every(w=>path([x,z],w)>half+.2)&&
  !onStreet(x,z)&&!built(x,z)

const hedges=[]
for(const reverse of [false,true]){
  const track=new Track(route(lines.findIndex(l=>l.id==='S1'),reverse))
  const at=id=>track.route.stops.find(s=>s.id===id).pos
  const [from,to]=[at('08215:1220'),at('08215:1223')].sort((a,b)=>a-b)
  const crossings=[]
  let start
  for(let s=from;s<=to;s++)if(track.bed[s+600]&8192){
    const f=track.frame(s)
    crossings.push([f.x,f.z])
    // Hermann-Löns-Weg.
    if(Math.hypot(f.x+28.1,f.z-6133.1)<8)start=s
  }
  if(start===undefined)throw Error('Missing the crossing at Hermann-Löns-Weg')
  const [low,high]=reverse?[from-60,start]:[start,to+60]
  let run=[]
  const finish=()=>{if(run.length>3)hedges.push(run);run=[]}
  for(let s=low;s<=high;s+=spacing){
    const f=track.frame(s)
    const spot=offsets.map(o=>[f.x+o*f.c,f.z+o*f.b]).find(p=>free(...p))
    // Leave room for the drives and masts of the barriers.
    if(!spot||crossings.some(([x,z])=>Math.hypot(x-f.x,z-f.z)<9))finish()
    else run.push(spot.map(v=>Math.round(v*10)))
  }
  finish()
}
writeFileSync(new URL('../src/data/albtal-hedges.json',import.meta.url),
  '{"lines":[\n'+hedges.map(h=>JSON.stringify(h)).join(',\n')+'\n]}\n')
for(const h of hedges)console.log((h.length-1)*spacing+' m',h[0].map(v=>v/10),h.at(-1).map(v=>v/10))
