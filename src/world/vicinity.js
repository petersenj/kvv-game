import { lines,stations,makeService } from '../network/network.js'
import { Track } from '../track/track.js'
import { alignment } from '../track/alignment.js'
import { regionalSurvey } from '../stations/regional/regional-platforms-data.js'
import { grashofPlatform } from '../network/platform-codes.js'

// One GTFS station area can contain several platforms on distinct arms
// of a junction. Never use an opposite arm's platform to board the train.
export function siteKey(ids,i,key=''){
  const id=ids[i],a=ids[i-1],b=ids[i+1]
  const has=q=>q===a||q===b
  switch(id){
    case 'mu':return grashofPlatform(a,b,key)?'mu-n':'mu-w'
    case 'k84':return (!a||!b)&&has('k98')?'k84-loop':'k84-through'
    case 'k605':return (!a||!b)&&has('k604')?'k605-loop':'k605-through'
    case 'k3':return has('go')?'k3-s':'k3-n'
    case 'k85':return has('k71')||!a&&!b||has('k72')?'k85-w':'k85-s'
    case 'k1101':return has('k1103')?'k1101-n':'k1101-w'
    case 'k603':
      if(has('k505')||(!a||!b)&&has('k602'))return 'k603-w'
      if(has('k604')&&has('k507'))return 'k603-se'
      if(has('k604'))return 'k603-s'
      return has('k507')?'k603-e':'k603-n'
    default:return id
  }
}

// Stations come into view at their radius. Preparing them starts earlier,
// but still inside the distance at which a passed one is let go.
export const siteLead=60
const centres={
  'k605-loop':[-1568.04,371.91],
  'mu-n':[-1004.3,-875.2],'mu-w':[-1140.6,-818.2],
  'k3-n':[1454.3,-661.3],'k3-s':[1457.4,-600.4],
  'k85-s':[879.9,-203.8],'k85-w':[792.7,-276.6],
  'k1101-w':[-1739.1,-1335.2],'k1101-n':[-1689,-1389.4],
  'k603-s':[-1498.3,-215.8],'k603-e':[-1437.3,-246.3],'k603-w':[-1591,-270.6],
  'k603-se':[-1457.45,-184.95]
}

const tile=(x,z)=>x*65536+z
const cell=x=>Math.floor(x/512)
const sites=new Map(),index=new Map()
for(const line of lines)for(const ids of [line.stops,line.back]){
  for(const [i,id] of ids.entries()){
    if(!stations[id].surface||stations[id].technical||id==='k89')continue
    const key=siteKey(ids,i,line.id)
    if(key==='k603-n')continue
    const score=(line.id.includes(' ')?2:0)+(!i||i===ids.length-1?1:0)
    if(sites.get(key)?.score<=score)continue
    const position=centres[key]||regionalSurvey(stations[id])?.origin||
      alignment(id,ids[i+1]||ids[i-1]).points[0]
    const [x,z]=position
    const radius=id==='k90'?492:id==='k801'?390:regionalSurvey(stations[id])?285:213
    sites.set(key,{key,id,x,z,i,line,ids,radius,score})
  }
}
for(const site of sites.values()){
  const {x,z}=site,radius=site.radius+siteLead
  for(let i=cell(x-radius);i<=cell(x+radius);i++)for(let j=cell(z-radius);j<=cell(z+radius);j++){
    const k=tile(i,j)
    if(!index.has(k))index.set(k,[])
    index.get(k).push(site)
  }
}
export function localSites(f){
  return (f.level??f.y)<7?[]:index.get(tile(cell(f.x),cell(f.z)))||[]
}
export function canShow(site,track,active){
  if(active.has(site.key))return false
  if(!['k85','k603'].includes(site.id))return true
  const {ids}=track.route
  const i=ids.indexOf(site.id)
  if(i<0)return true
  const has=v=>ids[i-1]===v||ids[i+1]===v
  // The return curve of the E service runs through the landing of the
  // northern platform. Keep it out of the selected alignment.
  if(site.key==='k85-s'&&has('k621'))return false
  if(site.id==='k603'&&siteKey(ids,i)==='k603-n')return false
  return true
}
export function sceneryService(site){
  const {i,line}=site
  const start=Math.max(0,i-1),ids=site.ids.slice(start,i+2)
  const service=makeService(ids,line.id)
  const track=new Track(service,null,undefined,i-start)
  const stop=service.stops[i-start]
  stop.background=true
  return {service,track,stop}
}

// Track chunks can be within view across a bend even if they are far
// away by rail. Index them once per route, including both ends of a loop.
const cache=new WeakMap()
export function sectionsNear(track,s,f){
  const chunk=Math.floor(s/48),wanted=new Set()
  for(let i=chunk-5;i<=chunk+6;i++){
    if(i*48<track.finish&&(i+1)*48>track.begin)wanted.add(i)
  }
  if((f.level??f.y)<4.64)return wanted
  let bins=cache.get(track)
  if(!bins){
    bins=new Map()
    for(let i=Math.floor(track.begin/48);i*48<track.finish;i++){
      const m=i*48+24
      if(track.level(m)<4.64)continue
      const {x,z}=track.frame(m),key=tile(cell(x),cell(z))
      if(!bins.has(key))bins.set(key,[])
      bins.get(key).push({i,x,z})
    }
    cache.set(track,bins)
  }
  for(let i=cell(f.x-260);i<=cell(f.x+260);i++)for(let j=cell(f.z-260);j<=cell(f.z+260);j++){
    const candidates=bins.get(tile(i,j))
    if(!candidates)continue
    for(const c of candidates)if(!wanted.has(c.i)&&(f.x-c.x)**2+(f.z-c.z)**2<=260**2)wanted.add(c.i)
  }
  return wanted
}
