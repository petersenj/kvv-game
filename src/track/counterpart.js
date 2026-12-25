import {makeService} from '../network/network.js'
import {secondPlatform} from '../network/terminal-rails.js'
import {hasRegionalPlatforms} from '../stations/regional/regional-platforms-data.js'
import {Track} from './track.js'

const cache=new WeakMap()
// The departure platform of a turning loop, with the track to place it on.
// On a long loop it lies beyond the rails drawn past the terminus. Take
// its position from the return trip, which starts at that platform.
export function counterpart(track,stop){
  const other=secondPlatform(stop)
  if(!other)return
  const {route}=track
  if(!stop.index||hasRegionalPlatforms(stop)||other.pos<=track.finish)return {track,stop:other}
  if(!cache.has(track))cache.set(track,new Map())
  const known=cache.get(track)
  if(!known.has(stop.index)){
    const back=makeService([stop.id,route.ids[stop.index-1]],stop.pattern,0,!route.reverse,{},[],route.vehicle)
    const own=new Track(back)
    // Boards, doors and passengers belong to the arriving service. Move its
    // stops along with the platform to keep their distances to each other.
    const pos=back.stops[0].pos,shift=pos-other.pos
    own.route={...route,ramps:back.ramps,stops:route.stops.map(s=>({...s,pos:s.pos+shift}))}
    known.set(stop.index,{track:own,stop:{...other,pos}})
  }
  return known.get(stop.index)
}
