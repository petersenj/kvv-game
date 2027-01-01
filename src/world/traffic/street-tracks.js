import { smooth } from '../../shared/math.js'
import { elevationNear } from '../../track/gradients.js'
import { streetRailLanes } from '../../network/street-rails.js'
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
]},
// Rüppurrer Straße between Baumeisterstraße and Tivoli, southbound and
// northbound, and from there to Ettlinger Straße and back. The roads beside
// the platforms at both ends belong to the mapped traffic. A pair in slope
// gives the distances from that end between which a car climbs. OSM rails
// 159195052, 250800733, 159234676 and 171742538. spread widens the gaps
// between cars, as this street is already costly to draw.
{speed:30,width:2.9,rank:3,spread:2,slope:[[6,16],[55,62]],points:[
  [875.9,-24.9],[877.2,-10],[879.4,1.2],[879.4,44],[881.1,106.7],[882,141.2],[884,192.2],[884.5,213.8],[886.8,255.9],
  [888.2,278],[888.3,282.9],[890.6,357.1],[891.3,382.8],[891.1,399.3],[891.2,418.3],[893.3,485.6],[896,568.6],
  [897.7,619.6],[893.3,648],[892.8,679],[892.4,687.9],[893.6,695.4]
]},
{speed:30,width:2.9,rank:3,spread:2,slope:[[46,68],[4,13]],points:[
  [914.4,706.5],[912.6,699.4],[907.5,687.6],[906.2,679.9],[904.7,654],[903.3,633.3],[901.3,625],[899.3,568.4],
  [896.5,485.6],[894.4,418.2],[894.3,399.2],[895,376.4],[892.7,294.3],[892.2,277.9],[890,247.6],[887.7,213.8],
  [886.8,192.3],[885.3,141.4],[884.1,106.6],[882.9,44.3],[882.8,8],[884.3,-12],[885.1,-24.7],[885.9,-32.1]
]},
{speed:50,width:2.9,rank:3,slope:[36,50],points:[
  [860.8,803.1],[847,807],[836,808],[820.8,809.9],[805.9,812.6],[775.5,814.1],[758.5,815.7],[743.8,817.5],
  [689.5,825.8],[643.7,832.9],[618.8,835.7],[596.5,836],[556.9,835.2],[507.5,833.8],[500.4,832.8],[488.9,831.1],
  [478.5,829.3],[459.8,828.9],[444.5,828.7]
]},
{speed:50,width:2.9,rank:3,slope:[44,30],points:[
  [441,835.5],[459.5,836.2],[501.8,836.8],[524.5,837.5],[575.1,838.7],[606.1,839.3],[630.6,837.9],[674.5,831.3],
  [720.7,824.1],[759.1,818.8],[795.1,816.1],[806,815.8],[816.5,817.4],[826,818],[830.6,817.7],[840.4,817.1]
]}]

// Further shared sections come straight from OSM, see build-street-rails.py.
export const sharedLanes=[...streetTrackLanes,
  ...streetRailLanes.map(({speed,points})=>({speed,width:2.9,rank:1,points}))]

// The bus of line 73 waits at its terminus Europaplatz (Sparkasse), between
// the kerb and the southern track. OSM node 402502204 gives the front.
export const waitingBus={front:[-379.6,-749.9],dx:.997,dz:.077,sign:['73','NEUREUT-','KIRCHFELD'],onTrack:true}

// Buses at Durlach Turmberg. Bays, line numbers and destinations are from OSM,
// 2026-12-30: stop positions 3396513795, 3396527393, 391983244 on the lane
// tagged bus:lanes:backward=designated and 985949605 on the bus road beside
// track 1, with the route relations that depart there. The stop position
// gives the front, `across` the distance to its right.
const turmbergBuses=[
  // Two more at Zündhütle, in the bus lanes of the B 3 beside line 2. Stop
  // positions 1141464177 and 297576072, OSM 2027-01-01. The place across the
  // lanes is from the aerial photo DOP20, LGL Baden-Württemberg, dl-de/by-2-0.
  {node:[4522.8,2313.1],dx:.849,dz:.528,across:5.2,sign:['24','BERGWALD']},
  {node:[4521.7,2297.8],dx:-.852,dz:-.524,across:5,sign:['47','HAUPTBAHNHOF']},
  {node:[5801.92,376.64],dx:.84,dz:.542,across:3.35,sign:['21','GRÖTZINGEN','NORD']},
  {node:[5816.9,386.3],dx:.84,dz:.542,across:3.35,sign:['27','WALDBRONN']},
  {node:[5836.79,398.88],dx:.845,dz:.535,across:3.35,sign:['23','STUPFERICH']},
  {node:[5831.97,419.98],dx:-.849,dz:-.528,across:1,sign:['22','GRÖTZINGEN','BAHNHOF']}
].map(({node:[x,z],dx,dz,across,sign})=>({sign,dx,dz,front:[x-across*dz,z+across*dx]}))

// Buses at Ettlingen Stadtbahnhof. Stops, line numbers and destinations are from
// OSM, 2026-12-27 (route relations at nodes 477593707, 489642190 and platform
// 289565553). `along` is the front in metres from node 5186720581 on Am
// Stadtbahnhof, `side` 1 the southern kerb. Position and paint are estimates.
const yellow=0xffc329,red=0xc4202a,white=0xe8eae6
const ettlingenBuses=[
  {along:30,side:1,paint:red,sign:['101','VÖLKERS-','BACH']},
  {along:16.5,side:1,paint:white,sign:['102','SCHÖLL-','BRONN']},
  {along:2,side:-1,paint:red,sign:['106','NEUBURG-','WEIER']},
  {along:15.5,side:-1,paint:yellow,sign:['107','DURLACH']}
].map(({along,side,...bus})=>{
  const dx=.891,dz=.454,across=side*3.85
  return {...bus,front:[724.6+along*dx-across*dz,7214.7+along*dz+across*dx],dx:side*dx,dz:side*dz}
})
export const waitingBuses=[waitingBus,...ettlingenBuses,...turmbergBuses]

const climb=(d,ramp)=>{
  const [from,to]=ramp.length?ramp:[0,ramp]
  return to?Math.max(0,Math.min(1,(d-from)/(to-from))):1
}
// Height of a wheel on the lane between the level of the road and the rails.
export function laneSurface(lane,x,z,dx,dz,road){
  const top=trackSurface(x,z,dx,dz)
  if(!lane.slope)return top
  const {s}=projectLane(lane,x,z),[a,b]=lane.slope
  return road+(top-road)*smooth(Math.min(climb(s,a),climb(lane.length-s,b)))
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
    return find(s+counter,-1,sim.counterLength,sim.counterVelocity??counterSpeed,true)
}

// Stay behind a tram, and let nobody turn onto the rails in front of one.
export const tramRoom=(tram,front)=>front<tram.tail+1?tram.tail-front-4:Infinity
export const tramPace=(tram,back)=>back>tram.nose-1&&back-tram.nose<25+6*tram.v?tram.v*1.15+2:0
export const tramBlocksEntry=(tram,entry)=>tram.tail<entry+20&&tram.nose>entry-29-9*tram.v
export const tramOverlaps=(tram,car)=>car.s+car.half>tram.tail-.3&&car.s-car.half<tram.nose+.3
