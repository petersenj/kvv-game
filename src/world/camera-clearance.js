import * as T from 'three'
import {reliefDrop} from './terrain/relief.js'
import {stopTarget} from '../simulation/boarding.js'

const ray=new T.Raycaster(),direction=new T.Vector3(),hits=[]
const point=(track,s,h)=>new T.Vector3(...track.at(s,0,h))

// Ignore light sprites and ordinary panes. A glass roof spanning several
// tracks, however, can obscure the train in an elevated overview.
function localMeshes(world,target,hall,reach,overview=false) {
  const meshes=[]
  const bounds=new T.Box3()
  const collect=o=>{
    if(!o.isMesh||o.isInstancedMesh)return
    if(o.material.transparent&&(!overview||o.parent!==hall||o.material!==world.mat?.glazing))return
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
    bounds.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
    if(bounds.max.y<target.y-.65||bounds.distanceToPoint(target)>reach)return
    if(o.material.transparent&&bounds.max.y<target.y+3.2)return
    meshes.push(o)
  }
  for(const tile of world.streets.values()){
    const {x,z,blocks}=tile.userData
    if(!tile.visible||Math.abs(x-target.x)>reach+118||Math.abs(z-target.z)>reach+118)continue
    tile.updateWorldMatrix(true,true)
    if(hall)tile.traverseVisible(collect)
    else for(const block of blocks)block.traverseVisible(collect)
  }
  if(hall){
    hall.updateWorldMatrix(true,true)
    hall.traverseVisible(collect)
    for(const sec of [...world.sections.values(),world.adjacent,world.railSignals]){
      if(!sec?.visible)continue
      sec.updateWorldMatrix(true,true)
      sec.traverseVisible(collect)
    }
  }
  for(const {group,site} of world.nearby.values()){
    if(!group.visible||Math.hypot(site.x-target.x,site.z-target.z)>128)continue
    group.updateWorldMatrix(true,true)
    group.traverseVisible(collect)
  }
  return meshes
}
// A station or a street tile can be a single indexed mesh. Its consecutive
// triangles describe nearby parts, so a short sightline can skip most of
// the batch. Keep the bounds only while choosing the automatic viewpoint.
function batchBlocker() {
  const pages=new Map(),stride=3*96
  const local=new T.Ray(),inverse=new T.Matrix4(),end=new T.Vector3()
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3()
  return mesh=>{
    const g=mesh.geometry,indices=g.index.array,p=g.attributes.position
    inverse.copy(mesh.matrixWorld).invert()
    ray.ray.at(ray.near,local.origin).applyMatrix4(inverse)
    ray.ray.at(ray.far,end).applyMatrix4(inverse)
    const lengthSq=local.origin.distanceToSquared(end)
    local.direction.subVectors(end,local.origin).normalize()
    if(!local.intersectsBox(g.boundingBox))return false
    let bounds=pages.get(g)
    if(!bounds){
      bounds=[]
      for(let i=0;i<indices.length;i+=stride){
        const box=new T.Box3(),stop=Math.min(i+stride,indices.length)
        const {min,max}=box,xyz=p.array
        for(let j=i;j<stop;j++){
          const v=3*indices[j],x=xyz[v],y=xyz[v+1],z=xyz[v+2]
          min.x=Math.min(min.x,x);min.y=Math.min(min.y,y);min.z=Math.min(min.z,z)
          max.x=Math.max(max.x,x);max.y=Math.max(max.y,y);max.z=Math.max(max.z,z)
        }
        bounds.push(box)
      }
      pages.set(g,bounds)
    }
    const side=mesh.material.side
    for(let k=0;k<bounds.length;k++){
      if(!local.intersectsBox(bounds[k]))continue
      const stop=Math.min((k+1)*stride,indices.length)
      for(let j=k*stride;j<stop;j+=3){
        a.fromBufferAttribute(p,indices[j])
        b.fromBufferAttribute(p,indices[j+1])
        c.fromBufferAttribute(p,indices[j+2])
        const found=side===T.BackSide?local.intersectTriangle(c,b,a,true,hit):
          local.intersectTriangle(a,b,c,side===T.FrontSide,hit)
        if(found&&hit.distanceToSquared(local.origin)<=lengthSq)return true
      }
    }
    return false
  }
}
function blocked(meshes,target,eye,batch) {
  const d=direction.subVectors(eye,target)
  const reach=d.length()+.46
  ray.set(target,d.normalize())
  ray.near=1.22
  ray.far=reach
  hits.length=0
  for(const mesh of meshes){
    const g=mesh.geometry
    if(batch&&g.attributes.tone&&g.index?.count>=1000&&g.attributes.position.itemSize===3&&
      !g.attributes.position.isInterleavedBufferAttribute&&!Array.isArray(mesh.material)&&
      g.drawRange.start===0&&g.drawRange.count>=g.index.count){
      if(batch(mesh))return true
      continue
    }
    mesh.raycast(ray,hits)
    if(hits.length)return true
  }
  return false
}

