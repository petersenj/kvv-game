// The junction at Mühlburger Tor. The pair along Kaiserallee is straight
// from the tunnel ramp to the far end of the platforms. Two curves join
// it from the platforms in Grashofstraße, one from each side.
// Farther west, a third one leaves Kaiserallee for Schillerstraße.
// Smoothing pulls the curves off their rails, and a line from the tunnel is
// not matched with the surveyed pair at all. Fit every line to the pair.
// Each rail is listed away from the city, or from Kaiserallee.
// © OpenStreetMap contributors, 2026-12-24, EPSG:25832.
const platforms={
  west:[[-997.09,-930.18],[-998.75,-910.54],[-999.91,-896.78],[-1001.92,-868.53],[-1003.93,-840.29]],
  east:[[-1000.34,-930.98],[-1001.88,-910.78],[-1003.95,-883.63],[-1006.02,-856.48],[-1006.79,-847.05],
    [-1007.22,-841.91]]
}
const arrive=platforms.west.slice().reverse(),depart=platforms.east.slice().reverse()
const branches={
  // The two rails out of the tunnel, and on along Kaiserallee.
  straight:[
    [[-909.1,-806.62],[-931.46,-808.02],[-955.61,-809.33],[-972.19,-809.58],[-988.08,-809.76],
      [-1008.37,-810.7],[-1021.94,-810.92],[-1030.89,-811.22],[-1044.2,-812.3],[-1062.01,-813.59],
      [-1101.54,-816.42],[-1141.57,-819.4],[-1166.48,-821.37],[-1216.29,-825.3],[-1230.53,-826.62],
      [-1258.89,-828.75],[-1288.25,-830.96]],
    [[-900.93,-802.82],[-931.37,-804.68],[-955.73,-805.63],[-978.85,-806.7],[-1008.19,-807.7],
      [-1030.99,-808.41],[-1051.52,-809.53],[-1064.3,-810.3],[-1101.54,-813.03],[-1141.71,-815.97],
      [-1152.32,-816.75],[-1220.3,-822.44],[-1230.76,-823.3],[-1259.12,-825.45],[-1294.08,-828.09]]
  ],
  city:[
    [[-909.1,-806.62],[-931.46,-808.02],[-955.61,-809.33],[-972.19,-809.58],[-978,-810.34],
      [-982.93,-811.43],[-986.31,-812.33],[-989.51,-813.73],[-993.17,-815.9],[-996.8,-818.82],
      [-999.08,-821.47],[-1000.52,-823.72],[-1001.91,-826.81],[-1002.76,-829.93],[-1003.39,-832.73],...arrive],
    [[-900.93,-802.82],[-931.37,-804.68],[-955.73,-805.63],[-978.85,-806.7],[-985.04,-807.59],
      [-988.39,-808.26],[-992.72,-809.89],[-995.66,-811.79],[-998.22,-813.75],[-1000.56,-816.12],
      [-1002.96,-818.67],[-1004.53,-821.78],[-1006.23,-826.07],[-1007.02,-830.22],[-1007.34,-837.46],...depart]
  ],
  west:[
    [[-1101.54,-813.03],[-1064.3,-810.3],[-1051.52,-809.53],[-1037.33,-809.02],[-1030.51,-809.69],
      [-1025.24,-810.16],[-1021.94,-810.92],[-1017.38,-813.33],[-1013.19,-816.37],[-1010.76,-818.68],
      [-1008.65,-821.47],[-1006.23,-826.07],[-1005.13,-830.09],[-1004.92,-832.68],...arrive],
    [[-1101.54,-816.42],[-1062.01,-813.59],[-1044.2,-812.3],[-1036.81,-812.85],[-1030.17,-813.63],
      [-1025.95,-814.61],[-1020.9,-817.02],[-1017.98,-818.94],[-1015.52,-821.43],[-1013.74,-823.32],
      [-1011.89,-826.8],[-1009.91,-830.41],[-1008.49,-835.74],...depart]
  ],
  // The turn from Kaiserallee towards Schillerstraße.
  schiller:[
    [[-1230.53,-826.62],[-1258.89,-828.75],[-1288.25,-830.96],[-1317.61,-833.16],[-1324.88,-833.76],
      [-1330.88,-833.76],[-1334.56,-833.43],[-1339.59,-831.73],[-1341.81,-830.61],[-1345.51,-828.04],
      [-1347.71,-825.88],[-1350.43,-822.54],[-1352.29,-818.48],[-1354.28,-809.58],[-1354.92,-804.52],
      [-1356.06,-794.86],[-1358.86,-771.03],[-1361.67,-747.19]],
    [[-1230.76,-823.3],[-1259.12,-825.45],[-1294.08,-828.09],[-1316.88,-829.81],[-1323.25,-830],
      [-1330.05,-829.54],[-1334.2,-828.43],[-1338.22,-826.56],[-1340.07,-825.54],[-1342.65,-823.17],
      [-1345,-820.82],[-1347.08,-818],[-1350.58,-810.53],[-1351.79,-805.18],[-1352.34,-801.45],
      [-1354.97,-777.91],[-1357.59,-754.38],[-1360.22,-730.84]]
  ]
}

