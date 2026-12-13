import { Group } from 'three'
import { catenaryInventory,catenaryTile as size,gridKey } from './catenary-data.js'
import { catenaryRoute } from './catenary-route.js'
import { buildCatenaryTile } from './catenary-models.js'

const range=410
const tile=x=>Math.floor(x/size)
function distance(x,z,ix,iz){
  return Math.hypot(Math.max(0,Math.abs((ix+.5)*size-x)-size/2),
    Math.max(0,Math.abs((iz+.5)*size-z)-size/2))
}

export function buildCatenary(mat){
  const root=new Group(),loaded=new Map(),queue=[]
  root.name='Quertragwerke'
  let track,align,lastX=Infinity,lastZ=Infinity
  function release(key){
    const old=loaded.get(key)?.mesh
    if(old){old.removeFromParent();old.geometry.dispose()}
    loaded.delete(key)
  }
  function refresh(x,z){
    lastX=x;lastZ=z;queue.length=0
    for(const [key,{ix,iz}] of loaded)if(distance(x,z,ix,iz)>range+67)release(key)
    const {tiles}=catenaryInventory()
    for(let ix=tile(x-range);ix<=tile(x+range);ix++)for(let iz=tile(z-range);iz<=tile(z+range);iz++){
      const key=gridKey(ix,iz),items=tiles.get(key)
      if(!items)continue
      const d=distance(x,z,ix,iz)
      if(d>range)continue
      const old=loaded.get(key)
      const detail=d<116||!!old?.detail&&d<176
      if(old&&old.detail===detail)continue
      queue.push({ix,iz,key,d,detail,items})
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
      align=catenaryRoute(track)
    }
    if((x-lastX)**2+(z-lastZ)**2>64)refresh(x,z)
    let budget=2
    while(queue.length){
      if(queue[0].d>118&&budget--<=0)break
      const {key,ix,iz,items,detail}=queue.shift()
      release(key)
      const mesh=buildCatenaryTile(items,align,ix*size,iz*size,detail,mat.main,root)
      loaded.set(key,{ix,iz,detail,mesh})
    }
  }
  return root
}
