import { Group } from 'three'
import { dispose } from '../../rendering/geometry.js'
import { signalTiles,signalTileSize as size,signalAlignment,tileKey } from './rail-signals-route.js'
import { signalModels } from './rail-signals-models.js'

const range=362
const grid=x=>Math.floor(x/size)
function distance(x,z,ix,iz){
  return Math.hypot(Math.max(0,Math.abs((ix+.5)*size-x)-size/2),
    Math.max(0,Math.abs((iz+.5)*size-z)-size/2))
}

// Only the first main signal facing this train can guard the departure.
// Look within the station throat, never as far as the following platform.
function departureSignal(sim,align,x,z){
  const reach=220,tiles=signalTiles()
  let end=Math.min(sim.s+reach,sim.next.pos),signal
  for(let ix=grid(x-reach);ix<=grid(x+reach);ix++)for(let iz=grid(z-reach);iz<=grid(z+reach);iz++){
    const sites=tiles.get(tileKey(ix,iz))
    if(!sites)continue
    for(const site of sites){
      if(site.kind!=='hp'&&site.kind!=='ks')continue
      const state=align(site)
      if(state?.active&&state.at>=sim.s&&state.at<end){
        end=state.at
        signal=site
      }
    }
  }
  return signal
}

export function buildRailSignals(mat){
  const root=new Group(),loaded=new Map(),queue=[]
  root.name='Eisenbahnsignale'
  let track,align,waitingAt,held,lastX=Infinity,lastZ=Infinity
  function release(key){
    const old=loaded.get(key)
    if(old?.group)dispose(old.group,mat.shared)
    loaded.delete(key)
  }
  function refresh(x,z){
    lastX=x;lastZ=z;queue.length=0
    for(const [key,{ix,iz}] of loaded)if(distance(x,z,ix,iz)>range+72)release(key)
    const tiles=signalTiles()
    for(let ix=grid(x-range);ix<=grid(x+range);ix++)for(let iz=grid(z-range);iz<=grid(z+range);iz++){
      const key=tileKey(ix,iz),sites=tiles.get(key)
      if(!sites)continue
      const d=distance(x,z,ix,iz)
      if(d>range)continue
      const old=loaded.get(key)
      const detail=d<118||!!old?.detail&&d<174
      if(old&&old.detail===detail)continue
      queue.push({ix,iz,key,d,detail,sites})
    }
    queue.sort((a,b)=>a.d-b.d)
  }
  root.userData.update=sim=>{
    const {x,y,z,level=y}=sim.track.frame(sim.s)
    const visible=level>2.65||sim.track.route.ramps?.some(r=>Math.abs(r.mouth-sim.s)<180)
    if(track!==sim.track||!visible){
      for(const key of loaded.keys())release(key)
      queue.length=0
      lastX=Infinity
      track=align=null
      waitingAt=held=undefined
      if(!visible)return
      track=sim.track
      align=signalAlignment(track)
    }
    const stop=sim.counterWait>0?sim.here:undefined
    if(stop!==waitingAt){
      // Lamps and their halos are batched by tile. Refresh only the tile
      // whose aspect changed, not the whole scene or each countdown tick.
      const next=stop&&departureSignal(sim,align,x,z)
      for(const site of [held,next])if(site)release(tileKey(grid(site.x),grid(site.z)))
      held=next
      waitingAt=stop
      lastX=Infinity
    }
    if((x-lastX)**2+(z-lastZ)**2>64)refresh(x,z)
    let budget=2
    while(queue.length){
      if(queue[0].d>113&&budget--<=0)break
      const {key,ix,iz,sites,detail}=queue.shift()
      release(key)
      const group=signalModels(sites,align,ix*size,iz*size,detail,mat,held)
      if(group)root.add(group)
      loaded.set(key,{ix,iz,detail,group})
    }
  }
  return root
}
