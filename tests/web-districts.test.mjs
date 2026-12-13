import {test} from 'node:test'
import assert from 'node:assert/strict'
import {districtKey,layers,regions} from '../web/regions.js'

const data=()=>Object.fromEntries(layers.map(name=>[name,{tiles:{}}]))
const mock=(x,z)=>({track:{frame:()=>({x,z})},s:0,service:{end:0},v:0})
const tick=()=>new Promise(resolve=>setImmediate(resolve))

test('Signed survey tiles meet at the same district boundaries in every direction',()=>{
  assert.equal(districtKey(-3,2),'0,0')
  assert.equal(districtKey(-4,3),'-1,1')
  assert.equal(districtKey(3,-4),'1,-1')
  const ids=new Map()
  for(let i=-21;i<21;i++)for(let j=-21;j<21;j++){
    const id=districtKey(i,j)
    ids.set(id,1+(ids.get(id)||0))
  }
  assert.equal(ids.size,49)
  assert.ok([...ids.values()].every(n=>n===36))
})

test('Station map and cab share in-flight data, update ground heights once and retain the other layers',async()=>{
  let end,count=0,updates=0,ground=0
  const bundle=data(),sim=mock(0,0)
  const stream=regions({'0,0':'local'},bundle,()=>{
    count++
    return new Promise(resolve=>end=resolve)
  },()=>{},()=>updates++)
  stream.registerGround=tiles=>{assert.equal(tiles['0,0'],'ground-data');ground++}
  assert.equal(stream.tile(-1,1),false)
  assert.equal(stream.ready(sim,1),false)
  assert.equal(stream.ready(sim,8),false)
  assert.equal(count,1)
  end(layers.map(name=>({'0,0':name})))
  await tick()
  assert.equal(stream.ready(sim,8),true)
  assert.equal(stream.tile(0,0),true)
  assert.equal(count,1)
  assert.equal(ground,1)
  assert.equal(updates,1)
  for(const name of layers)assert.equal(bundle[name].tiles['0,0'],name)
})

test('A failed district allows retry at the same location without restarting the successful downloads',async()=>{
  const counts={},sim=mock(0,0)
  let retry
  const stream=regions({'0,0':'a','1,0':'b'},data(),async name=>{
    counts[name]=1+(counts[name]||0)
    if(name==='a'&&counts.a===1)throw Error('missing radio coverage')
    return layers.map(()=>({}))
  },(done,all,f)=>{if(f){assert.equal(done,1);assert.equal(all,2);retry=f}},()=>{})
  assert.equal(stream.ready(sim,1),false)
  await tick()
  assert.equal(stream.ready(sim,1),false)
  assert.equal(typeof retry,'function')
  retry()
  assert.equal(stream.ready(sim,1),false)
  await tick()
  assert.equal(stream.ready(sim,1),true)
  assert.deepEqual(counts,{a:2,b:1})
})

test('Sprint preloads distant sectors, and a route change cannot be unlocked by an old response',async()=>{
  const calls=[],end={}
  const sim={track:{frame:s=>({x:s,z:0})},s:0,service:{end:10000},v:320/3.6}
  const stream=regions({'0,0':'start','5,0':'ahead','-19,4':'other'},data(),name=>{
    calls.push(name)
    return new Promise(resolve=>end[name]=()=>resolve(layers.map(()=>({}))))
  },()=>{},()=>{})
  assert.equal(stream.ready(sim,8),false)
  end.start()
  await tick()
  assert.equal(stream.ready(sim,8),true)
  assert.deepEqual(calls,['start','ahead'])
  const second=mock(-21888,4608)
  assert.equal(stream.ready(second,1),false)
  end.ahead()
  await tick()
  assert.equal(stream.ready(second,1),false)
  end.other()
  await tick()
  assert.equal(stream.ready(second,1),true)
  assert.deepEqual(calls,['start','ahead','other'])
})
