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

export function buildRailSignals(mat){
  const root=new Group(),loaded=new Map(),queue=[]
  root.name='Eisenbahnsignale'
  let track,align,lastX=Infinity,lastZ=Infinity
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
      if(!visible)return
      track=sim.track
      align=signalAlignment(track)
    }
    if((x-lastX)**2+(z-lastZ)**2>64)refresh(x,z)
    let budget=2
    while(queue.length){
      if(queue[0].d>113&&budget--<=0)break
      const {key,ix,iz,sites,detail}=queue.shift()
      release(key)
      const group=signalModels(sites,align,ix*size,iz*size,detail,mat)
      if(group)root.add(group)
      loaded.set(key,{ix,iz,detail,group})
    }
  }
  return root
}
