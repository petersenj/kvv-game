import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Batch,S } from '../src/rendering/geometry.js'
import { walkSurface } from '../src/simulation/walk-surface.js'
import { walkCamera,canWalk } from '../src/simulation/walk.js'

function island(side=1){
  const sim={s:100,here:{id:'walk-test',pos:100},current:0,v:0,doorMode:'open',platformSide:side,
    track:{frame:()=>({x:700,z:-50,b:1,c:0,a:Math.PI/2}),height:()=>11.5}}
  const hall=new T.Group(),b=new Batch()
  hall.userData.platformY=.4
  hall.position.set(700,11.5,-50)
  hall.rotation.y=-Math.PI/2
  // Two platforms, a separate patch and a full-width fence on one side.
  for(const x of [3.4,-3.4])b.box(x,.2,7,3.8,.4,42,0x939393,S.concrete)
  b.box(3.4,.2,33,3.8,.4,4,0x939393,S.concrete)
  b.box(3.4,1.15,21,3.8,1.5,.034,0x939393,S.steel)
  b.box(-3.4,1.15,-6,.2,1.5,.2,0x939393,S.steel)
  b.mesh(new T.MeshBasicMaterial(),hall)
  const world={halls:new Map([[0,hall]])}
  const surface=walkSurface(world,sim)
  return {surface,sim,world}
}

test('Walking stays on the connected platform, away from posts and tracks',()=>{
  const {surface,sim,world}=island()
  assert(surface.x>1.5&&surface.x<5.3)
  assert.equal(surface.height(0,0),null)
  assert.equal(surface.height(-3,0),null)
  assert.equal(surface.height(3,-23),null)
  assert.equal(surface.height(3,-33),null)
  assert(Math.abs(surface.height(3,0))<1e-4)
  sim.platformSide=-1
  const west=walkSurface(world,sim)
  assert(west.x<-1.5&&west.x>-5.3)
  assert.equal(west.height(-3.4,6),null)
  assert.notEqual(west.height(-3,-23),null)
  sim.here.technical=true
  assert.equal(walkSurface(world,sim),undefined)
})

test('Forward movement follows the camera heading after turning and stays inside the edge',()=>{
  const cam=new T.PerspectiveCamera(60,1.61,.05,480)
  for(const side of [-1,1]){
    const {surface}=island(side)
    const walk=walkCamera(surface,5)
    for(const pan of [0,.5,1.95,-3.4,5.6]){
      walk.reset()
      walk.pose(cam,pan,.51)
      const normal=cam.getWorldDirection(new T.Vector3())
      const initial=cam.position.clone()
      walk.keys.add('KeyW')
      walk.update({pan},.061)
      walk.pose(cam,pan,.51)
      const travel=cam.position.clone().sub(initial)
      normal.y=0;travel.y=0
      assert(normal.normalize().dot(travel.normalize())>.995)
      assert(Math.abs(cam.matrix.makeRotationFromQuaternion(cam.quaternion).elements[1])<1e-6)
      walk.release()
    }
    walk.reset()
    walk.joystick(0,-1)
    for(let i=0;i<17;i++)walk.update({pan:0},.8)
    const {x,z}=walk.position
    assert(Math.abs(x)>1.51)
    assert.notEqual(surface.height(x,z),null)
    walk.release()
    for(let i=0;i<10;i++)walk.update({pan:0},.2)
    assert.equal(walk.position.x,x)
    assert.equal(walk.position.z,z)
  }
})

test('On a short platform the first walking view looks along the train on either side',()=>{
  const cam=new T.PerspectiveCamera()
  for(const x of [-2.4,2.4])for(const z of [-8,-9,-11]){
    const surface={frame:{x:0,z:0,a:0,b:0,c:1},level:0,x,z,height:()=>0}
    walkCamera(surface,5).pose(cam)
    const sight=cam.getWorldDirection(new T.Vector3())
    assert.ok(Math.abs(sight.z)>.94)
    assert.ok(sight.x*x<0)
  }
})

test('Exit requires a stopped train at a passenger platform with open doors',()=>{
  const {sim}=island()
  assert(canWalk(sim))
  for(const delta of [{doorMode:'closed'},{doorMode:'opening'},{v:.03},{s:107.55},{finished:true},{here:{pos:100,technical:true}}]){
    assert(!canWalk({...sim,...delta}))
  }
})

