import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chooseBranch,lines,plannedService,route} from '../src/network/network.js'
import {Simulation} from '../src/simulation/simulation.js'
import {atPlatform,stopBoardOffset} from '../src/simulation/boarding.js'
import loops from '../src/data/short-loops.json' with {type:'json'}

test('Q/E can select and cancel a short turn before each active loop',()=>{
  const seen=new Set()
  for(const key of ['3','4','S1','S11','S2'])for(const reverse of [false,true]){
    const service=route(lines.findIndex(l=>l.id===key),reverse)
    for(const branch of service.branches.filter(b=>b.kind==='loop')){
      const id=service.ids[branch.stationIndex]
      seen.add(id)
      const turn=chooseBranch(service,branch,1)
      assert.equal(turn.ids.at(-1),id)
      assert.equal(turn.stops.at(-1).loop,loops[id])
      const selected=turn.branches.find(b=>b.kind==='loop'&&b.stationIndex===branch.stationIndex)
      assert.equal(chooseBranch(turn,selected,-1),service)
      assert.equal(service.stops[branch.stationIndex].loop,undefined)
      const sim=new Simulation(turn,true)
      sim.current=branch.stationIndex-1
      sim.s=turn.end+7.13
      sim.v=15
      sim.doorMode='closed';sim.doors=0
      const old=sim.track
      sim.pass()
      assert.equal(sim.here.id,id)
      assert.equal(sim.next.id,loops[id].previous)
      for(const d of [0,5,16,24,37,74]){
        const a=old.frame(turn.end+7.13-d),b=sim.track.frame(sim.s-d)
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.15,id+' at '+d)
        assert.ok(Math.cos(a.a-b.a)>.999,id)
      }
    }
  }
  assert.deepEqual(seen,new Set(['08215:1133','08215:1235','08215:32033','k1115','k206','k3013','k306','k403','k409']))
})

test('Return trips follow the entire loop and board before leaving the terminus',()=>{
  for(const [id,loop] of Object.entries(loops)){
    const arriving=plannedService([loop.previous,id])
    const departing=plannedService([id,loop.previous])
    const sim=new Simulation(departing,false,arriving.stops.at(-1).loop)
    assert.equal(sim.doorMode,'closed')
    assert.equal(sim.next.id,id)
    assert.ok(Math.abs(sim.remaining-loop.length)<.001)
    assert.ok(sim.track.begin<sim.s-75)
    for(let s=sim.s;s<sim.next.pos;s++){
      const a=sim.track.frame(s),b=sim.track.frame(s+1)
      assert.ok(Math.cos(a.a-b.a)>.997&&Math.hypot(a.x-b.x,a.z-b.z)>.85,id+' at '+s)
    }
    sim.auto=true
    for(let i=0;i<9000&&sim.doorMode==='closed';i++)sim.step(1/30)
    assert.equal(sim.doorMode,'opening',id)
    assert.equal(sim.next.id,loop.previous)
    if(['k3013','08215:32033','k1115','08215:1133'].includes(id)){
      assert.notEqual(stopBoardOffset(sim.track,sim.here),null,id)
      assert.ok(atPlatform(sim.here,sim.s,false,sim.track),id)
      assert.notEqual(sim.doorMask,0,id)
    }
    assert.ok(Math.abs(sim.travel-loop.length)<1,id)
    assert.equal(sim.results.length,0)
  }
})

test('Planned through trips skip Tierheim except in free driving or when selected explicitly',()=>{
  for(const ids of [['k306','k309','k307'],['k307','k309','k306']]){
    const sim=new Simulation(plannedService(ids))
    assert.equal(sim.next.id,ids[2])
    sim.setFree(true)
    assert.equal(sim.next.id,'k309')
    assert.equal(new Simulation(plannedService(ids.slice(0,2))).next.id,'k309')
  }
})
