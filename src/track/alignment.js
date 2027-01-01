import {refinePaths} from '../network/junctions.js'
import {grashofPlatform,platformCode} from '../network/platform-codes.js'
import {terminalAt,terminalPaths} from '../network/terminal-rails.js'
import {surfaceAt} from '../network/city-street-rails.js'
import {tunnelPaths,straightenHall} from './tunnel-alignment.js'
import {designRamp} from './tunnel-grade.js'
import {fitMarket} from '../stations/tunnel/market-layout.js'
import {fitYorckPoint} from './yorck.js'
import {fitRampTracks} from './ramp-tracks.js'
import {fitMuehlburgerTor} from './muehlburger-tor.js'
import {fitHbfApproach} from './hbf-approach.js'
import {tramAnchor,tramContinuation} from '../stations/tram/station-anchors.js'
import {fitForecourt} from '../stations/hbf/plaza-survey.js'
import {padEnd} from './track-end.js'
import {lineProfiles,projectTramTail} from './tram-rails.js'
import {fitStreetJunctions} from './street-junctions.js'
import {fitCrossings} from './rail-crossings.js'
import {fitJunctionTurns,fitSingleTurns,fitStreetSwitches} from './junction-turns.js'
import raw from '../data/rail-data.json' with {type:'json'}

// Units are metres in ETRS89 / UTM 32N. The small local origin is also
// used by the building, road, vegetation and water tiles.
const lines=new Map()
const clip=t=>Math.max(0,Math.min(1,t))
const cubic=t=>t*t*(3-2*t)
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function measure(points){
  const chain=[0]
  for(let i=1;i<points.length;i++)chain.push(chain[i-1]+length(points[i-1],points[i]))
  const total=chain.at(-1), metres=Math.round(total)
  for(let i=1;i<points.length;i++)chain[i]*=metres/total
  return {points,chain,metres}
}
for(const [key,pts] of Object.entries(raw)){
  const [a,b]=key.split('/')
  const points=pts.filter((p,i)=>!i||length(p,pts[i-1])>.001)
  lines.set(key,measure(points))
  // The return from the Hallenbad switch uses a different running rail.
  // Never overwrite an explicit path with a reversed copy of its peer.
  const back=b+'/'+a
  if(!raw[back])lines.set(back,measure(points.slice().reverse()))
}
export const alignment=(a,b)=>lines.get(a+'/'+b)
export const distance=(a,b)=>alignment(a,b).metres

