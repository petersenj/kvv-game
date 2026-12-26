import { smooth } from '../../shared/math.js'
import { elevationNear } from '../../track/gradients.js'
import { vehicleLength } from '../../vehicles/vehicle-layout.js'
import { counterOffset,counterRange,counterSpeed } from '../../simulation/counter-traffic.js'

// Road lanes that share a running rail. build-traffic.py never routes cars
// along the tracks, so these few reviewed sections are listed separately.
// Moltkestraße at Kußmaulstraße: only the city-bound track carries cars. The
// outbound lane passes behind the platform. Points follow the OSM rail
// 4866729 in driving direction. © OpenStreetMap contributors, ODbL 1.0.
export const streetTrackLanes=[{speed:50,width:3.24,rank:3,points:[
  [-2254.2,-1614.5],[-2250.8,-1611.8],[-2247.1,-1608.9],[-2245.1,-1607.5],[-2238.8,-1602.9],
  [-2213.4,-1585.4],[-2188,-1567.9],[-2171.1,-1556.2],[-2165.5,-1552.6],[-2160.2,-1549.5],
  [-2156.2,-1547.3],[-2153,-1545.5],[-2140.4,-1539.3],[-2134,-1535.1],[-2131.3,-1533.1],
  [-2122.4,-1526.9],[-2114.9,-1521.8],[-2097.2,-1510],[-2084.7,-1501.2],[-2074.9,-1494.3],
  [-2063.9,-1483.1],[-2060.3,-1480],[-2048.4,-1471.2],[-2031,-1459.5],[-2013.7,-1447.8],
  [-1997.1,-1436.2],[-1980.5,-1424.7],[-1964,-1413.3],[-1947.4,-1401.9],[-1921.6,-1384.2]
]},
// Kaiserstraße between Kaiserplatz and Europaplatz. Both directions drive on
// the rails (OSM ways 419030768 and 308727888, 167081407). The lanes meet the
// mapped traffic of Kaiserplatz and Douglasstraße, a one-way street leading
// away from here. Westbound traffic joins from Hirschstraße. slope is the
// length over which a car climbs from the road to the rails and back.
{speed:30,width:2.9,rank:3,slope:[13,9],points:[
  [-627.4,-765.4],[-623,-767.2],[-616.4,-769.5],[-609.5,-770.7],[-604.5,-770.7],[-578.8,-768.6],[-477.8,-760.7],
  [-382.3,-753.4],[-367,-752.2],[-362.6,-751.7],[-359.6,-750.7],[-357.4,-748.9],[-356.3,-746.9]
]},
{speed:30,width:2.9,rank:3,slope:[0,12],points:[
  [-483,-764.2],[-537.9,-768.2],[-574.1,-771.3],[-600,-773.3],[-609.5,-774.1],[-615.3,-776.2],[-621.5,-779.4],
  [-625.4,-781.8]
]}]

// The bus of line 73 waits at its terminus Europaplatz (Sparkasse), between
// the kerb and the southern track. OSM node 402502204 gives the front.
export const waitingBus={front:[-379.6,-749.9],dx:.997,dz:.077,sign:['73','NEUREUT-','KIRCHFELD']}

// Height of a wheel on the lane between the level of the road and the rails.
export function laneSurface(lane,x,z,dx,dz,road){
  const top=trackSurface(x,z,dx,dz)
  if(!lane.slope)return top
  const {s}=projectLane(lane,x,z),[a,b]=lane.slope
  return road+(top-road)*smooth(Math.min(a?s/a:1,b?(lane.length-s)/b:1))
}

// Paved track lies above the ordinary road mesh. See track-mesh.js.
export const trackSurface=(x,z,dx,dz)=>11.541+elevationNear(x,z,dx,dz,8)

export function projectLane({points:q},x,z){
  let best=Infinity,s=0,dx=0,dz=0
  for(let i=3;i<q.length;i+=3){
    const u=q[i]-q[i-3],v=q[i+1]-q[i-2],length=q[i+2]-q[i-1]
    const t=Math.max(0,Math.min(1,((x-q[i-3])*u+(z-q[i-2])*v)/(length*length)))
    const d=Math.hypot(x-q[i-3]-t*u,z-q[i-2]-t*v)
    if(d<best){best=d;s=q[i-1]+t*length;dx=u/length;dz=v/length}
  }
  return {s,distance:best,dx,dz}
}

// Find the tram using or approaching the lane. Positions are measured along
// the lane and may lie outside it while only a part of the train is on it.
const lookAhead=240,step=4
export function tramOnLane(lane,sim){
  const {track,s}=sim,{pos:start}=track.route.stops[track.low],{pos:end}=track.route.stops[track.high]
  const find=(position,sign,length,v,offset)=>{
    for(let k=-lookAhead;k<=length;k+=step){
      // k counts back from the nose, negative values lie ahead of it.
      const at=position-sign*k
      if(k<0&&(at<start||at>end))continue
      const f=track.frame(at),d=offset?-2*track.railOffset(at):0
      if((f.level??f.y)<8)continue
      const p=projectLane(lane,f.x+f.c*d,f.z+f.b*d)
      if(p.distance<1.6&&sign*(f.b*p.dx-f.c*p.dz)>.9)return {nose:p.s+k,tail:p.s+k-length,v}
    }
  }
  const own=find(s,1,vehicleLength(track.route),Math.max(0,sim.v),false)
  if(own)return own
  const counter=counterOffset(sim)
  if(sim.next&&sim.counterLength&&Math.abs(counter)<counterRange)
    return find(s+counter,-1,sim.counterLength,counterSpeed,true)
}

// Stay behind a tram, and let nobody turn onto the rails in front of one.
export const tramRoom=(tram,front)=>front<tram.tail+1?tram.tail-front-4:Infinity
export const tramPace=(tram,back)=>back>tram.nose-1&&back-tram.nose<25+6*tram.v?tram.v*1.15+2:0
export const tramBlocksEntry=(tram,entry)=>tram.tail<entry+20&&tram.nose>entry-29-9*tram.v
export const tramOverlaps=(tram,car)=>car.s+car.half>tram.tail-.3&&car.s-car.half<tram.nose+.3
