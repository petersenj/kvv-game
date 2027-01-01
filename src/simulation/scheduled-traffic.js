import {counterServices} from '../network/network.js'
import {closest,normalizeRef,stationTracks} from '../network/berths.js'
import {inflateBytes} from '../shared/packed-data.js'
import {measure,sample} from '../track/alignment.js'
import {stationProfiles} from '../stations/tram/station-profile.js'
import {regionalVehicle,vehicleLength,vehicleMaxSpeed} from '../vehicles/vehicle-layout.js'
import {scheduledDepartures,counterDwell as dwell,platformMatch} from './timetable.js'
import rails from '../data/counter-rails.json' with {type:'json'}

// Departure times and headsigns come from the same visits as the platform
// boards. Arrival times, dwell and motion between them are estimates.
const byTrack=new WeakMap()
function berth(id,point){
  const refs=new Set()
  for(const {ref,forward} of stationTracks(id)){
    if(ref&&closest(forward,point).d<.1)refs.add(normalizeRef(id,ref))
  }
  if(refs.size===1)return [...refs][0]
}

// Keep static yard stock off both the arrival and the departing track.
export function counterTracksAt(track,stop){
  const refs=new Set()
  if(track?.route.stops[stop?.index]?.id!==stop?.id||!stop)return refs
  for(const ref of [segment(track,stop.index-1)?.fromRef,segment(track,stop.index)?.toRef]){
    if(ref)refs.add(ref)
  }
  return refs
}

function segment(track,i){
  if(i<track.low||i>=track.high||track.route.rail)return
  if(!byTrack.has(track))byTrack.set(track,[])
  const cache=byTrack.get(track)
  if(cache[i]!==undefined)return cache[i]
  const {stops}=track.route,a=stops[i],b=stops[i+1]
  const {services}=counterServices(track.route,a.pos)
  const packed=rails[b.id+'/'+a.id]
  if((!services.length&&!packed)||a.loop||b.loop||a.bay||b.bay)return cache[i]=null
  const length=b.pos-a.pos,mid=a.pos+length/2
  let path=track.opposite,shared=false,fromRef,toRef
  if(packed){
    // Regional lines use individually surveyed running rails. Their zero
    // tram spacing does not tell us whether the railway is single track.
    const delta=JSON.parse(new TextDecoder().decode(inflateBytes(packed)))
    const points=[]
    for(let n=0,x=0,z=0;n<delta.length;n+=2){
      x+=delta[n];z+=delta[n+1]
      points.push([x/100,z/100])
    }
    const rail=measure(points)
    fromRef=berth(b.id,points[0])
    toRef=berth(a.id,points.at(-1))
    path={at(s){
      // The rear is still on the preceding segment after the nose leaves
      // a platform. Follow the connected rail through that switch.
      if(s>b.pos){
        const previous=segment(track,i+1)
        if(previous?.regional){
          const [x,,z]=previous.path.at(b.pos)
          if(Math.hypot(x-points[0][0],z-points[0][1])<.25)return previous.path.at(s)
        }
      }
      const [x,z]=sample(rail,(b.pos-s)*rail.metres/length)
      return [x,track.height(s),z]
    }}
    shared=[.25,.5,.75].filter(t=>clearance(track,path,a.pos+t*length)<1).length>=2
  }else if(!a.single&&!b.single&&!track.oneWayAt(mid)&&!track.soloAt(mid)){
    shared=track.singleAt(mid)&&!track.singleAt(a.pos)&&!track.singleAt(b.pos)
  }
  return cache[i]={a,b,services,path,shared,fromRef,toRef,regional:!!packed}
}

// Project a point on the *opposing* rail back onto the player's rail.
// Platform noses can be staggered by tens of metres along the line.
function clearance(track,path,s,standingAt=Infinity){
  const [x,,z]=path.at(s)
  let p=s
  // Staggered platforms on curves (Gochsheim) need extra corrections.
  // Keep the conservative fallback for projections that never settle.
  for(let n=0;n<8;n++){
    const f=track.frame(p)
    const along=(x-f.x)*f.b-(z-f.z)*f.c
    if(Math.abs(along)<.1)return p>standingAt+6?Infinity:Math.hypot(x-f.x,z-f.z)
    p+=along
  }
  return 0
}

function runs(section,time){
  // At most one five-minute window per visited leg, independent of FPS.
  const window=Math.floor(time/300)*300
  if(section.window===window)return section.runs
  section.window=window
  const {a,b,services}=section
  const rows=scheduledDepartures(b.id,{next:a.id,time:window-1800,horizon:section.shared?90:36,limit:Infinity,legs:true})
  const result=[]
  for(const row of rows){
    if(row.end<=row.start+dwell||row.end+(row.dwell??dwell)<window)continue
    const service=row.regional?
      section.regional&&!section.shared&&{id:row.line,vehicle:'DBRegio',regional:true}:
      services.find(q=>q.id===row.line)
    if(!service)continue
    // The mainline supplement contains arrival times. KVV stores only
    // departures, so allow a dwell before those instead.
    const arrival=row.regional?row.end:row.end-dwell
    // A real train can use a different loop track from the modelled rail.
    // It still occupies the block but must not be drawn at the wrong sign.
    const matches=(code,rail)=>!code||!rail||platformMatch(rail,code)
    const visible=matches(row.ref,section.fromRef)&&matches(row.nextRef,section.toRef)
    result.push({...row,arrival,visible,service:{...service,destination:row.target}})
  }
  return section.runs=result
}

