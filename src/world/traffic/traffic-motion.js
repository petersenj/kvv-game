import { clampToStart as clamp,smooth } from '../../shared/math.js'
import { railInRoad,railRoadArea } from '../../network/street-rails.js'
import { inflateBytes } from '../../shared/packed-data.js'
import packed from '../../data/traffic-data.json' with {type:'json'}
import { random } from '../../rendering/geometry.js'
import { vehicles } from './traffic-vehicles.js'
import { waldstadtBus } from './street-tracks.js'
import { roadPoint } from './traffic-roads.js'
import { counterFits,vehicleLength } from '../../vehicles/vehicle-layout.js'
import { counterOffset,counterRange,counterSpeed,maxCounterLength } from '../../simulation/counter-traffic.js'
import { terminalAt } from '../../network/terminal-rails.js'
import { projectLane,sharedLanes,waitingBuses,tramBlocksEntry,tramOnLane,tramOverlaps,tramPace,tramRoom } from './street-tracks.js'

import { amber,roadArms } from '../crossings/level-crossings-state.js'

// This file has no renderer state. Distances are in metres, time in simulated
// seconds. Reversing the tram does not reverse or reset the road vehicles.
const cellSize=256
const cell=x=>Math.floor(x/cellSize)
const key=(x,z)=>x*65536+z
const sq=x=>x*x
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const carColors=[0xf1f1ec,0x29323d,0xc3c6c6,0xf6f5ee,0x252b31,0xb6bbb9,0x787e85,0xf2f1e8,
  0x526072,0x45596b,0x3e454d,0xaf1e2b,0xc43e32,0x225788,0x253658,0x22666c,0x82948b,
  0xcdc6ba,0x90999c,0x44484c,0x1d2932,0xe29d44,0x598ab4,0x2d4d40,0x712c39,0xc65d29]
const vans=[0xf8f8f2,0xeeeede,0xe2e5e3,0xe4e9e9,0x315275,0x9ca7a9,0xf4bf25,0xbb382e]
const pick=(r,items)=>items[Math.floor(r()*items.length)]

// Traffic was surveyed before the Bad Herrenalb loop was added. Derive its
// missing reservations from the same rail geometry used by S1 arrivals.
const loop=terminalAt(['08235:9711','08235:9558'],1,'S1').arrive
const loopRadius=4.5
const loopBounds={
  minX:Math.min(...loop.map(p=>p[0]))-loopRadius,maxX:Math.max(...loop.map(p=>p[0]))+loopRadius,
  minZ:Math.min(...loop.map(p=>p[1]))-loopRadius,maxZ:Math.max(...loop.map(p=>p[1]))+loopRadius
}
function loopCrossings(lane,bounds){
  if(bounds.maxX<loopBounds.minX||bounds.minX>loopBounds.maxX||
      bounds.maxZ<loopBounds.minZ||bounds.minZ>loopBounds.maxZ)return []
  function nearLoop({x,z}){
    if(x<loopBounds.minX||x>loopBounds.maxX||z<loopBounds.minZ||z>loopBounds.maxZ)return false
    for(let i=1;i<loop.length;i++){
      const [a,b]=loop[i-1],[u,v]=loop[i],dx=u-a,dz=v-b
      const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1)
      if(sq(x-a-t*dx)+sq(z-b-t*dz)<=sq(loopRadius))return true
    }
    return false
  }
  const gates=[]
  function add(from,to){
    const end=Math.min(lane.length,to+1)
    // Keep train checks close together along roads that run beside the track.
    for(let lo=Math.max(0,from-1);lo<end;lo+=12){
      const hi=Math.min(lo+12,end)
      gates.push({lo,hi,id:0,...crossingPoint(lane,(lo+hi)*.5)})
    }
  }
  let start
  for(let s=0;s<lane.length+1;s++){
    const at=Math.min(s,lane.length)
    if(nearLoop(pointAt(lane,at))){
      if(start===undefined)start=at
    }else if(start!==undefined){add(start,at);start=undefined}
  }
  if(start!==undefined)add(start,lane.length)
  return gates
}

