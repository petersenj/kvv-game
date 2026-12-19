import { routeEdges,sample } from '../track/alignment.js'
import { turnsBack } from './berths.js'
import { routePlatforms } from './platform-routing.js'
import { hasRegionalPlatforms } from '../stations/regional/regional-platforms-data.js'
import { approachesYorckPoint, yorckPoint } from '../track/yorck.js'

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const cache=new Map()

// On an express working the next named stop can be much further along the
// very same track. That does not make the skipped stop a physical turnout.
function sharesTrack(a,b) {
  const d=Math.min(a.metres,b.metres)
  const tolerance=Math.min(32,Math.max(9,d*.027))
  for(let i=1;i<=9;i++){
    if(distance(sample(a,d*i/9),sample(b,d*i/9))>tolerance)return false
  }
  return true
}
function course(prev,id,to,key,prior){
  const ids=prev?[prev,id,to]:[id,to]
  const regional=hasRegionalPlatforms({id})
  // Include the previous approach to resolve the actual departure rail
  // at staggered platforms such as Grötzingen Oberausstraße.
  if(regional&&prior)ids.unshift(prior)
  const edges=routeEdges(ids,key)
  const platform=regional&&prev?routePlatforms(ids,key,edges,{}).get(ids.length-2):null
  const before=prev?edges.at(-2):null,after=edges.at(-1)
  const lead=before?.metres||0
  const entry=platform?.refs.length>1?lead-platform.entry:Infinity
  return {before,after,lead,end:lead+after.metres,regional,entry,
    at:d=>d<lead?sample(before,d):sample(after,d-lead)}
}
function sharedPoint(paths,selected){
  // The actual fork can lie before the nominal stopping point, for
  // example at Mühlburger Tor. Locate it along the common approach, so
  // changing destination cannot splice together two divergent streets.
  const lead=Math.min(...paths.map(p=>p.lead))
  const end=Math.min(...paths.map(p=>p.end),lead+480)
  let common=Math.max(0,lead-(selected.regional?1750:325))
  // Two platform tracks may stay less than 5 m apart for hundreds of
  // metres. On a shared surveyed approach, lock the route before the
  // first split, including the 40 m blend in corridor().
  const sharedRail=selected.regional&&lead>100&&paths.every(p=>
    distance(p.at(0),selected.at(0))<.35)
  if(sharedRail)common=0
  const tolerance=sharedRail?.55:5.3
  for(let d=common;d<end;d+=3){
    const points=paths.map(p=>p.at(d))
    if(points.some((p,i)=>points.some((q,j)=>i<j&&distance(p,q)>tolerance)))break
    common=d
  }
  // Choose the destination before a platform choice can commit the
  // train to an incompatible approach (e.g. Wörth tracks 4 and 5).
  if(common<lead)common=Math.min(common,...paths.map(p=>p.entry))
  return Math.round(common-selected.lead-(sharedRail?50:20))
}
export function approachOptions(prev,id,to,choices,key,prior){
  if(choices.length<2)return {options:choices,point:0}
  // Both platforms already lie beyond the switch when a trip starts here.
  if(id==='k41'&&!prev&&(to==='k44'||to==='k1101'))
    return {options:choices.filter(o=>o.id===to),point:0}
  // The two halves of a combined high/low platform have different
  // distances to the same switch. Cache by pattern at these locations.
  const cacheKey=[hasRegionalPlatforms({id})?prior:null,prev,id,to,[prev,id,to].some(v=>['k89','k7','mu','k101','k105','k58','07334:1731'].includes(v))?key:''].join('/')
  if(cache.has(cacheKey))return cache.get(cacheKey)
  const chosen=course(prev,id,to,key,prior)
  const paths=[chosen],options=[]
  for(const opt of choices){
    if(opt.id===to){options.push(opt);continue}
    // Both arms of Harmonie serve the same city block. Linking them at
    // the next stop would reverse direction in the middle of the island.
    if(['08121:23','08121:24'].includes(prev)&&['08121:23','08121:24'].includes(opt.id))continue
    if(id==='08121:1123'&&prev&&prev!=='08121:3032'&&opt.id!=='08121:3032')continue
    if(id==='k3'&&prev&&['go','k401'].includes(prev)===['go','k401'].includes(opt.id))continue
    // Both halves of Tullastraße share a platform. An alternate service
    // number can move its stopping mark by 72 m without creating a fork.
    // Keep only paths that continue through the platform in this direction.
    if(id==='k7'&&prev&&['go','k624','k7n'].includes(prev)===['go','k624','k7n'].includes(opt.id))continue
    const way=course(prev,id,opt.id,opt.services[0],prior)
    if(turnsBack(way.before,way.after))continue
    if(prev){
      const d=Math.min(110,way.lead,way.after.metres)
      if(distance(way.at(way.lead-d),way.at(way.lead+d))<d*.65)continue
    }
    if(!prev){
      const d=Math.min(23,way.end,chosen.end)
      if(distance(way.at(d),chosen.at(d))>9)continue
    }
    if(paths.some(p=>sharesTrack(p.after,way.after)))continue
    paths.push(way)
    options.push(opt)
  }
  const yorck=id==='k41'&&approachesYorckPoint(prev)
  let point=options.length<2?0:yorck?yorckPoint:sharedPoint(paths,chosen)
  if(id==='de:k9021:1:1')point-=29
  if(id==='kr'&&['py','ka'].includes(to))point=407
  if(id==='py'&&['kr','ka'].includes(to))point=16
  if(id==='k89'&&prev==='k98')point=59
  if(id==='k58'&&(prev==='k51'||prev==='k51w'))point=-142
  // The Schillerstraße approach has already straightened by the switch.
  // Its stop-to-stop bearing would incorrectly signal a left turn.
  const result={point,options:yorck?options.map(o=>o.id==='k44'?{...o,yaw:0}:o):options}
  cache.set(cacheKey,result)
  return result
}
