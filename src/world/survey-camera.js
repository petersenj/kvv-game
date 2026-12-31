import * as T from 'three'
import { clamp } from '../shared/math.js'
import { lines,linePath,stations } from '../network/network.js'
import { reliefDrop } from './terrain/relief.js'

// Free top-down camera of the diagnostic build. The simulation stands
// still while it is open. The scenery only exists around the train, so the
// camera stays within the visual range of the parked and hidden train.
const DEG=Math.PI/180
const FOV=36,CLOSE=12,FAR=420
const moves={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],
  KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]}

// World metres are ETRS89 / UTM 32N, less the origin of the map data.
export function toLatLon(x,z){
  const a=6378137,f=1/298.257222101,k=.9996
  const e2=f*(2-f),p2=e2/(1-e2),e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2))
  const mu=(5428000-z)/k/(a*(1-e2/4-3*e2**2/64-5*e2**3/256))
  const q=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*Math.sin(4*mu)+
    151*e1**3/96*Math.sin(6*mu)
  const s=Math.sin(q),c=Math.cos(q),t=Math.tan(q)**2,g=p2*c*c
  const n=a/Math.sqrt(1-e2*s*s),r=a*(1-e2)/(1-e2*s*s)**1.5,d=(x+456000-500000)/(n*k)
  const lat=q-n*Math.tan(q)/r*(d*d/2-(5+3*t+10*g-4*g*g-9*p2)*d**4/24)
  const lon=(d-(1+2*t+g)*d**3/6+(5-2*g+28*t-3*g*g+8*p2+24*t*t)*d**5/120)/c
  return [lat/DEG,9+lon/DEG]
}

// Line, direction and stop that bring the train closest to a place.
export function nearestService(x,z){
  const [lat,lon]=toLatLon(x,z)
  let best={d:Infinity}
  for(const [index,line] of lines.entries()){
    const ids=linePath(line)
    for(const [i,id] of ids.entries()){
      const stop=stations[id]
      if(!stop.surface||stop.technical||i===ids.length-1)continue
      const d=Math.hypot((stop.lat-lat)*111.2,(stop.lon-lon)*73)
      if(d<best.d-1e-6)best={d,index,first:i}
    }
  }
  return best
}