// The compressed block is decoded once, on the first above-ground trip.
// Only lane sections in nearby cells ever get a simulation or a vehicle.
let network
function roadNetwork(){
  if(network)return network
  const bytes=inflateBytes(packed)
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  let pos=0
  const byte=()=>bytes[pos++]
  const short=()=>data.getInt16((pos+=2)-2,true)
  const uint=()=>data.getUint16((pos+=2)-2,true)
  const int=()=>data.getInt32((pos+=4)-4,true)
  const cells=new Map(),posts=[],roads=[]
  function register(lane,x,z,a,b,start,end){
    for(let u=cell(Math.min(x,a));u<=cell(Math.max(x,a));u++){
      for(let v=cell(Math.min(z,b));v<=cell(Math.max(z,b));v++){
        const k=key(u,v)
        if(!cells.has(k))cells.set(k,[])
        const group=cells.get(k),prev=group.at(-1)
        if(prev?.lane===lane)prev.end=end
        else group.push({lane,start,end})
      }
    }
  }
  const n=uint(),lights=uint()
  for(let id=1;id<=n;id++){
    const count=uint(),group=byte(),width=byte()/50,nSpeed=uint(),nZones=uint()
    const points=new Float64Array(count*3),limits=[],zones=[],gates=[]
    const lane={id,rank:group&7,passing:group>=8,width,points,limits,zones,length:0}
    let x=int()/16,z=int()/16,s=0
    const bounds={minX:x,maxX:x,minZ:z,maxZ:z}
    points[0]=x;points[1]=z
    for(let i=3;i<points.length;i+=3){
      const dx=short()/16,dz=short()/16,a=x+dx,b=z+dz
      const end=s+Math.hypot(dx,dz)
      register(lane,x,z,a,b,s,end)
      points[i]=x=a;points[i+1]=z=b;points[i+2]=s=end
      bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x)
      bounds.minZ=Math.min(bounds.minZ,z);bounds.maxZ=Math.max(bounds.maxZ,z)
    }
    lane.length=s
    for(let i=0;i<nSpeed;i++)limits.push({s:uint()*.25,v:byte()/3.6})
    for(let i=0;i<nZones;i++){
      const lo=uint()*.25,hi=uint()*.25,id=uint(),code=byte(),mask=uint()
      const center=crossingPoint(lane,(lo+hi)*.5)
      const gate={lo,hi,id,bit:1<<(code&15),phase:(code>>4)&1,light:!!(code&32),mask,...center}
      gates.push(gate)
    }
    gates.push(...loopCrossings(lane,bounds))
    ontoRails(lane,bounds)
    roads.push({lane,gates,bounds})
  }
  addStreetTracks(roads,register)
  for(const {lane:{zones},gates} of roads){
    for(const gate of gates.sort((a,b)=>a.lo-b.lo)){
      const {lo,hi,id}=gate
      // One stop line serves the whole crossing, including any immediately
      // adjacent signal. There is no waiting space between the running
      // rails and the exit to the street, even for the longest bus.
      let block=zones.at(-1)
      if(!block||lo>block.hi+(!id||block.rails.length?16:4)){
        block={lo,hi,nodes:[],rails:[],signal:null}
        zones.push(block)
      }
      block.hi=Math.max(hi,block.hi)
      if(id){
        block.nodes.push(gate)
        if(gate.light&&!block.signal)block.signal=gate
      }else block.rails.push(gate)
    }
  }
  for(const {lane,bounds} of roads)addBarriers(lane,bounds)
  for(let i=0;i<lights;i++){
    posts.push({x:int()/16,z:int()/16,angle:byte()*Math.PI/128,id:uint(),phase:byte()})
  }
  if(pos!==bytes.length)throw Error('Invalid traffic data')
  network={cells,posts}
  return network
}

// Where the rails lie in the outer lane of a road, cars drive on them as
// well and stay behind the tram. Distances along the lane are unchanged.
function ontoRails(lane,{minX,maxX,minZ,maxZ}){
  const area=railRoadArea
  if(maxX<area.minX||minX>area.maxX||maxZ<area.minZ||minZ>area.maxZ)return
  const reach=2.6,taper=20,path=[]
  for(let s=0;;s+=4){
    s=Math.min(s,lane.length)
    const p=pointAt(lane,s),a=pointAt(lane,Math.max(0,s-1)),b=pointAt(lane,Math.min(lane.length,s+1))
    const len=Math.hypot(b.x-a.x,b.z-a.z)||1,dx=(b.x-a.x)/len,dz=(b.z-a.z)/len
    const found=railInRoad(p.x,p.z,dx,dz,reach,taper)
    const d=found?found.side*smooth(1-found.past/taper):0
    if(found)lane.follows=true
    path.push(p.x-dz*d,p.z+dx*d,s)
    if(s===lane.length)break
  }
  if(lane.follows)lane.points=new Float64Array(path)
}

