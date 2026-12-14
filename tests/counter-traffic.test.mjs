import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines} from '../src/network.js'
import {counterOffset,counterPeriod,counterSpeed,createCounterTraffic,maxCounterLength} from '../src/counter-traffic.js'
import {TrafficFlow} from '../src/traffic-motion.js'

function encounter(ids=['du','kr']){
  const stops=ids.map((id,i)=>({id,pos:i*500}))
  const track={route:{stops},low:0,high:stops.length-1,singleAt:()=>false}
  return {s:125,travel:250,time:0,night:false,next:stops[1],track}
}

test('Opposing destinations match each directed leg, including loops without return service',()=>{
  const expected=new Map()
  for(const line of lines)for(const [path,end] of [[line.stops,line.ends[0]],[line.back,line.ends[1]]]){
    for(let i=1;i<path.length;i++){
      const leg=path[i-1]+'>'+path[i]
      if(!expected.has(leg))expected.set(leg,new Set())
      expected.get(leg).add(line.id.split(' ')[0]+' '+end)
    }
  }
  for(const leg of expected.keys()){
    const [a,b]=leg.split('>')
    const {services}=counterServices(encounter([a,b]).track.route,250)
    const actual=services.map(q=>q.id+' '+q.destination)
    assert.deepEqual(actual.sort(),[...expected.get(b+'>'+a)??[]].sort(),leg)
  }
  assert.equal(createCounterTraffic()(encounter(['k18','k19'])),null)
})

test('Day and night choices stay on the line and destination for an entire pass',()=>{
  const sim=encounter()
  let draws=0
  const update=createCounterTraffic(()=>{draws++;return 0},()=>.5)
  const first=update(sim)
  assert.equal(first.id,'1')
  assert.equal(first.destination,'Durlach Turmberg')
  assert.equal(sim.counterDistance,175)
  // Stop in front of the player and let a full vehicle pass.
  sim.time=16
  assert.equal(update(sim),first)
  assert.equal(draws,1)
  sim.time=40
  assert.equal(update(sim),null)
  assert.equal(sim.counterDistance,Infinity)
  sim.time=100
  assert.notEqual(update(sim).id,'1')
  sim.night=true
  assert.match(update(sim).id,/^(NL[12]|S)/)
  const hagsfeld=encounter(['k3102','k231'])
  assert.equal(update(hagsfeld).id,'S2')
  hagsfeld.night=true
  assert.equal(update(hagsfeld).id,'S2')
})

test('A mixed-length encounter checks the tail and mutes a train that leaves double track',()=>{
  const sim=encounter(['k3102','k231'])
  const update=createCounterTraffic(()=>0,()=>.5)
  sim.track.route.id='5'
  assert.equal(update(sim).id,'S2')
  assert.ok(Math.abs(sim.counterLength-60.7)<1e-6)
  assert.ok(maxCounterLength>=sim.counterLength)
  sim.track.singleAt=s=>s>=280
  assert.equal(update(sim),null)
  assert.equal(sim.counterLength,0)
  assert.equal(sim.counterDistance,Infinity)
  sim.track.singleAt=()=>false
  assert.equal(update(sim),null)
  sim.time=1000
  assert.equal(update(sim).id,'S2')
})

test('Special services can appear at Untermühlstraße but must be less frequent',()=>{
  const counts={}
  for(let i=0;i<1000;i++){
    const service=createCounterTraffic(()=>(i+.5)/1000,()=>.5)(encounter(['k10','k11']))
    counts[service.id]=(counts[service.id]||0)+1
  }
  for(const id of ['E','18'])assert.ok(counts[id]>0&&counts[id]<counts['1']/3)
})

test('Night traffic includes S-lines as well as night lines, and day excludes night lines',()=>{
  const seen=new Set()
  for(let i=0;i<100;i++){
    const sim=encounter()
    sim.night=true
    const update=createCounterTraffic(()=>(i+.5)/100,()=>.5)
    seen.add(update(sim).id)
  }
  assert.ok([...seen].some(id=>id.startsWith('S')))
  assert.ok([...seen].some(id=>id.startsWith('NL')))
  for(let i=0;i<100;i++){
    const service=createCounterTraffic(()=>(i+.5)/100,()=>.5)(encounter())
    assert.ok(!service.id.startsWith('NL'))
  }
})

test('Frequency counts distinct line codes, not service variants',()=>{
  const fraction=ids=>{
    let runs=0
    for(let cycle=0;cycle<1000;cycle++){
      const sim=encounter(ids)
      sim.time=cycle*counterPeriod/counterSpeed
      if(createCounterTraffic(()=>0,()=>.5)(sim))runs++
    }
    return runs/1000
  }
  assert.ok(Math.abs(fraction(['k3102','k231'])-.25)<.04)
  assert.ok(Math.abs(fraction(['k310','k313'])-.5)<.04)
  assert.equal(fraction(['du','kr']),1)
})

test('Randomized passes share their current and next positions with road traffic',()=>{
  const sim=encounter(),rolls=[1,0,1]
  const update=createCounterTraffic(()=>0,()=>rolls.shift())
  update(sim)
  assert.equal(sim.counterOffsets.current,208)
  assert.equal(sim.counterOffsets.next,-208)
  const currentPass=counterOffset(sim)+sim.travel
  const nextPass=counterOffset(sim,true)+sim.travel
  assert.equal((nextPass-currentPass)/counterSpeed,60)
  assert.ok(counterOffset({...sim,travel:0})>212)
  assert.ok(counterOffset({...sim,travel:counterPeriod-.001})< -212)
  const predicted=counterOffset(sim,true)
  sim.time=counterPeriod/counterSpeed
  update(sim)
  assert.equal(counterOffset(sim),predicted-counterPeriod)
  assert.equal(sim.counterOffsets.current,-208)
  const stable=sim.counterOffsets
  sim.time+=1
  update(sim)
  assert.equal(sim.counterOffsets,stable)

  const single=encounter(['k3102','k231'])
  createCounterTraffic(()=>0,()=>{throw Error('single line should not randomize')})(single)
  assert.equal(single.counterOffsets.current,0)
  assert.equal(single.counterOffsets.next,0)
})

test('Road traffic reserves the next randomized counter-train approach',()=>{
  const sim=encounter(),rolls=[.5,0],sampled=[]
  sim.s=500
  sim.travel=900
  sim.v=40
  sim.track.route.stops[1].pos=2000
  sim.track.route.ramps=[]
  sim.track.frame=s=>({x:s,z:0,y:11.5,level:11.5,c:1,b:0})
  sim.track.railOffset=s=>(sampled.push(s),2)
  createCounterTraffic(()=>0,()=>rolls.shift())(sim)
  const front=sim.s+counterOffset(sim,true)
  assert.ok(counterOffset(sim)< -230)
  new TrafficFlow().update(sim)
  assert.ok(sampled.includes(front),`missing reservation at ${front}`)
})
