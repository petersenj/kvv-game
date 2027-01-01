import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createPacer,renderPlan,presets,scales} from '../src/rendering/graphics.js'
import {createWarmup,programKey} from '../src/rendering/shader-warmup.js'
import {dispose} from '../src/rendering/geometry.js'
import {beyondReflection} from '../src/rendering/lens.js'
import {complete} from '../src/shared/steps.js'
import {plazaPeopleSteps} from '../src/stations/hbf/plaza-people.js'

const gpu={edge:8192,samples:4,filtering:16,mobile:false}
// Fixed work plus a part that scales with the number of pixels.
function drive(pacer,seconds,cost,seen=[]){
  for(let t=0;t<seconds*1000;){
    const ms=cost(pacer.scale)
    t+=ms
    const change=pacer.sample(ms)
    if(change)seen.push([change,pacer.scale])
  }
  return seen
}

test('A slow scene lowers the resolution and a fast one restores it',()=>{
  const pacer=createPacer()
  drive(pacer,20,k=>6+40*k*k)
  assert(pacer.scale<1&&6+40*pacer.scale**2<=25)
  drive(pacer,120,k=>3+6*k*k)
  assert.equal(pacer.scale,1)
})

test('A 60 Hz display does not make the picture pump',()=>{
  const vsync=ms=>Math.ceil(ms/16.7)*16.7
  const seen=drive(createPacer(),600,k=>vsync(5+18*k*k))
  assert(seen.length<=16,JSON.stringify(seen))
  assert.deepEqual(drive(createPacer(),60,()=>16.7),[])
})

test('A frame limit elsewhere keeps the full resolution most of the time',()=>{
  const pacer=createPacer()
  let full=0,all=0
  drive(pacer,300,k=>{all++;full+=k===1;return 33.3})
  assert(full/all>.85,full/all)
})

test('Stutter and pauses are not taken for a slow graphics chip',()=>{
  const pacer=createPacer()
  let i=0
  assert.deepEqual(drive(pacer,60,()=>++i%40?16.7:400),[])
  for(let j=0;j<50;j++)assert.equal(pacer.sample(5000),null)
  assert.equal(pacer.scale,1)
})

test('Uneven frame times count with their average',()=>{
  const pacer=createPacer()
  let i=0
  drive(pacer,20,()=>++i%5<3?8:90)
  drive(pacer,20,()=>++i%5<3?8:90)
  assert(!drive(pacer,60,()=>++i%5<3?8:90).some(([change],n,all)=>change==='scale'&&n&&all[n][1]>all[n-1][1]&&all[n][1]<1))
})

test('The lowest step reports a device that needs another profile',()=>{
  const pacer=createPacer()
  assert(drive(pacer,60,k=>45+80*k*k).some(([change])=>change==='floor'))
  assert.equal(pacer.scale,scales.at(-1))
})

test('The dynamic resolution keeps a lower limit and the chosen samples',()=>{
  const half=renderPlan(presets[2],1920,1080,1,gpu,.5)
  assert.deepEqual([half.width,half.height],[960,540])
  assert.equal(half.samples,4)
  const phone=renderPlan(presets[0],402,874,1,gpu,.5)
  assert.equal(phone.width,402)
  assert.equal(renderPlan(presets[2],1920,1080,1,gpu).dynamic,1)
  const full=renderPlan(presets[2],3840,2160,1,gpu),low=renderPlan(presets[2],3840,2160,1,gpu,.6)
  assert.equal(low.samples,full.samples)
  const edgeFull=renderPlan(presets[2],2560,1639,1,gpu),edgeLow=renderPlan(presets[2],2560,1639,1,gpu,.6)
  assert.equal(edgeFull.samples,2)
  assert.equal(edgeLow.samples,edgeFull.samples)
})

function mockRenderer(){
  const records=new Map(),state={ready:false,compiled:[]}
  let target=null
  return {state,getRenderTarget:()=>target,setRenderTarget:t=>target=t,
    properties:{get:m=>records.get(m)||{}},
    compile(root){root.traverse(o=>{if(o.material){
      state.compiled.push([o.material,target])
      records.set(o.material,{programs:new Map([['a',{isReady:()=>state.ready}]])})
    }})}}
}
const unit=(material=new T.MeshBasicMaterial())=>{
  const group=new T.Group();group.add(new T.Mesh(new T.PlaneGeometry(1,1),material));return group
}

test('Scenery waits for its shaders without staying hidden for good',()=>{
  const renderer=mockRenderer(),scene=new T.Scene(),camera=new T.Camera()
  let time=0
  const warmup=createWarmup(renderer,new Set(),{now:()=>time})
  const first=unit(),later=unit(),stuck=unit()
  scene.add(first)
  warmup.update(scene.children,scene,camera,null,true)
  assert(first.visible)
  scene.add(later)
  warmup.update(scene.children,scene,camera,null,false)
  assert(first.visible&&!later.visible)
  warmup.restore()
  assert(later.visible)
  renderer.state.ready=true
  warmup.update(scene.children,scene,camera,null,false)
  assert(later.visible&&!warmup.waiting)
  renderer.state.ready=false
  scene.add(stuck)
  warmup.update(scene.children,scene,camera,null,false)
  assert(!stuck.visible)
  warmup.restore();time=4001
  warmup.update(scene.children,scene,camera,null,false)
  assert(stuck.visible)
  renderer.state.ready=false
  const flip=unit()
  scene.add(flip)
  warmup.update(scene.children,scene,camera,{},false)
  assert(first.visible&&later.visible&&!flip.visible)
})

test('One material per program survives unloading its station',()=>{
  const renderer=mockRenderer(),shared=new Set(),scene=new T.Scene()
  const warmup=createWarmup(renderer,shared)
  const a=unit(),b=unit(),glass=unit(new T.MeshBasicMaterial({transparent:true}))
  scene.add(a,b,glass)
  warmup.update([...scene.children],scene,new T.Camera(),null,true)
  assert.equal(shared.size,2)
  const lost=[]
  for(const group of [a,b,glass])group.children[0].material.addEventListener('dispose',()=>lost.push(group))
  for(const group of [a,b,glass])dispose(group,shared)
  assert.deepEqual(lost,[b])
  assert.notEqual(programKey(a.children[0]||new T.Mesh(),new T.MeshBasicMaterial()),
    programKey(new T.Mesh(),new T.MeshBasicMaterial({alphaTest:.3})))
})

test('City blocks compile both materials and keep the current one',()=>{
  const renderer=mockRenderer(),scene=new T.Scene(),block=unit()
  const mesh=block.children[0],source=mesh.material,material=new T.MeshBasicMaterial({transparent:true})
  block.userData.buildingItems=[{mesh,source,material}]
  scene.add(block)
  createWarmup(renderer,new Set()).update([block],scene,new T.Camera(),null,true)
  assert.deepEqual(renderer.state.compiled.map(([m])=>m),[source,material])
  assert.equal(mesh.material,source)
})

test('Plaza people stay in reflections while anyone is near the train',()=>{
  const root=complete(plazaPeopleSteps({shadow:null,main:new T.MeshBasicMaterial()}))
  root.position.set(300,2,-150);root.rotation.y=.7
  root.updateMatrixWorld(true)
  const omitted=(x,z)=>root.children.map(o=>beyondReflection(o,root.localToWorld(new T.Vector3(x,1,z))))
  // Both ends are more than 40 m away from the centre of the batch.
  for(const x of [-60,0,60])assert.deepEqual(omitted(x,-30),[false,false],x)
  assert.deepEqual(omitted(-200,-30),[true,true])
  assert.deepEqual(omitted(0,120),[true,true])
})
