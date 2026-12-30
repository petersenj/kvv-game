import { Group } from 'three'
import { dispose } from '../../rendering/geometry.js'
import { tunnels } from './line-tunnels-path.js'
import { lineTunnelModel } from './line-tunnels-model.js'
export { lineTunnel,lineTunnelAt,lineTunnelDepth,lineTunnelMouth,suppressTunnelFootprint } from './line-tunnels-path.js'

// Paint the graffiti over many frames while the train is still far away.
function decorate(group,budget){
  const {paint}=group.userData,end=performance.now()+budget
  if(!paint)return
  do if(paint()){delete group.userData.paint;return}
  while(performance.now()<end)
}

export function buildLineTunnels(mat){
  const root=new Group(),active=new Map()
  root.name='Eisenbahntunnel'
  let lastX=Infinity,lastZ=Infinity
  root.userData.update=sim=>{
    for(const group of active.values())decorate(group,3)
    const {x,z}=sim.track.frame(sim.s)
    if((x-lastX)**2+(z-lastZ)**2<64)return
    lastX=x;lastZ=z
    for(const tube of tunnels){
      const loaded=active.get(tube)
      const radius=loaded?566:502
      const last=tube.frames.at(-1)
      let close=(last.x-x)**2+(last.z-z)**2<radius*radius
      for(let j=0;!close&&j<tube.frames.length;j+=16){
        const p=tube.frames[j]
        if((p.x-x)**2+(p.z-z)**2<radius*radius){close=true;break}
      }
      if(close&&!loaded){
        const group=lineTunnelModel(tube,mat)
        // A trip can also begin close by, where the walls are in view.
        if(tube.frames.some(p=>(p.x-x)**2+(p.z-z)**2<300**2))decorate(group,Infinity)
        active.set(tube,group)
        root.add(group)
      }else if(!close&&loaded){
        dispose(loaded,mat.shared)
        active.delete(tube)
      }
    }
  }
  return root
}
