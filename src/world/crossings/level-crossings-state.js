import data from '../../data/level-crossings.json' with {type:'json'}
import { clamp } from '../../shared/math.js'
import { vehicleLength } from '../../vehicles/vehicle-layout.js'
import { counterSpeed } from '../../simulation/counter-traffic.js'

// Timing of a crossing in simulated seconds. The lights come on first, then
// the arms go down. Both together, plus a margin, make up the lead time.
// The real values of these crossings are not known. These are estimates.
export const amber=3,warning=5,lowering=6,lead=20
export const crossings=data.sites.map((site,index)=>{
  const xs=site.nodes.map(p=>p[0]),zs=site.nodes.map(p=>p[1])
  return {...site,index,x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2}
})
// The arms on the roads, with the direction of the drivers they face.
export const roadArms=crossings.flatMap(({arms,index})=>arms.filter(a=>a.road).map(({at:[x,z],angle,length})=>
  ({x,z,dx:Math.sin(angle),dz:-Math.cos(angle),length,site:index})))
export const armDrop=t=>clamp((t-warning)/lowering,0,1)

// Where the route runs across each crossing. Steps along the track grow with
// the distance to the nearest crossing, so long lines take few samples.
const spans=new WeakMap()
export function crossingSpans(track){
  if(spans.has(track))return spans.get(track)
  const found=[]
  for(let s=track.begin;s<=track.finish;){
    const f=track.frame(s)
    let gap=Infinity
    for(const c of crossings){
      const d=Math.hypot(c.x-f.x,c.z-f.z)
      gap=Math.min(gap,d)
      if(d>60||found.some(q=>q.site===c.index&&s-q.to<400))continue
      const hits=[]
      for(const [x,z] of c.nodes){
        let best=Infinity,at=0
        for(let u=s-20;u<s+110;u+=2){
          const p=track.frame(clamp(u,track.begin,track.finish)),e=Math.hypot(p.x-x,p.z-z)
          if(e<best){best=e;at=u}
        }
        // Up to the second track beside the own one, not a parallel branch.
        if(best<6.5)hits.push(at)
      }
      if(hits.length)found.push({site:c.index,from:Math.min(...hits)-3,to:Math.max(...hits)+3})
    }
    s+=Math.max(8,(gap-70)*.9)
  }
  spans.set(track,found)
  return found
}

function travelTime(d,v,top){
  if(d<=0)return 0
  const ramp=Math.max(0,(top*top-v*v)/2)
  return d<ramp?Math.sqrt(v*v+2*d)-v:Math.max(0,top-v)+(d-ramp)/top
}

// A stop right before the crossing keeps it open for the road until the train
// is about to leave, unless the train is too fast to stop there.
export function trainNeeds(sim,{from,to}){
  const front=sim.s,tail=front-vehicleLength(sim.track.route)
  if(tail>to)return false
  if(front>from)return true
  if(!sim.next||sim.finished)return false
  const target=sim.stopTarget(sim.next)
  if(!sim.free&&target<from&&target>front-2&&!sim.inZone&&sim.v*sim.v/2.2<target-front+5)return false
  let wait=0
  if(sim.v<.1){
    if(!sim.free&&sim.inZone)return false
    if(sim.doorMode==='open'||sim.doorMode==='opening'){
      const departure=sim.schedule?.[sim.current]?.departure
      wait=1.2+Math.max(sim.dwell,departure==null?0:departure-sim.time)
    }
  }
  const top=Math.max(sim.v,Math.min(sim.limit,sim.maxSpeed)/3.6,5)
  return wait+travelTime(from-front,sim.v,top)<lead
}

function counterNeeds(sim,{from,to}){
  const distance=sim.counterDistance
  if(!sim.counterLength||!Number.isFinite(distance))return false
  const front=sim.s+distance,tail=front+sim.counterLength
  return tail>from&&front-to<Math.max(counterSpeed,sim.counterVelocity||0)*lead
}

// One clock per crossing: 0 is open, warning+lowering is closed.
export function createCrossingControl(){
  const clocks=new Float64Array(crossings.length)
  let owner,time
  const closing=new Set()
  function update(sim){
    closing.clear()
    const dt=owner===sim?sim.time-time:-1,jump=dt<0||dt>3
    owner=sim;time=sim.time
    const needed=new Map()
    for(const span of crossingSpans(sim.track)){
      if(Math.abs(span.from-sim.s)>1200)continue
      const counter=counterNeeds(sim,span)
      if(!counter&&!trainNeeds(sim,span))continue
      // The other train comes into view at 212 m, too late for a far crossing.
      const closed=warning+lowering
      const counterTime=counter?(sim.s+sim.counterDistance-span.to)/Math.max(counterSpeed,sim.counterVelocity||0):Infinity
      const ownTime=sim.s<=span.to&&sim.v>0?(span.from-sim.s)/sim.v:Infinity
      // Catch up only by the missing warning time if a train appears late.
      const minimum=clamp(closed-Math.min(counterTime,ownTime),0,closed)
      needed.set(span.site,Math.max(needed.get(span.site)||0,minimum))
    }
    for(let i=0;i<clocks.length;i++){
      const closed=warning+lowering
      if(needed.has(i)){
        clocks[i]=jump?closed:Math.min(closed,Math.max(needed.get(i),clocks[i]+dt))
        if(clocks[i]>0&&clocks[i]<closed)closing.add(i)
      }
      else{
        clocks[i]=jump?0:clocks[i]-dt
        if(clocks[i]<=warning)clocks[i]=0
      }
    }
    sim.levelCrossings=clocks
    return clocks
  }
  update.closing=closing
  return update
}
