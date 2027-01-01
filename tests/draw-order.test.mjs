import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Matrix4,Mesh} from 'three'
import {byDefault,vehicleFirst} from '../src/rendering/draw-order.js'
import {steady} from '../src/rendering/lens.js'

const item=(object,id,rest={})=>({object,id,groupOrder:0,renderOrder:0,material:{id:1},z:0,...rest})

test('The own vehicle is drawn before the world, which keeps its order',()=>{
  const vehicle=new Group(),car=new Group(),wall=new Mesh(),desk=new Mesh()
  vehicle.add(car);car.add(wall,desk)
  const items=[item(new Mesh(),1,{renderOrder:-2}),item(new Mesh(),2,{z:.9}),item(new Mesh(),3,{z:.2}),
    item(new Mesh(),4,{groupOrder:1}),item(new Mesh(),5,{renderOrder:981}),
    item(wall,6,{material:{id:9},z:.5}),item(desk,7,{material:{id:4},z:.7})]
  assert.deepEqual([...items].sort(vehicleFirst(vehicle)).map(i=>i.id),[7,6,1,3,2,5,4])
  assert.deepEqual([...items].sort(byDefault).map(i=>i.id),[1,3,2,7,6,5,4])
})

test('A mirror image is only reused while the view stays put',()=>{
  const view=new Matrix4().makeRotationY(.4).setPosition(.1,1.9,2.8)
  const turned=angle=>new Matrix4().makeRotationY(.4+angle).setPosition(.1,1.9,2.8)
  assert.ok(steady(view,turned(.0004)))
  assert.ok(!steady(view,turned(.003)))
  assert.ok(!steady(view,view.clone().setPosition(.1,1.91,2.8)))
})
