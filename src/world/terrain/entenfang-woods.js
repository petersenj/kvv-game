import roads from '../../data/roads-data.json' with {type:'json'}
import { reader } from '../roads/roads-reader.js'
import { deckStreets } from '../roads/road-decks-layout.js'
import { getRailGraph } from '../../network/sidetracks-graph.js'
import { spray,roundCrown } from '../foliage.js'

const tile=192,spacing=4.5,radius=4.2
const colors=[0x98b568,0x8aaa57,0xa1b964,0x87a65a,0x9ea951,0x77935d,0xafbd72]
const cache=new Map()

export function treeSurvey(ix,iz){
  const key=ix+','+iz
  if(cache.has(key))return cache.get(key)
  const parks=[],areas=[],trees=[],raw=roads[key]
  if(raw){
    const read=reader(raw)
    read.byte()
    while(read.more()){
      const kind=read.byte()
      if(kind<32){
        const n=read.count()
        if(kind===6||kind===10||kind===12){
          const path=()=>read.path().map(p=>[p.x+ix*tile,p.y+iz*tile])
          const outline=path()
          const area=[outline,Array.from({length:n},path)]
          if(kind===6)parks.push(area)
          else areas.push(area)
        }else for(let i=0;i<=n;i++)read.skip(3*read.count())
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
              iz*tile+v*8+4+(((hash>>>8)&255)-127.5)*.019,4.9])
          }
        }
      }else{
        const p=read.point()
        if(kind===64||kind===65){
          read.byte()
          trees.push([p.x+ix*tile,p.y+iz*tile,(read.byte()&127)/20])
        }else read.skip(kind===71||kind===72||kind===75?1:2)
      }
    }
  }
  const result={parks,areas,trees}
  cache.set(key,result)
  return result
}

function inside(x,z,ring){
  let result=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)result=!result
  }
  return result
}

function nearArea(x,z,[outline,holes]){
  for(const ring of [outline,...holes]){
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[j],[c,d]=ring[i],dx=c-a,dz=d-b
      const length=dx*dx+dz*dz
      const t=length?Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/length)):0
      if(Math.hypot(x-a-t*dx,z-b-t*dz)<radius)return true
    }
  }
  return inside(x,z,outline)&&!holes.some(h=>inside(x,z,h))
}

// Leave space around the Kühler Krug branch's card clusters at the east end.
function kuehlerKrugEdge(x,z){
  return x> -2858&&x< -2838&&z> -690&&z< -670||
    x> -2844&&x< -2810&&z> -641&&z< -606||
    x> -2825&&x< -2775&&z> -682&&z< -640||
    x> -2795&&x< -2768&&z> -633&&z< -612||
    x> -2795&&x< -2763&&z> -612&&z< -605||
    x> -2740&&z> -619&&z< -605
}

export function entenfangWoods(ix,iz){
  if((ix!==-16&&ix!==-15)||iz!==-4)return []
  const parks=[],areas=[],trees=[],streets=[]
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
    const data=treeSurvey(i,j)
    parks.push(...data.parks)
    areas.push(...data.areas)
    trees.push(...data.trees)
    streets.push(...deckStreets(i,j))
  }
  const graph=getRailGraph(),result=[]
  for(let gx=Math.ceil(ix*tile/spacing);gx*spacing<(ix+1)*tile;gx++){
    for(let gz=Math.ceil(iz*tile/spacing);gz*spacing<(iz+1)*tile;gz++){
      const h=Math.imul(gx,73856093)^Math.imul(gz,19349663)
      const x=gx*spacing+((h&255)/255-.5)*2,z=gz*spacing+(((h>>>8)&255)/255-.5)*2
      if(x< -3055||x> -2738||z< -752||z> -605||kuehlerKrugEdge(x,z))continue
      if(!parks.some(([p,holes])=>inside(x,z,p)&&!holes.some(h=>inside(x,z,h))))continue
      if(areas.some(area=>nearArea(x,z,area)))continue
      if(trees.some(([a,b,r])=>Math.hypot(x-a,z-b)<radius+r))continue
      if(streets.some(s=>{
        const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
        return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)<s.reach+radius+1
      }))continue
      if(graph.nearby(x,z,16).some(edge=>graph.project(edge,x,z).distance<6.3+radius))continue
      result.push([x,z])
    }
  }
  return result
}

export function entenfangFoliage(ctx){
  for(const [x,z] of entenfangWoods(ctx.ix,ctx.iz)){
    const u=x-ctx.ix*tile,v=z-ctx.iz*tile
    const seed=(Math.imul(Math.round(x),73856093)^Math.imul(Math.round(z),19349663))>>>0
    const height=10+seed%35/10,width=7+(seed>>>8)%15/10
    const angle=seed%628/100,y=ctx.drop?-ctx.drop(u,v):0,start=ctx.d.p.length
    for(let i=0;i<2;i++)
      spray(ctx.d,i?'leaves':'oak',u,v,y+height*.5,width,height,
        angle+i*Math.PI/2,0,colors[(seed>>>16)%colors.length],i===1)
    roundCrown(ctx.d,start,u,v,y+height*.55,width,height)
  }
}
