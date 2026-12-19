import {test} from 'node:test'
import assert from 'node:assert/strict'
import {railDirections,railChoice} from '../src/network/rail-drive.js'
import {Simulation,Track,lines,route} from '../src/simulation/simulation.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {stationDiagram} from '../src/ui/map/map-station.js'
import {railStarts} from '../src/network/rail-path.js'
import {doorRelease,platformSide} from '../src/stations/regional/regional-platforms-data.js'
import {regionalDoors} from '../src/vehicles/vehicle-layout.js'
import spans from '../src/data/berths.json' with {type:'json'}
const bretten='08215:1551',short=new Set(['08125:1565','08236:1494','de:08235:422:1:1','08216:32187'])
const separation=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const choice=(direction,ref)=>railChoice(direction,ref,'S4')
const start=(ref,heading)=>new Simulation(choice(railDirections(bretten).find(d=>d.name===heading),ref).service)

test('All regional stations have a physically connected start with a usable boarding side',()=>{
  let total=0
  for(const id of Object.keys(spans)){
    const directions=railDirections(id)
    assert.ok(directions.length>0,id)
    for(const dir of directions){
      for(const {entry} of dir.options){
        const {service,selected}=choice(dir,entry.ref)
        const sim=new Simulation(service)
        total++
        assert.equal(selected,entry.ref,id)
        assert.equal(sim.here.id,id)
        assert.ok(sim.s>=37&&sim.s<service.end,id)
        assert.ok(sim.free)
        assert.ok(short.has(id)?[3,6,12].includes(sim.doorMask):sim.doorMask===15,id+' '+entry.ref)
        for(const s of service.stops){
          if(!s.virtual)assert.ok(doorRelease(sim.track,s,s.pos,regionalDoors,platformSide(sim.track,s)),s.id+' '+s.railRef)
        }
        const rear=sim.track.frame(sim.s-37)
        sim.reverse()
        assert.ok(separation(sim.track.frame(sim.s),rear)<.1,id)
        assert.ok(sim.s>=37&&sim.s<sim.service.end,id)
      }
    }
  }
  assert.ok(total>1000)
})

test('All five Bretten tracks are selectable in both directions. Each switch follows a real junction',()=>{
  const graph=getRailGraph()
  assert.deepEqual(railStarts('k90').map(b=>b.ref),Array.from({length:16},(_,i)=>String(i<14?i+1:i+87)))
  for(const d of railDirections(bretten)){
    for(const ref of ['1','2','3','5','6']){
      const pick=choice(d,ref)
      assert.deepEqual(pick.refs,['1','2','3','5','6'])
      const plan=stationDiagram(bretten,pick)
      assert.equal(plan.selected,ref)
      const sim=new Simulation(pick.service)
      const b=sim.switchInfo
      assert.ok(b)
      const {edge,reverse}=sim.service.rail.runs[b.run]
      const actual=graph.options(edge.id,reverse)
      for(const opt of b.options)assert.ok(actual.some(c=>c.id===opt.id&&c.reverse===opt.reverse))
      const here=sim.track.frame(sim.s),target=sim.track.frame(b.pos+46)
      sim.switch(1)
      assert.ok(separation(here,sim.track.frame(sim.s))<.002)
      assert.ok(separation(target,sim.track.frame(b.pos+46))>.5)
      sim.switch(-1)
      assert.ok(separation(target,sim.track.frame(b.pos+46))<.002)
    }
  }
})

test('End of map and physical buffer each stop the train before a cab change',()=>{
  for(const [ref,name] of [['1','Prellbock'],['5','Kartenrand']]){
    const sim=start(ref,'Osten')
    assert.equal(sim.service.stops.at(-1).name,name)
    sim.toggleDoors()
    for(let i=0;i<3200&&sim.s<sim.service.end;i++)sim.step(.05,{power:true})
    assert.equal(sim.speed,0)
    assert.equal(sim.s,sim.service.end)
    assert.ok(sim.s<sim.track.finish)
    assert.equal(sim.doorMode,'closed')
    const rear=sim.track.frame(sim.s-37)
    sim.reverse()
    assert.ok(separation(rear,sim.track.frame(sim.s))<.015)
    const s=sim.s
    for(let i=0;i<50;i++)sim.step(.05,{power:true})
    assert.ok(sim.s>s+1)
  }
})

test('Running beyond the initial rail section streams connected track without a position jump',()=>{
  const sim=start('2','Osten'),limit=sim.service.end
  sim.toggleDoors()
  for(let i=0;i<4500&&sim.s<limit+1500;i++){
    const a=sim.track.frame(sim.s)
    sim.step(.05,{power:true})
    const b=sim.track.frame(sim.s)
    assert.ok(separation(a,b)<2.33)
  }
  assert.ok(sim.s>limit+1000)
  assert.equal(sim.speed,160)
  assert.ok(sim.skipped>0)
})

test('The default track follows direction at paired platforms and manual selection wins',()=>{
  for(const [id,refs] of [['08125:2032',['2','1']],['08125:31504',['1','2']],['08225:8222',['1','2']]]){
    for(const [i,direction] of railDirections(id).entries()){
      assert.equal(choice(direction).selected,refs[i],id+' '+direction.name)
      assert.equal(choice(direction,refs[1-i]).selected,refs[1-i])
    }
  }
})

test('Scheduled trains with missing platform codes do not share the same directional track',()=>{
  for(const [key,stop,refs] of [['S4','08125:2032',['2','1']],['S41','08125:31504',['1','2']],['S41','08225:8222',['1','2']]]){
    const paths=refs.map((ref,i)=>{
      const svc=route(lines.findIndex(l=>l.id===key),!!i)
      const station=svc.stops.find(q=>q.id===stop)
      assert.equal(station.railRef,ref,station.name)
      return [new Track(svc),station.pos]
    })
    for(let d=-160;d<=160;d+=8){
      const [a,b]=paths.map(([track,s],i)=>track.frame(s+(i?-d:d)))
      const right=(a.x-b.x)*a.c+(a.z-b.z)*a.b
      assert.ok(right>2.6&&right<7,stop+' separation '+right)
    }
  }
})