const clip=t=>Math.max(0,Math.min(1,t))
const smooth=t=>{t=clip(t);return t*t*(3-2*t)}
function nearest(path,x,z){
  let best={distance:Infinity}
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],dx=path[i][0]-a,dz=path[i][1]-b
    const t=clip(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)),u=a+t*dx,v=b+t*dz
    const distance=Math.hypot(x-u,z-v)
    if(distance<best.distance)best={distance,i,t,x:u,z:v,dx,dz}
  }
  return best
}
// Sample the rail every metre and ease the angles between survey nodes.
function resample(path){
  const points=[path[0]]
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],n=Math.ceil(Math.hypot(u-a,v-b))
    for(let k=1;k<=n;k++)points.push([a+(u-a)*k/n,b+(v-b)*k/n])
  }
  return points.map((_,i)=>{
    const r=Math.min(4,i,points.length-1-i),part=points.slice(i-r,i+r+1)
    return [0,1].map(k=>part.reduce((sum,p)=>sum+p[k],0)/part.length)
  })
}
// A tram from the west turns on the ring at Kaiserplatz. The complete run
// from one platform to the other is a single rail, before and after the stop.
function fitLoop(stop,x,z,gap,from){
  const {arrive,link,leave}=stop.loop
  const path=[...arrive.slice().reverse(),...link.slice(1),...leave.slice(1)]
  const chain=[0]
  for(let i=1;i<path.length;i++)
    chain.push(chain[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
  const end=chain.at(-1),mark=chain[arrive.length-1+(stop.index?0:link.length-1)]
  let j=1
  const at=d=>{
    while(j>1&&chain[j-1]>d)j--
    while(j<chain.length-1&&chain[j]<d)j++
    const t=(d-chain[j-1])/(chain[j]-chain[j-1]),[a,b]=path[j-1]
    return [a+t*(path[j][0]-a),b+t*(path[j][1]-b)]
  }
  for(let s=Math.ceil(stop.pos-mark);s<=stop.pos-mark+end;s++){
    const i=600+s,d=s-stop.pos+mark
    if(s<from||i<0||i>=x.length)continue
    // Ease the angles between survey nodes without cutting the curve.
    const r=Math.min(3,Math.floor(d),Math.floor(end-d))
    let u=0,v=0
    for(let k=-r;k<=r;k++){const p=at(d+k);u+=p[0];v+=p[1]}
    const w=smooth(Math.min(d,end-d)/25)*(Number.isFinite(from)?smooth((s-from)/30):1)
    x[i]+=(u/(2*r+1)-x[i])*w
    z[i]+=(v/(2*r+1)-z[i])*w
    gap[i]*=1-w
  }
}
const cache=new Map()
function centreLine(name){
  if(cache.has(name))return cache.get(name)
  const [a,b]=branches[name].map(resample),points=[],gaps=[]
  for(const [x,z] of a){
    const p=nearest(b,x,z)
    points.push([(x+p.x)*.5,(z+p.z)*.5])
    gaps.push(p.distance)
  }
  const chain=[0]
  for(let i=1;i<points.length;i++)
    chain.push(chain[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]))
  const result={points,gaps,chain}
  cache.set(name,result)
  return result
}

const west=id=>id==='k40'||id==='k41'
function branchOf(stop,id){
  if(id==='k7003')return
  return stop.north?(west(id)?'west':'city'):'straight'
}
// Runs after the route smoothing. The Kaiserplatz ring follows, with one
// rail per direction. Fades into the tunnel ramp and the next stops.
export function fitMuehlburgerTor(service,x,z,gap,from=-Infinity){
  for(const stop of service.stops){
    if(stop.id!=='mu')continue
    const prev=service.ids[stop.index-1],next=service.ids[stop.index+1]
    // From Grashofstraße, the other neighbour determines the curve.
    const before=prev&&branchOf(stop,prev),after=next&&branchOf(stop,next)
    // With a loop, only the turn to Schillerstraße has two running rails.
    const names=stop.loop?[]:[before||after,after||before]
    const turns=[prev==='k40',next==='k40']
    // Compare headings on the path as it was, not on its fitted part.
    const x0=x.slice(),z0=z.slice()
    let rest
    if(stop.loop)fitLoop(stop,x,z,gap,from)
    for(let d=-330;d<=330;d++){
      const s=stop.pos+d,i=600+s,side=d<0?0:1
      // Kaiserallee is straight and exact where the turn takes over.
      const name=turns[side]&&x[i]<-1260?'schiller':names[side]
      if(!name||s<from||i<2||i>=x.length-2)continue
      const {points,gaps,chain}=centreLine(name)
      const p=nearest(points,x[i],z[i])
      if(p.distance>5)continue
      // Never catch the other arm of the junction or a crossing street.
      const u=x0[i+2]-x0[i-2],v=z0[i+2]-z0[i-2]
      if(Math.abs(u*p.dx+v*p.dz)<.8*Math.hypot(u,v)*Math.hypot(p.dx,p.dz))continue
      const along=chain[p.i-1]+p.t*(chain[p.i]-chain[p.i-1])
      const w=smooth(Math.min(along,chain.at(-1)-along)/24)
      const old=[x[i],z[i],gap[i]]
      x[i]+=(p.x-x[i])*w
      z[i]+=(p.z-z[i])*w
      gap[i]+=(Math.max(2.94,gaps[p.i-1]+p.t*(gaps[p.i]-gaps[p.i-1]))-gap[i])*w
      // After a change of route the train stays where it is. Fade out what
      // remains between the rail beneath it and the rail ahead.
      // A turn may only meet its rail some metres after the points.
      if(!rest&&s<from+60)rest={s,by:[old[0]-x[i],old[1]-z[i],old[2]-gap[i]]}
      if(!rest)continue
      const keep=1-smooth((s-rest.s)/30),{by}=rest
      x[i]+=by[0]*keep;z[i]+=by[1]*keep;gap[i]+=by[2]*keep
    }
  }
}
