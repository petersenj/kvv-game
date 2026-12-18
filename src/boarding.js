import { hasRegionalPlatforms,doorRelease } from './regional-platforms-data.js'
import { regionalVehicle } from './vehicle-layout.js'
import { stationProfiles } from './station-profile.js'
import { toPlan } from './plaza-survey.js'
import { plazaSections } from './plaza-platforms.js'
import { bayBounds } from './station-tunnel-plan.js'

export const stopZone=7
export const earlyStop=15
export const stopBoardLead=2.21
const estimatedBoards=new Set(['k231','k3102','k233','k3301','k3013','08215:1902','08215:1903',
  '08215:32030','08215:32031','08215:1906','08215:32033','08215:32704','08215:32743',
  '08215:33079','08215:32052','08215:32296',
  'k203','k204','k205','k206','k209','08215:210','08215:212','08215:213',
  '08215:214','08215:215','08215:217','08215:218','08215:219','08215:220',
  '08215:1500','08215:1501'])
const boardCache=new WeakMap()

export function platformSignalZ(profile){
  return profile.signOnly?null:profile.signalZ??profile.minZ+1.18
}

// These shared marks use the simulated signal, not a surveyed H-board.
export function stopBoardOffset(track,stop,profile){
  if(!estimatedBoards.has(stop.id)||stop.technical||stop.virtual)return null
  let cache=boardCache.get(track)
  if(!cache)boardCache.set(track,cache=new Map())
  if(!cache.has(stop)){
    const active=profile||stationProfiles(track,stop,regionalVehicle(track.route)).active
    const signal=platformSignalZ(active)
    cache.set(stop,signal===null?-active.minZ-2:-signal-stopBoardLead)
  }
  return cache.get(stop)
}
export function stopTarget(track,stop){
  return stop.pos+(stopBoardOffset(track,stop)??0)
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
