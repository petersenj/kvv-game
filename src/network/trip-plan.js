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
  // Keep the incoming edge at every intermediate destination. Two
  // independently shortest paths can meet on incompatible tracks or make
  // an impossible U-turn. Retain all legal arrivals for the next stage.
  function solve(origin,avoid,via){
    const queue=[],best=new Map()
    function offer(leg,d,prev){
      if(leg.state){
        if(leg.state.d>d)Object.assign(leg.state,{d,prev})
        return
      }
      leg.state={leg,d,prev}
      queue.push(leg.state)
    }
    let arrivals=[]
    for(const waypoint of [...via,null]){
      for(const leg of edges)leg.state=null
      if(!arrivals.length){
        for(const leg of departures(origin).values())if(leg.to!==avoid)offer(leg,leg.len,null)
      }else{
        for(const state of arrivals)for(const {next,cost} of state.leg.choices)offer(next,state.d+cost,state)
      }
      arrivals=[]
      while(queue.length){
        let pick=0
        for(let j=1;j<queue.length;j++)if(queue[j].d<queue[pick].d)pick=j
        const state=queue[pick],last=queue.pop()
        if(pick<queue.length)queue[pick]=last
        const {leg,d}=state
        if(leg.to===waypoint){
          arrivals.push(state)
          continue
        }
        if(!waypoint&&!best.has(leg.to))best.set(leg.to,state)
        for(const {next,cost} of leg.choices)offer(next,d+cost,state)
      }
      if(!arrivals.length)break
    }
    return {origin,avoid,key:via.join('/'),best}
  }
  function path(origin,target,avoid=null,via=[]){
    if(!graph.has(origin)||!graph.has(target))return []
    if(!via.length&&origin===target)return [origin]
    if(via.some((id,i)=>!graph.has(id)||id===(i?via[i-1]:origin))||via.at(-1)===target)return []
    if(cache?.origin!==origin||cache.avoid!==avoid||cache.key!==via.join('/'))cache=solve(origin,avoid,via)
    const last=cache.best.get(target)
    if(!last)return []
    const result=[]
    for(let e=last;e;e=e.prev)result.push(e.leg.to)
    result.push(origin)
    return result.reverse()
  }
  // Match the timetable on both sides of a stop, so the high or low
  // section of each platform follows the local service on a mixed route.
  function patterns(ids){
    // A tram and a dual-voltage train may share the first few stops.
    // Prefer a line covering this entire trip before fitting mixed legs.
    const through=lines.find(line=>[line.stops,line.back].some(stops=>
      stops.some((id,i)=>id===ids[0]&&ids.every((stop,j)=>stops[i+j]===stop))))
    if(through)return ids.map(()=>through.id)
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
