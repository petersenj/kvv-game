import { dispose } from '../rendering/geometry.js'
import { stationSteps } from '../stations/station.js'
import { regionalPlatformSteps,hasRegionalPlatforms } from '../stations/regional/regional-platforms.js'
import { localSites,siteLead,siteKey,canShow,sceneryService } from './vicinity.js'
import { timetableTime } from '../simulation/timetable.js'

function* backgroundSteps(site,mat){
  const {track,stop,service}=sceneryService(site)
  yield
  const group=hasRegionalPlatforms(stop)?yield* regionalPlatformSteps(track,stop,mat):yield* stationSteps(track,stop,mat)
  group.name=stop.name+' · '+site.key
  if(group.userData.marker)group.userData.marker.visible=false
  const state={track,service,s:stop.pos+30,doors:0,dwell:0,doorMode:'closed',legTime:70}
  group.userData.background=state
  return group
}

function refresh(group,sim){
  const state=group.userData.background
  state.time=sim.time
  state.timetableTime=timetableTime(sim)
  group.userData.update?.(state)
}

// A non-stopping train still passes real platforms. Keep those structures
// independent of the current service, without a second player train.
export function streamStations(world,sim,f){
  const {nearby,halls,track,scene,mat,prep}=world
  const active=new Set()
  for(const [i,group] of halls){
    if(group.visible)active.add(siteKey(track.route.ids,i,track.route.stops[i].pattern))
  }
  for(const [key,item] of nearby){
    const {site,group}=item
    const distance=Math.hypot(site.x-f.x,site.z-f.z)
    if((f.level??f.y)<7||distance>site.radius+69||!canShow(site,track,active)){
      dispose(group,mat.shared)
      nearby.delete(key)
    }else group.visible=distance<site.radius+18
  }
  for(const site of localSites(f)){
    if(nearby.has(site.key)||!canShow(site,track,active))continue
    const distance=Math.hypot(site.x-f.x,site.z-f.z)
    if(distance>site.radius+siteLead)continue
    // The stop may already be on its way as a part of this service.
    const due=distance<=site.radius,{ids,stops}=track.route,i=ids.indexOf(site.id)
    if(!due&&prep.has('hall/'+i)&&siteKey(ids,i,stops[i]?.pattern)===site.key)continue
    const group=prep.request('site/'+site.key,due,()=>backgroundSteps(site,mat),{first:group=>refresh(group,sim)})
    if(!group)continue
    nearby.set(site.key,{site,group,tick:-1})
    scene.add(group)
  }
  for(const item of nearby.values()){
    const tick=Math.floor(timetableTime(sim))
    if(!item.group.visible||item.tick===tick)continue
    item.tick=tick
    refresh(item.group,sim)
  }
}
