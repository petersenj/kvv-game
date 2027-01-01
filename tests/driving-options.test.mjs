import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chooseBranch,plannedService,shortestPath} from '../src/network/network.js'
import {Simulation} from '../src/simulation/simulation.js'
import {departureRows,preciseClock,timetableDate} from '../src/simulation/timetable.js'
import {routeView} from '../src/vehicles/cab/cab-instruments.js'

test('Time of day changes timetables without changing running time, deadlines or penalties',()=>{
  const sim=new Simulation()
  sim.time=123.75
  sim.penalty=3
  const stop=sim.scheduledEvent
  const date=timetableDate(sim.timetableTime)
  sim.setClock('00:01')
  assert.equal(preciseClock(sim.timetableTime),'00:01:00')
  assert.equal(timetableDate(sim.timetableTime),date)
  sim.night=true
  sim.setClock('27:00')
  assert.equal(preciseClock(sim.timetableTime),'00:01:00')
  assert.equal(sim.scheduledEvent,stop)
  assert.equal(stop.departure,10)
  assert.equal(sim.time,123.75)
  assert.equal(sim.penalty,3)
  sim.setClock('23:59')
  sim.time+=61
  assert.equal(preciseClock(sim.timetableTime),'00:00:01')
  assert.notEqual(timetableDate(sim.timetableTime),date)
})

test('Custom signs stay on the vehicle and its platform through a diversion',()=>{
  const sim=new Simulation()
  const original=sim.service
  sim.setFree(true)
  sim.setSign('s42','  Daxlanden  ')
  assert.equal(sim.service,original)
  const check=()=>{
    assert.equal(sim.lineId,'S42')
    assert.equal(sim.destination,'Daxlanden')
    assert.equal(routeView(sim).destination,'Daxlanden')
    const row=departureRows(sim.service,false,sim.here,'',sim)[0]
    assert.equal(row.line,'S42')
    assert.equal(row.target,'Daxlanden')
  }
  check()
  sim.switch(1)
  assert.notEqual(sim.service,original)
  check()
  sim.setFree(false)
  assert.equal(sim.lineId,sim.service.id)
  assert.equal(sim.destination,sim.service.destination)
  sim.setFree(true)
  check()
  sim.setSign('','')
  assert.equal(sim.lineId,'E')
  assert.equal(sim.destination,sim.service.destination)
})

test('Via routing respects station order and valid approaches in each direction',()=>{
  const direct=shortestPath('du','mu')
  for(const [a,b,via] of [['du','mu',['ko','k89']],['mu','du',['k89','ko']]]){
    const path=shortestPath(a,b,null,via)
    assert.equal(path[0],a)
    assert.equal(path.at(-1),b)
    assert.ok(path.indexOf(via[0])>0&&path.indexOf(via[0])<path.indexOf(via[1]))
    assert.ok(path.length>direct.length)
    const sim=new Simulation(plannedService(path,via))
    assert.deepEqual(sim.service.via,via)
    for(const id of via)assert.equal(sim.schedule[path.indexOf(id)].stop.id,id)
  }
  // The Heide terminus has no legal through movement in the planner.
  for(const via of [['k13'],['missing'],['du'],['mu'],['ko','ko']])
    assert.deepEqual(shortestPath('du','mu',null,via),[])
  assert.deepEqual(shortestPath('du','mu'),direct)
})

test('Explicit intermediate calls survive a platform choice and include event stops',()=>{
  const via=['ko','k89']
  const service=plannedService(shortestPath('du','mu',null,via),via)
  const branch=service.branches.find(b=>b.kind==='platform')
  const changed=chooseBranch(service,branch,1)
  assert.ok(changed.custom)
  assert.deepEqual(changed.via,via)
  const path=shortestPath('k306','k307',null,['k309'])
  assert.equal(plannedService(path).stops[1].nonstop,true)
  assert.equal(plannedService(path,['k309']).stops[1].nonstop,false)
})

test('A tram on the first shared segment cannot strand an S4 trip at Hummelberg',()=>{
  const hill='de:08215:1526:1:1'
  for(const first of ['k802','k801']){
    const via=[first,hill]
    const path=shortestPath('du','08215:1551',null,via)
    const service=plannedService(path,via)
    if(first==='k802')assert.equal(service.id,'S4')
    else assert.ok(new Set(service.patterns).size>1)
    const sim=new Simulation(service)
    sim.auto=true
    for(let i=0;i<32000&&sim.auto&&sim.here.id!==hill;i++)sim.step(.1)
    assert.equal(sim.here.id,hill,first)
    assert.equal(sim.platformSide,-1)
    assert.equal(sim.doorMode,'opening')
    for(let i=0;i<15;i++)sim.step(.1)
    assert.equal(sim.doorMode,'open')
    assert.ok(sim.doorMask>0)
    for(let i=0;i<32000&&sim.auto&&!sim.finished;i++)sim.step(.1)
    assert.ok(sim.finished,first)
    assert.equal(sim.here.id,'08215:1551')
  }
})
