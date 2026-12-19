import { hasRegionalPlatforms,doorRelease } from '../stations/regional/regional-platforms-data.js'
import { coupledVehicle,regionalVehicle } from '../vehicles/vehicle-layout.js'
import { stationProfiles } from '../stations/tram/station-profile.js'
import { toPlan } from '../stations/hbf/plaza-survey.js'
import { plazaSections } from '../stations/hbf/plaza-platforms.js'
import { bayBounds } from '../stations/tunnel/station-tunnel-plan.js'
import signalData from '../data/rail-signals-data.json' with {type:'json'}

// Durations in simulation seconds, shared by the driver, passengers and sound.
export const doorDuration = 1.15
export const dwell = 3.5
export const stopZone=7
export const earlyStop=15
export const stopBoardLead=2.21
const s1Boards=new Set(['k1103','k1104','k1105','k1106','k1110','k1111','k1114','k1115',
  '08215:1124','08215:1120','08215:1122','08215:1123','08215:1131','08215:1132',
  '08215:1133','08215:1151','08215:1152','08215:1153','08215:1154','08215:1155',
  '08215:1156','08215:1157'])
const reviewedBoards=new Set([
  'k7003','k5','k8','k12','k7009','k40','k602',
  '08121:31002','08121:31001','08121:31003','08121:31004','08121:31501',
  'k231','k3102','k233','k3301','k3013','08215:1902','08215:1903',
  '08215:32030','08215:32031','08215:1906','08215:32033','08215:32704','08215:32743',
  '08215:33079','08215:32052','08215:32296',
  'k203','k204','k205','k206','k209','08215:210','08215:212','08215:213',
  '08215:214','08215:215','08215:217','08215:218','08215:219','08215:220',
  '08215:1500','08215:1501',...s1Boards])

// Each pair is a reviewed approach; null means that length needs an estimate.
// The IDs are OSM nodes from the bundled signal snapshot, not inferred positions.
const surveyedBoards={
  'k1110':[{single:4433086059,coupled:4433086059}],
  'k1111':[{single:12909787926,coupled:12909787926},{single:12909787912,coupled:12909787912}],
  'k1114':[{single:12922888992,coupled:12922888992}],
  'k1115':[{single:12927976094,coupled:12927976094},{single:4434071429,coupled:5200884119}],
  '08215:1124':[{single:12985787615,coupled:12985800758}],
  '08215:1120':[{single:12966941155,coupled:1656875634},{single:5109192552,coupled:5109192552}],
  '08215:1122':[{single:5109192563,coupled:5109192563},{single:12966870963,coupled:12966870962}],
  '08215:1123':[{single:5109192572,coupled:5109192572},{single:12974152621,coupled:null}],
  '08215:1131':[{single:12987893975,coupled:12987893974},{single:5109192580,coupled:5109192581}],
  '08215:1132':[{single:12988012092,coupled:12988012092},{single:12988012099,coupled:12988012099}],
  '08215:1133':[{single:4580140310,coupled:4580140310},{single:12809499468,coupled:12988135161}],
  '08215:1151':[{single:12966255613,coupled:12966255620,extra:[9463461838]},
    {single:12966255618,coupled:12966255618}],
  '08215:1152':[{single:12971443003,coupled:12971443002},{single:12966252586,coupled:12966252586}]
}
const surveyedIds=new Set(Object.values(surveyedBoards).flatMap(groups=>
  groups.flatMap(({single,coupled,extra=[]})=>[single,coupled,...extra])).filter(Boolean))
const surveyedSites=new Map(signalData.items.filter(row=>surveyedIds.has(row[0])).map(row=>[row[0],row]))
const sourceCache=new WeakMap()
// Switching to the Sprint reuses the Track but changes which H board applies.
const singleBoards=new WeakMap(),coupledBoards=new WeakMap()

export function platformSignalZ(profile){
  return profile.signOnly?null:profile.signalZ??profile.minZ+1.18
}

