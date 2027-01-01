import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lines,makeService,shortestPath } from '../src/network/network.js'
import { Simulation } from '../src/simulation/simulation.js'
import { boardingChoice,departures } from '../src/ui/visits.js'
import { closest } from '../src/network/berths.js'
import { releaseAt } from '../src/simulation/boarding.js'
import { boardingEdge } from '../src/stations/regional/regional-platforms-data.js'
import { getRailGraph } from '../src/network/sidetracks-graph.js'
import { doorCentersFor } from '../src/vehicles/vehicle-layout.js'
import turns from '../src/data/terminal-rails.json' with {type:'json'}

function overrun(sim,metres){
  const frame=(d)=>sim.track.frame(sim.s-d)
  const offsets=[0,5,16,24,33,37]
  sim.s=sim.service.end+metres
  sim.doors=0;sim.doorMode='closed'
  sim.v=15
  const samples=offsets.map(frame)
  sim.pass()
  for(const [i,d] of offsets.entries()){
    const a=frame(d),b=samples[i]
    const jump=Math.hypot(a.x-b.x,a.z-b.z)
    assert.ok(jump<.075,sim.here.id+' '+jump+' m at '+d)
    assert.ok(Math.cos(a.a-b.a)>.999)
  }
  assert.equal(sim.v,15)
  assert.equal(sim.skipped,1)
  assert.ok(!sim.finished)
}

test('Rolling over a terminal follows its physical loop without moving the car to another road',()=>{
  assert(turns.k605,'Europahalle has a separate turning loop north of the through platforms')
  assert(Object.keys(turns).length>=14)
  for(const [id,d] of Object.entries(turns)){
    const line=lines.find(l=>[l.stops.at(-1),l.stops[0]].includes(id))
    const sim=new Simulation(makeService([d.previous,id],line.id),true)
    overrun(sim,7.13)
    assert.equal(sim.here.id,id)
    assert.equal(sim.next.id,d.next)
    assert.ok(Math.abs(sim.s-(7.13-d.length))<.001)
  }
})

test('S1 approaches Bad Herrenalb clockwise and leaves on the same platform track, unlike FEX',()=>{
  const loopPoints=[[2848.08,22332.76],[2844.58,22374.11],[2813.03,22433.89],[2788.71,22399.62]]
  const graph=getRailGraph()
  for(const key of ['S1','S1 Neureut - Bad Herrenalb']){
    const line=lines.find(l=>l.id===key)
    const service=makeService(line.stops,key)
    const leg=service.legs.at(-1),stop=service.stops.at(-1)
    const sim=new Simulation(service,true)
    let previous=0
    for(const point of loopPoints){
      const hit=closest(leg,point)
      assert.ok(hit.d<.1,key+' reaches '+point)
      assert.ok(hit.at>previous,key+' follows the clockwise circuit')
      previous=hit.at
      const frame=sim.track.frame(service.stops.at(-2).pos+hit.at)
      assert.ok(graph.nearby(frame.x,frame.z,2).length,key+' follows a mapped rail')
    }
    assert.equal(stop.railRef,'1')
    sim.current=service.stops.length-2
    assert.equal(boardingEdge(sim.track,stop)?.side,sim.platformSide)
    const doors=doorCentersFor(service)
    assert.equal(releaseAt(sim.track,stop,stop.pos,doors,sim.platformSide),(1<<doors.length)-1)
    const rear=sim.track.frame(service.end+7.13-74.9)
    overrun(sim,7.13)
    assert.equal(sim.next.id,'08235:9711')
    assert.equal(sim.here.railRef,'1')
    const after=sim.track.frame(sim.s-74.9)
    assert.ok(Math.hypot(after.x-rear.x,after.z-rear.z)<.075)
    assert.ok(closest(sim.service.legs[0],loopPoints[2]).d>70)
  }
  for(const key of ['FEX Menzingen','FEX Odenheim']){
    const line=lines.find(l=>l.id===key),service=makeService(line.stops,key)
    assert.equal(service.stops.at(-1).loop,undefined)
    assert.ok(closest(service.legs.at(-1),loopPoints[2]).d>70)
    const stop=service.stops.at(-1),sim=new Simulation(service,true)
    const frame=sim.track.frame(stop.pos)
    assert.ok(Math.hypot(frame.x-2808.4,frame.z-22357.05)<.5)
    assert.equal(boardingEdge(sim.track,stop)?.side,-1)
  }
})

