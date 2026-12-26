// The approaches to Hauptbahnhof (Vorplatz): from Poststraße in the east,
// from Ebertstraße and Albtalbahnhof in the west, and the curve joining the
// last two. The two running rails are 2.9 to 4.3 m apart here, and those of
// the square start right at the points. A constant spacing around the
// smoothed centre misses them by up to 3.4 m. Fit the driven rail to the
// survey and measure the distance to the opposite one.
// `arrive` is the rail towards the square and `depart` the one leaving it.
// Both are listed outwards, those of the curve in the direction of travel.
// © OpenStreetMap contributors, 2026-12-25, EPSG:25832, ODbL 1.0.
import {getRailGraph} from '../network/sidetracks-graph.js'
import {fromPlan,toPlan,plazaSurvey} from '../stations/hbf/plaza-survey.js'

const arms={
  east:{
    arrive:[[242.49,957.03],[249.13,955.45],[259.79,952.71],[287.11,942],[330.7,925.39],[407.83,895.77],
      [411.65,894.26],[415.27,892.37],[416.61,891.52],[419.57,889.33],[422.64,886.18],[424.78,883.69],
      [426.28,881.08],[428.12,876.1],[429.04,871.63],[429.41,867.5],[429.46,857.39]],
    depart:[[237,964.26],[244.44,961.86],[257.85,956.8],[277.57,949.58],[303.93,939.45],[329.82,929.37],
      [353.13,919.94],[361.85,916.68],[368.14,914.4],[406.47,899.8],[408.98,898.89],[416.47,895.88],
      [420.89,893.61],[423.94,891.36],[426.53,888.78],[427.84,887.09],[429.76,883.9],[431.25,880.28],
      [432.23,876.6],[432.48,873.11],[432.79,864.67]]
  },
  au:{
    arrive:[[429.46,857.39],[429.63,842.52],[429.65,834.03],[429.89,807.16],[430.72,782.55],[430.48,758.1],
      [430.05,740.48],[429.04,721.54],[426.74,704.87]],
    depart:[[432.79,864.67],[432.71,845.86],[432.95,831.67],[433.18,802.68],[433.89,782.64],[433.72,758.09],
      [433.16,740.84]]
  },
  k84:{
    arrive:[[429.46,857.39],[429.87,853.51],[430.93,849.59],[432.71,845.86],[435.22,841.92],[437.89,839.33],
      [440.93,836.95],[443.12,835.69],[445.16,834.85],[449.47,833.41],[453.01,832.98],[459.07,832.79],
      [471.41,833.18],[507.55,833.85]],
    depart:[[432.79,864.67],[433.37,859.65],[434.32,855.45],[435.94,850.65],[438.03,847.17],[440.91,843.9],
      [443.59,841.63],[445.68,840.27],[449.67,838.32],[454.36,836.94],[459.49,836.18],[480.5,836.42],
      [501.79,836.77],[505.39,836.92],[506.47,836.91]]
  },
  west:{
    arrive:[[12.12,1013.76],[-41.97,1004.8],[-62.09,1001.62],[-78.31,998.85],[-94.53,996.48],[-108.25,994.61],
      [-120.84,992.7],[-131.03,991.21],[-141.84,990],[-153.31,988.53],[-176.49,985.3],[-212.51,980.47],
      [-228.93,978.57],[-242.65,976.85],[-244.41,976.59],[-255.14,975.54],[-310.04,969.19],
      [-334.19,966.34]],
    depart:[[-2.36,1008.29],[-41.66,1001.67],[-67.79,997.37],[-94.92,993.32],[-107.85,991.34],[-120.3,989.62],
      [-137.17,987.55],[-142.49,986.7],[-194.37,979.7],[-227.1,975.1],[-228.33,974.89],[-242.13,973.33],
      [-268.33,970.18],[-273.05,969.55],[-287.51,967.95],[-330.48,963.47],[-333.42,963.21]]
  },
  k5003:{
    arrive:[[-334.19,966.34],[-339.77,965.76],[-353.74,964.05],[-360.39,963.18],[-369.74,962.22],
      [-384.38,960.43],[-388.35,960.01],[-450.96,952.83]],
    depart:[[-333.42,963.21],[-336.76,962.87],[-339.94,962.66],[-350.76,961.64],[-353.1,961.27],
      [-366.48,959.48],[-369.45,959.13],[-384.17,957.02],[-427.78,951.78],[-450.62,949.14]]
  },
  k63:{
    arrive:[[-334.19,966.34],[-339.77,965.76],[-344.19,964.93],[-346.37,964.3],[-349.93,963.03],[-353.1,961.27],
      [-355.32,959.9],[-357.71,958.01],[-359.87,955.69],[-363.55,950.95],[-364.63,949.2],[-365.66,947.15],
      [-366.45,943.93],[-367.39,937.71],[-367.6,932.89],[-366.7,921.71],[-362.59,867.63],[-359.92,836.49],
      [-358.11,811.49],[-357.9,804.95],[-354.66,763.09]],
    depart:[[-333.42,963.21],[-340.53,961.94],[-344.79,960.61],[-348.09,959.16],[-350.65,957.64],
      [-353.29,955.68],[-355.8,953.35],[-357.41,951.59],[-359.05,949.16],[-360.31,947.13],
      [-361.37,944.98],[-362.18,943.03],[-362.87,941.15],[-363.82,937.68],[-364.17,933.84],
      [-364.15,928.91],[-363.55,921.94],[-359.09,861.37],[-355.24,812.97],[-351.58,763.4]]
  },
  albtal:{
    arrive:[[-130,991.38],[-139.56,990.91],[-141.64,990.88],[-143.96,991.08],[-146.81,991.52],[-150.4,992.61],
      [-153.65,994.16],[-157.15,996.62],[-160.28,999.74],[-162.03,1002.16],[-164.06,1005.83],
      [-165.26,1009.35],[-166.5,1014.24],[-166.66,1015.27],[-167.42,1019.08]],
    depart:[[-137.17,987.55],[-142.4,987.18],[-145.18,987.33],[-147.7,987.5],[-150.16,987.81],[-153.31,988.53],
      [-157.97,990.77],[-161.43,993.25],[-164.03,995.57],[-166.85,999.59],[-168.36,1003.03],
      [-168.79,1004.23],[-169.83,1007.9],[-171.48,1018.47]]
  },
  curve:{
    arrive:[[-167.42,1019.08],[-167.1,1015.21],[-167.09,1014.17],[-166.35,1008.4],[-166.17,1005.11],
      [-166.25,1002.69],[-166.85,999.59],[-167.23,997.91],[-168.37,994.97],[-169.85,992.2],
      [-172.88,988.49],[-176.49,985.3],[-178.76,983.96],[-181.89,982.66],[-185.53,981.38],[-194.37,979.7]],
    depart:[[-212.51,980.47],[-194,983.08],[-190.17,983.87],[-186.97,984.91],[-182.62,987.16],[-179.81,989.11],
      [-177.44,991.28],[-175.21,994.04],[-173.56,996.9],[-172.15,1000.79],[-171.31,1003.34],
      [-170.95,1007.16],[-171.09,1011.36],[-171.14,1015.02],[-171.48,1018.47]]
  }
}
// Tracks 1 to 4 at Albtalbahnhof, southwards from the points.
const albtal={
  1:[[-171.48,1018.47],[-171.67,1020.45],[-171.88,1021.87],[-172.82,1026.2],[-173.76,1029.77],
    [-176.12,1036.64],[-178.85,1043.83],[-179.84,1046.62],[-180.52,1048.83],[-180.96,1050.5],
    [-181.93,1055.23],[-186.97,1086.9],[-187.6,1092.23],[-190.14,1111.85],[-190.81,1116.16],
    [-191.38,1119.28]],
  2:[[-167.42,1019.08],[-167.65,1020.97],[-167.88,1022.24],[-169.05,1027.7],[-171.93,1037.58],
    [-175.06,1044.83],[-175.84,1047.17],[-176.6,1048.96],[-177.43,1051.64],[-178.33,1055.29],
    [-182.84,1087.58],[-186.89,1112.25],[-187.76,1118.91],[-187.93,1119.46],[-188.34,1122.51]],
  3:[[-171.48,1018.47],[-171.67,1020.45],[-171.88,1021.87],[-172.35,1026.76],[-172.33,1030.43],
    [-171.37,1047.61],[-171.18,1054.5],[-171.55,1058.6],[-175.12,1085.32],[-176.15,1094],
    [-176.71,1100.66],[-177.04,1107],[-177.15,1113.06],[-177.09,1116.6],[-176.68,1120.55],
    [-175.57,1127.27],[-175.32,1129.03],[-174.07,1134.39],[-173.06,1137.44],[-171.53,1141.32],
    [-168.3,1148.58],[-166.15,1152.93],[-154.82,1173.77]],
  4:[[-167.42,1019.08],[-167.65,1020.97],[-167.88,1022.24],[-168.3,1027.49],[-168.29,1031.35],
    [-167.95,1036.43],[-167.55,1045.7],[-167.47,1050.4],[-167.39,1050.86],[-167.62,1054.79],
    [-167.96,1059.23],[-169.32,1068.86],[-173.17,1094.69],[-173.98,1101.09],[-174.38,1105.82],
    [-174.51,1112.57],[-174.17,1116.34],[-173.65,1120.45],[-173.08,1123.98],[-171.31,1132.51],
    [-170.23,1135.49],[-168.23,1140.73],[-165.32,1147.35],[-162.5,1153.2],[-162.36,1153.41]]
}

