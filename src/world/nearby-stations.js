import { dispose } from '../rendering/geometry.js'
import { buildStation } from '../stations/station.js'
import { buildRegionalPlatforms,hasRegionalPlatforms } from '../stations/regional/regional-platforms.js'
import { localSites,siteKey,canShow,sceneryService } from './vicinity.js'
import { timetableTime } from '../simulation/timetable.js'

function backgroundStation(site,mat){
  const {track,stop,service}=sceneryService(site)
  const group=hasRegionalPlatforms(stop)?buildRegionalPlatforms(track,stop,mat):buildStation(track,stop,mat)
  group.name=stop.name+' · '+site.key
  if(group.userData.marker)group.userData.marker.visible=false
  const state={track,service,s:stop.pos+30,doors:0,dwell:0,doorMode:'closed',legTime:70}
  return {site,group,state,tick:-1}
}

// A non-stopping train still passes real platforms. Keep those structures
// independent of the current service, without a second player train.
export function streamStations(world,sim,f){
  const {nearby,halls,track,scene,mat}=world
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
    if(Math.hypot(site.x-f.x,site.z-f.z)>site.radius)continue
    const item=backgroundStation(site,mat)
    nearby.set(site.key,item)
    scene.add(item.group)
  }
  for(const item of nearby.values()){
    const tick=Math.floor(timetableTime(sim))
    if(!item.group.visible||item.tick===tick)continue
    item.tick=tick
    item.state.time=sim.time
    item.state.timetableTime=timetableTime(sim)
    item.group.userData.update?.(item.state)
  }
}
