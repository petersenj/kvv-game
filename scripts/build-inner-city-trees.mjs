// Stadt Karlsruhe, Fachpläne – Baumkataster (dl-de/by-2-0).
// Street trees around Kaiserstraße and Karlstraße. The source and command are
// in scripts/README.md.
import {readFileSync,writeFileSync} from 'node:fs'
import {Raycaster} from 'three'
import {treeSurvey} from '../src/world/terrain/entenfang-woods.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {onKaiserstrasse} from '../src/world/roads/kaiserstrasse.js'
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
    nearby.set(key,{city,streets:deckStreets(ix,iz),trees:treeSurvey(ix,iz).trees.slice()})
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
// The rail distance keeps trunks and most of the crown out of the trams.
function obstacle(x,z,rail){
  if(rail<3.4)return 'track'
  const ix=Math.floor(x/tile),iz=Math.floor(z/tile)
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
    const {trees,streets,city}=surroundings(i,j)
    if(trees.some(([u,v])=>Math.hypot(u-x,v-z)<3))return 'tree'
    // Footpaths may touch a trunk, carriageways may not.
    if(streets.some(s=>s.reach>2&&offRoad(s,x,z).inside>0))return 'road'
    for(const [u,v] of [[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]){
      ray.ray.origin.set(x+u,200,z+v)
      if(ray.intersectObject(city,true).length)return 'house'
    }
  }
}

const points=data.features.filter(({attributes:a})=>a.genutzt==='mit Baum').map(({attributes,geometry})=>
  [Math.round((geometry.x-456000)*10),Math.round((5428000-geometry.y)*10),Number(attributes.baumart_allgemein==='Nadelbaum')])
  .sort(([x,z,p],[u,v,q])=>z-v||x-u||p-q)
const kaiserstrasse=[],tiles={},skipped={}
let count=0
for(const [e,n,pine] of points){
  let x=e/10,z=n/10
  if(onKaiserstrasse(x,z)){kaiserstrasse.push([x,z]);continue}
  if(!areas.some(([a,b,c,d])=>x>a&&x<c&&z>b&&z<d))continue
  const [east,south]=beside(x,z)
  x=east/10;z=south/10
  const rail=Math.min(99,...graph.nearby(x,z,60).filter(e=>e.flags&1).map(e=>graph.project(e,x,z).distance))
  const why=obstacle(x,z,rail)
  if(why){(skipped[why]??=[]).push([x,z]);continue}
  const ix=Math.floor(x/tile),iz=Math.floor(z/tile),key=ix+','+iz
  if(nordstadt[key])throw Error('Tile '+key+' already has trees')
  surroundings(ix,iz).trees.push([x,z,2.8])
  // 1: conifer, 2: detailed trunk for trees next to the track.
  ;(tiles[key]??=[]).push([east-ix*tile*10,south-iz*tile*10,pine+2*Number(rail<16)])
  count++
}
if(!count||!kaiserstrasse.length)throw Error('No trees selected')
const rows=Object.entries(tiles).sort().map(([key,trees])=>'    "'+key+'":'+JSON.stringify(trees))
writeFileSync('src/data/inner-city-trees.json','{\n  "kaiserstrasse":'+JSON.stringify(kaiserstrasse)+',\n  "tiles":{\n'+rows.join(',\n')+'\n  }\n}\n')
console.log(kaiserstrasse.length,'on Kaiserstraße,',count,'trees in',rows.length,'tiles; left out:',
  Object.entries(skipped).map(([k,v])=>k+' '+v.length).join(', '))
if(process.argv.includes('--list'))console.log(JSON.stringify(skipped))