// The terrain is drawn separately from the street meshes. Follow the
// actual two-metre height grid and leave room for traffic on a high bank.
function hillside(target,eye) {
  const x=eye.x-target.x,y=eye.y-target.y,z=eye.z-target.z
  const steps=Math.ceil(Math.hypot(x,z)/1.5)
  for(let i=steps;i>0;i--){
    const t=i/steps
    const ground=11.30-reliefDrop(target.x+t*x,target.z+t*z)
    if(target.y+t*y<ground+.65+1.25*t)return true
  }
  return false
}

// Evaluate the default view from the front, middle and rear of the train.
// A roof with just one supporting column should not hide the entire train.
// The user can always take over the orbit with a drag, tilt or zoom.
export function orbitView(world,eye,target,a,h,radius,clear,hall,sim,atStop) {
  function pose(yaw,angle,length=radius){
    eye.set(Math.sin(yaw)*Math.cos(angle),Math.sin(angle),Math.cos(yaw)*Math.cos(angle)).multiplyScalar(length).add(target)
  }
  pose(a,h)
  if(!clear)return
  const automatic=atStop&&sim.v===0&&world.pan===0&&world.tilt===0&&world.zoom===1
  const cached=world.sight
  if(cached&&cached.mode===5&&cached.automatic===automatic&&cached.target.distanceToSquared(target)<.36&&
      Math.abs(cached.a-a)<.012&&Math.abs(cached.h-h)<.009&&Math.abs(cached.radius-radius)<.15){
    pose(a+cached.da,h+cached.dh,cached.length)
    return
  }
  const meshes=localMeshes(world,target,automatic?hall:null,radius+17,automatic)
  const front=automatic&&point(sim.track,sim.s-1,2.1)
  const rear=automatic&&point(sim.track,sim.s-Math.min(32,(world.train?.length??26)-1),2.1)
  const facing=automatic&&Math.atan2(front.x-target.x,front.z-target.z)
  const batch=automatic&&batchBlocker()
  const body=automatic&&new T.Vector3()
  let best=-1,da=0,dh=0,length=radius
  const hidden=p=>(automatic&&hillside(p,eye))||blocked(meshes,p,eye,batch)
  function test(yaw,angle,r=radius){
    pose(yaw,angle,r)
    let score=hidden(target)?0:4
    if(automatic){
      if(!hidden(front))score+=3
      if(!hidden(rear))score+=2
      // Platform roofs can mask the whole window band even when all
      // three centre-line probes pass over their edge.
      if(score===9){
        const side=Math.sin(yaw-facing)>0?1.18:-1.18
        body.set(target.x+side*Math.cos(facing),target.y-.36,target.z-side*Math.sin(facing))
        if(hidden(body))score--
      }
    }
    if(score>best){
      best=score;da=yaw-a;dh=angle-h;length=r
    }
    return automatic?score===9:score===4
  }
  if(!test(a,h)){
    const closer=Math.min(radius,45)
    if(automatic)for(const yaw of [.62,-1.11,1.11,-2.16,2.16]){
      if(test(facing+yaw,h,closer))break
    }
    // Narrow city streets leave an open corridor along the track. Try
    // that direction before raising the lens above the surrounding roofs.
    if(automatic&&radius<42&&best<8)for(const yaw of [.27,-.27]){
      if(test(facing+yaw,h))break
    }
    if(best<(automatic?9:4))for(let step=1;h+.18*step<1.6;step++){
      const tilt=h+.18*step
      // Between two roofs a steeper shot would show only the train's
      // roof. Look along the open strip at the platform edge first.
      if(automatic&&step===3&&best>=4&&[.33,-.33,.21,-.21,.13,-.13].some(
        yaw=>test(facing+yaw,.065,Math.min(radius,25))))break
      if(test(a,Math.min(1.52,tilt),automatic?closer:radius))break
      if(automatic&&tilt<.84&&test(facing+.85,tilt,closer))break
    }
    // A continuous hall can cover the whole track. Look down its open
    // end just below the eaves while retaining the overview controls.
    if(automatic&&best<6){
      for(const delta of [2.93,3.35]){
        if(test(facing+delta,.103,Math.min(radius,30)))break
      }
      if(best<9)for(const delta of [.27,-.27,.16,-.16,0]){
        if(test(facing+delta,.055,Math.min(radius,23)))break
      }
    }
    pose(a+da,h+dh,length)
  }
  world.sight={mode:5,automatic,target:target.clone(),a,h,da,dh,tilt:h+dh,radius,length}
}

