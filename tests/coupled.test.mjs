import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeTrain} from '../src/vehicles/train.js'
import {dispose} from '../src/rendering/geometry.js'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {counterFits} from '../src/vehicles/vehicle-layout.js'
import {canWalk} from '../src/simulation/walk.js'

function approach(id,stop,remaining,free=true,reverse=false){
  const sim=new Simulation(route(lines.findIndex(l=>l.id===id),reverse),free)
  const i=sim.service.stops.findIndex(s=>s.id===stop)
  assert.ok(i>0,stop)
  sim.current=i-1
  sim.s=sim.next.pos-remaining
  sim.doors=0
  sim.doorMode='closed'
  return sim
}

test('Free driving allows a 15 m early stop with only the doors beside the kerb',()=>{
  const sim=approach('1','k19',15)
  const pos=sim.s
  sim.toggleDoors()
  assert.equal(sim.s,pos)
  assert.equal(sim.here.id,'k19')
  assert.equal(sim.doorMode,'opening')
  sim.doors=1
  sim.doorMode='open'
  assert.equal(sim.doorMask,0b00000111)
  assert.ok(canWalk(sim))
  sim.doorMode='closed'
  sim.doors=0
  sim.toggleDoors()
  assert.equal(sim.doorMode,'opening')
  assert.equal(sim.s,pos)
  for(const [distance,free,v] of [[15.01,true,0],[8,false,0],[-7.01,true,0],[15,true,.1]]){
    const outside=approach('1','k19',distance,free)
    outside.v=v
    outside.toggleDoors()
    assert.equal(outside.doorMode,'closed')
  }
})

test('S5 releases both units on a long platform and only aligned doors at Badallee',()=>{
  for(const [stop,offset,mask] of [['07334:1731',15,255],['07334:1739',0,15],['07334:1739',15,3]]){
    const sim=approach('S5',stop,offset)
    sim.toggleDoors()
    assert.equal(sim.doorMode,'opening')
    sim.doors=1
    assert.equal(sim.doorMask,mask)
    assert.equal(sim.partialRelease,mask!==255)
  }
  const short=approach('S4','08125:1565',15)
  const pos=short.s
  short.toggleDoors()
  assert.equal(short.doorMode,'closed')
  assert.equal(short.next.id,'08125:1565')
  assert.equal(short.s,pos)
})

test('The opposing train needs double track and a valid route under its rear unit',()=>{
  const track={route:{stops:[{pos:0},{pos:200}]},low:0,high:1,singleAt:s=>s>=60&&s<=66}
  assert.ok(counterFits(track,0,37))
  assert.ok(!counterFits(track,0,75.3))
  assert.ok(!counterFits(track,125,75.3))
  assert.ok(counterFits(track,100,75.3))
})

// Only the display canvases need a DOM. Use real meshes, transforms and door drives.
function vehicle(id,mat){
  const prev=globalThis.document
  globalThis.document={createElement(){
    const canvas={getContext:()=>({canvas,save(){},restore(){},fillRect(){},fillText(){},transform(){},
      beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},fill(){},arc(){}})}
    return canvas
  }}
  try{return makeTrain(mat,{id,destination:'Karlsruhe'})}
  finally{
    if(prev===undefined)delete globalThis.document
    else globalThis.document=prev
  }
}

test('GT6, NET and ET bodies and couplers follow both curves and grades',()=>{
  const curve={at:s=>[40*Math.cos(s/40),s*.03,-40*Math.sin(s/40)]}
  for(const [id,count] of [['5',4],['1',8],['S1',10],['S5',8]]){
    let leaves
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),
      doorLight:doors=>{leaves=doors}}
    const train=vehicle(id,mat)
    for(const reverse of [false,true]){
      train.move(curve,150,1,0,reverse,reverse?-1:1,1<<(count-1))
      train.group.updateMatrixWorld(true)
      train.group.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),id))
      assert.equal(leaves.length,count*2)
      assert.ok(leaves.slice(0,-2).every(leaf=>leaf.locked))
      assert.ok(leaves.slice(-2).every(leaf=>!leaf.locked))
      const link=train.group.getObjectByName('Kupplung')
      if(id==='5'){assert.equal(link,undefined);continue}
      const rear=new T.Vector3(0,.63,0).applyMatrix4(train.cars[3].matrixWorld)
      const end=new T.Vector3(0,0,1).applyMatrix4(link.matrixWorld)
      assert.ok(end.distanceTo(rear)<1e-6,id)
    }
    dispose(train.group)
  }
})