// Cars wait in front of the arm of a level crossing. The stop line of the
// railway zone moves out to it if the arm stands further from the tracks.
function addBarriers(lane,bounds){
  for(const arm of roadArms){
    if(arm.x<bounds.minX-9||arm.x>bounds.maxX+9||arm.z<bounds.minZ-9||arm.z>bounds.maxZ+9)continue
    const {s,distance:d,dx,dz}=projectLane(lane,arm.x,arm.z)
    if(d>arm.length+.5||dx*arm.dx+dz*arm.dz<.7||s<=0)continue
    let zone=lane.zones.find(q=>q.rails.length&&q.hi>s&&q.lo<s+16)
    if(!zone){
      // The survey has no railway zone where a lane ends on the crossing.
      if(lane.length>s+25)continue
      lane.zones.push(zone={lo:s,hi:lane.length,nodes:[],rails:[],signal:null})
      lane.zones.sort((a,b)=>a.lo-b.lo)
    }
    zone.lo=Math.min(zone.lo,s+.6)
    zone.barrier=arm.site
  }
}

// Cars on a shared rail keep to their tram and take turns with the mapped
// lanes that cross it. Junction ids of the survey count up from one.
function addStreetTracks(roads,register){
  const mapped=roads.length
  let junction=65535
  for(const {speed,width,rank,slope,spread=1,points:path} of sharedLanes){
    const points=new Float64Array(path.length*3),gates=[]
    const lane={id:roads.length+1,rank,passing:false,shared:true,slope,spread,width,points,
      limits:[{s:0,v:speed/3.6}],zones:[],length:0}
    const xs=path.map(p=>p[0]),zs=path.map(p=>p[1])
    const bounds={minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)}
    for(const [i,[x,z]] of path.entries()){
      const start=lane.length
      if(i){
        lane.length+=Math.hypot(x-path[i-1][0],z-path[i-1][1])
        register(lane,...path[i-1],x,z,start,lane.length)
      }
      points.set([x,z,lane.length],3*i)
    }
    for(const other of roads.slice(0,mapped)){
      const b=other.bounds
      if(b.maxX<bounds.minX||b.minX>bounds.maxX||b.maxZ<bounds.minZ||b.minZ>bounds.maxZ)continue
      let hit
      const close=()=>{
        if(!hit)return
        const id=junction--
        const gate=(road,lo,hi,bit,mask)=>({lo,hi,id,bit,phase:0,light:false,mask,...crossingPoint(road,(lo+hi)*.5)})
        gates.push(gate(lane,Math.max(0,hit.from-3),Math.min(lane.length,hit.to+3),1,2))
        other.gates.push(gate(other.lane,hit.lo,hit.hi,2,1))
        hit=null
      }
      for(let s=0;s<=other.lane.length;s++){
        const p=pointAt(other.lane,s),q=projectLane(lane,p.x,p.z)
        if(q.distance>2.6){close();continue}
        hit??={lo:s,hi:s,from:q.s,to:q.s}
        hit.hi=Math.min(other.lane.length,s+1)
        hit.from=Math.min(hit.from,q.s);hit.to=Math.max(hit.to,q.s)
      }
      close()
    }
    roads.push({lane,gates,bounds})
  }
}

export function pointAt(lane,s){
  const q=lane.points
  let lo=0,hi=q.length/3-1
  while(hi-lo>1){
    const i=(hi+lo)>>1
    if(q[3*i+2]<=s)lo=i
    else hi=i
  }
  const i=lo*3,k=(s-q[i+2])/(q[i+5]-q[i+2])
  return {x:q[i]+k*(q[i+3]-q[i]),z:q[i+1]+k*(q[i+4]-q[i+1])}
}

// A road crossing can sit on either deck. Retain the lane tangent so
// roadPoint selects the same pavement as the wheels, even at a junction.
function crossingPoint(lane,s){
  const p=pointAt(lane,s),a=pointAt(lane,s-1),b=pointAt(lane,s+1)
  const length=Math.hypot(b.x-a.x,b.z-a.z)||1
  return {...p,dx:(b.x-a.x)/length,dz:(b.z-a.z)/length}
}

