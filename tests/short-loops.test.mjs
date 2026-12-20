import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chooseBranch,lines,makeService,plannedService,route} from '../src/network/network.js'
import {Simulation,Track} from '../src/simulation/simulation.js'
import {atPlatform,stopBoardOffset,stopTarget} from '../src/simulation/boarding.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {hausBethlehemLoop} from '../src/network/haus-bethlehem-loop.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import loops from '../src/data/short-loops.json' with {type:'json'}

const allLoops={...loops,k1106:hausBethlehemLoop}

test('Q/E can select and cancel a short turn before each active loop',()=>{
  const seen=new Set()
  for(const key of ['3','4','S1','S11','S2'])for(const reverse of [false,true]){
    const service=route(lines.findIndex(l=>l.id===key),reverse)
    for(const branch of service.branches.filter(b=>b.kind==='loop')){
      const id=service.ids[branch.stationIndex]
      seen.add(id)
      const turn=chooseBranch(service,branch,1)
      assert.equal(turn.ids.at(-1),id)
      assert.equal(turn.stops.at(-1).loop,allLoops[id])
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
      assert.equal(sim.next.id,allLoops[id].previous)
      for(const d of [0,5,16,24,37,74]){
        const a=old.frame(turn.end+7.13-d),b=sim.track.frame(sim.s-d)
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.15,id+' at '+d)
        assert.ok(Math.cos(a.a-b.a)>.999,id)
      }
    }
  }
  assert.deepEqual(seen,new Set(['08215:1133','08215:1235','08215:32033','k1106','k1115','k206','k3013','k306','k403','k409']))
})

test('A trip initially ending at a short loop can continue and restore its endpoint',()=>{
  const seen=new Set()
  for(const key of ['3','4','S1','S11','S2'])for(const reverse of [false,true]){
    const through=route(lines.findIndex(l=>l.id===key),reverse)
    for(const branch of through.branches.filter(b=>b.kind==='loop')){
      const i=branch.stationIndex,id=through.ids[i]
      if(seen.has(id))continue
      seen.add(id)
      const end=makeService(through.ids.slice(0,i+1),through.key,through.first,through.reverse)
      const sim=new Simulation(end,true)
      sim.current=i-1
      sim.s=end.stops[i-1].pos+1
      let choice=sim.switchInfo
      while(choice&&choice.stationIndex!==i){
        sim.s=choice.pos+3
        choice=sim.switchInfo
      }
      assert.equal(choice?.kind,'extension',id)
      const next=choice.options.findIndex(o=>o.id===through.ids[i+1])
      assert.ok(next>0,id)
      assert.equal(choice.options[next].side,'Geradeaus',id)
      sim.s=choice.pos-3
      const before=sim.track
      sim.switch(next-choice.index)
      assert.equal(sim.service.ids[i+1],through.ids[i+1],id)
      for(const d of [0,20,75]){
        const a=before.frame(sim.s-d),b=sim.track.frame(sim.s-d)
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.01,id+' at '+d)
      }
      sim.switch(-next)
      assert.equal(sim.service.ids.at(-1),id)
      assert.equal(sim.service.stops.at(-1).loop,allLoops[id])
      sim.s=choice.pos+3
      assert.notEqual(sim.switchInfo?.kind,'extension',id+' decision passed')
    }
  }
  assert.equal(seen.size,10)
})