// Move a stop along the original surveyed polyline. A pair of staggered
// platforms may put the two train noses more than 100 m apart. Moving a
// common anchor in the map would bend the railway across the street.
function moveAnchor(paths,i,offset,other,id,continuation){
  const forward=offset>0
  const source=forward?i:i-1,dest=forward?i-1:i
  const path=paths[source]
  const out=path?(forward?path:path.slice().reverse()):(continuation||alignment(id,other).points)
  const edge=measure(out)
  const move=Math.min(Math.abs(offset),edge.metres-1)
  if(!(move>.1))return
  const p=sample(edge,move)
  const after=[p,...out.filter((_,k)=>edge.chain[k]>move+.01)]
  const before=[...out.filter((_,k)=>k>0&&edge.chain[k]<move-.01),p]
  if(path)paths[source]=forward?after:after.reverse()
  if(paths[dest])paths[dest]=forward?[...paths[dest],...before]:[...before.reverse(),...paths[dest]]
}
export function routeEdges(ids,key,selected={},patterns=[]) {
  const edges=ids.slice(1).map((id,i)=>alignment(ids[i],id))
  const paths=tunnelPaths(ids,terminalPaths(ids,refinePaths(ids,edges,key,selected,patterns),key,patterns,selected))
  for(let i=1;i<ids.length-1;i++){
    if(ids[i]==='08215:210'&&ids[i-1]==='special:leichtsand-siding')
      paths[i]=[paths[i-1].at(-1),...paths[i].slice(1)]
  }
  for(const [i,id] of ids.entries()){
    const a=ids[i-1],b=ids[i+1]
    // The two street platforms have adjoining high and low boarding
    // sections. Follow the actual platform suffix of the service here.
    // Grashofstraße uses a separate pair on the north branch.
    if(id==='mu'&&!terminalAt(ids,i,patterns[i]||key,selected[i])){
      const pattern=patterns[i]||key,high=platformCode(id,a,b,pattern)?.endsWith('b')
      const north=grashofPlatform(a,b,pattern)
      const toward=b||(north?(a==='k7003'?'eu':'k7003'):a==='k40'||a==='k41'?'eu':'k41')
      const offset=north?(toward==='k7003'?16:26):
        toward==='k40'||toward==='k41'?(high?102:20):(high?-62:21)
      const other=offset>0?toward:a||'k41'
      // The raw centroid is shared across both stops. At a terminal use
      // the same surveyed continuation as a train passing through.
      let out
      if(offset>0?!b:!a){
        const from=offset>0?a:b
        out=refinePaths([from,id,other],[alignment(from,id),alignment(id,other)],pattern,{})[1]
      }
      moveAnchor(paths,i,offset,other,id,out)
    }
    if(id==='k7'){
      const high=platformCode(id,a,b,patterns[i]||key).endsWith('b')
      const west=['go','k624','k7n'].includes(b)||(!b&&!['go','k624','k7n'].includes(a))
      if(west)moveAnchor(paths,i,high?-29:43,high?'k9':b||'go',id)
      else moveAnchor(paths,i,high?66:-6,high?b||'k9':'go',id)
    }
    if(id==='k101'){
      const code=platformCode(id,a,b,patterns[i]||key)
      const offset={'1b':50,'2b':-10,'1a':-20,'2a':61}[code]
      if(offset)moveAnchor(paths,i,offset,offset>0?b||'k103':a||'k103',id)
    }
    const anchor=tramAnchor(id,a,b,patterns[i]||key)
    if(anchor&&!terminalAt(ids,i,patterns[i]||key))moveAnchor(paths,i,anchor.offset,anchor.other,id)
    if(id==='k105')moveAnchor(paths,i,17,b||(a==='k104'?'k106':'k104'),id)
    if(id==='k7009')moveAnchor(paths,i,17,b||(a==='k12'?'k13':'k12'),id)
    // Both eastbound and northbound approaches use the western end of
    // the same staggered platform. The equal shift also covers short turns.
    if(id==='k507'&&(a==='k508'||a==='k64'||!a&&(b==='k603'||b==='k604'))){
      moveAnchor(paths,i,22,b||'k603',id)
    }
    if(id==='k606'&&(b==='k607'||!b&&a==='k605'))moveAnchor(paths,i,30,'k607',id)
    if(id==='k4494'){
      const north=b==='k4495'||a==='k4493'
      moveAnchor(paths,i,north?82:75,north?'k4495':'k4493',id)
    }
    if(id==='k1106'&&!terminalAt(ids,i,patterns[i]||key,selected[i])){
      const south=b==='k1105'||a==='k1110'
      moveAnchor(paths,i,south?-17:-60,south?'k1110':'k1105',id)
    }
    if(id==='08215:212'){
      const west=b==='08215:213'||a==='08215:210'
      moveAnchor(paths,i,west?72:52,west?'08215:213':'08215:210',id)
    }
    if(id==='k802'&&!terminalAt(ids,i,patterns[i]||key)){
      const west=b==='k10'||(!b&&a!=='k10')
      moveAnchor(paths,i,west?3:33,west?'k10':'k1510',id)
    }
    if(id==='k51s')moveAnchor(paths,i,17,b||(a==='k503'?'k51w':'k503'),id)
    if(id==='k84'&&!((!a||!b)&&(a||b)==='k98')){
      moveAnchor(paths,i,20,b||(a==='k83'?'k98':'k83'),id)
    }
    if(id==='k305'){
      const east=b==='k304'||a==='k306'
      moveAnchor(paths,i,east?-31:5,'k306',id)
    }
    // At Hübschstraße there is only a street-side stop pole. Stop the
    // front beside the pole, without centring an imaginary platform.
    if(id==='k505'){
      const east=b==='k603'||a==='k504'
      moveAnchor(paths,i,east?41:37,east?'k603':'k504',id)
    }
    // Keep both directions on the same station mark at reversals. Moving
    // just the outgoing arm there would create a U-turn under the vehicle.
    const crossing=id==='k3'||id==='k85'&&
      ([a,b].includes('k71')||[a,b].filter(v=>['k72','k83','k621'].includes(v)).length===1)||
      id==='k1101'&&[a,b].some(v=>v==='k41'||v==='k44')
    if(crossing&&b){
      moveAnchor(paths,i,17,b,id)
    }
    if(id==='08121:23'){
      const south=b==='08121:55'||a==='08121:31002'
      moveAnchor(paths,i,south?35:2,south?'08121:55':'08121:31002',id)
    }
  }
  return paths.map((points,i)=>edges[i].points===points?edges[i]:measure(points))
}
export function sample(edge,d) {
  const {chain,points}=edge
  let i=1,hi=chain.length-1
  while(i<hi){
    const mid=(i+hi)>>1
    if(chain[mid]<d)i=mid+1
    else hi=mid
  }
  const u=(d-chain[i-1])/(chain[i]-chain[i-1])
  const [x,z]=points[i-1]
  return [x+(points[i][0]-x)*u,z+(points[i][1]-z)*u]
}
export function azimuth(a,b,d=64) {
  const line=alignment(a,b)
  const [x,z]=line.points[0],[u,v]=sample(line,Math.min(d,line.metres))
  return Math.atan2(u-x,z-v)
}

