import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {dispose} from '../src/rendering/geometry.js'
import {vehicleLength,vehicleType} from '../src/vehicles/vehicle-layout.js'
import {makeRegionalCounter} from '../src/vehicles/regional-counter.js'
import {regionalUnit} from '../src/vehicles/yard-trains-regio.js'

test('Regional traffic follows curves in reverse chainage and reuses a single sign texture',t=>{
  const before=globalThis.document,labels=[]
  t.after(()=>{if(before===undefined)delete globalThis.document;else globalThis.document=before})
  globalThis.document={createElement(){
    const ctx=new Proxy({fillText:text=>labels.push(text)},{get:(target,key)=>target[key]??(()=>{})})
    return {getContext:()=>ctx}
  }}
  const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial()}
  const service={id:'RE45',vehicle:'DBRegio',destination:'Karlsruhe Hbf',regional:true}
  const train=makeRegionalCounter(mat,service)
  assert.equal(vehicleType(service),'DBRegio')
  assert.equal(vehicleLength(service),67)
  assert.equal(train.length,vehicleLength(service))
  assert.equal(train.cars.length,3)
  assert.equal(labels.at(-1),'RE45  Karlsruhe Hbf')
  const count=labels.length
  train.setDestination('RE45','Karlsruhe Hbf')
  assert.equal(labels.length,count)
  train.setDestination('RB44','Rastatt')
  assert.equal(labels.at(-1),'RB44  Rastatt')
  train.move({at:s=>[0,0,s]},100,0,0,true)
  const tail=train.cars[2].children[0]
  assert.equal(tail.getWorldPosition(new T.Vector3()).z,167)
  train.move({at:s=>[300*Math.sin(s/300),0,300*Math.cos(s/300)]},100,0,0,true)
  assert.ok(Math.abs(train.cars[0].rotation.y-train.cars[2].rotation.y)>.1)
  const maps=new Set()
  let triangles=0,calls=0
  train.group.traverse(o=>{
    if(!o.isMesh)return
    if(o.material.map)maps.add(o.material.map)
    triangles+=o.geometry.index.count/3
    calls++
  })
  assert.ok(calls<=8&&triangles<22000,calls+' draws, '+triangles+' triangles')
  assert.equal(maps.size,1)
  let disposed=0
  for(const map of maps)map.addEventListener('dispose',()=>disposed++)
  dispose(train.group,new Set(Object.values(mat)))
  assert.equal(disposed,1)
  const yard=regionalUnit(mat,'red',0)
  assert.equal(yard.length,56)
  yard.move({at:s=>[0,0,s]},100)
  assert.equal(yard.cars[2].children[0].getWorldPosition(new T.Vector3()).z,44)
  dispose(yard.group)
})
