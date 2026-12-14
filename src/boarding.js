import { hasRegionalPlatforms,doorRelease } from './regional-platforms-data.js'
import { regionalVehicle } from './vehicle-layout.js'
import { stationProfiles } from './station-profile.js'
import { toPlan } from './plaza-survey.js'
import { plazaSections } from './plaza-platforms.js'
import { bayBounds } from './station-tunnel-plan.js'

export const stopZone=7
export const earlyStop=15
export function atPlatform(stop,pos,free){
  if(!stop||stop.virtual)return false
  const remaining=stop.pos-pos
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