test('Return trips follow the entire loop and board before leaving the terminus',()=>{
  for(const [id,loop] of Object.entries(allLoops)){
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

test('Haus Bethlehem can be selected in free driving and returned through its mapped loop',()=>{
  for(const key of ['S1','S11']){
    const line=lines.findIndex(l=>l.id===key)
    const service=route(line,true)
    const branch=service.branches.find(b=>b.kind==='loop'&&service.ids[b.stationIndex]==='k1106')
    assert.ok(branch,key)
    const sim=new Simulation(service,true)
    sim.current=branch.stationIndex-1
    sim.s=branch.pos-3
    const before=sim.track
    const point=before.frame(branch.pos)
    const distance=Math.hypot(point.x+1563.43,point.z+3346.62)
    assert.ok(distance>70&&distance<85,key+' decision point '+distance)
    const beforeStop=sim.stopTarget(service.stops[branch.stationIndex])-branch.pos
    assert.ok(beforeStop>44&&beforeStop<49,key+' before the stopping point '+beforeStop)
    assert.equal(sim.switchInfo.title,'Haus Bethlehem')
    sim.switch(1)
    assert.equal(sim.service.ids.at(-1),'k1106')
    assert.equal(sim.next.loop,hausBethlehemLoop)
    for(const d of [0,20,75]){
      const a=before.frame(sim.s-d),b=sim.track.frame(sim.s-d)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.01)
    }
    let nearest=Infinity
    for(let s=sim.s;s<sim.service.end+50;s++){
      const f=sim.track.frame(s)
      nearest=Math.min(nearest,Math.hypot(f.x+1563.43,f.z+3346.62))
    }
    assert.ok(nearest<1,key+' reaches the loop turnout')
    const selected=sim.switchInfo
    sim.switch(-1)
    assert.equal(selected.index,1)
    assert.equal(sim.service,service)
  }
  const arriving=plannedService(['k1105','k1106'])
  const departing=plannedService(['k1106','k1105'])
  assert.equal(arriving.stops.at(-1).loop,hausBethlehemLoop)
  const sim=new Simulation(departing,false,arriving.stops.at(-1).loop)
  assert.ok(sim.boardingLoop)
  for(const point of [[-1536.04,-3396.08],[-1510.04,-3431.42],[-1535.16,-3456.86]]){
    let nearest=Infinity
    for(let s=sim.s;s<=sim.next.pos;s++){
      const f=sim.track.frame(s)
      nearest=Math.min(nearest,Math.hypot(f.x-point[0],f.z-point[1]))
    }
    assert.ok(nearest<2,`${point}: ${nearest} m`)
  }
  const inbound=new Simulation(arriving)
  const offset=stopTarget(inbound.track,inbound.next)-arriving.end
  const returning=new Simulation(departing,false,arriving.stops.at(-1).loop,offset)
  const a=inbound.track.frame(arriving.end+offset),b=returning.track.frame(returning.s)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.1,'return begins at the arrival position')
  returning.auto=true
  for(let i=0;i<12000&&returning.doorMode==='closed';i++)returning.step(1/30)
  assert.equal(returning.doorMode,'opening')
  assert.equal(returning.here.id,'k1106')
  assert.ok(returning.travel>hausBethlehemLoop.length,'reaches the extended departure platform')
})

test('Haus Bethlehem track 2 corrects the incomplete OSM platform to reach the crossing',()=>{
  const index=lines.findIndex(l=>l.id==='S1')
  for(const service of [route(index),route(index,true),plannedService(['k1106','k1105'])]){
    const stop=service.stops.find(s=>s.id==='k1106')
    const track=new Track(service)
    const platform=stationProfiles(track,stop,false).platforms.find(p=>p.ref==='2')
    assert.ok(platform)
    const ends=[
      track.frame(stop.pos-platform.minZ+platform.frontRamp).z,
      track.frame(stop.pos-platform.maxZ-platform.backRamp).z
    ]
    // OSM platform way 516896361 stops short of footway 445993282.
    assert.ok(Math.abs(Math.max(...ends)+3331.27)<2,'south end at crossing')
    assert.ok(Math.abs(Math.min(...ends)+3424)<2,'north end remains in place')
    assert.ok(platform.access.some(z=>Math.abs(track.frame(stop.pos-z).z+3393)<2),
      'existing access remains in place')
  }
})

test('Haus Bethlehem through tracks follow the straight mapped rails in both directions',()=>{
  const graph=getRailGraph()
  for(const key of ['S1','S11'])for(const reverse of [false,true]){
    const index=lines.findIndex(l=>l.id===key)
    const service=route(index,reverse),stop=service.stops.find(s=>s.id==='k1106')
    const track=new Track(service)
    const edges=(reverse?[306,10519,10520,10521]:[10594,10595,10596,10597]).map(i=>graph.edges[i])
    let heading
    for(let s=stop.pos-220;s<=stop.pos+220;s++){
      const f=track.frame(s)
      if(f.z<-3428||f.z>-3260)continue
      const distance=Math.min(...edges.map(e=>graph.project(e,f.x,f.z).distance))
      assert.ok(distance<.5,`${key} ${reverse?'northbound':'southbound'} z=${f.z}: ${distance} m from OSM`)
      heading??=f.a
      assert.ok(Math.abs(Math.atan2(Math.sin(f.a-heading),Math.cos(f.a-heading)))<.008,
        `${key} ${reverse?'northbound':'southbound'} z=${f.z}: heading changes`)
    }
    assert.notEqual(heading,undefined)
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
