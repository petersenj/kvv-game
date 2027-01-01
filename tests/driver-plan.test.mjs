import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {eventStatus} from '../src/simulation/driver-plan.js'
import {preciseClock,punctuality} from '../src/simulation/timetable.js'

function release(sim,time,offset=0){
  sim.time=time
  sim.s=sim.stopTarget(sim.next)+offset
  sim.doors=0
  sim.doorMode='closed'
  sim.toggleDoors()
  return sim.results.at(-1)
}

test('Short platforms keep the six-point deduction per metre beyond the first',()=>{
  const line=lines.findIndex(l=>l.id==='S4')
  const first=lines[line].stops.indexOf('08125:1565')-1 // Wieslensdorf
  for(const [offset,delay,penalty,score] of [[-1,0,0,100],[1,0,0,100],[2,0,0,94],[-7,0,0,64],[7,0,0,64],[1,5,8,91]]){
    const sim=new Simulation(route(line,false,first))
    const stop=sim.schedule[sim.next.index]
    sim.penalty=penalty
    const result=release(sim,stop.arrival+delay,offset)
    assert.ok(Math.abs(result.error-Math.abs(offset))<1e-9)
    assert.equal(result.score,score)
  }
})

test('Long platforms scale only the position deduction to the usable distance on each side',()=>{
  // At Kronenplatz the last door fits up to 30.07 m early and the first up to 27.81 m late.
  for(const [offset,score] of [[-1,100],[1,100],[-17,80],[17,79],[-30.07,64],[27.81,64]]){
    const sim=new Simulation()
    const result=release(sim,sim.schedule[sim.next.index].arrival,offset)
    assert.ok(Math.abs(result.error-Math.abs(offset))<1e-9)
    assert.equal(result.score,score)
  }
  const sim=new Simulation()
  sim.penalty=8
  assert.equal(release(sim,sim.schedule[sim.next.index].arrival+14,17).score,63)
})

test('Free driving scores the surveyed ends of Bretten Bahnhof without a timetable',()=>{
  const line=lines.findIndex(l=>l.id==='S4')
  const first=lines[line].stops.indexOf('08215:1551')-1
  for(const [offset,score] of [[-35.58,64],[71.95,64],[-17,83],[17,92]]){
    const sim=new Simulation(route(line,false,first),true)
    const result=release(sim,0,offset)
    assert.ok(Math.abs(result.error-Math.abs(offset))<1e-9)
    assert.equal(result.score,score)
  }
})

test('Door release is measured against fixed deadlines with time to catch up',()=>{
  const sim=new Simulation()
  const plan=sim.schedule.filter(Boolean)
  const [origin,first,second,third,fourth]=plan
  assert.equal(sim.scheduledEvent,origin)
  assert.equal(origin.departure,10)
  assert.equal(plan.at(-1).departure,null)
  assert.equal(first.departure-first.arrival,10)
  assert.equal(release(sim,first.arrival+14).score,92)
  assert.equal(first.actual,first.arrival+14)
  assert.equal(sim.scheduledEvent,first)
  const delayed=release(sim,first.actual+second.arrival-first.arrival)
  assert.equal(delayed.delay,14)
  assert.equal(delayed.score,92)
  assert.equal(release(sim,third.arrival+4.9).score,100)
  const early=release(sim,fourth.arrival-24)
  assert.equal(early.delay,-24)
  assert.equal(early.score,100)
  assert.equal(punctuality(early.delay),'0:24 früh')
  assert.equal(punctuality(75),'1:15 spät')
  assert.equal(punctuality(0),'pünktlich')
})

test('The countdown switches from departure to the next arrival and reports delays',()=>{
  const sim=new Simulation(),first=sim.schedule[sim.next.index]
  assert.deepEqual(eventStatus(sim),{stop:sim.here,departing:true,late:false,clock:'08:12:10',text:'noch 0:10'})
  sim.schedule[sim.current].departed=10
  sim.time=first.arrival-65
  const event=eventStatus(sim)
  assert.equal(event.stop,sim.next)
  assert.equal(event.departing,false)
  assert.equal(event.clock,preciseClock(first.arrival))
  assert.equal(event.text,'noch 1:05')
  sim.time=first.arrival
  assert.equal(eventStatus(sim).text,'jetzt')
  sim.time=first.arrival+4
  assert.equal(eventStatus(sim).late,false)
  sim.time=first.arrival+5
  assert.equal(eventStatus(sim).late,true)
  assert.equal(eventStatus(sim).text,'0:05 spät')
  sim.setFree(true)
  assert.equal(eventStatus(sim),null)
})

test('Station time counts before opening the plan and day/night changes preserve deadlines',()=>{
  const sim=new Simulation()
  sim.step(17)
  sim.night=true
  const stop=sim.schedule[sim.next.index]
  assert.equal(sim.scheduledEvent.departure,10)
  assert.equal(preciseClock(sim.timetableTime),'02:00:00')
  sim.night=false
  assert.equal(preciseClock(sim.timetableTime),'08:12:17')
  assert.equal(preciseClock(24*3600-8*3600-12*60+2),'00:00:02')
  sim.night=true
  assert.equal(release(sim,stop.arrival+5).score,99)
})

test('The automatic driver waits for departure while manual driving allows early departures',()=>{
  const sim=new Simulation(),first=sim.schedule[sim.next.index]
  sim.auto=true
  for(let n=0;n<2000&&sim.here!==first.stop;n++)sim.step(.1)
  assert.ok(first.actual<first.arrival)
  assert.equal(sim.results[0].score,100)
  while(sim.time<first.departure-2)sim.step(.1)
  assert.equal(sim.doorMode,'open')
  for(let n=0;n<40&&!first.departed;n++)sim.step(.1)
  assert.equal(first.departed,first.departure)
  assert.equal(sim.scheduledEvent.stop,sim.next)
  const manual=new Simulation(),start=manual.scheduledEvent
  manual.toggleDoors()
  for(let n=0;n<20;n++)manual.step(.1,{power:true})
  assert.ok(start.departed<start.departure)
  assert.equal(manual.scheduledEvent.stop,manual.next)
})

test('GT6 and GT8 timetables allow automatic driving at the 80 km/h vehicle limit',()=>{
  for(const id of ['1','2','S2']){
    const sim=new Simulation(route(lines.findIndex(line=>line.id===id)))
    assert.equal(sim.maxSpeed,80)
    sim.auto=true
    while(sim.results.length<3&&sim.time<900){
      sim.step(.1)
      assert.ok(sim.speed<=80.01,id)
    }
    assert.equal(sim.results.length,3,id)
    for(const result of sim.results)assert.ok(result.delay<=4,`${id} ${result.name}: ${result.delay}s`)
  }
})

test('Express trips skip pass-throughs and joining line mode mid-leg starts with the next call',()=>{
  const line=lines.findIndex(l=>l.id==='S12')
  const sim=new Simulation(route(line,false,lines[line].stops.indexOf('k1201')))
  assert.equal(sim.schedule.filter(Boolean)[1].stop.id,'08215:1221')
  sim.setFree(true)
  assert.equal(sim.schedule,null)
  sim.s+=40
  sim.time=600
  sim.setFree(false)
  const active=sim.scheduledEvent
  assert.equal(active.stop,sim.next)
  assert.ok(active.arrival>sim.time)
  assert.equal(sim.schedule.filter(Boolean)[0],active)
  sim.setFree(false)
  assert.equal(sim.scheduledEvent,active)
})
