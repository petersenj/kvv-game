import { clampToStart as clamp } from '../shared/math.js'
import { Object3D } from 'three'
import { getRailGraph,railTileSize } from '../network/sidetracks-graph.js'
import { normalizeRef } from '../network/berths.js'
import { counterTracksAt } from '../simulation/scheduled-traffic.js'
import { alignedSurvey,boardingEdge } from '../stations/regional/regional-platforms-data.js'
import { buildRailMask } from '../track/infrastructure/sidetracks-mask.js'
import { trainFollower } from './train-running.js'
import { regionalLengths,regionalPitch } from './models/et-2010.js'
import { lengths,pitch } from './yard-trains-regio.js'

// Illustrative services. The order of the platform numbers is a preference.
// Leave out occupied, unmapped or disconnected tracks.
const bw=(refs,code,destination,heading)=>({type:'bw',refs,code,destination,heading})
const red=(refs,code,destination,heading)=>({type:'red',refs,code,destination,heading})
const avg=(refs,code,destination,heading)=>({type:'avg',refs,code,destination,heading})
const roster={
  k90:[
    red('5 4 3','S3','Mannheim Hbf','E'),
    bw('7 8 9','RB41','Rastatt','W'),
    avg('9 10 11','S71','Achern','W'),
    bw('10 11 12','RE45','Heilbronn Hbf','E')
  ],
  k801:[
    bw('2 9 1','RE45','Karlsruhe Hbf','W'),
    red('5 6 1','S3','Mannheim Hbf','E')
  ],
  '08215:1551':[bw('5 6','MEX17c','Stuttgart Hbf','E')],
  '08215:1856':[red('4 5','S3','Karlsruhe Hbf','S'),bw('7 8 6','MEX17c','Stuttgart Hbf','S')],
  '08231:50':[bw('1 2','IRE1','Stuttgart Hbf','E'),avg('5 4 104','S5','Karlsruhe','W')],
  '08216:1844':[bw('6 4 2','RE40','Freudenstadt','S'),avg('1 3','S7','Karlsruhe','N')],
  '08211:1847':[bw('1 4 7','RB44','Karlsruhe Hbf','N')],
  '08125:5404':[red('22','S5','Heidelberg Hbf','E')],
  '08126:10220':[avg('3 1','S4','Heilbronn','W')],
  '08125:519':[red('3 4 5 10 11','RE8','Stuttgart Hbf','S')],
  '08237:1050':[bw('1 2 3a','RE40','Karlsruhe Hbf','N')],
  '08215:1617':[avg('32 31','S5','Karlsruhe','W')],
  '08317:33013':[bw('3 1','RB44','Karlsruhe Hbf','N')],
  '07334:1731':[avg('5 4 3','S51','Söllingen','E')],
  '07334:32637':[red('5 4 2','S4','Mannheim Hbf','N')]
}
export const isYard=stop=>!!roster[stop.id]

const directions={E:[1,0],W:[-1,0],N:[0,-1],S:[0,1]}
const wire=8,tram=1
const usable=e=>(e.flags&wire)&&!(e.flags&tram)

// Walk outwards from a mapped stop position. Never extrapolate a platform
// or pick a turnout arm when the incoming route is ambiguous.
function run(graph,node,edge,ref){
  const points=[],seen=new Set()
  let reverse=edge.to===node,length=0
  while(!seen.has(edge.id)&&usable(edge)&&length<230){
    seen.add(edge.id)
    for(let i=1;i<edge.points.length;i++){
      points.push(edge.points[reverse?edge.points.length-1-i:i])
    }
    length+=edge.length
    const turns=graph.options(edge.id,reverse)
    if(turns.length!==1||Math.abs(turns[0].yaw)>.17)break
    const turn=turns[0]
    edge=graph.edges[turn.id]
    if(edge.ref&&edge.ref!==ref)break
    reverse=turn.reverse
  }
  return points
}

// Expose the same coordinate system as Track.at(s). The origin is the
// surveyed stop node. The direction is that of the displayed destination.
import {elevationNear} from '../track/gradients.js'

function pathFor(g,n,ref,heading){
  const edges=n.edges.map(i=>g.edges[i]).filter(usable)
  if(edges.length!==2)return
  const [a,b]=edges
  const turn=g.options(a.id,a.from===n.id).find(t=>t.id===b.id)
  if(!turn||Math.abs(turn.yaw)>.17)return
  const [dx,dz]=directions[heading]
  let back=run(g,n.id,a,ref),forward=run(g,n.id,b,ref)
  if(!back.length||!forward.length)return
  if((forward[0][0]-n.x)*dx+(forward[0][1]-n.z)*dz<0)[back,forward]=[forward,back]
  const points=[...back.reverse(),[n.x,n.z],...forward]
  const {at,length,zero}=railLine(points,back.length)
  return {at,lo:5-zero,hi:length-zero-5}
}