function sameLevel(road,train){
  // Sample the loaded road mesh at decision time. An earlier fallback
  // terrain height may be stale once a bridge has streamed in.
  const pavement=roadPoint(road.x,road.z,road.dx,road.dz)
  return Math.abs(train.y-pavement.height)<3
}

function reserve(node,busy,held){
  busy[node.id]|=node.bit
  let list=held.get(node.id)
  if(!list)held.set(node.id,list=[])
  list.push(node)
}

function occupied(node,busy,held){
  if(!(busy[node.id]&node.mask))return false
  const height=roadPoint(node.x,node.z,node.dx,node.dz).height
  return held.get(node.id).some(other=>(node.mask&other.bit)&&
    Math.abs(height-roadPoint(other.x,other.z,other.dx,other.dz).height)<3)
}

function curves(lane){
  if(lane.bends)return
  const bends=[],q=lane.points
  let tightest=Infinity
  for(let i=3;i<q.length-3;i+=3){
    const s=q[i+2],x=q[i],z=q[i+1],a=pointAt(lane,s-5),b=pointAt(lane,s+5)
    const angle=Math.atan2((x-a.x)*(b.z-z)-(z-a.z)*(b.x-x),(x-a.x)*(b.x-x)+(z-a.z)*(b.z-z))
    if(Math.abs(angle)<.065)continue
    const radius=5/Math.abs(angle),v=Math.sqrt(2.25*radius)
    tightest=Math.min(tightest,radius)
    const prev=bends.at(-1)
    if(prev&&s-prev.s<5&&angle*prev.angle>0){
      if(v<prev.v)Object.assign(prev,{s,v,angle})
    }else bends.push({s,v,angle})
  }
  lane.bends=bends
  lane.tightest=tightest
}

// Phases share an all-red interval and are staggered between intersections.
// The signal heads and the braking decisions use this same clock.
export function signalState(id,phase,t){
  const s=(t+(id*47)%64+phase*32)%64
  return s<26?2:s<29?1:s<62.8?0:3 // green, yellow, red, red + yellow
}

function speedAt(lane,s,factor){
  let limit=lane.limits[0].v,cap=Infinity
  for(const a of lane.limits){
    const d=a.s-s
    if(d<=0)limit=a.v
    else if(d<145)cap=Math.min(cap,Math.sqrt(sq(a.v)+5*d))
  }
  for(const bend of lane.bends){
    const d=bend.s-s
    if(d>145)break
    if(d>=-4)cap=Math.min(cap,Math.sqrt(sq(bend.v)+5*Math.max(0,d-3)))
  }
  return Math.min(limit*factor,cap)
}

function spawn(lane,r,s){
  const big=!lane.passing&&lane.rank>=2&&lane.width>=2.95
  const k=r()
  const kind=big&&lane.rank<=3&&lane.tightest>29&&k<.039?6
    :big&&lane.tightest>16&&k<.095?5:lane.width>=2.63&&lane.tightest>10&&k<.198?4
    :k<.36?3:k<.57?2:k<.77?1:0
  const spec=vehicles[kind],factor=(lane.passing?.97:.84)+r()*.155
  const paint=kind===6?0xffc329:pick(r,kind>3?vans:carColors)
  const v=speedAt(lane,s,factor)
  return {lane,s,v,spec,kind,paint,factor,half:spec.length/2,pace:1.04+r()*.48,
    accel:kind>=5?1.13:1.65+r()*.89,brake:false,zone:0,passes:new Set(),turn:0,
    x:0,z:0,dx:1,dz:0,angle:0,opacity:1,dist:Infinity}
}

function entryAt(lane,lo){
  // A road may start inside a signalised junction, or a few metres before
  // a rail crossing. Only introduce new vehicles once their full length fits.
  let start=lo
  for(const q of lane.zones){
    if(q.lo>start+14)break
    if(q.hi>start)start=q.hi+1
  }
  return start
}

function populate(stream,lo,hi,time){
  const {lane,cars,spacing}=stream
  const n=Math.floor(lo/spacing)
  const r=random((lane.id*3719+Math.abs(n)*9791)%2147483646+1)
  const phase=(time*lane.limits[0].v+r()*spacing)%spacing
  for(let s=n*spacing+phase;s<hi;s+=spacing){
    const at=s+(r()-.5)*spacing*.52
    if(at<lo+4||at>hi-4)continue
    if(cars.some(other=>Math.abs(other.s-at)<20))continue
    const car=spawn(lane,r,at)
    if(at-car.half<lo||at+car.half>hi)continue
    // Start outside the swept area of a junction. This also keeps a newly
    // selected service free of vehicles on its railway crossings.
    if(lane.zones.some(q=>at+car.half>q.lo-1&&at-car.half<q.hi+1))continue
    cars.push(car)
  }
  cars.sort((a,b)=>b.s-a.s)
}