export function platformView(world,eye,target,hall,sim,offset,lead) {
  const cached=world.sight
  const still=sim.v===0&&Math.abs(sim.s-stopTarget(sim.track,sim.here))<8
  if(cached&&cached.mode===0&&cached.still===still&&cached.target.distanceToSquared(target)<.16){
    eye.add(cached.delta)
    return
  }
  const meshes=localMeshes(world,target,still?hall:null,lead+9)
  const original=eye.clone(),nose=point(sim.track,sim.s-.37,1.53)
  const sign=Math.sign(offset)||1
  const margin=new T.Vector3(),sideEye=new T.Vector3()
  let best=-1
  const chosen=eye.clone()
  function free(){
    let score=blocked(meshes,target,eye)?0:8
    if(!still)return score>0
    if(!blocked(meshes,nose,eye))score+=6
    // At a stop, a column just beside the lens can cover half the frame.
    // Check an aperture as well as the ray through the centre of the image.
    margin.set(target.z-eye.z,0,eye.x-target.x).normalize()
    // Rays must converge at the lens. A 10 cm post immediately in front
    // of the camera may fit entirely between two parallel samples.
    const spread=target.distanceTo(eye)*.115
    for(const d of [-1,1,-2,2,-3,3]){
      sideEye.copy(target).addScaledVector(margin,d*spread)
      if(!blocked(meshes,sideEye,eye))score++
    }
    if(score>best){
      best=score
      chosen.copy(eye)
    }
    return score===20
  }
  if(!free()){
    const pos=(x,d,y)=>eye.set(...sim.track.at(sim.s+d,x*sign,y))
    const y=1.58
    const alternatives=[[Math.abs(offset),lead-1.12,y],[2.59,lead,y],[1.97,lead+1.6,y],[2.12,lead-1.6,1.7],
      [1.73,lead+.43,1.92],[-2.65,lead,1.55],[-1.88,lead+.5,y],[.9,lead+2.6,1.85]]
    for(const q of alternatives){
      pos(...q)
      if(free())break
    }
    if(still)eye.copy(chosen)
  }
  world.sight={mode:0,still,target:target.clone(),delta:eye.clone().sub(original)}
}