// A polyline of rail points with the coordinate system of Track.at(s).
export function railLine(points,origin=0){
  const chain=[0]
  for(let j=1;j<points.length;j++){
    const [x,z]=points[j],p=points[j-1]
    chain.push(chain[j-1]+Math.hypot(x-p[0],z-p[1]))
  }
  const zero=chain[origin]
  function at(s,x=0,y=0){
    const t=zero+s
    let i=1,j=points.length-1
    while(i<j){
      const k=(i+j)>>1
      if(t>chain[k])i=k+1
      else j=k
    }
    const p=points[i-1],q=points[i],len=chain[i]-chain[i-1]
    const u=(q[0]-p[0])/len,v=(q[1]-p[1])/len,d=t-chain[i-1]
    return [p[0]+u*d-v*x,11.5+y+elevationNear(p[0]+u*d,p[1]+v*d,u,v),p[1]+v*d+u*x]
  }
  return {at,zero,length:chain.at(-1)}
}

function margins(station){
  const [ox,oz]=station.origin
  const lines=[]
  for(const p of station.platforms){
    const refs=new Map(p.edges)
    for(let i=0;i<p.outline.length;i++){
      const [x,z]=p.outline[i],[a,b]=p.outline[(i+1)%p.outline.length]
      const dx=a-x,dz=b-z
      if(!dx&&!dz)continue
      lines.push({x:x+ox,z:z+oz,dx,dz,l:1/(dx*dx+dz*dz),ref:refs.get(i),
        lo:Math.min(x,a)+ox-3,hi:Math.max(x,a)+ox+3,
        left:Math.min(z,b)+oz-3,right:Math.max(z,b)+oz+3})
    }
  }
  return lines
}

// Use the actual clipping masks, including the tram square, ramps, active
// alignment and adjacent running rail. Calculate tiles only near candidates.
export function yardClearance(track){
  const mask=buildRailMask(track),cache=new Map()
  return (x,z)=>{
    const a=Math.floor(x/railTileSize),b=Math.floor(z/railTileSize),key=a*65536+b
    if(!cache.has(key))cache.set(key,mask(a,b))
    const tile=cache.get(key)
    if(tile.occupied(x,z))return false
    const near=tile.closest(x,z)
    // Keep room for the exterior camera as well as an opposing tram.
    return !near||near.distance>(near.part.single?6.1:7.95)
  }
}

function inspect(path,s,lines,ref,halfWidth,clear,others){
  const [x,,z]=path.at(s)
  if(!clear(x,z))return
  for(const q of others){
    for(const p of q.samples)if((x-p[0])**2+(z-p[1])**2<16)return
  }
  let edge=false
  for(const p of lines){
    if(x<p.lo||x>p.hi||z<p.left||z>p.right)continue
    const dx=x-p.x,dz=z-p.z
    const u=clamp((dx*p.dx+dz*p.dz)*p.l,0,1)
    const gap=(dx-u*p.dx)**2+(dz-u*p.dz)**2
    if(gap<halfWidth**2)return
    if(gap<2.88**2&&(p.ref===ref||p.ref===ref+'a'||p.ref===ref+'b'))edge=true
  }
  return {x,z,edge}
}

// On curved platforms the ends of a rigid car can overhang the rail. Clip
// each platform segment to the longitudinal extent of each rigid body,
// then require a positive gap on the whole clipped interval.
function envelope(avg,lines){
  const sections=avg?regionalLengths:lengths
  const cars=sections.map(()=>new Object3D())
  const place=trainFollower(cars,sections,avg?regionalPitch:pitch)
  const gap=avg?1.365:1.415
  return (path,s)=>{
    place(path,s,0,false)
    let head=s
    for(let i=0;i<cars.length;i++){
      const m=cars[i].matrix.elements,len=sections[i]
      const cx=m[12]+m[8]*len/2,cz=m[14]+m[10]*len/2
      // The window of a berth must also exclude pronounced doglegs in
      // the survey. A coupler may overhang, a wheelset must follow the rail.
      if(!avg&&i!==1){
        for(const z of i===0?[3.69,len+pitch/2]:[-pitch/2,len-3.69]){
          const [x,,u]=path.at(head-z)
          if(Math.abs((x-m[12])*m[0]+(u-m[14])*m[2])>.112)return false
        }
      }
      head-=len+(avg?regionalPitch:pitch)
      for(const line of lines){
        if(cx<line.lo-len/2||cx>line.hi+len/2||cz<line.left-len/2||cz>line.right+len/2)continue
        const x=line.x-m[12],z=line.z-m[14],d=x*m[8]+z*m[10]
        const span=line.dx*m[8]+line.dz*m[10]
        if(Math.max(d,d+span)<0||Math.min(d,d+span)>len)continue
        const start=span?-d/span:0,end=span?(len-d)/span:1
        const side=x*m[0]+z*m[2],w=line.dx*m[0]+line.dz*m[2]
        const a=side+clamp(Math.min(start,end),0,1)*w
        const b=side+clamp(Math.max(start,end),0,1)*w
        if(Math.min(a,b)<gap&&Math.max(a,b)>-gap)return false
      }
    }
    return true
  }
}

