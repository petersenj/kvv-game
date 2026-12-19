// Stadt Karlsruhe, Fachpläne – Baumkataster (dl-de/by-2-0).
// The source and command for the Nordstadt subset are in scripts/README.md.
import {readFileSync,writeFileSync} from 'node:fs'
import {Raycaster} from 'three'
import {treeSurvey} from '../src/world/terrain/entenfang-woods.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import roads from '../src/data/roads-data.json' with {type:'json'}

const data=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(data.spatialReference?.wkid!==25832||data.exceededTransferLimit||!data.features?.length)
  throw Error('Expected the complete Nordstadt point layer in ETRS89 / UTM 32N')

const tile=192,graph=getRailGraph(),tiles={},nearby=new Map()
const mat={uniforms:{},shared:new Set()},ray=new Raycaster()
ray.ray.direction.set(0,-1,0)
function obstacles(ix,iz){
  const key=ix+','+iz
  if(!nearby.has(key)){
    const city=buildCityTile(ix,iz,mat)
    city.updateMatrixWorld()
    nearby.set(key,{city,streets:deckStreets(ix,iz),trees:treeSurvey(ix,iz).trees.slice()})
  }
  return nearby.get(key)
}

function clear(x,z,{trees,city,streets}){
  if(trees.some(([u,v,r])=>Math.hypot(u-x,v-z)<r+2.8))return false
  for(const s of streets){
    const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
    if(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)<s.reach+1)return false
  }
  for(const [u,v] of [[0,0],[3,0],[-3,0],[0,3],[0,-3]]){
    ray.ray.origin.set(x+u,200,z+v)
    if(ray.intersectObject(city,true).length)return false
  }
  return true
}

const points=data.features.map(({attributes,geometry})=>{
  if(attributes.stadtteil!=='Nordstadt')throw Error('Unexpected district')
  return [Math.round((geometry.x-456000)*10),Math.round((5428000-geometry.y)*10),
    Number(attributes.baumart_allgemein==='Nadelbaum')]
}).sort(([x,z,p],[u,v,q])=>z-v||x-u||p-q)

let count=0
for(const [east,south,pine] of points){
  const x=east/10,z=south/10,ix=Math.floor(x/tile),iz=Math.floor(z/tile),key=ix+','+iz
  if(!roads[key])continue
  const rails=graph.nearby(x,z,85)
  if(!rails.some(e=>(e.flags&1)&&graph.project(e,x,z).distance<=85))continue
  if(rails.some(e=>graph.project(e,x,z).distance<9))continue
  let free=true
  for(let i=ix-1;i<=ix+1&&free;i++)for(let j=iz-1;j<=iz+1&&free;j++)
    free=clear(x,z,obstacles(i,j))
  if(!free)continue
  obstacles(ix,iz).trees.push([x,z,2.8])
  ;(tiles[key]??=[]).push([east-ix*tile*10,south-iz*tile*10,pine])
  count++
}
if(!count)throw Error('No trees selected')
const rows=Object.entries(tiles).sort().map(([key,trees])=>'  "'+key+'":'+JSON.stringify(trees))
writeFileSync('src/data/nordstadt-trees.json','{\n'+rows.join(',\n')+'\n}\n')
console.log(count,'trees in',rows.length,'tiles')
