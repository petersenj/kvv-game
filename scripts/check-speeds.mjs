// Sample the same metre grid as the cab. The denominator counts service
// visits, including shared corridors on different lines and variants.
import assert from 'node:assert/strict'
import {lines,route,Track} from '../src/simulation/simulation.js'

let runs=0,samples=0,mapped=0
const legs=new Map()
for(const [i] of lines.entries())for(const reverse of [false,true]){
  const service=route(i,reverse)
  let track=new Track(service)
  for(let s=5;s<service.end;s+=10){
    if(s>service.stops[track.high].pos)track=new Track(service,null,undefined,track.high)
    const r=track.speeds.at(s)
    assert.ok(r.start<=s&&s<r.end&&Number.isInteger(r.limit)&&r.limit>0&&r.limit<=350)
    const leg=track.leg(s),key=service.ids[leg]+'/'+service.ids[leg+1]
    if(!legs.has(key))legs.set(key,{mapped:0,total:0})
    const entry=legs.get(key)
    entry.total++
    samples++
    if(!r.estimated){mapped++;entry.mapped++}
  }
  runs++
}
const percent=(100*mapped/samples).toFixed(2)
console.log({runs,samples,mapped,estimated:samples-mapped,percent,legs:legs.size,
  legsWithoutTags:[...legs.values()].filter(r=>r.mapped===0).length})