// Pick a contiguous clear span. The whole train, not just its front, needs
// to clear points and other traffic during the approach and at rest.
function berth(path,service,ref,lines,clear,others,target){
  const avg=service.type==='avg',half=avg?19:28
  const center=clamp(clamp(Math.round(target),-65,65),Math.ceil(path.lo)+half,Math.floor(path.hi)-half)
  const lo=Math.max(Math.ceil(path.lo)+half,center-30)
  const hi=Math.min(Math.floor(path.hi)-half,center+30)
  if(lo>hi)return
  const step=2,occupied=2*Math.ceil(half/step)+1
  const slots=[],fits=envelope(avg,lines)
  let best,hit=0,run=0
  const first=Math.max(Math.ceil(path.lo),lo-half-74)
  for(let s=first;s<=hi+half;s+=step){
    const p=inspect(path,s,lines,ref,avg?1.38:1.415,clear,others)
    if(!p){slots.length=0;hit=0;run=0;continue}
    slots.push(p)
    if(p.edge)hit++
    if(slots.length>occupied&&slots[slots.length-1-occupied].edge)hit--
    if(slots.length<occupied)continue
    if(!fits(path,s)){run=0;continue}
    const travel=Math.min(68,step*run++)
    if(s-half<lo||hit<occupied*.65)continue
    const cost=Math.abs(s-half-center)+.3*(occupied-hit)-.07*travel
    if(best&&best.cost<=cost)continue
    const samples=slots.slice(-(occupied+travel/step)).map(q=>[q.x,q.z])
    best={ref,path,head:s,travel,samples,cost,...service}
  }
  return best
}

export function yardPlan(track,stop,clear,previous=[]){
  const g=getRailGraph(),station=alignedSurvey(track,stop)
  const nodes=g.stops[stop.id]
  if(!station||!nodes||!isYard(stop))return []
  const lines=margins(station),result=[]
  // Reserve the running tracks for the entire visit. A scheduled train
  // may only enter view after the background trains have already arrived.
  const rail=ref=>normalizeRef(stop.id,ref)
  const occupied=new Set([rail(stop.railRef),rail(boardingEdge(track,stop)?.ref),...counterTracksAt(track,stop)])
  const junction=track.route.branches.find(b=>b.kind==='platform'&&b.stationIndex===stop.index)
  const selectable=new Set(junction&&stop.pos-junction.pos<380?junction.options.map(q=>q.id):[])
  const [ox,oz]=station.origin
  for(const service of roster[stop.id]){
    let best
    // Prefer a separate route so a late points change can leave the entire
    // scene untouched, even before the player reaches the facing turnout.
    const prev=previous.find(q=>q.stop===stop.id&&q.code===service.code)
    const priority=ref=>ref===prev?.ref?-1:Number(selectable.has(ref))
    const refs=service.refs.split(' ').sort((a,b)=>priority(a)-priority(b))
    for(const ref of refs){
      if(occupied.has(rail(ref)))continue
      for(const [id,label] of nodes){
        if(label!==ref)continue
        const n=g.nodes.get(id),path=pathFor(g,n,ref,service.heading)
        if(!path)continue
        const [x,,z]=path.at(1)
        const target=(ox-n.x)*(x-n.x)+(oz-n.z)*(z-n.z)
        const candidate=berth(path,service,ref,lines,clear,result,target)
        if(!candidate)continue
        candidate.cost+=Math.max(0,Math.abs(target)-65)
        if(!best||candidate.cost<best.cost)best=candidate
      }
      if(best)break
    }
    if(!best)continue
    occupied.add(rail(best.ref))
    result.push(best)
  }
  return result
}
