import * as T from 'three'
import {streamLandscape} from './landscape.js'

// The surface appears 180 m before the train leaves a tunnel. Building some
// thirty tiles and drawing them for the first time took several seconds at
// that point. Prepare them on the way there, out of sight and in small steps.
export const reveal=180
// The web edition guarantees the survey within 950 m of the train. The
// outermost tiles have to stay inside, even with the farthest view.
const lead=radius=>Math.max(0,Math.min(320,750-radius))
// Leave frames without any work in between.
const pause=3

export function exitAhead(track,s,radius){
  const {ramps}=track.route
  if(ramps.some(r=>Math.abs(r.mouth-s)<reveal))return
  const {y,level=y}=track.frame(s)
  if(level>2.65)return
  return ramps.find(r=>!r.down&&r.mouth>s&&r.mouth-s<reveal+lead(radius))
}

export function createTunnelExit(){
  const drawn=new WeakSet(),ready=new WeakSet()
  const above=new T.OrthographicCamera(-700,700,700,-700,1,2400)
  let frame=0,active=false,hidden=false,warmed=false,warming=false
  const layers=w=>[w.terrain,w.adjacent,w.traffic,w.catenary,w.railSignals]
  function hide(world){
    hidden=true
    for(const root of layers(world))root.visible=false
    for(const tile of world.streets.values())tile.visible=false
  }
  // Returns true while the surface is being prepared. The layers then see
  // the train where it will be when they come into view.
  function prepare(world,sim){
    const ramp=exitAhead(sim.track,sim.s,world.plan.distance)
    if(!ramp){
      // The warm-up hides the layers as well, without any ramp ahead.
      if(hidden)for(const root of layers(world))root.visible=true
      active=hidden=false
      return false
    }
    if(!active){active=true;frame=0}
    const turn=frame++
    if(turn%pause===0){
      const step=turn/pause,roots=layers(world)
      const at=s=>Object.create(sim,{s:{value:s}})
      if(step%2)streamLandscape(world,at(ramp.mouth-reveal+1),1)
      else{
        const root=roots[step/2%roots.length]
        // The distant terrain only shows once the train is up at the portal.
        root.userData.update(at(root===world.terrain?ramp.mouth:ramp.mouth-reveal+1))
        ready.add(root)
      }
    }
    hide(world)
    return true
  }
  const units=({streets,adjacent,catenary,railSignals,terrain,traffic})=>
    [...streets.values(),...[adjacent,catenary,railSignals].flatMap(root=>root.children),terrain,traffic]
  function show(world,unit,target,variants){
    const {renderer,scene}=world,nested=unit.parent!==scene
    const others=[...scene.children,...nested?unit.parent.children:[]].map(o=>[o,o.visible])
    for(const [o] of others)o.visible=o===unit||nested&&o===unit.parent
    above.position.set(0,1200,0)
    above.up.set(0,0,-1)
    above.lookAt(0,0,0)
    const previous=renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene,above)
    if(variants){
      // Distant buildings fade, and leaves cast shadows, with shaders of
      // their own. Neither is in use on this tile yet.
      const swaps=(unit.userData.buildingItems||[]).map(({mesh,material})=>[mesh,material])
      unit.traverse(o=>{if(o.material?.userData?.shadow)swaps.push([o,o.material.userData.shadow])})
      const originals=swaps.map(([mesh])=>[mesh,mesh.material])
      for(const [mesh,material] of swaps)mesh.material=material
      if(swaps.length)renderer.render(scene,above)
      for(const [mesh,material] of originals)mesh.material=material
    }
    renderer.setRenderTarget(previous)
    for(const [o,visible] of others)o.visible=visible
  }
  // The first draw uploads the geometry. Do this for one unit at a time in
  // a picture nobody sees.
  function draw(world,target){
    if(warming){
      for(const unit of units(world))show(world,unit,target,true)
      hide(world)
      warming=false
      return
    }
    if(!active||frame%pause!==2)return
    const unit=units(world).find(u=>!drawn.has(u)&&!world.warmup.busy(u)&&
      (u!==world.terrain||ready.has(u))&&(u!==world.traffic||u.children.length))
    if(!unit)return
    drawn.add(unit)
    show(world,unit,target,false)
  }
  // Decoding the terrain and finishing the shaders happens once per trip.
  // On a trip starting underground do it along with the first picture, for
  // the streets right above the train. Their survey is already loaded.
  function warm(world,sim){
    if(warmed)return
    warmed=true
    const {level,y}=sim.track.frame(sim.s)
    if((level??y)>2.65||!sim.track.route.ramps.length)return
    const track=Object.create(sim.track,{frame:{value:s=>({...sim.track.frame(s),y:11.5,level:11.5})}})
    const surface=Object.create(sim,{track:{value:track}})
    for(const root of layers(world))root.userData.update(surface)
    for(let i=0;i<2;i++)streamLandscape(world,surface,1)
    warming=true
  }
  return {prepare,draw,warm,reset(){active=hidden=warmed=warming=false},get active(){return active}}
}
