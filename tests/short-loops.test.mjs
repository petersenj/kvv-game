import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chooseBranch,lines,makeService,plannedService,route} from '../src/network/network.js'
import {Simulation} from '../src/simulation/simulation.js'
import {Track} from '../src/track/track.js'
import {counterpart} from '../src/track/counterpart.js'
import {stationProfiles,tramPlatformSpans} from '../src/stations/tram/station-profile.js'
import {hasRegionalPlatforms} from '../src/stations/regional/regional-platforms-data.js'
import {atPlatform,stopBoardOffset} from '../src/simulation/boarding.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {returnPath} from '../src/network/terminal-rails.js'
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
      assert.equal(turn.stops.at(-1).loop,turn.stops.at(-1).platformCode==='2b'?loops.mu.high:loops[id])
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
      assert.ok([loops[id].previous,...loops[id].also||[]].includes(sim.next.id))
      assert.equal(sim.next.id,service.ids[branch.stationIndex-1])
      for(const d of [0,5,16,24,37,74]){
        const a=old.frame(turn.end+7.13-d),b=sim.track.frame(sim.s-d)
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.15,id+' at '+d)
        assert.ok(Math.cos(a.a-b.a)>.999,id)
      }
    }
  }
  assert.deepEqual(seen,new Set(['08215:1133','08215:1235','08215:32033','k1115','k206','k3013','k306','k403','k409','mu']))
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

test('Trams from the west turn on the Kaiserplatz ring without calling at Europaplatz (Wende)',()=>{
  const wende=lines.find(l=>l.id==='5 Wende')
  assert.equal(wende.stops.at(-1),'mu')
  assert.ok(!lines.some(l=>[l.stops,l.back].some(ids=>ids.some((id,i)=>id==='mu'&&ids[i+1]==='k38'))))
  const g=getRailGraph()
  for(const [ids,key] of [[['k44','k41','mu'],'5 Wende'],[['k44','k41','mu'],'S5'],[['k602','k40','mu'],'3']]){
    const arriving=makeService(ids,key),loop=arriving.stops.at(-1).loop
    assert.equal(loop,key==='S5'?loops.mu.high:loops.mu)
    const back=makeService(returnPath(ids,key),key,0,true)
    const sim=new Simulation(back,false,loop)
    assert.ok(sim.boardingLoop)
    // The return trip starts exactly where the passengers got off.
    const a=new Simulation(arriving).track.frame(arriving.end),b=sim.track.frame(sim.stopTarget(sim.here)-loop.length)
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.15&&Math.cos(a.a-b.a)>.999,key)
    let turned=0
    for(let s=sim.here.pos-loop.length;s<sim.here.pos;s++){
      const f=sim.track.frame(s),next=sim.track.frame(s+1)
      turned+=Math.atan2(Math.sin(next.a-f.a),Math.cos(next.a-f.a))
      const gap=Math.min(...g.nearby(f.x,f.z,3).map(e=>g.project(e,f.x,f.z).distance))
      assert.ok(gap<.4,key+' '+s+' '+gap)
      assert.ok(sim.track.singleAt(s))
    }
    assert.ok(Math.abs(Math.abs(turned)-Math.PI)<.1,key+' '+turned)
  }
  // Coming from the city or going to Grashofstraße, there is no loop.
  for(const ids of [['k37','k37w','mu'],['mu','k37w','k37'],['k5','k7003','mu']])
    assert.ok(!makeService(ids,'2').stops.some(stop=>stop.loop),ids.join())
})

test('The departure platform of every loop is in place before the tram arrives',()=>{
  const cases=Object.entries(loops).flatMap(([id,loop])=>[loop.previous,...loop.also||[]].map(prev=>[prev,id]))
    // Regional stations build all their platforms together.
    .filter(([,id])=>!hasRegionalPlatforms({id}))
  for(const ids of [...cases,['k41','mu','S5']]){
    const key=ids[2]
    const make=path=>key?makeService(path,key):plannedService(path)
    const arriving=new Track(make([ids[0],ids[1]])),departing=new Track(make([ids[1],ids[0]]))
    const {track,stop}=counterpart(arriving,arriving.route.stops[1])
    const a=track.frame(stop.pos),b=departing.frame(departing.route.stops[0].pos)
    assert.ok(stop.counterpart&&stop.pos>=track.begin&&stop.pos<=track.finish,ids.join())
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1&&Math.cos(a.a-b.a)>.999,ids.join())
    assert.ok(stationProfiles(track,stop,false).platforms.length)
  }
  // Neighbouring stops of a complete service must not cut the platform short.
  const full=new Track(route(lines.findIndex(line=>line.id==='5 Wende')))
  const end=full.route.stops.at(-1),place=counterpart(full,end)
  assert.equal(end.id,'mu')
  const [span]=tramPlatformSpans(place.track,place.stop)
  assert.ok(span.end-span.start>40)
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