function loadsNear(center,net){
  const map=new Map(),radius=385
  for(let x=cell(center.x-radius);x<=cell(center.x+radius);x++){
    for(let z=cell(center.z-radius);z<=cell(center.z+radius);z++){
      const dx=Math.max(0,Math.abs((x+.5)*cellSize-center.x)-cellSize/2)
      const dz=Math.max(0,Math.abs((z+.5)*cellSize-center.z)-cellSize/2)
      if(dx*dx+dz*dz>radius*radius)continue
      const segments=net.cells.get(key(x,z))
      if(!segments)continue
      for(const {lane,start,end} of segments){
        const prev=map.get(lane)
        if(prev){prev.lo=Math.min(prev.lo,start);prev.hi=Math.max(prev.hi,end)}
        else map.set(lane,{lo:start,hi:end})
      }
    }
  }
  return map
}

function streamRoads(previous,center,time,net){
  const bounds=loadsNear(center,net),streams=new Map()
  // Grant an arterial first choice at an uncontrolled junction when two
  // approaches would otherwise reach the same patch of road at once.
  const sorted=[...bounds].sort(([a],[b])=>b.rank-a.rank||a.id-b.id)
  for(const [lane,{lo,hi}] of sorted){
    curves(lane)
    let stream=previous.get(lane)
    if(!stream){
      const r=random(lane.id*15401+89)
      const spacing=[144,87,49,44,55,63][lane.rank]*(lane.passing?1.21:1)*(lane.spread||1)*(.88+.29*r())
      stream={lane,cars:[],spacing,r,lo,hi,start:null,end:null,wait:r()*3.5}
      populate(stream,lo,hi,time)
    }else{
      if(lo<stream.lo)populate(stream,lo,stream.lo,time)
      if(hi>stream.hi)populate(stream,stream.hi,hi,time)
      stream.cars=stream.cars.filter(c=>c.s>=lo&&c.s<=hi)
      stream.lo=lo;stream.hi=hi
    }
    stream.entry=entryAt(lane,lo)
    stream.start=crossingPoint(lane,stream.entry)
    stream.end=crossingPoint(lane,hi)
    streams.set(lane,stream)
  }
  return streams
}

// Reserve the stretches the trams occupy and will reach before a road
// vehicle can clear a crossing. Sampling the actual curve lets traffic on a
// parallel street continue even when a tram is stopped nearby.
function trainPaths(sim){
  const paths=[]
  const {track,s}=sim
  const start=track.route.stops[track.low].pos,end=track.route.stops[track.high].pos
  const add=(position,offset)=>{
    const f=track.frame(position)
    if((f.level??f.y)>8)paths.push({x:f.x+f.c*offset,z:f.z+f.b*offset,y:f.y})
  }
  const service=track.route
  const length=vehicleLength(service)
  const opposing=sim.counterLength||maxCounterLength
  for(let t=s-length-5;t<=Math.min(end,s+29+Math.max(0,sim.v)*9);t+=8)add(t,0)
  if(sim.counterPath){
    // The railway may run on a separately surveyed track. Reserve the
    // actual consist and its approach, including a stationary train.
    const front=s+sim.counterDistance
    for(let d=-Math.max(35,sim.counterVelocity*9);d<=opposing+7;d+=8){
      const [x,y,z]=sim.counterPath.at(front+d)
      if((track.level?.(front+d)??y)>8)paths.push({x,y,z})
    }
    return paths
  }
  let counter=counterOffset(sim)
  // At mainline speeds the next randomized pass matters before it starts.
  if(counter< -230)counter=counterOffset(sim,true)
  if(sim.next&&counter<counterRange+(counterSpeed+sim.v)*9){
    const front=s+counter
    // Reserve the first crossing after a single-track section before the
    // opposing train appears. As in World.draw, the whole consist must fit
    // between the route ends and on the double-track section.
    let tail=true
    for(let t=Math.min(front,end-opposing);t>=Math.max(start,front-123);t-=8){
      if(!counterFits(track,t,opposing)){tail=true;continue}
      add(t,-2*track.railOffset(t))
      if(tail){
        for(let d=8;d<opposing;d+=8)add(t+d,-2*track.railOffset(t+d))
        add(t+opposing,-2*track.railOffset(t+opposing))
        tail=false
      }
    }
  }
  return paths
}

