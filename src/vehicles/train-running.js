import * as T from 'three'
import { atPlatform } from '../simulation/boarding.js'
import { clamp } from '../shared/math.js'
import { boardingEdge, alignedSurvey } from '../stations/regional/regional-platforms-data.js'

// The line is measured along the centre between the two tracks. On a curve
// neither rail path has exactly that length. Solve for the other end of a
// rigid section by chord length rather than letting the bellows absorb drift.
// pitch is either one gap or the gap behind each car.
export const gapAfter=(pitch,i)=>Array.isArray(pitch)?pitch[i]??0:pitch
export function trainFollower(cars,lengths,pitch){
  const front=new T.Vector3(),back=new T.Vector3(),mid=new T.Vector3()
  const tangent=new T.Vector3(),previous=new T.Vector3(),right=new T.Vector3()
  const offsets=cars.map(()=>new T.Vector3())
  return (track,pos,x,reverse)=>{
    let s=pos
    const direction=reverse?1:-1
    front.set(...track.at(s,x))
    for(let i=0;i<cars.length;i++){
      const len=lengths[i],car=cars[i]
      let step=len
      for(let j=0;j<7;j++){
        back.set(...track.at(s+direction*step,x))
        const dist=front.distanceTo(back)
        if(Math.abs(dist-len)<.002||j===6)break
        // Bound the search on a distorted junction or a mainline reversal.
        step=clamp(step*len/Math.max(.15,dist),len*.51,len*3.1)
      }
      tangent.subVectors(back,front).normalize()
      if(!tangent.lengthSq())tangent.copy(i?previous:right.set(0,0,-direction))
      mid.set(...track.at(s+direction*step*.5,x))
      right.set(tangent.z,0,-tangent.x).normalize()
      mid.sub(front)
      // Let the extremities swing slightly outside the arc, reducing the
      // overhang at the centre and keeping the door sills near the platform.
      const offset=clamp(mid.dot(right)*.49,-.38,.38)
      offsets[i].copy(right).multiplyScalar(offset)
      if(i){
        const cross=previous.x*tangent.z-previous.z*tangent.x
        const extra=Math.max(0,Math.abs(cross)*1.21+.047-gapAfter(pitch,i-1))
        front.addScaledVector(tangent,extra)
        step+=extra
      }
      car.position.copy(front)
      car.rotation.set(-Math.asin(clamp(tangent.y,-1,1)),Math.atan2(tangent.x,tangent.z),0,'YXZ')
      previous.copy(tangent)
      const gap=gapAfter(pitch,i)
      front.addScaledVector(tangent,len+gap)
      s+=direction*(step+gap)
    }
    for(let i=0;i<cars.length;i++){
      const car=cars[i]
      car.position.addScaledVector(offsets[i],.6)
      car.position.addScaledVector(offsets[Math.max(0,i-1)],.2)
      car.position.addScaledVector(offsets[Math.min(i+1,cars.length-1)],.2)
      car.updateMatrix()
    }
  }
}

// Invert the platform's track frame at a rigid door sill. Along-track metres
// vary around bends, so simply taking s - nominalDoorCenter can miss a door.
function projectSill(track,s,center,x,p) {
  let z=center,dx=0
  function evaluate(at){
    const f=track.frame(s-at)
    const u=p.x-f.x,v=p.z-f.z
    dx=u*f.c+v*f.b-x
    return v*f.c-u*f.b
  }
  let error=evaluate(z)
  for(let n=0;n<9 && Math.abs(error)>.0001;n++){
    const scale=(evaluate(z-.125)-evaluate(z+.125))*4
    z+=clamp(error/Math.max(.24,scale),-3,3)
    error=evaluate(z)
  }
  return {x:dx,z}
}
export function doorOffsets(track,s,side,layout){
  const {lengths,centers}=layout,pitch=layout.gaps??layout.pitch
  const cars=lengths.map(()=>new T.Object3D())
  trainFollower(cars,lengths,pitch)(track,s,0,false)
  const p=new T.Vector3(),x=1.285*side
  return centers.map(center=>{
    let i=0,z=center
    while(z>lengths[i]&&i<lengths.length-1)z-=lengths[i]+gapAfter(pitch,i++)
    p.set(x,0,z).applyMatrix4(cars[i].matrix)
    return projectSill(track,s,center,x,p)
  })
}

// A step can run farther out at a mainline platform than at a tram stop.
// Cast from both corners and the centre along the carriage's local X axis.
function stepReach(step,side,station,edge){
  const [ox,oz]=station.origin
  const {platform,ref}=edge
  const m=step.parent.matrix.elements
  const dx=m[0]*side,dz=m[2]*side
  let nearest=Infinity
  for(const delta of [-.652,0,.652]){
    const z=step.position.z+delta
    const px=m[12]+m[8]*z+m[4]*.6-ox,pz=m[14]+m[10]*z+m[6]*.6-oz
    for(const [i,id] of platform.edges){
      if(id!==ref)continue
      const [x0,z0]=platform.outline[i]
      const [x1,z1]=platform.outline[(i+1)%platform.outline.length]
      const u=x1-x0,v=z1-z0,det=dx*v-dz*u
      if(Math.abs(det)<.001)continue
      const fraction=((x0-px)*dz-(z0-pz)*dx)/det
      if(fraction<0||fraction>1)continue
      const distance=((x0-px)*v-(z0-pz)*u)/det
      if(distance>1.17)nearest=Math.min(nearest,distance)
    }
  }
  return Number.isFinite(nearest)?clamp(nearest-.017,1.347,1.762):1.412
}
export function slidingSteps(steps,fixedReach){
  const spans=steps.map(()=>fixedReach??1.412)
  let lastTrack,lastPos,lastSide
  return (track,pos,side,open,mask=-1)=>{
    if(fixedReach==null&&open>0&&(track!==lastTrack||pos!==lastPos||side!==lastSide)){
      lastTrack=track;lastPos=pos;lastSide=side
      const stop=track.route?.stops?.find(s=>atPlatform(s,pos,true,track))
      const station=stop&&alignedSurvey(track,stop)
      const edge=station&&boardingEdge(track,stop)
      steps.forEach((step,i)=>{
        spans[i]=edge?.side===side?stepReach(step,side,station,edge):stop?.surface?1.412:1.381
      })
    }
    steps.forEach((step,i)=>{
      const reach=1.1985+((mask&(1<<i))?open:0)*(spans[i]-1.1985)
      const width=Math.max(.409,reach-1.144)
      step.scale.x=side*width/.409
      step.position.x=side*(reach-width/2)
    })
  }
}
