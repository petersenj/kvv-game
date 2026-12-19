import { clamp } from '../../shared/math.js'
import { Track } from '../../track/track.js'
import {stopName} from '../../network/network.js'

// Match the driving geometry, including station throats and changes of cab.
// Retain only the downsampled alignment, never the metre grids for a whole
// network. The vertical origin is the first call of this trip, not sea level.
export function routeProfile(service,free=false){
  const stops=service.stops.slice(service.first),first=stops[0].pos
  const length=service.end-first,spacing=Math.max(4,Math.ceil(length/4800))
  const points=[],calls=[]
  let track=new Track(service)
  const base=track.height(first)
  let min=0,max=0
  function measure(pos,stop){
    const {x,z,y}=track.frame(pos),h=y-base
    min=Math.min(min,h);max=Math.max(max,h)
    // 20 m corresponds to the length of the shortest vehicle. Do not
    // extrapolate beyond a buffer or average grades across a reversal.
    const a=Math.max(pos-10,service.stops[track.low].pos,first)
    const b=Math.min(pos+10,service.stops[track.high].pos)
    const grade=1000*(track.height(b)-track.height(a))/Math.max(1,b-a)
    const p={s:pos-first,x,z,h,grade}
    if(stop&&(free||!stop.nonstop)){
      p.name=stopName(stop.id);p.id=stop.id
      calls.push(p)
    }
    points.push(p)
  }
  for(const stop of stops){
    if(stop.index===track.high&&stop.pos<service.end)track=new Track(service,null,undefined,stop.index)
    measure(stop.pos,stop)
    if(stop.pos===service.end)break
    const end=service.stops[stop.index+1].pos
    for(let s=stop.pos+spacing;s<end;s+=spacing)measure(s)
  }
  return {length,min,max,points,calls}
}

function preceding(list,s){
  let a=0,b=list.length-1
  while(b-a>1){
    const m=(a+b)>>1
    if(list[m].s<=s)a=m
    else b=m
  }
  return a
}
export function locationAt(profile,distance,snap=0){
  const {length,calls,points}=profile
  const s=clamp(distance,0,length),i=preceding(calls,s)
  const near=s-calls[i].s<calls[i+1].s-s?calls[i]:calls[i+1]
  if(Math.abs(s-near.s)<=snap)return near
  const j=preceding(points,s),a=points[j],b=points[j+1]
  const t=(s-a.s)/(b.s-a.s)
  const mix=k=>a[k]+(b[k]-a[k])*t
  return {s,x:mix('x'),z:mix('z'),grade:mix('grade'),h:mix('h'),next:calls[i+1]}
}
export function adjacentStop(profile,s,direction){
  const {calls,length}=profile
  if(s>=length)return calls.at(direction>0?-1:-2)
  const i=preceding(calls,s)
  return calls[direction>0?i+1:s===calls[i].s&&i?i-1:i]
}
