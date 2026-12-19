import { atPlatform } from './boarding.js'
import { clamp } from '../shared/math.js'

// Input for a stationary visit. Forward follows the direction the visitor
// looks. Small substeps prevent crossing a fence at a low frame rate.
export const walkingKeys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown',
  'ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'])
export function canWalk(sim){
  return !sim.finished&&!sim.here.technical&&!sim.v&&sim.doorMode==='open'&&atPlatform(sim.here,sim.s,sim.free,sim.track)
}

export function walkCamera(surface,previous){
  const {frame:f,level}=surface
  let {x,z}=surface
  let y=surface.height(x,z),pace=0,gait=0,move=0,drift=0
  const keys=new Set()
  // On a very short island the only free space can be alongside the
  // middle doors. Look down the platform instead of into the window.
  const along=-9-z
  const yaw=Math.atan2(-x,(along>0?1:-1)*Math.max(Math.abs(along),10))
  const pressed=(a,b)=>Number(keys.has(a)||keys.has(b))
  function step(du,dv){
    const sample=surface.height(x+du,z+dv)
    if(sample==null||Math.abs(y-sample)>.152)return false
    x+=du;z+=dv
    y+=clamp(sample-y,-.018,.018)
    return true
  }
  return {
    surface,previous,keys,
    get position(){return {x,y,z}},
    reset(){x=surface.x;z=surface.z;y=surface.height(x,z);pace=gait=0},
    release(){keys.clear();move=drift=0},
    joystick(a,b){move=-b;drift=a},
    update(world,dt){
      const look=pressed('ArrowLeft')-pressed('ArrowRight')
      world.pan+=look*dt*1.72
      const forward=pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown')+move
      const side=pressed('KeyD')-pressed('KeyA')+drift
      const angle=yaw-world.pan,s=Math.sin(angle),c=Math.cos(angle)
      const speed=(pressed('ShiftLeft','ShiftRight')?3.14:1.72)*dt
      const scalar=speed/Math.max(1,Math.hypot(forward,side))
      const dx=(forward*s+side*c)*scalar,dz=(forward*c-side*s)*scalar
      const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.064)),a=dx/n,b=dz/n
      const lastX=x,lastZ=z
      for(let i=0;i<n;i++){
        if(step(a,b))continue
        if(Math.abs(a)>.0001&&step(a,0))continue
        if(Math.abs(b)>.0001)step(0,b)
      }
      const walked=Math.hypot(x-lastX,z-lastZ)
      const animating=pace>.005||walked>.0001
      pace+=(Number(walked>.0001)-pace)*(1-Math.exp(-dt*12))
      gait+=walked*4.86
      return animating||look!==0
    },
    pose(camera,pan=0,tilt=0){
      const u=x+.009*Math.sin(gait)*pace
      camera.position.set(f.x+f.c*u+f.b*z,level+y+1.642+.014*Math.sin(gait*2)*pace,f.z+f.b*u-f.c*z)
      camera.rotation.set(tilt-.047,-f.a-yaw+pan,0,'YXZ')
      camera.fov=Math.min(84,67+Math.max(0,1.3-camera.aspect)*17)
    }
  }
}

export function bindJoystick(element,getWalk){
  let active=null
  const dot=element.firstElementChild
  function move(e){
    if(e.pointerId!==active)return
    const box=element.getBoundingClientRect()
    const dx=e.clientX-box.x-box.width/2,dz=e.clientY-box.y-box.height/2
    const r=box.width*.31,k=1/Math.max(r,Math.hypot(dx,dz))
    const x=dx*k,z=dz*k
    dot.style.transform=`translate(${x*r}px,${z*r}px)`
    getWalk()?.joystick(x,z)
  }
  element.onpointerdown=e=>{
    active=e.pointerId
    element.setPointerCapture(active)
    move(e)
  }
  element.onpointermove=move
  element.onlostpointercapture=element.onpointercancel=element.onpointerup=e=>{
    if(e.pointerId!==active)return
    active=null
    dot.style.transform=''
    getWalk()?.joystick(0,0)
  }
}
