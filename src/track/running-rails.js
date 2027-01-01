import { kauflandLink, kauflandRail } from './island-stops.js'
import { getRailGraph } from '../network/sidetracks-graph.js'
import { measure, sample } from './alignment.js'
import { closest, runningPoint, stationTracks, normalizeRef, rightHandTrack } from '../network/berths.js'

const cached = new Map(), fallback=new Map()
const distance = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const stateKey = (edge,reverse)=>2*edge.id+Number(reverse)

// Orient a projected stopping point in the direction of the timetable.
// A point on a track node can belong to both the incoming and outgoing
// section. Keep both until the forward search resolves that ambiguity.
function locate(g,point,dx,dz) {
  const scale=Math.hypot(dx,dz),result=[]
  for(const edge of g.nearby(...point,.85)){
    const p=g.project(edge,...point)
    let i=1
    while(i<edge.chain.length-1&&edge.chain[i]<p.s)i++
    const a=edge.points[i-1],b=edge.points[i]
    const dot=((b[0]-a[0])*dx+(b[1]-a[1])*dz)/(scale*distance(a,b))
    if(Math.abs(dot)<.79)continue
    const reverse=dot<0
    const along=reverse?edge.length-p.s:p.s
    result.push({edge,reverse,along,at:[p.x,p.z],offset:p.distance,key:stateKey(edge,reverse)})
  }
  return result
}

function pathPoints(last,end){
  const sections=[]
  for(let n=last;n;n=n.prev)sections.push(n)
  const points=[sections.at(-1).at]
  for(const n of sections.reverse()){
    const {edge,reverse,along}=n
    const until=n===last?end.along:edge.length+.1
    for(let i=0;i<edge.points.length;i++){
      const j=reverse?edge.points.length-i-1:i
      const d=reverse?edge.length-edge.chain[j]:edge.chain[j]
      if(d>along+.03&&d<until-.03&&distance(points.at(-1),edge.points[j])>.04)
        points.push(edge.points[j])
    }
  }
  if(distance(points.at(-1),end.at)<.04)points.pop()
  points.push(end.at)
  return points
}

// Search on directed OSM edges. A crossing of two polylines alone never
// links them. Intermediate switches have to be traversable in order.
function connected(g,from,to,leg,allowTram=false){
  if(!from.length||!to.length)return
  const queue=from.map(p=>({...p,metres:0,cost:p.offset*10}))
  const seen=new Set(),ends=new Map(to.map(t=>[t.key,t]))
  const limit=leg.metres*1.08+310
  let best
  while(queue.length){
    queue.sort((a,b)=>b.cost-a.cost)
    const n=queue.pop()
    if(seen.has(n.key)||n.metres>limit)continue
    seen.add(n.key)
    if(best&&n.cost>best.cost)break
    const end=ends.get(n.key)
    if(end&&end.along>=n.along-.01){
      const cost=n.cost+end.along-n.along+end.offset*10
      if(!best||cost<best.cost)best={cost,n,end}
    }
    const length=n.edge.length-n.along
    if(length+n.metres>limit)continue
    for(const turn of g.options(n.edge.id,n.reverse)){
      const edge=g.edges[turn.id],key=stateKey(edge,turn.reverse)
      if(seen.has(key)||Math.abs(turn.yaw)>.69||(!allowTram&&(edge.flags&1)))continue
      const cost=n.cost+length+(edge.flags&4?7:0)+turn.yaw**2*45
      queue.push({key,edge,reverse:turn.reverse,along:0,metres:n.metres+length,cost,prev:n})
    }
  }
  if(!best)return
  const points=pathPoints(best.n,best.end)
  if(points.length<2)return
  const rail=measure(points)
  if(rail.metres<65||Math.abs(leg.metres-rail.metres)>320)return
  // Exclude parallel branch lines and detours outside this corridor.
  for(let i=1;i<points.length-1;i++){
    const p=closest(leg,points[i])
    if(p.d>45&&p.at>1&&p.at<leg.metres-1)return
  }
  return rail
}

export function runningLeg(leg,from,to,refA,refB){
  if(!refA&&!refB)return leg
  const key=[from,to,refA,refB,leg.metres,leg.points[0],leg.points.at(-1)].join('/')
  if(fallback.has(key))return fallback.get(key)||leg
  const g=getRailGraph()
  const a=leg.points[0],b=leg.points.at(-1)
  const u=sample(leg,20),v=sample(leg,leg.metres-20)
  const mixed=kauflandLink(from,to)
  const start=mixed&&from==='08121:31501'?kauflandRail(a,true):runningPoint(from,refA,a,u)||a
  const end=mixed&&to==='08121:31501'?kauflandRail(b,false):runningPoint(to,refB,b,v)||b
  let rail
  if(distance(start,a)>.18||distance(end,b)>.18){
    const fromRail=locate(g,start,u[0]-a[0],u[1]-a[1])
    const toRail=locate(g,end,b[0]-v[0],b[1]-v[1])
    rail=connected(g,fromRail,toRail,leg,mixed)
  }
  fallback.set(key,rail)
  return rail||leg
}