// Surveyed start and end of the three open cuttings, from portal to street.
const cuttings={
  go:[[1622.34,-545.51],[1804.43,-491.18]],
  mu:[[-809.48,-798.92],[-931.42,-806.35]],
  au:[[338.21,242.02],[353.58,415.70]]
}
function project({points,chain},[x,z]){
  let s=0,best=Infinity
  for(let i=1;i<points.length;i++){
    const [u,v]=points[i-1],dx=points[i][0]-u,dz=points[i][1]-v
    const t=clip(((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz))
    const r=(x-u-t*dx)**2+(z-v-t*dz)**2
    if(r<best){best=r;s=chain[i-1]+(chain[i]-chain[i-1])*t}
  }
  return s
}
export function rampFor(a,b,edge){
  const down=a.surface
  const [mouth,street]=cuttings[down?a.id:b.id].map(p=>a.pos+project(edge,p))
  return designRamp(a,b,mouth,street)
}
// Normalised visibility only. The inside of the portal, the open
// cutting and the street retain the same thresholds at different depths.
export function rampLevel(r,s){
  const under=r.down?s>r.mouth:s<r.mouth
  const [a,b]=under?[r.inner,r.mouth]:[r.mouth,r.street]
  const t=clip((s-a)/(b-a)),k=11.5/Math.abs(r.street-r.inner)*Math.abs(b-a)
  return under ? 4.65*cubic(t)+k*t*t*(t-1)
               : 4.65+6.85*cubic(t)+k*t*(1-t)*(1-t)
}

// A speed advisory is based on the change of heading over a 60 m chord.
// Only touching bends on the same leg are joined.
export function bends(edge,stop,underground){
  if(edge.bends)return edge.bends.map(b=>({...b,start:b.start+stop.pos,leg:stop.index,underground}))
  const result=[]
  for(let s=14;s<edge.metres-10;s+=10){
    const [ax,az]=sample(edge,Math.max(0,s-30)),[x,z]=sample(edge,s)
    const [bx,bz]=sample(edge,Math.min(edge.metres,s+30))
    const change=Math.atan2(bx-x,z-bz)-Math.atan2(x-ax,az-z)
    const angle=Math.atan2(Math.sin(change),Math.cos(change))
    if(Math.abs(angle)<.11)continue
    const prev=result.at(-1)
    if(prev && prev.start+prev.length+15>=s && Math.sign(angle)===Math.sign(prev.angle)){
      prev.length=s+15-prev.start
      if(Math.abs(angle)>Math.abs(prev.angle))prev.angle=angle
    }else result.push({start:Math.max(0,s-15),length:30,angle})
  }
  edge.bends=result
  return bends(edge,stop,underground)
}
function smoothSamples(data,radius){
  const n=data.length,result=new Float64Array(n)
  let sum=0
  for(let i=-radius;i<radius;i++)sum+=data[Math.max(i,0)]
  for(let i=0;i<n;i++){
    sum+=data[Math.min(n-1,i+radius)]
    result[i]=sum/(2*radius+1)
    sum-=data[Math.max(0,i-radius)]
  }
  return result
}
// A shortened urban service may begin in a curve. Render the missing
// approach under the carriages as on a through service. Keep the actual
// stop coordinate, operating limits and all choices at the junction.
function extendTram(x,z,gap,bed,stops,stop,dir,count){
  if(stop.single||stop.turnback||stops[stop.index+dir])return
  const next=stops[stop.index-dir].id,other=tramContinuation(stop.id,next,stop.pattern)
  if(!other)return
  const ids=dir<0?[other,stop.id,next]:[next,stop.id,other]
  const edge=routeEdges(ids,stop.pattern)[dir<0?0:1]
  const n=Math.min(120,count,edge.metres),start=600+stop.pos
  const current=[x[start],z[start],gap[start],bed[start]]
  if(n<26||length(current,edge.points.at(dir<0?-1:0))>5.5)return
  for(let i=0;i<=n;i++){
    const k=start+i*dir,p=sample(edge,dir<0?edge.metres-i:i)
    x[k]=p[0];z[k]=p[1]
  }
  projectTramTail(x,z,gap,bed,stop,other,dir,n)
  x[start]=current[0];z[start]=current[1];gap[start]=current[2];bed[start]=current[3]
  const last=start+n*dir,a=last-dir*8
  const yaw=Math.atan2(x[last]-x[a],z[last]-z[a])
  const dx=Math.sin(yaw),dz=Math.cos(yaw)
  for(let i=1;i<=count-n;i++){
    const k=last+i*dir
    x[k]=x[last]+dx*i;z[k]=z[last]+dz*i
    gap[k]=gap[last];bed[k]=bed[last]
  }
}

export function corridor(service,old,from,active=service.first){
  const {stops,legs,end}=service,n=end+1202
  let low=stops[0],high=stops.at(-1)
  for(const stop of stops){
    if(!stop.turnback)continue
    if(stop.index<=active)low=stop
    else {high=stop;break}
  }
  let x=new Float64Array(n),z=new Float64Array(n)
  for(let l=0;l<legs.length;l++){
    const {points,chain,metres}=legs[l],base=stops[l].pos+600
    for(let i=1,d=0;i<points.length;i++){
      const [u,v]=points[i-1],dx=points[i][0]-u,dz=points[i][1]-v
      const step=1/(chain[i]-chain[i-1])
      const until=i===points.length-1?metres:Math.floor(chain[i])
      for(;d<=until;d++){
        const t=(d-chain[i-1])*step
        x[d+base]=u+t*dx;z[d+base]=v+t*dz
      }
    }
  }
  // Two cabs occupy opposite ends of a train at a reversing station.
  // Never smooth a 180° change or interpolate between those two cabs.
  const {gap,bed,solo}=lineProfiles(service,x,z)
  if(high.pos<end){
    const last=legs[high.index-1].points.at(-1)
    x[high.pos+600]=last[0];z[high.pos+600]=last[1]
  }
  gap.fill(gap[low.pos+600],low.index?low.pos+285:0,low.pos+600)
  gap.fill(gap[high.pos+600],high.pos+601,high.pos<end?high.pos+916:gap.length)
  if(low.index)padEnd(x,z,stops[0],-1,600+stops[0].pos)
  if(high.pos<end)padEnd(x,z,stops.at(-1),1,601)
  const begin=low.pos-padEnd(x,z,low,-1,low.index?315:600+low.pos)
  const finish=high.pos+padEnd(x,z,high,1,high.pos<end?315:601)
  extendTram(x,z,gap,bed,stops,low,-1,600)
  extendTram(x,z,gap,bed,stops,high,1,601)
  fitStreetJunctions(service,x,z,gap,bed)
  // Remove kinks at multi-platform stop anchors without moving the route
  // away from the mapped side streets or across the adjoining blocks.
  const blur=a=>smoothSamples(smoothSamples(a,10),8)
  const spacing=smoothSamples(blur(gap),5)
  x=blur(x);z=blur(z)
  for(const stop of stops)if(!stop.surface)straightenHall(x,z,stop)
  x=smoothSamples(x,5);z=smoothSamples(z,5)
  fitForecourt(service,x,z,spacing)
  fitCrossings(service,x,z,spacing,begin,finish)
  fitJunctionTurns(x,z,spacing)
  fitStreetSwitches(x,z,spacing)
  fitSingleTurns(x,z,spacing)
  // Corrections ahead of a newly set switch must not move any track under
  // the train. Preserve the approach, including its original tangents.
  if(old&&Number.isFinite(from)){
    const max=Math.min(n,old.east.length,Math.floor(from)+643)
    for(let i=0;i<max;i++){
      const t=cubic(clip((i-from-602)/40))
      x[i]=old.east[i]*(1-t)+x[i]*t
      z[i]=old.north[i]*(1-t)+z[i]*t
      spacing[i]=old.spacing[i]*(1-t)+spacing[i]*t
      if(t<.5){bed[i]=old.bed[i];solo[i]=old.solo?.[i]??0}
    }
  }
  fitMarket(service,x,z)
  fitYorckPoint(service,x,z,spacing,from)
  fitMuehlburgerTor(service,x,z,spacing,from)
  const {headings,oneWay}=fitRampTracks(service,x,z,spacing,bed,from)
  fitHbfApproach(service,x,z,spacing,bed,from)
  const yaw=new Float64Array(n)
  for(let i=0;i<n;i++){
    const l=Math.max(0,i-2),r=Math.min(n-1,i+2)
    yaw[i]=Math.atan2(x[r]-x[l],z[l]-z[r])
  }
  for(const [i,a,w] of headings)yaw[i]+=Math.atan2(Math.sin(a-yaw[i]),Math.cos(a-yaw[i]))*w
  if(Number.isFinite(from)&&old?.oneWay?.some(([a,b])=>from>a-60&&from<b+60)){
    // Those headings belong to the rail under the train. Keep them as well.
    const max=Math.min(n,old.yaw.length,Math.floor(from)+643)
    for(let i=0;i<max;i++){
      const d=yaw[i]-old.yaw[i],t=cubic(clip((i-from-602)/40))
      yaw[i]=old.yaw[i]+Math.atan2(Math.sin(d),Math.cos(d))*t
    }
  }
  // Classify the actual running rail after the last alignment correction.
  for(let k=0;k<n;k++){
    const offset=.5*spacing[k]
    bed[k]=surfaceAt(x[k]+offset*Math.cos(yaw[k]),z[k]+offset*Math.sin(yaw[k]),bed[k])
  }
  return {east:x,north:z,yaw,spacing,bed,solo,oneWay,low:low.index,high:high.index,begin,finish}
}
