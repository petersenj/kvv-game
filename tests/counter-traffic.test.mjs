import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines} from '../src/network/network.js'
import {counterOffset,counterPeriod,counterSpeed,createCounterTraffic,maxCounterLength} from '../src/simulation/counter-traffic.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'
import {vehicleLength,vehicleType,coupledVehicle} from '../src/vehicles/vehicle-layout.js'

function encounter(ids=['du','kr']){
  const stops=ids.map((id,i)=>({id,pos:i*500}))
  const track={route:{stops},low:0,high:stops.length-1,singleAt:()=>false}
  return {s:125,travel:250,time:0,night:false,next:stops[1],track}
}

test('Opposing destinations match each directed leg, including loops without return service',()=>{
  const expected=new Map()
  for(const line of lines.filter(line=>line.counter!==false&&line.counter!=='same-service'))for(const [path,end] of [[line.stops,line.ends[0]],[line.back,line.ends[1]]]){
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

test('The S2 event train appears only against its own service with four times the selection weight',()=>{
  const key='S2 Hauptbahnhof - Messe'
  for(const [ids,target,regular] of [
    [['k209','08215:210'],'Hauptbahnhof','Spöck'],
    [['08215:210','k209'],'Messe/Leichtsandstraße','Rheinstetten']
  ]){
    for(const otherKey of ['S2','1']){
      const ordinary=encounter(ids)
      ordinary.track.route.key=otherKey
      assert.ok(!counterServices(ordinary.track.route,250).services.some(q=>q.destination===target))
    }
    const counts={}
    for(let i=0;i<6000;i++){
      const sim=encounter(ids)
      sim.track.route.key=key
      const chosen=createCounterTraffic(()=>(i+.5)/6000,()=>.5)(sim)
      assert.ok(chosen)
      counts[chosen.destination]=(counts[chosen.destination]||0)+1
      if(chosen.destination===target){
        assert.equal(chosen.vehicle,'ET2010')
        assert.equal(sim.counterLength,74.9)
        assert.ok(maxCounterLength>=sim.counterLength)
      }
    }
    assert.ok(Math.abs(counts[target]/counts[regular]-4)<.01,JSON.stringify(counts))
  }
  for(const ids of [['k89','k98'],['mu','k37w']]){
    const sim=encounter(ids)
    sim.track.route.key=key
    assert.ok(!counterServices(sim.track.route,250).services.some(q=>q.vehicle==='ET2010'))
  }
})

test('The Auer Straße and Pfinztalstraße line 1 workings are excluded from opposing traffic',()=>{
  for(const key of ['1 Auer Straße','1 Pfinztalstraße']){
    const line=lines.find(item=>item.id===key)
    assert.equal(line.counter,false)
    for(let i=1;i<line.stops.length;i++){
      const {services}=counterServices(encounter([line.stops[i],line.stops[i-1]]).track.route,250)
      assert.ok(!services.some(q=>q.id==='1'&&q.destination===line.ends[0]),key)
    }
  }
})

test('Day and night choices stay on the line and destination for an entire pass',()=>{
  const sim=encounter()
  let draws=0
  const update=createCounterTraffic(()=>{draws++;return 0},()=>.5)
  const first=update(sim)
  assert.equal(first.id,'1')
  assert.equal(first.destination,'Durlach')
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
  const service=update(sim)
  assert.equal(service.id,'S2')
  assert.equal(vehicleType(service),'short')
  assert.equal(coupledVehicle(service),true)
  assert.equal(sim.counterLength,vehicleLength({id:'S2'}))
  assert.ok(maxCounterLength>=sim.counterLength)
  const front=sim.s+counterOffset(sim)
  sim.track.singleAt=s=>s>=front+sim.counterLength-1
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

test('Frequency counts distinct line codes and increases on single-service Messe legs',()=>{
  const fraction=(ids,key)=>{
    let runs=0
    for(let cycle=0;cycle<1000;cycle++){
      const sim=encounter(ids)
      if(key)sim.track.route.key=key
      sim.time=cycle*counterPeriod/counterSpeed
      if(createCounterTraffic(()=>0,()=>.5)(sim))runs++
    }
    return runs/1000
  }
  assert.ok(Math.abs(fraction(['k3102','k231'])-.25)<.04)
  assert.ok(Math.abs(fraction(['k3102','k231'],'S2 Hauptbahnhof - Messe')-.5)<.04)
  assert.ok(Math.abs(fraction(['k3102','k231'],'S2')-.25)<.04)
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

test('S12 and 8 remain available at about twelve percent of a regular service’s weight',()=>{
  for(const [ids,rare,regular] of [
    [['k4500','k4492'],'8','2'],
    [['08215:1401','08215:1241'],'S12','S11']
  ]){
    const sim=encounter(ids),counts={}
    for(let i=0;i<2000;i++){
      const {id}=createCounterTraffic(()=>(i+.5)/2000,()=>.5)(sim)
      counts[id]=(counts[id]||0)+1
    }
    assert.ok(Math.abs(counts[rare]/counts[regular]-.12)<.003,JSON.stringify(counts))
  }
})
