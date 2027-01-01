import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeService,lines} from '../src/network/network.js'
import {Simulation} from '../src/simulation/simulation.js'
import {eventStatus} from '../src/simulation/driver-plan.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

test('Heide has an active return timetable while circling the loop',()=>{
  const inbound=makeService(['k7009','k13'],'1')
  const sim=new Simulation(makeService(['k13','k7009'],'1',0,true),false,inbound.stops.at(-1).loop)
  assert.ok(sim.boardingLoop)
  sim.timetableOffset=600
  const clock=eventStatus(sim).clock
  sim.night=true
  sim.night=false
  assert.equal(sim.timetableTime,600)
  assert.equal(eventStatus(sim).clock,clock)
  const origin=sim.scheduledEvent
  assert.ok(origin.arrival>0&&origin.departure>origin.arrival)
  assert.equal(eventStatus(sim).departing,false)
  sim.auto=true
  for(let i=0;i<6000&&sim.boardingLoop;i++)sim.step(1/30)
  assert.ok(!sim.boardingLoop)
  assert.equal(sim.scheduledEvent,origin)
  assert.ok(origin.actual>0)
  assert.equal(eventStatus(sim).departing,true)
})

test('X uses the same return track and stopping point as a new return trip',()=>{
  const s1=lines.find(l=>l.id==='S1')
  for(const id of ['08215:1221','k1210','ko']){
    const ids=s1.stops.slice(0,s1.stops.indexOf(id)+1)
    assert.ok(ids.length>1)
    const sim=new Simulation(makeService(ids,'S1'),true)
    sim.current=ids.length-1
    sim.s=sim.stopTarget(sim.here)
    sim.reverse()
    const back=new Simulation(makeService(ids.reverse(),'S1',0,true))
    assert.equal(sim.here.railRef,back.here.railRef,id)
    assert.equal(sim.platformSide,back.platformSide,id)
    assert.deepEqual(sim.track.at(sim.s),back.track.at(back.s),id)
    assert.ok(sim.doorMask)
  }
})

test('S42 follows the mapped rails into and out of Bad Friedrichshall',()=>{
  const g=getRailGraph()
  for(const [neighbor,ref] of [['08125:4595','10'],['08125:1120','5']]){
    for(const inbound of [true,false]){
      const ids=[neighbor,'08125:519']
      const sim=new Simulation(makeService(inbound?ids:ids.reverse(),'S42'))
      const stop=inbound?sim.next:sim.here
      assert.equal(stop.railRef,ref)
      for(let d=-75;d<76;d+=3){
        const {x,z}=sim.track.frame(sim.stopTarget(stop)+d)
        assert.ok(g.nearby(x,z,2).some(e=>g.project(e,x,z).distance<.55),ref+' '+d)
      }
    }
  }
})
