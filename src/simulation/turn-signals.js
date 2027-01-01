import { choices } from '../network/network.js'
import { approachOptions } from '../network/points.js'

// -1 is left, 1 is right and 0 is off, seen in the direction of travel.
// The hazard lights flash both sides together.
export const hazard=2
export const period=.72
export const flashing=(time,since)=>(Math.max(0,time-since)%period)<period*.56

// Facing points are the branches of the service. Points passed from behind
// are the branches the opposite direction would have at the same stop.
const merges=new WeakMap()
function mergeAt(service,i){
  if(!merges.has(service))merges.set(service,new Map())
  const known=merges.get(service)
  if(known.has(i))return known.get(i)
  const {ids,stops}=service,id=ids[i],from=ids[i-1],to=ids[i+1]
  let pos=null
  if(from&&to&&from!==to&&!service.rail&&![from,id,to].some(q=>q.startsWith('special:'))){
    const turns=choices(to,id).filter(o=>!o.id.startsWith('special:'))
    if(turns.length>1&&turns.some(o=>o.id===from)){
      const {options,point}=approachOptions(to,id,from,turns,service.key,ids[i+2])
      if(options.length>1)pos=stops[i].pos-point
    }
  }
  known.set(i,pos)
  return pos
}

const reach=95,step=4,least=.2
const heading=(track,s)=>track.frame(s).a
const between=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
// The strongest change of direction beside a set of points, or null if the
// train carries straight on. The distances mark where the bend begins and ends.
// With `from` beyond `to` the bend is seen by a train running the other way.
export function bendAt(track,from,to){
  const first=heading(track,from),turn=[],way=from>to?-step:step
  for(let s=from;(to-s)*way>=0;s+=way)turn.push(between(first,heading(track,s)))
  let peak=0
  for(let i=1;i<turn.length;i++)if(Math.abs(turn[i])>Math.abs(turn[peak]))peak=i
  const size=Math.abs(turn[peak]),side=Math.sign(turn[peak])
  if(size<least)return null
  const start=turn.findIndex(a=>a*side>size*.1),end=turn.findIndex(a=>a*side>size*.9)
  return {side,start:from+start*way,end:from+end*way,size}
}

const bends=new WeakMap()
function junctionBend(track,kind,pos,dir){
  if(!bends.has(track))bends.set(track,new Map())
  const known=bends.get(track),key=kind+dir+pos
  if(!known.has(key)){
    const [low,high]=kind==='facing'?[pos,pos+reach]:[pos-reach,pos]
    known.set(key,dir>0?bendAt(track,low,high):bendAt(track,high,low))
  }
  return known.get(key)
}

// `dir` is -1 for a train that runs against the direction of the track.
export function junctionTurns(track,s,ahead=200,dir=1){
  const service=track.route,turns=[]
  const add=(kind,pos)=>{
    const distance=(pos-s)*dir
    if(distance<-reach||distance>ahead+reach)return
    const bend=junctionBend(track,kind,pos,dir)
    if(bend)turns.push(bend)
  }
  for(const b of service.branches)add('facing',b.pos)
  const leg=track.leg(s)
  for(let i=Math.max(1,leg-1);i<=Math.min(service.stops.length-2,leg+2);i++){
    const pos=mergeAt(service,i)
    if(pos!=null)add('trailing',pos)
  }
  return turns.sort((a,b)=>(a.start-b.start)*dir)
}

// Drivers indicate about four seconds before the bend and cancel once the
// front of the train has come round.
export function turnAhead(track,s,v,dir=1){
  const lead=Math.max(35,v*4)
  return junctionTurns(track,s,lead,dir).find(t=>(t.start-s)*dir<=lead&&(t.end-s)*dir>-12)
}

export function autopilotSignal(sim){
  if(sim.doorMode==='open'||sim.doorMode==='opening')return 0
  // Call at the platform first when the bend lies beyond it.
  const stop=sim.next&&!sim.missed?sim.s+sim.remaining:-Infinity
  const turn=turnAhead(sim.track,sim.s,sim.v)
  return !turn||stop>sim.s+.8&&stop<=turn.start?0:turn.side
}
