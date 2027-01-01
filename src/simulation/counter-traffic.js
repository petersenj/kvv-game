import { counterServices,lines } from '../network/network.js'
import { flashing,period,turnAhead } from './turn-signals.js'
import { counterFits,vehicleLength } from '../vehicles/vehicle-layout.js'
import { scheduledTraffic } from './scheduled-traffic.js'

export const counterSpeed=10.4,counterPeriod=1040,counterRange=212
export const counterOffset=(sim,next=false)=>sim.counterOffsets?.scheduled?sim.counterDistance:425-((sim.travel+sim.time*counterSpeed)%counterPeriod)+
  (next?counterPeriod+(sim.counterOffsets?.next??0):(sim.counterOffsets?.current??0))
// Before a train comes into view, reserve enough road clearance for the
// longest possible service, independently of the player's vehicle.
export const maxCounterLength=Math.max(...lines.map(line=>vehicleLength({id:line.id.split(' ')[0],vehicle:line.vehicle})))

const rare=new Set(['8','17','18','E','1E','4E','S12'])
const weight=q=>q.weight??(rare.has(q.id)?.12:1)
const matches=(list,service)=>list.some(q=>q.id===service.id&&q.destination===service.destination)
const allowed=(service,night)=>night?/^(NL|S)/.test(service.id):!/^NL/.test(service.id)
const lineCount=services=>new Set(services.map(q=>q.id)).size
const due=(cycle,count)=>{
  const value=Math.sin(cycle*12.9898+78.233)*43758.5453
  return value-Math.floor(value)<Math.min(1,count/4)
}

function pick(services,previous,random){
  // Avoid repeating a regular service when alternatives exist, without
  // forcing a depot run every other time on a line with only one regular.
  const alternatives=services.filter(q=>q.id!==previous?.id)
  const pool=alternatives.some(q=>!rare.has(q.id))?alternatives:services
  let ticket=random()*pool.reduce((n,q)=>n+weight(q),0)
  return pool.find(q=>(ticket-=weight(q))<0)??pool.at(-1)
}

// Drivers greet each other with two to four flashes on the side facing the other cab.
// The first comes just before the cabs meet. The others are seen on the side
// indicators while the trains pass. Whether a driver greets and how often
// they flash is decided once per pass.
const greetingLead=1.1,greetingChance=.8
export function createGreeting(random=Math.random){
  let track,cycle,since=null,side=0,flashes=0
  return sim=>{
    const pass=sim.counterOffsets?.cycle,distance=sim.counterDistance
    if(track!==sim.track||cycle!==pass){track=sim.track;cycle=pass;since=null}
    if(since===null){
      const closing=(sim.counterVelocity??counterSpeed)+(sim.v||0)
      if(!(distance>0&&distance<closing*greetingLead))return 0
      const s=sim.s+distance,f=sim.track.frame(s)
      const [x,,z]=(sim.counterPath||sim.track.opposite).at(s),[u,,w]=sim.track.at(s)
      // Trains that pass on our left also have us on their left.
      side=(x-u)*f.c+(z-w)*f.b>0?1:-1
      since=random()<greetingChance?sim.time:-Infinity
      flashes=2+Math.floor(random()*3)
    }
    const t=sim.time-since
    return t<flashes*period&&flashing(sim.time,since)?side:0
  }
}

// The oncoming train runs along our track in reverse. It indicates only turns
// its own line takes, and a turn always takes precedence over a greeting.
function counterTurn(sim,service){
  const {track}=sim,turn=turnAhead(track,sim.s+sim.counterDistance,sim.counterVelocity??counterSpeed,-1)
  if(!turn)return 0
  const options=counterServices(track.route,turn.end).services
  const takesTurn=sim.counterOffsets?.scheduled?options.some(q=>q.id===service.id):matches(options,service)
  return takesTurn?turn.side:0
}
export function createCounterSignal(greet=createGreeting()){
  let side=0,since=0
  return (sim,service)=>{
    const greeting=greet(sim),turn=service?counterTurn(sim,service):0
    if(turn!==side){side=turn;since=sim.time}
    // Stay dark between the flashes of a turn instead of showing the greeting.
    return side?(flashing(sim.time,since)?side:0):greeting
  }
}

// One identity per pass. A new section can end a run but must never
// repaint a visible train or replace it with a different-length consist.
export function createCounterTraffic(random=Math.random,timingRandom=Math.random){
  let track,night,cycle,choice,previous,schedule
  return sim=>{
    if(Number.isFinite(sim.timetableTime))return scheduledTraffic(sim,counterRange)
    const pass=Math.floor((sim.travel+sim.time*counterSpeed)/counterPeriod)
    if(schedule?.cycle!==pass){
      const {services}=counterServices(sim.track.route,sim.s)
      const count=lineCount(services.filter(q=>allowed(q,sim.night)))
      const offset=()=>count>1?(timingRandom()*2-1)*208:0
      const current=schedule?.cycle===pass-1?schedule.next:offset()
      schedule={cycle:pass,current,next:offset()}
    }
    sim.counterOffsets=schedule
    const distance=counterOffset(sim),front=sim.s+distance
    if(track!==sim.track||night!==sim.night||cycle!==pass){
      track=sim.track
      night=sim.night
      cycle=pass
      choice=undefined
    }
    sim.counterDistance=Infinity
    sim.counterLength=0
    if(!sim.next||Math.abs(distance)>=counterRange||choice===null)return null
    const {services}=counterServices(track.route,front)
    if(!choice){
      const eligible=services.filter(q=>allowed(q,night))
      const options=eligible.filter(q=>counterFits(track,front,vehicleLength(q)))
      if(!options.length)return null
      const frequencyBoost=track.route.key==='S2 Hauptbahnhof - Messe'?2:1
      if(!due(pass,lineCount(eligible)*frequencyBoost)){
        choice=null
        return null
      }
      // Prefer a line that also reaches the player across a junction.
      const here=counterServices(track.route,sim.s).services
      const through=options.filter(q=>matches(here,q))
      choice=pick(through.length?through:options,previous,random)
      previous=choice
    }else if(!matches(services,choice)||!counterFits(track,front,vehicleLength(choice))){
      choice=null
      return null
    }
    sim.counterLength=vehicleLength(choice)
    sim.counterDistance=distance
    return choice
  }
}
