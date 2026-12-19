import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lines,makeService,stations} from '../src/network/network.js'
import {Simulation} from '../src/simulation/simulation.js'
import {localSites} from '../src/world/vicinity.js'
import {scheduledDepartures} from '../src/simulation/timetable.js'
import {canWalk} from '../src/simulation/walk.js'

// KVV's Gritznerstraße area plan shows the Pforzheimer Straße siding
// separately from the tracks towards Friedrichschule. No passenger island
// is shown on Pfinztalstraße between Auer Straße and Friedrichschule.
test('Line 1 sees no passenger platform on the through tracks at Durlacher Stachus',()=>{
  const line=lines.find(l=>l.id==='1')
  for(const path of [line.stops,line.back]){
    const i=path.indexOf('k11'),j=path.indexOf('k16')
    assert.equal(Math.abs(i-j),1)
    const sim=new Simulation(makeService(path,line.id,Math.min(i,j),path===line.back))
    const sites=new Set()
    for(let s=sim.here.pos;s<=sim.next.pos;s+=5){
      const f=sim.track.frame(s)
      for(const q of localSites(f))if(Math.hypot(f.x-q.x,f.z-q.z)<q.radius)sites.add(q.id)
    }
    assert.ok(!sites.has('k798'))
    for(const id of ['k11','k16','k4499'])assert.ok(sites.has(id),id)
  }
})

test('Pfinztalstraße remains a non-boarding point for special workings, distinct from the siding',()=>{
  const id='k798',siding='de:k799:3:3'
  assert.deepEqual(scheduledDepartures(id,{horizon:7*1440}),[])
  assert.ok(stations[siding].technical)
  assert.ok(stations[id].technical)
  assert.ok(stations[siding].lat>stations[id].lat)
  for(const key of ['1E','1 Pfinztalstraße']){
    const l=lines.find(line=>line.id===key)
    const reverse=l.back[0]===id
    const sim=new Simulation(makeService(reverse?l.back:l.stops,key,0,reverse))
    assert.equal(sim.here.id,id)
    assert.equal(sim.doorMode,'closed')
    sim.toggleDoors()
    assert.equal(sim.doorMode,'closed')
    assert.equal(canWalk(sim),false)
    assert.equal(sim.next.id,key==='1E'?'k4499':'k11')
  }
})