export function surveyCamera(api){
  const {world,canvas,notify,redraw}=api
  const eye=new T.PerspectiveCamera(FOV),ray=new T.Raycaster(),mouse=new T.Vector2()
  const keys=new Set()
  let view,drag
  const level=(x,z)=>11.3-reliefDrop(x,z)

  function pose(cam){
    const y=level(view.x,view.z)
    cam.rotation.set(-Math.PI/2+view.tilt,view.yaw,0,'YXZ')
    cam.position.set(0,0,view.height).applyQuaternion(cam.quaternion)
    cam.position.x+=view.x;cam.position.y+=y;cam.position.z+=view.z
    cam.fov=FOV
    // From this height the usual near plane would make thin road layers flicker.
    cam.near=Math.max(.04,view.height*.2)
  }
  function ground(e,y=level(view.x,view.z)){
    pose(eye)
    eye.aspect=world.cam.aspect
    eye.updateProjectionMatrix();eye.updateMatrixWorld()
    const box=canvas.getBoundingClientRect()
    mouse.set((e.clientX-box.left)/box.width*2-1,1-(e.clientY-box.top)/box.height*2)
    ray.setFromCamera(mouse,eye)
    const {origin:o,direction:d}=ray.ray
    if(d.y>-.05)return null
    const t=(y-o.y)/d.y
    return [o.x+t*d.x,o.z+t*d.z]
  }
  function limit(){
    const {x,z}=api.sim.track.frame(api.sim.s)
    const dx=view.x-x,dz=view.z-z,scale=Math.min(1,world.plan.distance/Math.max(1,Math.hypot(dx,dz)))
    view.x=x+dx*scale;view.z=z+dz*scale
  }
  function remember(){
    const values=[view.x,view.z,view.height,view.yaw/DEG,view.tilt/DEG].map(v=>+v.toFixed(1))
    history.replaceState(null,'','#oben='+values.join(','))
  }
  const survey={
    pose,
    update(dt){
      let u=0,v=0
      for(const code of keys){u+=moves[code][0];v+=moves[code][1]}
      if(!u&&!v)return
      const step=view.height*.6*dt,c=Math.cos(view.yaw),s=Math.sin(view.yaw)
      view.x+=(u*c+v*s)*step;view.z+=(v*c-u*s)*step
      limit();redraw()
    },
    // World.setMode calls this for every regular camera and every new trip.
    leave(){
      keys.clear();drag=null
      history.replaceState(null,'',location.pathname+location.search)
    }
  }
  function enter(x,z,height=120,yaw=0,tilt=0){
    world.setMode(5)
    view={x,z,height:clamp(height,CLOSE,FAR),yaw:yaw*DEG,tilt:clamp(tilt,0,75)*DEG}
    world.survey=survey
    limit();remember();redraw()
  }
  function open(x,z,...rest){
    const {index,first}=nearestService(x,z)
    api.start(index,first)
    enter(x,z,...rest)
  }
  function toggle(){
    if(world.survey){world.setMode(5);redraw();return}
    const f=api.sim.track.frame(api.sim.s)
    enter(f.x,f.z)
    notify('Draufsicht · Ziehen verschiebt, Umschalt + Ziehen dreht, Mausrad zoomt, Klick zeigt Koordinaten',6000)
  }
  function tell(e){
    const p=ground(e)
    if(!p)return
    const [lat,lon]=toLatLon(...p).map(v=>v.toFixed(6))
    const [x,z]=p.map(v=>v.toFixed(1))
    notify(`x ${x} · z ${z} · ${lat}, ${lon}`,12000)
    console.log(`x ${x}, z ${z}\nhttps://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=20/${lat}/${lon}`)
  }
  const on=(target,type,run)=>target.addEventListener(type,e=>{
    if(!world.survey||!api.enabled())return
    if(run(e)!==false){e.preventDefault();e.stopImmediatePropagation()}
  },{capture:true,passive:false})
  on(canvas,'pointerdown',e=>{
    if(drag)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:view.yaw,tilt:view.tilt,
      turn:e.shiftKey||e.button===2,grab:ground(e),moved:false}
    canvas.setPointerCapture(e.pointerId)
  })
  on(canvas,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved&&Math.hypot(dx,dy)<4)return
    drag.moved=true
    if(drag.turn){
      view.yaw=drag.yaw+dx*.005
      view.tilt=clamp(drag.tilt-dy*.005,0,75*DEG)
    }else{
      const p=ground(e)
      if(p&&drag.grab){
        view.x+=drag.grab[0]-p[0];view.z+=drag.grab[1]-p[1]
        limit()
      }
    }
    redraw()
  })
  on(canvas,'pointerup',e=>{
    if(drag?.id!==e.pointerId)return
    if(drag.moved)remember()
    else if(!drag.turn)tell(e)
    drag=null
  })
  on(canvas,'pointercancel',()=>{drag=null})
  on(canvas,'contextmenu',()=>{})
  on(canvas,'dblclick',()=>{view.yaw=view.tilt=0;remember();redraw()})
  on(canvas,'wheel',e=>{
    // Keep the point below the cursor in place.
    const before=ground(e)
    view.height=clamp(view.height*Math.exp(e.deltaY*.0012),CLOSE,FAR)
    const after=ground(e)
    if(before&&after){view.x+=before[0]-after[0];view.z+=before[1]-after[1]}
    limit();remember();redraw()
  })
  on(window,'keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!moves[e.code])return false
    keys.add(e.code)
  })
  window.addEventListener('keyup',e=>{
    if(keys.delete(e.code)&&world.survey&&!keys.size)remember()
  })
  window.addEventListener('blur',()=>keys.clear())
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyK'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&api.enabled())toggle()
  })
  const start=new URLSearchParams(location.hash.slice(1)).get('oben')?.split(',').map(Number)
  if(start?.length>1&&start.every(Number.isFinite))open(...start)
  return open
}
