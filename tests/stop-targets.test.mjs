import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,lines,route,Track} from '../src/simulation/simulation.js'
import {stopTarget} from '../src/simulation/boarding.js'
import {departureRows} from '../src/simulation/timetable.js'
import {tripReport} from '../src/ui/feedback.js'

function serviceAt(key, id, reverse=false) {
  const i=lines.findIndex(l=>l.id===key)
  const ids=reverse?lines[i].back:lines[i].stops
  const stop=ids.indexOf(id)
  assert.ok(stop>=0)
  return route(i,reverse,Math.min(stop,ids.length-2))
}

test('Switching vehicle at Eggenstein changes the board but keeps the train in place',()=>{
  const sim=new Simulation(serviceAt('S1','08215:1120'),true)
  const start=sim.s
  for(const sprint of [true,false]){
    assert.ok(sim.selectSprint(sprint))
    assert.equal(sim.s,start)
    const target=stopTarget(sim.track,sim.here)
    assert.equal(target,stopTarget(new Track(sim.service),sim.here))
    if(sprint)assert.ok(Math.abs(target-start)>20)
    else assert.equal(target,start)
  }
})

test('Timetable, departure display and trip report agree on the new stopping point',()=>{
  for(const [key,id] of [['S1','08215:1120'],['S2','k206']])for(const reverse of [false,true]){
    const sim=new Simulation(serviceAt(key,id,reverse))
    const visible=()=>departureRows(sim.service,false,sim.here,'',sim).some(row=>row.own)
    assert.ok(sim.s>sim.here.pos+8)
    assert.equal(sim.scheduledEvent.stop,sim.here)
    assert.match(tripReport(sim,'Führerstand','Stadtbahn'),/Zug am Haltepunkt/)
    assert.ok(visible())
    sim.s+=8.1
    assert.ok(!visible())
  }
})

test('Stationary reversal and return service preserve the unloading position before the loop',()=>{
  for(const [key,id,reverse] of [
    ['S1 Neureut - Bad Herrenalb','k1115',true],
    ['S11 Neureut - Ittersbach','k1115',true],
    ['S2 Reitschulschlag - Rheinstrandsiedlung','k206',false]
  ])for(const error of [0,-4,3]){
    const sim=new Simulation(serviceAt(key,id,reverse),true)
    sim.current++
    const loop=sim.here.loop
    assert.ok(loop.length>0)
    sim.s=stopTarget(sim.track,sim.here)+error
    const offset=sim.s-sim.here.pos
    const a=sim.track.frame(sim.s)
    sim.reverse()
    const returning=new Simulation(sim.service,false,loop,offset)
    assert.ok(returning.boardingLoop)
    for(const trip of [sim,returning]){
      const b=trip.track.frame(trip.s)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.15,key+' at '+error)
      assert.ok(Math.cos(a.a-b.a)>.999)
    }
  }
})
