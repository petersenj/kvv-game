import roads from '../../data/roads-data.json' with {type:'json'}
import { reader } from '../roads/roads-reader.js'
import { deckStreets } from '../roads/road-decks-layout.js'
import { getRailGraph } from '../../network/sidetracks-graph.js'

// Trackside green between Entenfang and Kühler Krug, on the B10 side.
const axis=[
  [-2773,-676],[-2735,-643],[-2695,-613],[-2651,-588],[-2607,-565],
  [-2563,-542],[-2520,-516],[-2479,-488],[-2439,-458],[-2402,-426],
  [-2366,-392],[-2352,-378]
]
const tile=192,spacing=7,radius=4.6
const cache=new Map()

function mappedObstacles(ix,iz){
  const key=ix+','+iz
  if(cache.has(key))return cache.get(key)
  const trees=[],areas=[],raw=roads[key]
  if(raw){
    const read=reader(raw)
    read.byte()
    while(read.more()){
      const kind=read.byte()
      if(kind<32){
        const holes=read.count()
        if(kind===10||kind===12){
          const path=()=>read.path().map(p=>[p.x+ix*tile,p.y+iz*tile])
          const outline=path()
          areas.push([outline,Array.from({length:holes},path)])
        }else for(let i=0;i<=holes;i++)read.skip(3*read.count())
      }else if(kind<64){
        read.skip(2)
        read.skip(3*read.count())
      }else if(kind===80){
        for(let i=0;i<576;i+=4){
          let bits=read.byte()
          for(let j=i;bits;j++,bits>>=2){
            if(!(bits&3))continue
            const u=Math.floor(j/24),v=j%24
            const h=Math.imul(ix*24+u,73856093)^Math.imul(iz*24+v,19349663)
            const hash=Math.imul(h^(h>>>13),0x7feb352d)
            trees.push([ix*tile+u*8+4+((hash&255)-127.5)*.019,
              iz*tile+v*8+4+(((hash>>>8)&255)-127.5)*.019])
          }
        }
      }else{
        const p=read.point()
        if(kind===64||kind===65)trees.push([ix*tile+p.x,iz*tile+p.y])
        read.skip(kind===71||kind===72||kind===75?1:2)
      }
    }
  }
  const obstacles={trees,areas}
  cache.set(key,obstacles)
  return obstacles
}

function nearArea(x,z,[outline,holes]){
  let inside=false
  for(const [index,ring] of [outline,...holes].entries()){
    let contained=false
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[j],[c,d]=ring[i],dx=c-a,dz=d-b
      const length=dx*dx+dz*dz
      const t=length?Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/length)):0
      if(Math.hypot(x-a-t*dx,z-b-t*dz)<radius)return true
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)contained=!contained
    }
    if(index===0)inside=contained
    else if(contained)inside=false
  }
  return inside
}

function corridor(x,z){
  // The sports facilities occupy the clearing beside Mühlburger Feld.
  if(x> -2557&&x< -2503&&z> -509&&z< -457)return false
  let best=Infinity,side=0
  for(let i=1;i<axis.length;i++){
    const [a,b]=axis[i-1],[c,d]=axis[i],dx=c-a,dz=d-b
    const length=Math.hypot(dx,dz)
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(length*length)))
    const u=x-a-t*dx,v=z-b-t*dz,dist=Math.hypot(u,v)
    if(dist<best){best=dist;side=(dx*v-dz*u)/length}
  }
  return side>=18&&side<=78&&best<=78
}

// Two crossed crown cards per position share the existing road detail batch.
// Check the complete card footprint against mapped paths, water and trees.
export function kuehlerKrugWoods(ix,iz){
  if(ix< -16||ix> -12||iz< -4||iz> -1)return []
  const streets=[],trees=[],areas=[]
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
    streets.push(...deckStreets(i,j))
    const mapped=mappedObstacles(i,j)
    trees.push(...mapped.trees)
    areas.push(...mapped.areas)
  }
  const graph=getRailGraph(),result=[]
  for(let gx=Math.ceil(ix*tile/spacing);gx*spacing<(ix+1)*tile;gx++){
    for(let gz=Math.ceil(iz*tile/spacing);gz*spacing<(iz+1)*tile;gz++){
      const h=Math.imul(gx,73856093)^Math.imul(gz,19349663)
      const x=gx*spacing+((h&255)/255-.5)*2,z=gz*spacing+(((h>>>8)&255)/255-.5)*2
      if(!corridor(x,z))continue
      if(trees.some(([a,b])=>Math.hypot(x-a,z-b)<9.5))continue
      if(areas.some(area=>nearArea(x,z,area)))continue
      if(streets.some(s=>{
        const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
        return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)<s.reach+radius+1
      }))continue
      if(graph.nearby(x,z,16).some(edge=>graph.project(edge,x,z).distance<12))continue
      result.push([x,z])
    }
  }
  return result
}
