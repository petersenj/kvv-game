import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { createSprint } from '../src/vehicles/sprint/sprint.js'
import { doorCentersFor,vehicleLength } from '../src/vehicles/vehicle-layout.js'
import { dispose } from '../src/rendering/geometry.js'

// The display raster is checked in a browser. In Node record the actual
// strings written on a destination change, without a DOM dependency.
function train(traffic=false){
  const words=[]
  const context={fillText:t=>words.push(t),transform(){},beginPath(){},moveTo(){},
    lineTo(){},closePath(){},fill(){},fillRect(){}}
  const before=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const service={id:'X',destination:'Bretten',sprint:true}
  const material={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),
    doorLight(leaves,side,open){material.lights={leaves,side,open}}}
  try{return {model:createSprint(material,service,traffic),material,service,words}}
  finally{
    if(before===undefined)delete globalThis.document
    else globalThis.document=before
  }
}
const straight={at:(s,x=0)=>[x,0,-s],frame:s=>({x:0,z:-s,c:1,b:0})}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,`${a} vs ${b}`)

test('Sprint 320 uses a single twenty-metre body, two pivoting bogies and two low entrances',()=>{
  const {model,service}=train()
  assert.equal(model.model,'Sprint 320')
  assert.equal(model.length,20)
  assert.equal(model.length,vehicleLength(service))
  assert.deepEqual(model.doorCenters,[5.2,14.8])
  assert.deepEqual(model.doorCenters,doorCentersFor(service))
  assert.equal(model.cars.length,1)
  const car=model.cars[0],bogies=car.children.filter(o=>o.name==='Drehgestell')
  assert.equal(bogies.length,2)
  const mesh=car.children.filter(o=>o.isMesh).sort((a,b)=>b.geometry.index.count-a.geometry.index.count)[0]
  mesh.geometry.computeBoundingBox()
  close(mesh.geometry.boundingBox.min.z,0)
  close(mesh.geometry.boundingBox.max.z,20)
  close(mesh.geometry.boundingBox.max.y,4.7475)
  model.group.traverse(o=>{
    if(!o.isMesh)return
    for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  })
  const r=62
  const curve={at:s=>[r-r*Math.cos(s/r),0,-r*Math.sin(s/r)],frame:s=>({b:Math.sin(s/r),c:Math.cos(s/r)})}
  model.move(curve,310)
  assert.ok(bogies[0].rotation.y*bogies[1].rotation.y<0)
  const camera=new T.PerspectiveCamera()
  model.rideCamera(camera)
  assert.ok(camera.position.toArray().every(Number.isFinite))
  dispose(model.group)
})

test('Each release mask moves the correct leaves and steps on either side',()=>{
  const {model,material}=train()
  const steps=model.cars[0].children.filter(o=>o.name==='Schiebetritt')
  assert.equal(steps.length,2)
  for(const d of [-1,1])for(const mask of [0,1,2,3])for(const open of [0,1]){
    model.move(straight,10,open,0,false,d,mask)
    const {leaves,side}=material.lights
    assert.equal(side,d)
    assert.equal(leaves.length,4)
    for(const [i,z] of model.doorCenters.entries()){
      const enabled=!!(mask&(1<<i)),deployed=enabled&&open
      close(steps[i].position.z,z)
      const reach=d*(steps[i].position.x+steps[i].scale.x*.409/2)
      if(deployed)assert.ok(reach>1.3)
      else assert.ok(reach<1.24)
      for(const {leaf,sgn,locked} of leaves.slice(2*i,2*i+2)){
        assert.equal(locked,!enabled)
        close((leaf.position.z-z)*sgn,deployed?1.046:.345)
        close(d*leaf.position.x,deployed?1.402:1.285)
      }
    }
  }
  dispose(model.group)
})

test('Routing, weather and reversing update the train in place',()=>{
  const {model,words}=train()
  words.length=0
  model.setDestination('S4','Karlsruhe Hbf')
  model.move(straight,102,1,0,false,-1)
  const state={doorMode:'open',time:4,rain:true,here:{id:'eu'},platformSide:-1}
  model.updateDisplays(state)
  assert.ok(words.includes('S4')&&words.includes('Karlsruhe Hbf'))
  assert.ok(words.includes('Ausstieg links')&&words.some(w=>w.includes('Europaplatz')))
  model.move(straight,168,0)
  model.updateDisplays({...state,time:6,rain:false,doorMode:'closed',next:{id:'py'},v:320/3.6})
  assert.ok(words.includes('Nächster Halt')&&words.some(w=>w.includes('Marktplatz')))
  const {model:counter}=train(true)
  counter.move({at:straight.at},350,0,0,true)
  close(Math.abs(counter.cars[0].rotation.y),Math.PI)
  dispose(model.group)
  dispose(counter.group)
})
