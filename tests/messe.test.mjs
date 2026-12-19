import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lines,route,Simulation,dwell} from '../src/simulation/simulation.js'
import {alignment} from '../src/track/alignment.js'
import {linePaint} from '../src/network/line-colors.js'
import raw from '../src/data/rail-data.json' with {type:'json'}

test('The Messe special retains the S2 line badge colour',()=>{
  const paint=linePaint('S2 Hauptbahnhof - Messe')
  assert.equal(paint.fill,'#a34da7')
  assert.equal(paint.ink,'#fff')
})


test('The event service retains both independently surveyed rails at Hallenbad',()=>{
  const ends=['08215:212','special:hallenbad-turn']
  for(const [a,b] of [ends,ends.slice().reverse()])
    assert.deepEqual(alignment(a,b).points,raw[a+'/'+b])
})

test('The autopilot waits on the Leichtsand siding with the doors locked',()=>{
  const index=lines.findIndex(l=>l.id==='S2 Hauptbahnhof - Messe')
  const sim=new Simulation(route(index,true))
  sim.auto=true
  sim.s=sim.next.pos
  sim.step(1/60)
  assert.equal(sim.here.id,'special:leichtsand-siding')
  const start=sim.s
  for(let i=0;i<60*dwell;i++)sim.step(1/60)
  assert.equal(sim.s,start)
  assert.equal(sim.doorMode,'closed')
  for(let i=0;i<60;i++)sim.step(1/60)
  assert.ok(sim.s>start)
})