// Behind the crossing, track 22 leads to the points on the rail of track 21.
const exit22=[[237.8,961.74],[241.03,961.15],[243.86,960.48]]

const clip=t=>Math.max(0,Math.min(1,t))
const smooth=t=>{t=clip(t);return t*t*(3-2*t)}
const back=path=>path.slice().reverse()
function nearest(path,x,z,from=1,to=path.length-1){
  let best={distance:Infinity}
  for(let i=Math.max(1,from);i<=Math.min(path.length-1,to);i++){
    const [a,b]=path[i-1],dx=path[i][0]-a,dz=path[i][1]-b
    const t=clip(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)),u=a+t*dx,v=b+t*dz
    const distance=Math.hypot(x-u,z-v)
    if(distance<best.distance)best={distance,i,t,x:u,z:v,dx,dz}
  }
  return best
}
// One point per metre, with the angles between survey nodes eased.
function resample(path){
  const points=[path[0]]
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],length=Math.hypot(u-a,v-b)
    if(length<.05)continue
    const n=Math.ceil(length)
    for(let k=1;k<=n;k++)points.push([a+(u-a)*k/n,b+(v-b)*k/n])
  }
  return points.map((_,i)=>{
    // The rails of the square are drawn from the plain survey.
    const u=toPlan(points[i])[0],reach=u>-112&&u<86?2:4
    const r=Math.min(reach,i,points.length-1-i),part=points.slice(i-r,i+r+1)
    return [0,1].map(k=>part.reduce((sum,p)=>sum+p[k],0)/part.length)
  })
}

