import { clampToStart as clamp } from '../shared/math.js'
import spans from '../data/berths.json' with {type:'json'}
import labels from '../data/berth-labels.json' with {type:'json'}
import {measure,sample} from '../track/alignment.js'
import {continuation} from '../track/track-end.js'
import {regionalSurvey} from '../stations/regional/regional-platforms-data.js'

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const heading=(a,b)=>Math.atan2(b[0]-a[0],a[1]-b[1])
const curves=new Map()
export function stationTracks(id) {
  if(!curves.has(id))curves.set(id,(spans[id]??[]).map(([ref,p],i)=>{
    const assigned=Object.keys(labels[id]??{}).find(k=>labels[id][k]===i)
    if(assigned&&(!ref||id==='08215:31005'||id==='08215:32007'))ref=assigned
    return {ref,forward:measure(p),reverse:measure(p.slice().reverse())}
  }))
  return curves.get(id)
}

// Missing timetable track numbers must not give both directions the
// first platform in the file. Compare the rails abreast, since opposing
// platforms can be staggered or digitised in opposite directions.
export function rightHandTrack(id,dx,dz){
  const rows=stationTracks(id)
  if(rows.length!==2)return
  const [a,b]=rows.map(r=>r.forward)
  const mid=a.metres*.5,origin=sample(a,mid),near=closest(b,origin)
  const p=sample(b,near.at)
  const tangent=(rail,s)=>{
    const u=sample(rail,Math.max(0,s-6)),v=sample(rail,Math.min(rail.metres,s+6))
    return heading(u,v)
  }
  const angle=tangent(a,mid),along=Math.cos(angle-Math.atan2(dx,-dz))
  if(Math.abs(along)<.8||Math.abs(Math.cos(angle-tangent(b,near.at)))<.97)return
  const side=(p[0]-origin[0])*Math.cos(angle)+(p[1]-origin[1])*Math.sin(angle)
  if(Math.abs(side)<2.6||Math.abs(side)>12||near.d>Math.abs(side)+8)return
  return rows[side*along>0?1:0]
}
export function runningRef(id,code){
  const index=labels[id]?.[code]
  return normalizeRef(id,index===undefined?code:stationTracks(id)[index].ref)
}
export function surveyedRef(id,point,ref){
  // Calmbach has opposite numbering on its rail ways and its island
  // edges. Keep the two faces consistent with the physical boarding point.
  if(!labels[id]&&id!=='08235:420')return normalizeRef(id,ref)
  let best=2.4
  for(const s of stationTracks(id)){
    const d=closest(s.forward,point).d
    if(d<best){best=d;ref=s.ref}
  }
  return normalizeRef(id,ref)
}
export function runningPoint(id,ref,origin,next){
  if(!ref)return
  let best
  for(const {ref:label,forward:rail} of stationTracks(id)){
    if(ref!==normalizeRef(id,label)||rail.metres<25)continue
    const tangent=heading(rail.points[0],rail.points.at(-1))
    if(Math.abs(Math.cos(tangent-heading(origin,next)))<.74)continue
    const {at,d}=closest(rail,origin)
    if(d>230||best&&best.d<=d)continue
    best={d,point:sample(rail,clamp(at,4,rail.metres-4))}
  }
  return best?.point
}
export function normalizeRef(id,ref){
  if(id==='08215:31002'&&ref==='111')return '11'
  return ref?.split(';')[0].replace(/[a-c]$/,'')||''
}
export function validPlatform(id,ref){
  const key=normalizeRef(id,ref)
  const labeled=stationTracks(id).filter(s=>s.ref&&s.forward.metres>22)
  return !key||!labeled.length||labeled.some(s=>normalizeRef(id,s.ref)===key)
}
export function closest(edge,point){
  const {points,chain}=edge
  let d=Infinity,at=0
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],a=points[i][0]-x,b=points[i][1]-z
    const t=clamp(((point[0]-x)*a+(point[1]-z)*b)/(a*a+b*b),0,1)
    const gap=Math.hypot(point[0]-x-t*a,point[1]-z-t*b)
    if(gap<d){at=chain[i-1]+t*(chain[i]-chain[i-1]);d=gap}
  }
  return {d,at}
}
function outward(edge,incoming){
  return incoming?measure(edge.points.slice().reverse()):edge
}
function trim(points){
  return points.filter((p,i)=>!i||dist(p,points[i-1])>.015)
}
// Use the actual track through the full length of a platform. Outside
// that span, rejoin the incoming/outgoing surveyed approach in travel order.
function splice(track,start,edge,incoming,station){
  let paved=incoming?measure(track.points.slice().reverse()):track
  const at=incoming?track.metres-start:start
  // Follow the same rail to the far end of neighbouring islands, too.
  // Otherwise a blend from the end of a staggered platform can cut a
  // different, longer platform in half.
  const [x,z]=paved.points.at(-1),[ox,oz]=station.origin
  const angle=heading(sample(paved,paved.metres-6),[x,z])
  const dx=Math.sin(angle),dz=-Math.cos(angle)
  let need=0
  for(const p of station.platforms)for(const [a,b] of p.outline){
    need=Math.max(need,(ox+a-x)*dx+(oz+b-z)*dz)
  }
  // When the fitted end already lies on a connected route, follow its
  // selected switch. Extending the straightest track at Ubstadt would
  // run along the unrelated island before cutting across the junction.
  if(need>5&&edge.metres>need+paved.metres-at+65&&closest(edge,[x,z]).d>.30){
    const tail=continuation(x,z,dx,dz,need+22)
    if(tail.length){
      const extra=measure([[x,z],...tail])
      const run=Math.min(need+20,extra.metres)
      if(run>1)paved=measure(trim([...paved.points,...tail.filter((_,i)=>extra.chain[i+1]<run),sample(extra,run)]))
    }
  }
  const end=paved.points.at(-1),join=closest(edge,end)
  const offset=clamp(join.d*6+5,9,83)
  const cut=Math.min(join.at+offset,edge.metres-2)
  const points=[sample(paved,at)]
  if(at<paved.metres){
    for(let i=1;i<paved.points.length;i++){
      if(paved.chain[i]>at+.02)points.push(paved.points[i])
    }
  }else if(at>paved.metres+.01){
    // A very short stop may place the nose just beyond the platform.
    const extra=at-paved.metres
    if(join.at+extra>cut-2)points.length=1
  }
  if(join.at>edge.metres-9)return null
  const tail=sample(edge,cut)
  const mid=points.at(-1)
  if(dist(mid,tail)>3){
    const from=Math.max(at,paved.metres)
    const len=dist(mid,tail)
    const h0=heading(sample(paved,from-2),sample(paved,from))
    const h1=heading(sample(edge,cut-2),tail)
    const n=Math.max(2,Math.ceil(len/6))
    for(let j=1;j<n;j++){
      const t=j/n,w=t*t*(3-2*t),p=t*(1-t)*(1-t)*len,q=t*t*(t-1)*len
      points.push([mid[0]+(tail[0]-mid[0])*w+p*Math.sin(h0)+q*Math.sin(h1),
        mid[1]+(tail[1]-mid[1])*w-p*Math.cos(h0)-q*Math.cos(h1)])
    }
  }
  points.push(tail)
  for(let i=1;i<edge.points.length;i++)if(edge.chain[i]>cut+.05)points.push(edge.points[i])
  return measure(trim(incoming?points.reverse():points))
}
export function turnsBack(a,b){
  if(!a||!b)return false
  const angle=heading(sample(a,a.metres-24),a.points.at(-1))-heading(b.points[0],sample(b,24))
  const cosine=Math.cos(angle)
  if(cosine<-.77)return true
  // Diverging lines at a common station can have their end points on
  // different platforms. Compare both approaches beyond the platform
  // fan too, before splicing the actual stopping track into the route.
  if(cosine>-.45)return false
  const look=Math.min(105,a.metres,b.metres)
  return dist(sample(a,a.metres-look),sample(b,look))<look*.58
}

