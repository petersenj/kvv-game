import { lines,stations } from '../network/network.js'
import { parent,scheduledDepartures } from '../simulation/timetable.js'

// Enamel plates name the regular lines only. An id with a suffix, such as
// "1 Oberirdisch", is a special working of its line. E, 1E and 4E are extras.
const extra=id=>/^\d*E$/.test(id)
const mainLines=lines.filter(line=>!line.id.includes(' ')&&!extra(line.id))
const order=new Map(mainLines.map((line,i)=>[line.id,i]))
// Some regular branches exist only as a variant in the network data, such
// as line 4 via Kriegsstraße. They run all day, special workings do not.
const regularRuns=10
const wholeDay={time:-(8*60+12)*60,horizon:1439,limit:Infinity}
const cache=new Map()

function cached(key,build){
  if(!cache.has(key))cache.set(key,build())
  return cache.get(key)
}

// First regular stop after position i that belongs to another station.
function following(path,i){
  for(let j=i+1;j<path.length;j++)
    if(!stations[path[j]].technical&&parent(path[j])!==parent(path[i]))return path[j]
}

// Every departure of a main line's normal route from this stop.
function mainCalls(id){
  return cached('calls/'+id,()=>{
    const calls=[]
    for(const line of mainLines)for(const [d,path] of [line.stops,line.back].entries())
      for(let i=0;i<path.length-1;i++){
        const next=path[i]===id&&following(path,i)
        if(next)calls.push({line:line.id,target:line.ends[d],next:parent(next),
          prev:path[i-1],first:!i})
      }
    return calls
  })
}

function regular(departures){
  const runs=new Map()
  for(const {line,target:announced} of departures){
    // Diverted trips carry a notice in place of or after the destination.
    if(!order.has(line)||announced.startsWith('Fahrt endet'))continue
    const target=announced.replace(/\s*\(Umleit[^)]*\)/,'')
    if(!runs.has(line))runs.set(line,{count:0,targets:new Map()})
    const entry=runs.get(line)
    entry.count++
    entry.targets.set(target,(entry.targets.get(target)||0)+1)
  }
  return [...runs].filter(([,entry])=>entry.count>=regularRuns)
    .map(([line,{targets}])=>({line,target:[...targets].sort((a,b)=>b[1]-a[1])[0][0]}))
}

// The normal route provides the printed destination, where there is one.
function plate(calls,departures){
  const rows=new Map()
  for(const {line,target} of [...calls,...regular(departures)])
    if(!rows.has(line))rows.set(line,target)
  return [...rows].sort((a,b)=>order.get(a[0])-order.get(b[0]))
}

// Lines at one numbered platform. The timetable assigns them to platforms.
export function platformLines(id,ref){
  return cached('platform/'+id+'/'+ref,()=>{
    const here=scheduledDepartures(id,{...wholeDay,ref})
    if(!here.length)return []
    const all=scheduledDepartures(id,wholeDay)
    const suburban=line=>line.startsWith('S')
    const calls=mainCalls(id).filter(({line,next})=>{
      const same=q=>q.line===line&&q.next===next
      if(all.some(same))return here.some(same)
      // A line without a run on this day uses the platform of its own kind
      // of service towards the same stop, if there is one.
      const kind=q=>q.next===next&&!extra(q.line)
      const alike=q=>kind(q)&&suburban(q.line)===suburban(line)
      return here.some(all.some(alike)?alike:kind)
    })
    return plate(calls,here)
  })
}

// Lines towards the neighbouring stop, independent of the player's service.
export function directionLines(route,other,stop){
  const path=(route.stops||[]).map(s=>s.id)
  if(path[stop.index]!==stop.id)return []
  if(other)path.reverse()
  const i=other?path.length-1-stop.index:stop.index
  const next=following(path,i),prev=path[i-1]
  return cached(['direction',stop.id,next,prev].join('/'),()=>{
    const calls=mainCalls(stop.id)
    const rows=next?plate(calls.filter(q=>q.next===parent(next)),
      scheduledDepartures(stop.id,{...wholeDay,next})):[]
    if(rows.length)return rows
    // The player turns off the main route or ends here. List the lines that
    // arrive from the same side, or at a terminus those that start here.
    const onward=calls.filter(q=>prev&&parent(q.prev)===parent(prev)&&q.next!==parent(prev))
    return plate(onward.length||next?onward:calls.filter(q=>q.first),[])
  })
}