// Follow each opposing trip back to the last passing place. Waiting at
// an intermediate single-platform stop still occupies the same block.
function blockOccupancy(track,first,time){
  const window=Math.floor(time/300)
  if(first.blockWindow===window)return first.occupancy
  const intervals=runs(first,time).map(run=>({run:run.run,start:run.start,until:run.arrival+3}))
  let section=first
  while(intervals.length&&clearance(track,section.path,section.b.pos)<3){
    section=segment(track,section.b.index)
    if(!section?.shared||clearance(track,section.path,section.a.pos)>=3)break
    const approaching=runs(section,time)
    for(const interval of intervals){
      const previous=approaching.find(row=>row.run===interval.run&&row.end===interval.start)
      if(previous)interval.start=previous.start
    }
  }
  first.blockWindow=window
  return first.occupancy=intervals
}

// A train already on the single line has priority. Grant the block only
// at a stop with a separate passing track, never brake a train in the block.
export function singleTrackWait(sim){
  if(sim.free||sim.boardingLoop||sim.legTime||sim.v||!sim.next)return 0
  const section=segment(sim.track,sim.current)
  if(!section?.shared)return 0
  section.passing??=clearance(sim.track,section.path,section.a.pos)>=3
  if(!section.passing)return 0
  const time=sim.timetableTime
  for(const {start,until} of blockOccupancy(sim.track,section,time)){
    if(start<=time&&time<until)return Math.ceil(until-time)
  }
  return 0
}

// Integrate two linear speed ramps and a constant-speed middle section.
// Position and velocity are continuous at the beginning and end of dwell.
function progress(elapsed,duration,ramp){
  if(elapsed<=0)return 0
  if(elapsed>=duration)return 1
  const remaining=duration-elapsed
  if(remaining<ramp)return 1-remaining**2/(2*ramp*(duration-ramp))
  return (elapsed<ramp?elapsed**2/(2*ramp):elapsed-ramp/2)/(duration-ramp)
}

function nose(track,stop,service,regional){
  if(regional)return stop.pos
  const {left}=stationProfiles(track,stop,regionalVehicle(service))
  return left?stop.pos-(left.maxZ+left.minZ+vehicleLength(service))/2:stop.pos
}

function safe(sim,section,front,length){
  const {track}=sim
  const waiting=section.shared&&sim.current===section.a.index&&!sim.v&&!sim.legTime&&!sim.free
  if(!section.regional){
    if(front<track.route.stops[track.low].pos||front+length>track.route.stops[track.high].pos)return false
  }
  for(let d=0;d<length+4;d+=4){
    const s=front+Math.min(length,d)
    if(section.regional){
      if(clearance(track,section.path,s,waiting?sim.s:Infinity)<2.9)return false
    }else if(!(waiting&&s>sim.s+6)&&track.singleAt(s))return false
  }
  return true
}

export function scheduledTraffic(sim,range){
  const {track,s,timetableTime:time}=sim
  const last=sim.counterOffsets?.cycle
  sim.counterLength=0
  sim.counterDistance=Infinity
  sim.counterPath=null
  sim.counterVelocity=0
  sim.counterOffsets={scheduled:true}
  if(!sim.next||track.route.rail)return null
  let best
  // Both adjacent legs matter near a platform, even before the player
  // has opened the doors. Allow room for staggered stopping positions.
  const index=track.leg(s)
  for(let i=Math.max(track.low,index-1);i<=Math.min(track.high-1,index+1);i++){
    const {stops}=track.route
    if(stops[i].pos>s+range+120||stops[i+1].pos<s-range-120)continue
    const section=segment(track,i)
    if(!section)continue
    for(const run of runs(section,time)){
      if(!run.visible||time<run.start-(run.through?0:dwell)||time>=run.arrival+(run.dwell??dwell))continue
      const {service}=run
      run.from??=nose(track,section.b,service,section.regional)
      run.to??=nose(track,section.a,service,section.regional)
      const duration=run.arrival-run.start,elapsed=time-run.start
      const length=run.from-run.to
      run.ramp??=Math.min(duration*.35,18,duration-length*3.6/(run.regional?160:vehicleMaxSpeed(service)))
      if(run.ramp<3||length<=0)continue
      const t=progress(elapsed,duration,run.ramp)
      const front=run.from+(run.to-run.from)*t
      const distance=front-s,consist=vehicleLength(service)
      if(Math.abs(distance)>=range||!safe(sim,section,front,consist))continue
      const priority=(run.run===last?0:range)+Math.abs(distance)
      // S31 and S32 can have identical times over their shared trunk.
      if(!best||priority<best.priority||priority===best.priority&&service.id===track.route.id){
        const velocity=length*(progress(elapsed+.05,duration,run.ramp)-t)/.05
        best={priority,run,section,distance,length:consist,velocity}
      }
    }
  }
  if(!best)return null
  sim.counterDistance=best.distance
  sim.counterLength=best.length
  sim.counterPath=best.section.path
  sim.counterVelocity=best.velocity
  sim.counterOffsets.cycle=best.run.run
  return best.run.service
}
