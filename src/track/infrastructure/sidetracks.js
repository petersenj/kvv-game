import { Group } from 'three'
import { getRailGraph,railTileSize as size } from '../../network/sidetracks-graph.js'
import { buildRailMask } from './sidetracks-mask.js'
import { railMesh } from './sidetracks-mesh.js'

const radius=365
const tile=x=>Math.floor(x/size)
function distance(x,z,ix,iz){
  return Math.hypot(Math.max(0,Math.abs((ix+.5)*size-x)-size/2),
    Math.max(0,Math.abs((iz+.5)*size-z)-size/2))
}

// One mesh per occupied square. Only the closest tiles need the full
// sleeper profiles. Keep a fringe behind the train for camera changes.
export function buildSidetracks(mat){
  const root=new Group(),loaded=new Map(),queue=[]
  root.name='OSM sidetracks'
  let graph,track,mask,lastX=Infinity,lastZ=Infinity
  function release(key){
    const mesh=loaded.get(key)?.mesh
    if(mesh){
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    loaded.delete(key)
  }
  function refresh(x,z){
    lastX=x;lastZ=z;queue.length=0
    for(const [key,{ix,iz,mesh}] of loaded){
      const d=distance(x,z,ix,iz)
      if(d>radius+95)release(key)
      else if(mesh)mesh.visible=d<radius+24
    }
    for(let ix=tile(x-radius);ix<=tile(x+radius);ix++){
      for(let iz=tile(z-radius);iz<=tile(z+radius);iz++){
        const ranges=graph.ranges(ix,iz)
        if(!ranges)continue
        const d=distance(x,z,ix,iz)
        if(d>radius)continue
        const key=ix*65536+iz,old=loaded.get(key)
        const detail=d<47?2:d<132?1:0
        if(old&&(old.detail===detail||!old.mesh))continue
        if(old?.detail===2&&d<84||old?.detail===1&&detail===0&&d<185)continue
        queue.push({ix,iz,key,d,detail,ranges})
      }
    }
    queue.sort((a,b)=>a.d-b.d)
  }
  root.userData.update=sim=>{
    const {x,y,z,level=y}=sim.track.frame(sim.s)
    const visible=level>2.65||sim.track.route.ramps?.some(r=>Math.abs(r.mouth-sim.s)<180)
    if(track!==sim.track||!visible){
      if(track){
        for(const key of loaded.keys())release(key)
        queue.length=0;lastX=Infinity
        track=mask=null
      }
      if(!visible)return
      graph=getRailGraph()
      track=sim.track
      mask=buildRailMask(track)
    }
    if((x-lastX)**2+(z-lastZ)**2>64)refresh(x,z)
    let budget=2
    while(queue.length){
      if(queue[0].d>86&&budget--<=0)break
      const {ix,iz,key,ranges,detail}=queue.shift()
      release(key)
      const mesh=railMesh(graph,ranges,mask(ix,iz),ix,iz,detail,mat.main,root)
      loaded.set(key,{ix,iz,detail,mesh})
    }
  }
  return root
}
