const rare=new Set(['E','17','18','1E','4E'])
const nightOnly=q=>/^NL/.test(q.id)
const nightService=q=>nightOnly(q)||/^S/.test(q.id)

// Night lines (NL1, NL2) run only at night. S-Bahn lines run day and night.
// All other services run only by day.
export const counterOptions=(services,night)=>
  services.filter(night?nightService:q=>!nightOnly(q))

// Depot and special workings are rare compared with regular services.
export const counterWeight=q=>rare.has(q.id)?.12:1

// One counter train is due per cycle. It runs in full only if enough lines
// share the segment: each distinct line code adds a quarter of the cycles.
// Service variants of one code do not count twice.
export const counterLines=options=>new Set(options.map(q=>q.id)).size
export const counterChance=lines=>Math.min(1,lines/4)

// Stable per-cycle value in [0,1), so a train does not flicker in and out.
export function cycleRoll(cycle){
  const x=Math.sin(cycle*12.9898+78.233)*43758.5453
  return x-Math.floor(x)
}
export const counterDue=(cycle,lines)=>cycleRoll(cycle)<counterChance(lines)

// Choose once per cycle so the train keeps moving smoothly through segments.
export function counterTiming(cycle,lines,previous,random=Math.random){
  if(previous?.cycle===cycle)return previous
  return {cycle,offset:lines>1?(random()*2-1)*208:0}
}

// Both ends of the cycle stay outside the 212 m rendering radius.
export const counterDistance=(phase,timing)=>425-phase%1040+timing.offset

// Prefer a different service than the current one so the traffic varies.
export function pickCounter(options,current,random=Math.random){
  const alternatives=options.filter(q=>q.id!==current?.id||q.destination!==current?.destination)
  const pool=alternatives.length?alternatives:options
  let pick=random()*pool.reduce((n,q)=>n+counterWeight(q),0)
  return pool.find(q=>(pick-=counterWeight(q))<0)||pool.at(-1)
}