function limitCar(car,leader,busy,held,trains,sim,time,dt,terminal,tram){
  const {lane,half,pace}=car
  const v=car.v,front=car.s+half
  let wanted=speedAt(lane,car.s,car.factor)*(sim.rain?.885:1)
  let gap=terminal-front,closing=0
  if(tram){
    const room=tramRoom(tram,front)
    if(room<gap){gap=room;closing=tram.v}
    wanted=Math.max(wanted,tramPace(tram,car.s-half))
  }
  // The train can move close enough to an endpoint to change it into a
  // holding point. Never stop a car already committed to crossing there.
  for(const q of car.passes)if(q.rails.length&&q.hi+2*half+3>terminal)gap=Infinity
  if(leader){
    const room=leader.s-leader.half-front-1.88
    if(room<gap){gap=room;closing=leader.v}
  }
  // Acquire a short reservation only when close enough to enter. A committed
  // movement clears the junction before a conflicting stream can start.
  for(let i=car.zone;i<lane.zones.length;i++){
    const q=lane.zones[i],d=q.lo-front
    if(d>155)break
    if(car.s-half>q.hi||car.passes.has(q))continue
    const light=q.signal?signalState(q.signal.id,q.signal.phase,time):2
    const lowered=q.barrier===undefined?0:sim.levelCrossings?.[q.barrier]||0
    const blocked=light!==2&&!(light===1&&v*v>7.5*d)
      ||lowered>0&&!(lowered<amber&&v*v>7.5*d)
      ||q.nodes.some(node=>occupied(node,busy,held))
      ||q.rails.some(rail=>trains.some(p=>sq(p.x-rail.x)+sq(p.z-rail.z)<18*18&&sameLevel(rail,p)))
    const exit=q.hi+2*half+4
    const queued=leader&&(q.rails.length||leader.v<3)&&leader.s-leader.half<exit
      ||q.rails.length&&terminal<exit
    if(blocked||queued){
      if(d-1.8<gap){gap=d-1.8;closing=0}
      break
    }
    if(d<Math.max(1.7,v*.88)){
      car.passes.add(q)
      for(const node of q.nodes)reserve(node,busy,held)
    }
  }
  // Begin braking before a queue. The final bound leaves the bumper clear
  // even when the frame represents several accelerated simulation steps.
  const safe=Math.sqrt(sq(closing)+5.6*Math.max(0,gap))
  wanted=Math.min(wanted,safe,closing+Math.max(0,gap)/(leader&&closing>0?pace:1))
  const a=clamp((wanted-v)*2.65,-5.7,car.accel)
  car.v=clamp(v+a*dt,0,Math.max(0,gap)/dt+closing)
  if(car.v<.07&&wanted<.07)car.v=0
  car.brake=a<-.65||car.v<.36
  car.s+=Math.max(0,Math.min((v+car.v)*.5*dt,gap+closing*dt))
}

function advance(streams,busy,head,trains,sim,time,dt){
  busy.fill(0)
  const held=new Map()
  for(const {lane,cars} of streams.values())for(const car of cars){
    while(car.zone<lane.zones.length&&lane.zones[car.zone].hi<car.s-car.half)car.zone++
    for(const q of car.passes){
      if(car.s-car.half>q.hi)car.passes.delete(q)
      else for(const node of q.nodes)reserve(node,busy,held)
    }
  }
  for(const stream of streams.values()){
    const {cars,lane,entry,hi,spacing,r,tram}=stream
    const hold=!lane.shared&&distance(head,stream.end)<24&&sameLevel(stream.end,head)
    const terminal=hold?hi-1:Infinity
    let leader
    for(const car of cars){
      limitCar(car,leader,busy,held,trains,sim,time,dt,terminal,tram)
      leader=car
    }
    while(cars.length&&cars[0].s+cars[0].half>=hi)cars.shift()
    stream.wait-=dt
    if(tram&&tramBlocksEntry(tram,entry))continue
    if(stream.wait>0||entry+21>hi||distance(head,stream.start)<23&&sameLevel(stream.start,head))continue
    if(hold&&cars.length>=2||cars.length>Math.ceil((hi-entry)/23))continue
    const back=cars.at(-1)
    if(back&&back.s-entry<Math.max(19,back.v*1.72+6))continue
    const car=spawn(lane,r,entry+6.5)
    if(back)car.v=Math.min(car.v,Math.sqrt(sq(back.v)+5*Math.max(0,back.s-car.s-10)))
    cars.push(car)
    stream.wait=(.61+.82*r())*spacing/Math.max(3,car.v)
  }
}

