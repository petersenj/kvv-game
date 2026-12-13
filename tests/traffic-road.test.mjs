import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,BufferGeometry,Matrix4,Vector3,MeshBasicMaterial} from 'three'
import {registerRoad,roadPoint,signalDrop} from '../src/traffic-roads.js'
import {roadPose} from '../src/traffic-chassis.js'
import {pavementPatch} from '../src/traffic-shadows.js'
import {vehicles,wheelOffset} from '../src/traffic-vehicles.js'
import {TrafficFlow} from '../src/traffic-motion.js'
import {buildTraffic} from '../src/traffic.js'

// A synthetic tile outside the active network isolates the triangle tests
// from regional survey changes. +X is the road's forward direction.
const tile=733,X=tile*192
const close=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,`${a} vs. ${b}`)
const sample=(x,z)=>roadPoint(X+x,X+z,1,0)
const point=(x,drop,cross=0)=>({x,y:92,nx:0,nz:1,drop,cross})
function add(pts,kind=32,elevated=false){
  const root=new Group()
  registerRoad(root,tile,tile,kind,pts,8,elevated)
  const mesh=new Mesh(new BufferGeometry())
  root.add(mesh)
  return ()=>{mesh.geometry.dispose();mesh.material.dispose()}
}
function car(spec,s=92){
  return {x:X+s,z:X+92,dx:1,dz:0,s,angle:-Math.PI*.5,spec,half:spec.length*.5,
    kind:vehicles.indexOf(spec),lane:{id:5},paint:0x9a8874,dist:10,opacity:1,brake:false}
}

test('Pavement contact follows the same diagonal and crossfall as the road mesh',()=>{
  const release=add([point(84,-2,.05),point(100,-4,-.01)],34)
  try{
    const a=sample(88,90),b=sample(96,94)
    assert(a.mapped&&b.mapped)
    // Both first corners are at x=84, followed by the left corner at 100.
    close(a.height,11.331+.5*1.8+.25*2.2+.25*4.04)
    close(b.height,11.331+.25*4.04+.25*2.2+.5*3.96)
    close(a.bank,.05)
    close(b.bank,-.01)
    assert(!sample(96,97).mapped)
  }finally{release()}
  assert(!sample(88,90).mapped)
})

test('Intersecting streets and streamed replacements retain their own level',()=>{
  const first=add([point(48,4),point(148,4)])
  const second=add([point(48,4),point(148,4)])
  const deck=add([44,143].map(y=>({x:92,y,nx:-1,nz:0,drop:-3,cross:0})),32,true)
  first()
  try{
    close(sample(92,92).height,7.334)
    const upper=roadPoint(X+92,X+92,0,1)
    close(upper.height,14.334)
    assert.equal(upper.layer,2)
    assert.equal(sample(92,92).layer,1)
  }finally{second();deck()}
  assert(!sample(92,92).mapped)
})

test('All seven vehicles rest on both axles on hills above and below the origin',()=>{
  const rot=new Matrix4()
  for(const [h,slope,bank]of [[84,.125,.047],[-6,-.13,-.055],[0,0,0]]){
    const release=add([point(42,-h+50*slope,bank),point(142,-h-50*slope,bank)])
    try{
      for(const spec of vehicles){
        const c=car(spec),pose=roadPose(c)
        close(pose.height,11.334+h)
        close(pose.pitch,Math.atan(slope))
        const m=new Matrix4().makeRotationY(c.angle).multiply(rot.makeRotationX(pose.pitch))
          .multiply(rot.makeRotationZ(pose.roll)).setPosition(c.x,pose.height,c.z)
        for(const z of spec.axles)for(const d of [-1,1]){
          const tire=new Vector3(d*wheelOffset(spec),0,z).applyMatrix4(m)
          close(tire.y,roadPoint(tire.x,tire.z,c.dx,c.dz).height)
        }
      }
    }finally{release()}
  }
})

test('Underbody, headlight and rear reflection samples bend over a crest',()=>{
  const release=add([point(54,-2),point(92,-5),point(130,-3)])
  try{
    const c=car(vehicles.at(-1)),pose=roadPose(c)
    const {geometry,place}=pavementPatch(4)
    for(const lit of [0,.62,1]){
      place(2,c,lit)
      const {position,uv}=geometry.attributes
      for(let i=0;i<position.count;i+=3){
        const row=uv.getY(i)
        const u=position.getY(i)*c.half+position.getZ(i)+uv.getX(i)*lit
        const array=geometry.attributes['road'+(row>>1)].array
        close(pose.height+array[8+2*(row%2)],sample(92-u,92).height)
      }
    }
    geometry.dispose()
  }finally{release()}
})

test('Running lights, tyres and traffic signals share the mounted height after an update',()=>{
  const release=add([point(42,1,.04),point(142,-9,.04)])
  const main=new MeshBasicMaterial()
  main.uniforms={}
  const c=car(vehicles[3]),root=buildTraffic({main})
  const p={x:X+96,z:X+93,angle:.3,id:2,phase:0},original=TrafficFlow.prototype.update
  const matrix=(name,index=0)=>{
    const model=root.children.find(mesh=>mesh.name===name)
    assert(model.count>index)
    const m=new Matrix4()
    model.getMatrixAt(index,m)
    return m
  }
  try{
    TrafficFlow.prototype.update=function(){
      this.cars=[c];this.head={x:c.x,z:c.z};this.posts=[p]
      return true
    }
    root.userData.update({time:18,night:true,rain:true})
    const carMatrix=matrix('suv 2'),r=c.spec.wheelRadius
    const axis=new Vector3()
    for(const [i,z]of c.spec.axles.entries()){
      const axle=matrix('suv 3',i)
      axis.setFromMatrixPosition(axle)
      assert(axis.distanceTo(new Vector3(0,r,z).applyMatrix4(carMatrix))<1e-5)
    }
    const [u,h,v]=c.spec.lights
    axis.setFromMatrixPosition(matrix('Running lights'))
    assert(axis.distanceTo(new Vector3(-u,h,v).applyMatrix4(carMatrix))<1e-5)
    const pole=matrix('Traffic signals')
    close(pole.elements[13]+root.position.y,11.3-signalDrop(p.x,p.z,p.angle))
    close(pole.elements[5],1)
    close(matrix('Road reflections').elements[13],carMatrix.elements[13])
  }finally{
    TrafficFlow.prototype.update=original
    for(const m of root.children){m.geometry.dispose();m.material.dispose();m.dispose()}
    release()
  }
})
