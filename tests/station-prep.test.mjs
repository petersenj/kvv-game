import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,CanvasTexture,Group,Mesh,MeshBasicMaterial} from 'three'
import {budget,createStationPrep,wantsPlaza} from '../src/world/station-prep.js'
import {complete} from '../src/shared/steps.js'

function setup(shared=new Set()){
  let time=0
  const log=[],renderer={
    initTexture:texture=>log.push(['texture',texture]),
    getRenderTarget:()=>null,setRenderTarget(){},
    render:scene=>log.push(['geometry',scene.children[0].geometry])
  }
  // Every step takes a millisecond.
  function* build(steps,name='group'){
    for(let i=0;i<steps;i++){time++;log.push([name,i]);yield}
    const group=new Group()
    group.name=name
    group.add(new Mesh(new BoxGeometry(),new MeshBasicMaterial({map:new CanvasTexture({})})))
    return group
  }
  return {log,build,prep:createStationPrep(renderer,shared,{now:()=>time})}
}

test('A station is built within the budget and uploaded one piece per frame',()=>{
  const {log,build,prep}=setup(),made=[]
  let frames=0,updated=0
  while(!frames||prep.waiting){
    const before=log.length
    assert.equal(prep.request('a',false,()=>{made.push(1);return build(20)},{first:()=>updated++}),undefined)
    prep.advance()
    assert.ok(log.length-before<=budget)
    assert.ok(log.slice(before).filter(([kind])=>kind!=='group').length<=1)
    assert.ok(++frames<100)
  }
  assert.ok(frames>=20/budget+2)
  assert.equal(made.length,1)
  assert.equal(updated,1)
  assert.deepEqual(log.slice(-2).map(([kind])=>kind),['texture','geometry'])
  const count=log.length,group=prep.request('a',true,()=>assert.fail('built twice'))
  assert.equal(group.name,'group')
  assert.equal(log.length,count)
  assert.equal(prep.has('a'),false)
})

test('A station that is needed at once is finished immediately',()=>{
  const {log,build,prep}=setup()
  assert.equal(prep.request('new',true,()=>build(9)).name,'group')
  assert.equal(log.length,9)
  prep.request('half',false,()=>build(9));prep.advance()
  assert.ok(log.length<18)
  assert.equal(prep.request('half',true,()=>assert.fail('started again')).name,'group')
  assert.equal(log.length,18)
})

test('Stations that are no longer wanted, or belong to another route, are dropped',()=>{
  const {build,prep}=setup(),a={},b={}
  let disposed=0
  function* tracked(){
    const group=yield* build(1)
    group.children[0].geometry.addEventListener('dispose',()=>disposed++)
    return group
  }
  for(let i=0;i<9;i++){prep.request('x',false,tracked,{owner:a});prep.advance()}
  assert.equal(prep.waiting,0)
  prep.request('x',false,tracked,{owner:b})
  assert.equal(disposed,1)
  prep.advance();prep.advance()
  assert.equal(prep.has('x'),false)
  prep.request('x',false,tracked);prep.reset()
  assert.equal(prep.has('x'),false)
})

test('Stations come before city tiles and shared textures are left alone',()=>{
  const shared=new Set(),{log,prep,build}=setup(shared)
  function* tile(){
    const group=yield* build(2,'tile')
    shared.add(group.children[0].material.map)
    return group
  }
  for(let i=0;i<20;i++){
    prep.request('tile',false,tile,{later:true})
    prep.request('hall',false,()=>build(6,'hall'))
    prep.advance()
  }
  const at=name=>log.findIndex(([kind])=>kind===name)
  assert.ok(at('hall')<at('tile'))
  assert.equal(log.filter(([kind])=>kind==='texture').length,1)
})

test('Steps run to the end in one go',()=>{
  assert.equal(complete((function*(){yield;yield;return 7})()),7)
})

test('A stop in preparation does not hold up the station square',()=>{
  const {log,build,prep}=setup()
  const plaza=due=>wantsPlaza(prep,due,'hall/3')?prep.request('plaza',due,()=>build(40,'plaza')):undefined
  const hall=()=>prep.request('hall/3',false,()=>build(40,'hall'))
  // The square comes first and keeps its progress when the stop joins in.
  plaza(false);prep.advance()
  hall();plaza(false);prep.advance()
  hall();plaza(false);prep.advance()
  assert.ok(prep.has('plaza')&&prep.has('hall/3'))
  hall()
  assert.equal(plaza(true).name,'plaza')
  assert.equal(log.filter(([name])=>name==='plaza').length,40)
  // With the stop on its way, do not start on the square until it is due.
  prep.reset();hall()
  assert.equal(plaza(false),undefined)
  assert.equal(prep.has('plaza'),false)
  assert.equal(plaza(true).name,'plaza')
})

test('Cancelling an unfinished tile runs its cleanup exactly once',()=>{
  const {prep}=setup()
  let releases=0
  function* tile(){
    try{yield true;yield true;return new Group()}
    finally{releases++}
  }
  prep.request('tile',false,tile)
  prep.advance()
  assert.equal(releases,0)
  prep.reset()
  prep.reset()
  assert.equal(releases,1)
})
