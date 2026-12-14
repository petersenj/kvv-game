import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines} from '../src/network.js'
import {createCounterTraffic,maxCounterLength} from '../src/counter-traffic.js'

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
  const update=createCounterTraffic(()=>{draws++;return 0})
  const first=update(sim)
  assert.equal(first.id,'1')
  assert.equal(first.destination,'Durlach Turmberg')
  assert.equal(sim.counterDistance,105)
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
  assert.match(update(sim).id,/^NL[12]$/)
  const hagsfeld=encounter(['k3102','k231'])
  assert.equal(update(hagsfeld).id,'S2')
  hagsfeld.night=true
  assert.equal(update(hagsfeld),null)
  assert.equal(hagsfeld.counterDistance,Infinity)
})

test('A mixed-length encounter checks the tail and mutes a train that leaves double track',()=>{
  const sim=encounter(['k3102','k231'])
  const update=createCounterTraffic()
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
  sim.time=100
  assert.equal(update(sim).id,'S2')
})

test('Special services can appear at Untermühlstraße but must be less frequent',()=>{
  const counts={}
  for(let i=0;i<1000;i++){
    const service=createCounterTraffic(()=>(i+.5)/1000)(encounter(['k10','k11']))
    counts[service.id]=(counts[service.id]||0)+1
  }
  for(const id of ['E','18'])assert.ok(counts[id]>0&&counts[id]<counts['1']/3)
})