test('Ittersbach Rathaus services enter the loop before reaching the departure platform',()=>{
  const loopPoints=[[8091.47,15312.54],[8044.1,15285.5],[8018.83,15312.54],[8050.24,15334.73]]
  const graph=getRailGraph()
  for(const key of ['S11','S11 Neureut - Ittersbach','S12']){
    const line=lines.find(l=>l.id===key),service=makeService(line.stops,key)
    const sim=new Simulation(service,true),stop=service.stops.at(-1),leg=service.legs.at(-1)
    sim.current=service.stops.length-2
    let previous=0
    for(const point of loopPoints){
      const hit=closest(leg,point)
      assert.ok(hit.d<.1,key+' reaches '+point)
      assert.ok(hit.at>previous,key+' follows the loop towards the platform')
      previous=hit.at
      const frame=sim.track.frame(service.stops.at(-2).pos+hit.at)
      assert.ok(graph.nearby(frame.x,frame.z,2).length,key+' follows a mapped rail')
    }
    sim.s=stop.pos
    assert.equal(boardingEdge(sim.track,stop)?.side,sim.platformSide)
    const doors=doorCentersFor(service)
    assert.equal(releaseAt(sim.track,stop,stop.pos,doors,sim.platformSide),(1<<doors.length)-1)
    const rear=sim.track.frame(service.end+7.13-74.9)
    overrun(sim,7.13)
    assert.equal(sim.here.id,'08215:1410')
    assert.equal(sim.next.id,'08215:1409')
    const after=sim.track.frame(sim.s-74.9)
    assert.ok(Math.hypot(after.x-rear.x,after.z-rear.z)<.075)
    assert.ok(closest(sim.service.legs[0],loopPoints[2]).d>70)
    const trip=departures('08215:1410',key).find(q=>q.key===key)
    const starting=new Simulation(boardingChoice(trip).service)
    const departure=starting.track.frame(starting.s),arrival=sim.track.frame(sim.here.pos)
    assert.ok(Math.hypot(departure.x-arrival.x,departure.z-arrival.z)<.1)
    assert.ok(Math.cos(departure.a-arrival.a)>.999)
  }
})

test('Entenfang retains its one-way southeast call and the distinct return routes of 9 and 19',()=>{
  const nine=lines.find(l=>l.id==='9'),nineteen=lines.find(l=>l.id==='19')
  assert.deepEqual(nine.back.slice(0,6),['k603','k505','k504','k503','k51s','k51w'])
  assert.deepEqual(nineteen.back.slice(0,8),['k603','k602','k40','k41','k44','k45','k51','k51w'])
  assert.deepEqual(nineteen.stops.slice(3,5),['k51w','k503'])
  const trips=departures('k51s')
  assert.ok(trips.length)
  for(const trip of trips){
    const {service}=boardingChoice(trip)
    assert.equal(service.stops[service.first].platformCode,'5')
    assert.equal(trip.next,'k51w')
  }
})

test('All Turmberg services use the correct side and serve Karl-Weysser-Straße only on departure',()=>{
  const approach=['k16','k17','k18']
  const departure=['k18','k19','k17','k16']
  for(const [key,ref] of [['1','1'],['8','2'],['18','2']]){
    const line=lines.find(l=>l.id===key)
    const paths=[line.stops,line.back]
    assert.deepEqual(paths.find(ids=>ids.at(-1)==='k18').slice(-3),approach)
    assert.deepEqual(paths.find(ids=>ids[0]==='k18').slice(0,4),departure)
    const trip=departures('k18',key)[0]
    assert.equal(boardingChoice(trip).selected,ref)
    for(const choice of ['1','2']){
      const sim=new Simulation(boardingChoice(trip,choice).service)
      assert.equal(sim.here.railRef,choice)
      assert.equal(sim.platformSide,1)
      assert.equal(sim.service.vehicle,key)
    }
  }
  assert.deepEqual(shortestPath('k17','k19'),['k17','k18','k19'])
})

test('A tram that turns back on its way from Turmberg does not return via Karl-Weysser-Straße',()=>{
  const turn=(key,ids,current,ahead)=>{
    const sim=new Simulation(makeService(ids,key,current),true)
    sim.s=sim.here.pos+ahead;sim.doors=0;sim.doorMode='closed'
    const before=sim.track.frame(sim.s)
    sim.reverse()
    const after=sim.track.frame(sim.s)
    // The coupled set on line 1 uses the far H board at Durlach.
    // Between stations the cab change must still stay close to the train.
    if(current===3&&ahead===0){
      assert.equal(sim.here.id,ids[current])
      const back=new Simulation(makeService(sim.service.ids,key,sim.current,true))
      assert.deepEqual(sim.track.at(sim.s),back.track.at(back.s))
    }else assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<45,key+' '+current)
    return sim.service.ids.slice(sim.current)
  }
  for(const key of ['1','8','18']){
    const line=lines.find(l=>l.id===key)
    const ids=[line.stops,line.back].find(p=>p[0]==='k18')
    for(const [current,ahead] of [[2,0],[2,150],[3,0],[3,120]]){
      const path=turn(key,ids,current,ahead)
      assert.deepEqual(path.slice(path.indexOf('k17')),['k17','k18'],key+' '+current+' '+ahead)
    }
    // On the one-way part there is no other rail.
    assert.deepEqual(turn(key,ids,1,120),['k17','k19','k18'])
  }
})

test('A manually selected loop track is retained when the destination or line number changes',()=>{
  for(const [code,pattern] of [['1','1'],['8','8'],['1','8'],['18','1']]){
    const sim=new Simulation(makeService(['k17','k18'],code,0,false,{},[code,pattern]),true)
    const before=sim.next.railRef
    sim.s=sim.switchInfo.pos-3
    const a=sim.track.frame(sim.s)
    sim.switch(1)
    const b=sim.track.frame(sim.s)
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.001)
    assert.notEqual(sim.next.railRef,before)
    const chosen=sim.next.railRef
    overrun(sim,11.3)
    assert.equal(sim.here.railRef,chosen)
    assert.equal(sim.next.id,'k19')
    assert.equal(sim.service.id,code)
    assert.equal(sim.platformSide,1)
  }
})
