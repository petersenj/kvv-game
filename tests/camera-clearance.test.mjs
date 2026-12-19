import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch} from '../src/rendering/geometry.js'
import {Track,lines,route} from '../src/simulation/simulation.js'
import {reliefDrop} from '../src/world/terrain/relief.js'
import {orbitView} from '../src/world/camera-clearance.js'

function station(track={at:(s,x,h)=>[100000+x,11.5+h,120000-s]},s=0){
  const world={streets:new Map(),sections:new Map(),nearby:new Map(),
    train:{length:37},pan:0,tilt:0,zoom:1}
  const sim={track,s,v:0},hall=new T.Group()
  const target=new T.Vector3(...track.at(s-14,0,1.64))
  const initial=new T.Vector3(...track.at(s+28,31,24))
  const delta=initial.clone().sub(target)
  function view(clear=true){
    const eye=new T.Vector3()
    orbitView(world,eye,target,Math.atan2(delta.x,delta.z)+world.pan,
      Math.asin(delta.y/delta.length())+world.tilt,delta.length()/world.zoom,clear,hall,sim,true)
    return eye
  }
  return {world,sim,hall,target,initial,view}
}

test('Langenbrand S8 keeps the lens and sightline above the uphill road',()=>{
  const id='08216:34670'
  const service=route(lines.findIndex(l=>l.id==='S8'&&l.back.includes(id)),true)
  service.first=service.stops.findIndex(stop=>stop.id===id)
  const track=new Track(service)
  const {target,initial,view}=station(track,service.stops[service.first].pos)
  function clearance(eye){
    let lowest=Infinity
    for(let i=1;i<=200;i++){
      const {x,y,z}=target.clone().lerp(eye,i/200)
      lowest=Math.min(lowest,y-11.30+reliefDrop(x,z))
    }
    return lowest
  }
  assert.ok(clearance(initial)<.5)
  assert.ok(clearance(view())>1)
})

function coveredStation(){
  const stop=station(),batch=new Batch()
  // Use one large indexed mesh, as for the real platform and roof.
  for(let i=0;i<42;i++)batch.box(0,4.2,2*i-41,50,.2,2,0xffffff)
  batch.mesh(new T.MeshBasicMaterial({side:T.DoubleSide}),stop.hall)
  stop.hall.position.set(100000,11.5,120014)
  stop.hall.rotation.y=.23
  return stop
}

test('An uninterrupted canopy gets a cached view beneath the eaves',()=>{
  const {world,hall,view,target,initial}=coveredStation()
  const eye=view(),first=world.sight
  const obstructed=p=>new T.Raycaster(target,p.clone().sub(target).normalize(),0,p.distanceTo(target))
    .intersectObject(hall).length>0
  assert.ok(obstructed(initial))
  assert.ok(!obstructed(eye))
  assert.ok(eye.y>target.y&&eye.y<hall.position.y+4.1)
  assert.ok(view().distanceTo(eye)<1e-8)
  assert.equal(world.sight,first)
})

test('A high glass canopy affects the overview but normal platform glazing does not',()=>{
  const {world,hall,initial,view}=coveredStation()
  const glass=hall.children[0].material
  glass.transparent=true
  world.mat={glazing:glass}
  assert.ok(view().distanceTo(initial)<1e-8)
  hall.position.y+=3
  world.sight=null
  assert.ok(view().y<hall.position.y+4.1)
  assert.ok(view(false).distanceTo(initial)<1e-8)
})

test('Manual input, a rolling train and special station views keep their own poses',()=>{
  const {world,sim,view,initial}=coveredStation()
  const low=view()
  assert.ok(view(false).distanceTo(initial)<1e-8)
  for(const [key,value] of [['pan',.001],['tilt',.001],['zoom',1.001]]){
    const old=world[key]
    world[key]=value
    assert.ok(view().distanceTo(initial)<.1)
    world[key]=old
    assert.ok(view().distanceTo(low)<1e-8)
  }
  sim.v=.1
  assert.ok(view().distanceTo(initial)<1e-8)
  sim.v=0
  assert.ok(view().distanceTo(low)<1e-8)
})