export function fitBerth(id,legs,i,item){
  const a=legs[i-1],b=legs[i],ref=normalizeRef(id,item?.ref)
  const origin=a?.points.at(-1)||b.points[0]
  const before=a&&outward(a,true)
  const reversal=turnsBack(a,b)
  // A line splitting at the far end of an island may use a different
  // platform from the feed centroid. Look past that offset on reversals.
  const approach=reversal?Math.min(110,before.metres):30
  const h=a?heading(sample(before,approach),origin):heading(origin,sample(b,30))
  let best
  for(const candidate of stationTracks(id)){
    const label=normalizeRef(id,candidate.ref)
    if(ref&&label&&label!==ref)continue
    const tangent=heading(candidate.forward.points[0],candidate.forward.points.at(-1))
    const match=Math.cos(tangent-h)
    if(Math.abs(match)<.67)continue
    const rail=match<0?candidate.reverse:candidate.forward
    const len=rail.metres
    const {at,d}=closest(rail,origin)
    if(d>145)continue
    // Keep an existing correctly placed stopping point. When it is near
    // the end, shift just enough for the front and back door pairs.
    // Reserve room for the tapered end of the platform behind the last door.
    const low=Math.min(38,Math.max(36,len-2)),high=len-1
    // At request stops shorter than the gap between the door pairs,
    // centre the first pair instead of stopping between the two pairs.
    const center=len/2+(len<22?8.125:18.5)
    // At Schloss Rüppurr the articulated section of the western platform
    // leaves a break between the two stopping areas. Use the complete
    // upstream section so all five low-floor doorways face the platform.
    const target=id==='k1207'&&label==='2'?44:reversal?at+18.5:at
    const nose=high<low?center:clamp(target,low,high)
    const arrival=sample(rail,nose)
    const departure=sample(rail,reversal?nose-37:nose)
    const change=dist(arrival,origin)
    const u=closest(before||b,rail.points[0]),v=closest(b||before,rail.points[reversal?0:rail.points.length-1])
    const p0=a?u.d:0,p1=b?v.d:0
    const cost=d+Math.min(80,change)*.13+(p0+p1)*.86+Math.max(0,51-len)*1.25+
      (1-Math.abs(match))*18+(ref&&ref!==label?18:0)
    if(best&&best.cost<=cost)continue
    // The projected join must point out of the platform, away from the stop.
    if(a&&u.at<=2&&dist(origin,rail.points[0])>12&&d<5)continue
    if(b&&v.at<=2&&dist(origin,rail.points.at(-1))>12&&d<5&&!reversal)continue
    best={rail,nose,cost,ref:label||ref,arrival,departure}
  }
  if(!best)return
  const {rail,nose}=best
  const station=regionalSurvey({id})
  const incoming=a&&splice(rail,nose,before,true,station)
  const outgoing=b&&(reversal?splice(measure(rail.points.slice().reverse()),rail.metres-nose+37,b,false,station):
    splice(rail,nose,b,false,station))
  if((a&&!incoming)||(b&&!outgoing))return
  if(a)legs[i-1]=incoming
  if(b)legs[i]=outgoing
  return {ref:best.ref,turnback:reversal,rail,nose}
}
