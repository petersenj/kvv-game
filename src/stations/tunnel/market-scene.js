import { Group } from 'three'
import { dispose } from '../../rendering/geometry.js'
import { Track } from '../../track/track.js'
import { makeService } from '../../network/network.js'
import { stationSteps } from '../station.js'
import { buildSection } from '../../track/track-mesh.js'
import { marketSpans } from './market-layout.js'
import { buildMarketChamber } from './market-chamber.js'
import { timetableTime } from '../../simulation/timetable.js'

// Two arms already belong to the player's route. Supply the third one
// independently so it remains visible through the turnouts and crossovers.
function* armSteps(root,id,mat){
  const south=id==='py',east=id==='kr'
  const service=south?makeService(['et','py','kr','du'],'S4',1):
    makeService(['eu','ka','kr','du'],'1',1)
  service.branches=[]
  const track=new Track(service)
  const span=marketSpans(track)[0]
  const end=east?span.end:span.start
  const from=east?end:end-222,to=east?end+214:end
  for(let i=Math.floor(from/48);i<Math.ceil(to/48);i++){
    root.add(buildSection(track,i*48,mat))
    yield
  }
  if(east)return
  const stop=service.stops[1]
  stop.background=true
  const hall=yield* stationSteps(track,stop,mat)
  hall.userData.marker.visible=false
  const state={track,service,s:stop.pos+30,doors:0,dwell:0,doorMode:'closed',legTime:70}
  root.add(hall)
  root.userData.halls.push({hall,state})
}

function* marketSteps(key,arms,mat){
  const root=new Group()
  root.userData.key=key
  root.userData.halls=[]
  // Static chamber vertices are relative to its centre. Supplementary
  // tracks and stations are projected directly into world coordinates.
  root.add(buildMarketChamber(mat))
  yield
  for(const id of ['ka','kr','py'])if(!arms.includes(id))yield* armSteps(root,id,mat)
  return root
}

function refresh(root,sim){
  for(const {hall,state} of root.userData.halls){
    state.time=sim.time
    state.timetableTime=timetableTime(sim)
    hall.userData.update(state)
  }
}

export function streamMarket(world,sim,f){
  const {scene,mat,track,prep}=world
  const dist=Math.hypot(f.x-398,f.z+685)
  const low=(f.level??f.y)<1
  const near=lead=>low&&dist<304+lead&&marketSpans(track.bayMain||track).find(v=>sim.s>=v.start-335-lead&&sim.s<=v.end+335)
  const span=near(0)
  const key=span&&span.arms.join('/')
  if(world.market&&world.market.userData.key!==key){
    dispose(world.market,mat.shared)
    world.market=null
  }
  // Leaving the junction behind also matches the wider range.
  const next=span||near(90)
  if(!next||!span&&sim.s>next.start)return
  if(!world.market){
    const arms=next.arms,name=arms.join('/')
    const root=prep.request('market/'+name,!!span,()=>marketSteps(name,arms,mat),{first:group=>refresh(group,sim)})
    if(!root)return
    world.market=root
    scene.add(root)
  }
  const data=world.market.userData
  const tick=Math.floor(sim.time*4)+'/'+Math.floor(timetableTime(sim)/60)
  if(data.tick===tick)return
  data.tick=tick
  refresh(world.market,sim)
}