// For stops without a track number the timetable can place its marker
// between two parallel lines. Try the individual mapped boarding tracks.
// Match the same physical stop on arrival and departure, also on reversals.
function anchors(g,id,origin,adjacent,inbound){
  const bearing=inbound?-1:1
  const dx=(adjacent[0]-origin[0])*bearing,dz=(adjacent[1]-origin[1])*bearing
  const choices=[],tracks=stationTracks(id),right=rightHandTrack(id,dx,dz)
  for(const [index,{ref,forward:edge}] of tracks.entries()){
    const {at,d}=closest(edge,origin)
    if(d>215||edge.metres<17)continue
    const t=Math.max(3,Math.min(edge.metres-3,at))
    const pos=sample(edge,t)
    const rails=locate(g,pos,dx,dz)
    if(rails.length)choices.push({index,d:distance(origin,pos),ref:normalizeRef(id,ref),rails,
      right:right&&tracks[index]===right})
  }
  return choices
}
// A pair of platforms can be a passing loop on a single-track line.
// Prefer the right-hand rail only when there are two connected paths
// running side by side for most of this leg.
function paired(a,b){
  let matches=0
  for(const f of [.25,.5,.75]){
    const gap=closest(b,sample(a,a.metres*f)).d
    if(gap>2.6&&gap<12)matches++
  }
  return matches>=2
}
function pairOptions(leg,from,to){
  const a=leg.points[0],b=leg.points.at(-1)
  const key=[from,to,leg.metres,a,b].join('/')
  if(cached.has(key))return cached.get(key)
  const g=getRailGraph(),result=[]
  // The GTFS point at Bad Friedrichshall lies across the platform fan
  // from the western approach. Measure the bearing before that lateral offset.
  const look=id=>id==='08125:519'?150:25
  const first=anchors(g,from,a,sample(leg,look(from)),false)
  const last=anchors(g,to,b,sample(leg,leg.metres-look(to)),true)
  for(const start of first)for(const end of last){
    const path=connected(g,start.rails,end.rails,leg)
    if(!path)continue
    // A fitted pair should still follow the service corridor. Give priority
    // to the closest surveyed track through junctions and platforms.
    let deviation=0
    for(let d=0;d<path.metres;d+=61)deviation+=Math.min(16,closest(leg,sample(path,d)).d)
    const score=(start.d+end.d)*.39+deviation*20/path.metres+Math.abs(path.metres-leg.metres)*.045
    result.push({start,end,path,score})
  }
  for(const side of ['start','end'])for(const choice of result){
    const anchor=choice[side]
    if(anchor.right===false&&result.some(o=>o[side].right&&paired(choice.path,o.path)))
      anchor.wrongSide=true
  }
  cached.set(key,result)
  return result
}
function mismatch(ref,choice){
  if(!ref)return choice.wrongSide?32:0
  return ref===choice.ref?0:choice.ref?385:178
}
export function connectRunningTracks(ids,regional,legs,scheduled){
  let pending=[]
  function finish(){
    let best=pending.reduce((a,b)=>a&&a.cost<=b.cost?a:b,null)
    while(best){
      legs[best.i]=best.path
      // The public stop code at Reetzstraße can refer to the branch
      // ending on 31/32 even for through trips. Keep those trains on
      // connected rails to Pforzheim, and the short service on the stub.
      for(const [i,anchor]of [[best.i,best.start],[best.i+1,best.end]]){
        if(ids[i]==='08215:1616'||ids[i]==='08215:1617')scheduled[i]=anchor.ref
      }
      best=best.previous
    }
    pending=[]
  }
  for(const [i,leg]of legs.entries()){
    if(!regional[i]||!regional[i+1]){
      finish()
      if(kauflandLink(ids[i],ids[i+1]))legs[i]=runningLeg(leg,ids[i],ids[i+1],scheduled[i],scheduled[i+1])
      continue
    }
    const options=pairOptions(leg,ids[i],ids[i+1])
    if(!options.length){
      finish()
      legs[i]=runningLeg(leg,ids[i],ids[i+1],scheduled[i],scheduled[i+1])
      continue
    }
    const candidates=new Map()
    for(const {start,end,path,score} of options){
      const previous=pending.find(o=>o.index===start.index)
      const cost=(previous?previous.cost:pending.length?1e6:0)+score+
        mismatch(scheduled[i],start)+mismatch(scheduled[i+1],end)
      const old=candidates.get(end.index)
      if(!old||old.cost>cost)candidates.set(end.index,{i,index:end.index,cost,previous,path,start,end})
    }
    const next=[...candidates.values()].filter(q=>q.cost<1e6)
    if(next.length)pending=next
    else {
      finish()
      pending=[...candidates.values()]
      for(const q of pending)q.cost-=1e6
    }
  }
  finish()
}
