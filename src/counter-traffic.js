import { counterServices,lines } from './network.js'
import { counterFits,vehicleLength } from './vehicle-layout.js'

export const counterSpeed=10.4,counterPeriod=1040,counterRange=212
export const counterOffset=sim=>355-((sim.travel+sim.time*counterSpeed)%counterPeriod)
// Before a train comes into view, reserve enough road clearance for the
// longest possible service, independently of the player's vehicle.
export const maxCounterLength=Math.max(...lines.map(line=>vehicleLength({id:line.id.split(' ')[0]})))

const rare=new Set(['E','17','18','1E','4E'])
const weight=q=>rare.has(q.id)?.12:1
const matches=(list,service)=>list.some(q=>q.id===service.id&&q.destination===service.destination)

function pick(services,previous,random){
  // Avoid repeating a regular service when alternatives exist, without
  // forcing a depot run every other time on a line with only one regular.
  const alternatives=services.filter(q=>q.id!==previous?.id)
  const pool=alternatives.some(q=>!rare.has(q.id))?alternatives:services
  let ticket=random()*pool.reduce((n,q)=>n+weight(q),0)
  return pool.find(q=>(ticket-=weight(q))<0)??pool.at(-1)
}

// One identity per pass. A new section can end a run but must never
// repaint a visible train or replace it with a different-length consist.
export function createCounterTraffic(random=Math.random){
  let track,night,cycle,choice,previous
  return sim=>{
    const distance=counterOffset(sim),front=sim.s+distance
    const pass=Math.floor((sim.travel+sim.time*counterSpeed)/counterPeriod)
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
      const options=services.filter(q=>/^NL/.test(q.id)===!!night&&counterFits(track,front,vehicleLength(q)))
      if(!options.length)return null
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