function sourcePosition(track,stop,id){
  if(!id)return null
  const row=surveyedSites.get(id)
  if(!row)throw Error('Missing reviewed stop-board source '+id)
  const [,x,z,angle,,,kind]=row
  const c=Math.cos(angle/10000),b=Math.sin(angle/10000)
  let best=Infinity,at=0
  for(let d=-125;d<=125;d++){
    const f=track.frame(stop.pos+d)
    if(f.c*c+f.b*b<.95)continue
    const distance=Math.hypot(f.x-x/100,f.z-z/100)
    if(distance<best){best=distance;at=d}
  }
  if(best>1.5)return null
  const f=track.frame(stop.pos+at)
  at+=(x/100-f.x)*f.b-(z/100-f.z)*f.c
  return {id,kind,offset:at-stopBoardLead}
}

export function stopBoardSources(track,stop){
  const groups=surveyedBoards[stop.id]
  if(!groups||track.route.rail||stop.technical||stop.virtual)return null
  let cache=sourceCache.get(track)
  if(!cache)sourceCache.set(track,cache=new Map())
  if(cache.has(stop))return cache.get(stop)
  let result=null
  for(const group of groups){
    const single=sourcePosition(track,stop,group.single)
    const coupled=group.single===group.coupled?single:sourcePosition(track,stop,group.coupled)
    if(!single&&!coupled)continue
    const extra=(group.extra||[]).map(id=>sourcePosition(track,stop,id)).filter(Boolean)
    result={single,coupled,sites:[single,coupled,...extra].filter(Boolean)}
    break
  }
  cache.set(stop,result)
  return result
}

export function estimatedBoardOffset(track,stop,profile){
  const active=profile||stationProfiles(track,stop,regionalVehicle(track.route)).active
  if(hasRegionalPlatforms(stop))return -active.minZ-2
  const signal=platformSignalZ(active)
  return signal===null?-active.minZ-2:-signal-stopBoardLead
}

export function stopBoardOffset(track,stop,profile){
  if(!reviewedBoards.has(stop.id)||track.route.rail&&s1Boards.has(stop.id)||stop.technical||stop.virtual)return null
  const coupled=coupledVehicle(track.route)
  const boardCache=coupled?coupledBoards:singleBoards
  let cache=boardCache.get(track)
  if(!cache)boardCache.set(track,cache=new Map())
  if(!cache.has(stop)){
    const sources=stopBoardSources(track,stop)
    const source=coupled?sources?.coupled:sources?.single
    cache.set(stop,source?.offset??estimatedBoardOffset(track,stop,profile))
  }
  return cache.get(stop)
}
export function stopTarget(track,stop){
  return track ? stop.pos+(stopBoardOffset(track,stop)??0) : stop.pos
}
export function atPlatform(stop,pos,free,track){
  if(!stop||stop.virtual)return false
  const remaining=stopTarget(track,stop)-pos
  return remaining>=-stopZone&&remaining<=(free&&!stop.technical?earlyStop:stopZone)
}

// The rear unit can extend past a street platform even at a perfect stop.
// Use the same boarding face as the renderer, with both edges of each sill
// inside the platform. Surveyed rail stations already test their polygons.
export function releaseAt(track,stop,pos,centers,side){
  if(hasRegionalPlatforms(stop)||stop.virtual||stop.technical)
    return doorRelease(track,stop,pos,centers,side)
  let onPlatform
  if(stop.id==='k89'){
    const rows=plazaSections(stop.railRef)
    onPlatform=z=>{
      const f=track.frame(pos-z)
      const [u]=toPlan([f.x,f.z])
      return u>=rows[0][0]&&u<=rows.at(-1)[0]
    }
  }else{
    const {minZ,maxZ}=stop.bay?bayBounds(stop.index>0?1:-1):stationProfiles(track,stop,regionalVehicle(track.route)).active
    onPlatform=z=>z+stop.pos-pos>=minZ&&z+stop.pos-pos<=maxZ
  }
  let mask=0
  for(const [i,d] of centers.entries())if(onPlatform(d-.62)&&onPlatform(d+.62))mask|=1<<i
  return mask
}
