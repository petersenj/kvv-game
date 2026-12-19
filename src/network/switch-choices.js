import {chooseBranch} from './network.js'
import {switchRail} from './rail-drive.js'
import { Track } from '../track/track.js'
import {exitSide,boardingEdge,faceDimensions} from '../stations/regional/regional-platforms-data.js'
import {tramDimensions} from '../stations/tram/station-dimensions.js'

// The diagram is a preview. Compute the same route as the controller
// without touching the driver's train, switch positions or clock.
export function previewSwitch(sim,b,i){
  const turn=i-b.index
  const service=!turn?sim.service:b.kind==='rail'?switchRail(sim.service,b,turn):
    chooseBranch(sim.service,b,turn)
  const name=b.options[i].name
  if(b.kind==='platform'){
    const stop=service.stops[b.stationIndex]
    const track=!turn?sim.track:new Track(service,sim.track,b.pos,sim.current)
    const dimensions=faceDimensions(boardingEdge(track,stop))||tramDimensions(stop,stop.railRef)
    const side=exitSide(track,stop)<0?'links':'rechts'
    const height=dimensions?.height
    const details=['Ausstieg '+side]
    if(Number.isFinite(height))details.push((dimensions.heights||[height]).join(' / ')+' cm')
    return {name,side,height,description:details.join(' · ')}
  }
  if(b.kind==='bay')return {name,description:b.options[i].services[0]}
  if(b.kind==='rail'){
    const next=service.stops.find(s=>s.pos>b.pos+1)
    return {name,description:next?.name||service.destination}
  }
  return {name,code:service.id,description:service.destination}
}