const westward=id=>id==='k91'||id==='k1201'
const eastward=id=>id==='k98'||id==='k84'
const refs=stop=>stop?.albtalPair==='east'?[3,4]:[1,2]
// The rails of one direction, outwards from the square.
function armRails(way,stops,i,step){
  const next=stops[i+step],beyond=stops[i+2*step]?.id
  if(!next||eastward(next.id)){
    const end=next?.id==='k84'||beyond==='k84'?'k84':'au'
    return [...arms.east[way],...arms[end][way]]
  }
  if(next.id==='k1201')return [...arms.west[way].filter(([x])=>x>-129.9),...arms.albtal[way],...albtal[refs(next)[way==='depart'?0:1]]]
  return [...arms.west[way],...arms[beyond==='k63'?'k63':'k5003'][way]]
}
const cache=new Map()
function build(key,running,opposite){
  if(!cache.has(key)){
    const points=resample(running),chain=[0]
    for(let i=1;i<points.length;i++)
      chain.push(chain[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]))
    cache.set(key,{points,chain,opposite:resample(opposite)})
  }
  return cache.get(key)
}
// Without a next stop on one side, the rails continue into the usual arm.
// The tail of a train ending on the square stands on them.
function squarePath(stops,i){
  const ref=Number(stops[i].railRef),east=ref<=22
  const before=stops[i-1],after=stops[i+1]
  const step=east?-1:1,west=stops[i+step],other=stops[i-step]
  if(west&&!westward(west.id)||other&&!eastward(other.id))return
  const fallback=[{id:'k89'},{id:'k91'},{id:'k5003'}]
  const w=way=>west?armRails(way,stops,i,step):armRails(way,fallback,0,1)
  const e=way=>armRails(way,stops,i,-step)
  const square=ref=>plazaSurvey.tracks[ref].map(fromPlan)
  const leave=ref=>ref===22?[...exit22,...e('depart').filter(([x])=>x>257)]:e('depart')
  const eastbound=ref=>[...back(w('arrive')),...square(ref),...leave(ref)]
  const westbound=ref=>[...back(e('arrive')),...back(square(ref)),...w('depart')]
  const key=[ref,before?.id,after?.id,stops[i-2]?.id,stops[i+2]?.id,west?.albtalPair].join()
  // Track 22 is the inner one of the eastbound pair, up to its points.
  const counter={21:24,22:23,23:22,24:22}[ref]
  return east?build(key,eastbound(ref),westbound(counter)):build(key,westbound(ref),eastbound(counter))
}
// S12 turns from Ebertstraße to Albtalbahnhof short of the square.
function curvePath(stops,i,south){
  const [a,b]=refs(stops[south?i+1:i-1]),out=stops[i+(south?-1:1)]?.id
  const end=arms[out==='k63'?'k63':'k5003'],trunk=arms.west
  const down=[...back(end.arrive),...back(trunk.arrive).filter(([x])=>x<-212.6),...arms.curve.depart,...albtal[a]]
  const up=[...back(albtal[b]),...arms.curve.arrive,...trunk.depart.filter(([x])=>x<-194.5),...end.depart]
  const key=['curve',out,a,south].join()
  return south?build(key,down,up):build(key,up,down)
}
// Sleepers, paving or grass, as mapped along the running rail. Where only
// the other rail of the pair is tagged, both lie in the same street.
const surfaces=new WeakMap()
function mapped(points,i){
  if(!surfaces.has(points))surfaces.set(points,[])
  const known=surfaces.get(points)
  if(known[i]===undefined){
    const graph=getRailGraph(),[x,z]=points[i]
    const [u,v]=points[i+1]||points[i],[a,b]=points[i-1]||points[i]
    let best=1.2
    known[i]=0
    for(const edge of graph.nearby(x,z,1.2)){
      // A crossing or diverging rail is farther away two metres ahead.
      const near=graph.project(edge,x,z).distance,ahead=graph.project(edge,x+u-a,z+v-b).distance
      const cost=near+Math.abs(ahead-near)*.5
      if(cost<best){best=cost;known[i]=edge.flags}
    }
  }
  return known[i]
}
const laid=8192|4096|16
function surface(path,i,j){
  const own=mapped(path.points,i)
  return own&laid?own:own|mapped(path.opposite,j)&laid
}
// Runs after the route smoothing. The square itself keeps single rails.
export function fitHbfApproach(service,x,z,gap,bed,from=-Infinity){
  const {stops}=service
  for(const [k,stop] of stops.entries()){
    let path
    if(stop.id==='k89')path=squarePath(stops,k)
    else if(stop.id==='k91'){
      if(stops[k+1]?.id==='k1201')path=curvePath(stops,k,true)
      else if(stops[k-1]?.id==='k1201')path=curvePath(stops,k,false)
    }
    if(!path)continue
    const {points,chain,opposite}=path,last=chain.at(-1)
    // Compare headings on the route as it was, not on its fitted part.
    const x0=x.slice(),z0=z.slice()
    let rest,near=0,far=0
    for(let d=-1150;d<=1150;d++){
      const s=stop.pos+d,i=600+s
      if(s<from||i<2||i>=x.length-2)continue
      const u=x0[i+2]-x0[i-2],v=z0[i+2]-z0[i-2],length=Math.hypot(u,v)
      if(length<1)continue
      const half=gap[i]*.5,px=x0[i]-v/length*half,pz=z0[i]+u/length*half
      const p=near?nearest(points,px,pz,near-9,near+9):nearest(points,px,pz)
      if(p.distance>6||u*p.dx+v*p.dz<.8*length*Math.hypot(p.dx,p.dz)){near=0;continue}
      near=p.i
      const along=chain[p.i-1]+p.t*(chain[p.i]-chain[p.i-1])
      const q=far?nearest(opposite,p.x,p.z,far-12,far+12):nearest(opposite,p.x,p.z)
      far=q.i
      // Hand over to the neighbouring sections before either list ends.
      const w=smooth(Math.min(along,last-along,q.i-1,opposite.length-1-q.i)/24)
      if(!w)continue
      // Between the fans of points every rail of the square is on its own.
      const plan=toPlan([p.x,p.z])[0],pair=smooth(Math.max(-80-plan,plan-53)/36)
      const width=Math.min(7.6,q.distance)*pair,n=Math.hypot(p.dx,p.dz)
      const old=[x[i],z[i],gap[i]]
      x[i]+=(p.x+p.dz/n*width*.5-x[i])*w
      z[i]+=(p.z-p.dx/n*width*.5-z[i])*w
      gap[i]+=(width-gap[i])*w
      if(w>.5)bed[i]=surface(path,p.t<.5?p.i-1:p.i,q.i)||bed[i]
      // After a change of route the train stays where it is. Fade out what
      // remains between the rail beneath it and the rail ahead.
      if(!rest&&s<from+60)rest={s,by:[old[0]-x[i],old[1]-z[i],old[2]-gap[i]]}
      if(!rest)continue
      const keep=1-smooth((s-rest.s)/30),{by}=rest
      x[i]+=by[0]*keep;z[i]+=by[1]*keep;gap[i]+=by[2]*keep
    }
  }
}
