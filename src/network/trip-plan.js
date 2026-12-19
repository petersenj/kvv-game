import { distance, routeEdges, sample } from '../track/alignment.js'
import { turnsBack } from './berths.js'
import { hasRegionalPlatforms } from '../stations/regional/regional-platforms-data.js'
import { routePlatforms } from './platform-routing.js'

// Stop areas often have separate platforms on different branches, and
// express trains can pass several stops on a single edge. A stop alone
// cannot tell us whether the next track can be entered in this direction.
function changeCost(incoming,outgoing){
  const before=incoming.from,id=incoming.to,after=outgoing.to
  if(incoming.through.has(after))return 0
  if(before===after)return Infinity
  const ids=[before,id,after],key=incoming.services[0]
  const legs=routeEdges(ids,key)
  const regional=hasRegionalPlatforms({id})
  if(regional)routePlatforms(ids,key,legs,{})
  const [a,b]=legs
  // Prefer running through. For dead-end connections between lines such
  // as the S5 and the S6 a train can change ends on the mainline platform.
  if(turnsBack(a,b))return regional?6800:Infinity
  // Look well beyond staggered platforms. Two paths can have the same
  // tangent at the stopping mark but fold right back after the platform.
  const d=Math.min(110,a.metres,b.metres)
  const x=sample(a,a.metres-d),z=sample(b,d)
  const chord=Math.hypot(x[0]-z[0],x[1]-z[1])
  return chord<1.265*d?Infinity:145
}

// Build the oriented graph only when a custom route is requested. All
// departures along an edge share a single state. Remember the most recent
// origin while the target is edited or the user explores the network map.
export function tripPlanner(lines){
  const graph=new Map()
  function departures(id){
    if(!graph.has(id))graph.set(id,new Map())
    return graph.get(id)
  }
  for(const line of lines)for(const ids of [line.stops,line.back]){
    for(let i=1;i<ids.length;i++){
      const from=ids[i-1],to=ids[i],list=departures(from)
      if(!list.has(to))list.set(to,{from,to,len:distance(from,to),services:[],through:new Map(),choices:[]})
      const leg=list.get(to)
      if(!leg.services.includes(line.id))leg.services.push(line.id)
      if(i+1<ids.length){
        if(!leg.through.has(ids[i+1]))leg.through.set(ids[i+1],[])
        leg.through.get(ids[i+1]).push(line.id)
      }
    }
  }
  const edges=[...graph.values()].flatMap(list=>[...list.values()])
  for(const edge of edges){
    for(const next of departures(edge.to).values()){
      const cost=changeCost(edge,next)
      if(Number.isFinite(cost))edge.choices.push({next,cost:cost+next.len})
    }
  }

  let cache
  function solve(origin,avoid){
    const queue=[],best=new Map()
    for(const leg of edges)leg.d=Infinity
    for(const leg of departures(origin).values()){
      if(leg.to===avoid)continue
      leg.prev=null
      leg.d=leg.len
      queue.push(leg)
    }
    while(queue.length){
      let pick=0
      for(let j=1;j<queue.length;j++)if(queue[j].d<queue[pick].d)pick=j
      const leg=queue[pick],last=queue.pop()
      if(pick<queue.length)queue[pick]=last
      if(!best.has(leg.to))best.set(leg.to,leg)
      for(const {next,cost} of leg.choices){
        const d=leg.d+cost
        if(next.d<=d)continue
        if(!Number.isFinite(next.d))queue.push(next)
        next.d=d
        next.prev=leg
      }
    }
    return {origin,avoid,best}
  }
  function path(origin,target,avoid=null){
    if(!graph.has(origin)||!graph.has(target))return []
    if(origin===target)return [origin]
    if(cache?.origin!==origin||cache.avoid!==avoid)cache=solve(origin,avoid)
    const last=cache.best.get(target)
    if(!last)return []
    const result=[]
    for(let e=last;e;e=e.prev)result.push(e.to)
    result.push(origin)
    return result.reverse()
  }
  // Match the timetable on both sides of a stop, so the high or low
  // section of each platform follows the local service on a mixed route.
  function patterns(ids){
    let current
    return ids.map((id,i)=>{
      const before=i?graph.get(ids[i-1]).get(id):null
      const after=graph.get(id).get(ids[i+1])
      const possible=before?.through.get(ids[i+1])||after?.services||before?.services||[]
      if(!possible.includes(current))current=possible.find(s=>!s.includes(' '))||possible[0]
      return current
    })
  }
  return {path,patterns}
}
