import { Group } from 'three'
import { dispose } from '../../rendering/geometry.js'
import { catenaryRoute } from '../../track/infrastructure/catenary-route.js'
import { riverBridges,bridgePath } from './river-bridges-data.js'
import { Structure } from './river-bridges-shapes.js'
import { fittedDeck,sidesOfDeck,gantries } from './river-bridges-deck.js'
import { profile,supports } from './river-bridges-supports.js'
import { maxau,throughTruss } from './river-bridges-truss.js'
import { bannwald } from './river-bridges-bannwald.js'
import { holdereck } from './river-bridges-holdereck.js'
import { heilbronn } from './river-bridges-heilbronn.js'

export { riverBridges,riverBridgeAt,riverBridgeDepth } from './river-bridges-data.js'

export function bridgeModel(span,mat,align){
  span=fittedDeck(span,align)
  const root=new Group(),b=new Structure(span)
  root.name=span.name||span.river||String(span.ways[0])
  root.position.set(b.origin[0],11.5+b.base,b.origin[1])
  const tracks=span.axes.map(bridgePath)
  // Rails and sleepers are supplied by the route and rail graph. Never
  // duplicate rails here or change the grade when the player switches.
  b.deck(span.outline,-.167,.431,0x777770)
  if(span.road){
    maxau(b,tracks,bridgePath(span.road.axis))
  }else if(span.quay){
    heilbronn(b)
    gantries(b,tracks,null,align)
  }else if(span.ways[0]===4283121){
    holdereck(b)
    gantries(b,tracks,null,align)
  }else{
    const plan=profile(span)
    supports(b,plan)
    if(plan.through){
      const [start,end,count]=plan.through
      throughTruss(b,tracks[0],start,end,{count,colour:0x667779})
    }
    sidesOfDeck(b,plan.form==='truss'||plan.form==='lattice'||plan.form==='box',plan.form==='arch',align)
    gantries(b,tracks,plan.through,align)
    if(span.stairs)bannwald(b)
  }
  b.mesh(mat.main,root)
  return root
}

export function buildRiverBridges(mat){
  const root=new Group(),active=new Map()
  root.name='Flussbrücken'
  let lastX=Infinity,lastZ=Infinity,track,align
  root.userData.update=sim=>{
    const {x,z}=sim.track.frame(sim.s)
    if(track!==sim.track){
      for(const loaded of active.values())dispose(loaded,mat.shared)
      active.clear()
      lastX=Infinity
      track=sim.track
      align=null
    }
    if((x-lastX)**2+(z-lastZ)**2<64)return
    lastX=x;lastZ=z
    for(const span of riverBridges){
      const loaded=active.get(span)
      const dx=Math.max(span.x0-x,0,x-span.x1),dz=Math.max(span.z0-z,0,z-span.z1)
      const radius=(loaded?583:504)+(span.road?176:0)
      const close=dx*dx+dz*dz<radius*radius
      if(close&&!loaded){
        if(!align&&track.route)align=catenaryRoute(track)
        const group=bridgeModel(span,mat,align)
        active.set(span,group)
        root.add(group)
      }else if(!close&&loaded){
        dispose(loaded,mat.shared)
        active.delete(span)
      }
    }
  }
  return root
}
