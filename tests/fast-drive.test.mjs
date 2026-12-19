import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {railChoice,railDirections} from '../src/network/rail-drive.js'
import {doorCentersFor,vehicleLength} from '../src/vehicles/vehicle-layout.js'
import fleet from '../src/data/vehicle-types.json' with {type:'json'}

const s4=lines.findIndex(l=>l.id==='S4')
const start='de:08215:1550:1:1'
const initial=()=>route(s4,false,lines[s4].stops.indexOf(start))
const drive=(sim,seconds,controls)=>{for(let j=0;j<seconds*60;j++)sim.step(1/60,controls)}

test('The 20 m Sprint is optional and switches at standstill without resetting the route',()=>{
  const base=initial(),sim=new Simulation(base)
  assert.equal(sim.maxSpeed,100)
  assert.equal(sim.selectSprint(true),false)
  sim.setFree(true)
  assert.equal(sim.maxSpeed,160)
  const {s,time,track}=sim
  assert.ok(sim.selectSprint(true))
  assert.equal(sim.maxSpeed,320)
  assert.equal(sim.s,s)
  assert.equal(sim.time,time)
  assert.equal(sim.track,track)
  assert.equal(sim.track.route,sim.service)
  assert.equal(vehicleLength(sim.service),20)
  assert.deepEqual(doorCentersFor(sim.service),[5.2,14.8])
  assert.equal(sim.doorMask,3)
  assert(!base.sprint)
  drive(sim,1,{power:true})
  assert.equal(sim.speed,0)
  sim.switch(1)
  assert.equal(sim.service.sprint,true)
  sim.toggleDoors()
  assert(!sim.selectSprint(false))
  drive(sim,57,{power:true})
  assert.ok(Math.abs(sim.speed-320)<.01,sim.speed)
  assert(!sim.selectSprint(false))
  assert(sim.s>s+2000)
  drive(sim,34,{brake:true})
  assert.equal(sim.speed,0)
  sim.setFree(false)
  assert.ok(!sim.service.sprint)
  assert.equal(sim.maxSpeed,100)
  assert.equal(vehicleLength(sim.service),37)
})

test('Sprint cab reversal uses the rear coupler, including Bretten platforms 5 and 6',()=>{
  const id='08215:1551'
  for(const dir of railDirections(id))for(const ref of ['1','2','3','5','6']){
    const sim=new Simulation(railChoice(dir,ref,'S4').service)
    sim.selectSprint(true)
    assert.equal(sim.doorMask,3)
    const rear=sim.track.at(sim.s-20)
    sim.reverse()
    assert.equal(sim.service.sprint,true)
    assert.equal(sim.doorMask,3)
    const head=sim.track.at(sim.s)
    assert.ok(Math.hypot(...head.map((x,j)=>x-rear[j]))<.12)
  }
})

test('Line driving respects the vehicle top speed independently of the local speed limit',()=>{
  for(const [id,max] of [['1',80],['2',80],['3',80],['4',80],['S2',80],['S4',100],['S2 Hauptbahnhof - Messe',100]]){
    const line=lines.findIndex(l=>l.id===id)
    const {legs}=route(line)
    const first=legs.reduce((a,l,j)=>l.metres>legs[a].metres?j:a,0)
    const sim=new Simulation(route(line,false,first))
    assert.equal(sim.maxSpeed,max)
    sim.assist=false
    sim.toggleDoors()
    drive(sim,40,{power:true})
    assert.ok(sim.remaining>0)
    assert.ok(Math.abs(sim.speed-max)<.01,id+' reached '+sim.speed)
    sim.setFree(true)
    assert.equal(sim.maxSpeed,160)
  }
})

test('Configured vehicle speed changes the line-driving limit and leaves free driving unchanged',()=>{
  const line=lines.findIndex(l=>l.id==='2')
  const {legs}=route(line)
  const first=legs.reduce((a,l,j)=>l.metres>legs[a].metres?j:a,0)
  const sim=new Simulation(route(line,false,first))
  const original=fleet.types.long.maxSpeed
  try{
    fleet.types.long.maxSpeed=67
    assert.equal(sim.maxSpeed,67)
    sim.assist=false
    sim.toggleDoors()
    drive(sim,40,{power:true})
    assert.ok(Math.abs(sim.speed-67)<.01)
    sim.setFree(true)
    assert.equal(sim.maxSpeed,160)
  }finally{
    fleet.types.long.maxSpeed=original
  }
})

test('Analog effort respects the door lock, proportional traction and latched emergency stop',()=>{
  const sim=new Simulation(initial(),true)
  drive(sim,1,{power:.5})
  assert.equal(sim.speed,0)
  sim.toggleDoors()
  drive(sim,3,{})
  drive(sim,1,{power:.5})
  const partial=sim.acc
  assert.ok(partial>.5&&partial<1.1)
  drive(sim,1,{power:1})
  assert.ok(sim.acc>partial*1.7)
  drive(sim,1,{brake:.5})
  assert.ok(sim.acc<0&&sim.acc>-1.2)
  sim.cruise=true
  sim.activateEmergency()
  sim.activateEmergency()
  assert.equal(sim.cruise,false)
  assert.equal(sim.events.filter(event=>event.type==='emergency').length,1)
  drive(sim,3,{})
  assert.equal(sim.speed,0)
  assert.equal(sim.emergency,false)
})