function pose(car,head,stream){
  const {lane,s,spec}=car
  if(distance(pointAt(lane,s),head)>299)return false
  // Place both axle centres on the lane. The body centre lies on their
  // chord, slightly inside a bend, so the bumpers stay clear of the kerb.
  const a=pointAt(lane,s-spec.axles[0]),b=pointAt(lane,s-spec.axles[1])
  const length=distance(a,b)
  if(length<.1)return false
  const t=spec.axles[1]/(spec.axles[1]-spec.axles[0])
  car.x=b.x+t*(a.x-b.x);car.z=b.z+t*(a.z-b.z)
  car.dist=distance(car,head)
  if(car.dist>298)return false
  car.dx=(a.x-b.x)/length;car.dz=(a.z-b.z)/length
  car.angle=Math.atan2(-car.dx,-car.dz)
  car.turn=0
  for(const bend of lane.bends){
    if(bend.s>s+19)break
    if(Math.abs(bend.angle)>.38&&bend.s>s-2){car.turn=Math.sign(bend.angle);break}
  }
  const entry=(s-stream.lo-car.half)/8,exit=(stream.hi-s-car.half)/8
  car.opacity=clamp(Math.min((298-car.dist)/55,car.dist<24?1:Math.min(entry,exit)),0,1)
  return car.opacity>0
}

// A single standing vehicle, drawn with the others and otherwise passive.
function parkedBus({front:[x,z],dx,dz,sign,onTrack=false,paint=0xffc329}){
  const kind=vehicles.findIndex(v=>v.kind==='bus')
  const spec={...vehicles[kind],sign},half=spec.length/2
  return {lane:{id:0,shared:onTrack},s:0,v:0,spec,kind,paint,half,brake:false,turn:0,
    x:x-half*dx,z:z-half*dz,dx,dz,angle:Math.atan2(-dx,-dz),opacity:1,dist:Infinity}
}

export class TrafficFlow {
  constructor(){
    this.streams=new Map()
    this.busy=new Uint16Array(65536)
    this.cars=[]
    this.buses=[...waitingBuses,waldstadtBus].map(parkedBus)
    this.posts=[]
    this.time=null
    this.center=null
  }
  update(sim){
    const {track,s,time}=sim,head=track.frame(s)
    this.head=head
    this.cars.length=0
    if((head.level??head.y)<2.65&&!track.route.ramps.some(r=>Math.abs(r.mouth-s)<180)){
      if(this.center){this.center=null;this.streams.clear();this.posts=[]}
      this.time=null
      return false
    }
    const net=roadNetwork()
    let dt=this.time===null?0:time-this.time
    if(dt<0||dt>3||this.center&&distance(this.center,head)>250){
      this.streams.clear();this.center=null;dt=0
    }
    if(!this.center||distance(this.center,head)>35){
      this.streams=streamRoads(this.streams,head,time,net)
      this.posts=net.posts.filter(p=>distance(p,head)<302)
      this.center=head
    }
    const trains=trainPaths(sim)
    for(const stream of this.streams.values())if(stream.lane.shared||stream.lane.follows){
      stream.tram=tramOnLane(stream.lane,sim)
      // A new drive can begin on top of a populated lane.
      if(stream.tram)stream.cars=stream.cars.filter(car=>!tramOverlaps(stream.tram,car))
    }
    for(let remaining=dt;remaining>1e-6;remaining-=.1){
      advance(this.streams,this.busy,head,trains,sim,time-remaining,Math.min(.1,remaining))
    }
    for(const stream of this.streams.values())for(const car of stream.cars){
      if(pose(car,head,stream))this.cars.push(car)
    }
    for(const bus of this.buses){
      bus.dist=distance(bus,head)
      bus.opacity=clamp((298-bus.dist)/55,0,1)
      if(bus.opacity>0)this.cars.push(bus)
    }
    this.time=time
    return true
  }
}
