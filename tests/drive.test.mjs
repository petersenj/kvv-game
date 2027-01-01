import { test } from 'node:test'
import assert from 'node:assert/strict'
import {atPlatform,releaseAt,stopTarget} from '../src/simulation/boarding.js'
import { Simulation, Track, lines, route } from '../src/simulation/simulation.js'
import { chooseBranch, initialRoute, makeService, shortestPath, stations } from '../src/network/network.js'
import { doorRelease, hasRegionalPlatforms, platformSide } from '../src/stations/regional/regional-platforms-data.js'
import { doorCentersFor,unitDoorCentersFor } from '../src/vehicles/vehicle-layout.js'

const bretten='08215:1551',rinklingen='de:08215:1550:1:1'
const findLine=name=>lines.findIndex(l=>l.id===name)
const at=(name,stop,rev=false)=>{
  const index=findLine(name)
  const ids=rev?lines[index].back:lines[index].stops
  assert.ok(ids.includes(stop))
  return route(index,rev,ids.indexOf(stop))
}
const step=(s,time,input)=>{for(let i=0;i<Math.round(time*60);i++)s.step(1/60,input)}
const separation=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('All destinations reachable by the public route planner and all seven tunnel stops present',()=>{
  const underground=Object.values(stations).filter(q=>!q.surface)
  assert.deepEqual(underground.map(v=>v.id).sort(),['du','et','eu','ka','ko','kr','py'])
  for(const id of Object.keys(stations)){
    const path=shortestPath('du',id)
    assert.equal(path[0],'du')
    assert.equal(path.at(-1),id)
    if(id!=='du'){
      const service=makeService(path,'1')
      assert.ok(service.end>0)
      for(let i=1;i<path.length;i++)assert.ok(service.stops[i].pos>service.stops[i-1].pos)
    }
  }
})

test('Line mode starts with open doors and cannot depart, switch points or reverse inadvertently',()=>{
  const sim=new Simulation()
  assert.equal(sim.here.id,'du')
  assert.equal(sim.next.id,'kr')
  assert.equal(sim.free,false)
  const original=sim.service
  const start=sim.s
  sim.switch(1)
  sim.reverse()
  step(sim,2,{power:true})
  assert.equal(sim.service,original)
  assert.equal(sim.s,start)
  sim.toggleDoors()
  step(sim,1,{power:true})
  assert.equal(sim.s,start)
  step(sim,4,{power:true})
  assert.ok(sim.s>start)
  sim.toggleDoors()
  assert.equal(sim.doorMode,'closed')
  sim.step(.1,{emergency:true})
  sim.setFree(true)
  assert.equal(sim.emergency,true)
  step(sim,4)
  assert.equal(sim.speed,0)
  assert.equal(sim.emergency,false)
  sim.reverse()
  assert.equal(sim.next.id,'du')
  sim.setFree(false)
  assert.equal(sim.free,false)
})

test('Both directions stop automatically on every selected line without recovery',()=>{
  for(const [i,line] of lines.entries())for(const reverse of [false,true]){
    const sim=new Simulation(route(i,reverse))
    const initial=sim.service
    const id=line.id+' '+(reverse?'back':'out')
    sim.auto=true
    const limit=sim.service.end/4+sim.service.stops.length*50
    while(!sim.finished&&sim.time<limit){
      sim.step(.1)
      if(sim.speed>sim.limit+.5)assert.fail(id+' overspeed at '+sim.s+' m')
    }
    assert.ok(sim.finished,id+' stuck at '+sim.here.name+' '+sim.remaining+' m')
    const calls=service=>service.stops.filter(s=>!s.nonstop).length-1
    assert.equal(sim.results.length,calls(sim.service)+(initial.turnaround?calls(initial):0),id)
    assert.equal(sim.here.id,sim.service.ids.at(-1))
    assert.ok(!sim.events.some(e=>e.type==='hint'&&e.detail.includes('korrigiert')),id)
    assert.ok(sim.results.every(q=>q.error<.8),id)
  }
})

test('Free running reaches 160 km/h, passes stops and continues after the terminal',()=>{
  const sim=new Simulation(at('S4',rinklingen),true)
  sim.toggleDoors()
  step(sim,58,{power:true})
  assert.ok(sim.skipped>0)
  assert.equal(Math.round(sim.speed),160)
  assert.equal(sim.doorMode,'closed')
  const s=new Simulation(makeService([rinklingen,bretten],'S4'),true)
  s.toggleDoors()
  step(s,85,{power:true})
  assert.ok(s.skipped>=1)
  assert.ok(s.v>0)
  assert.ok(Number.isFinite(s.remaining)&&s.remaining>=-7)
  assert.ok(!s.finished)
})

test('Bretten switches move only the rails ahead, preserve the active carriage and choose the correct side',()=>{
  for(const [entry,reverse] of [[rinklingen,false],['08215:1553',true]]){
    const sim=new Simulation(at('S4',entry,reverse),true)
    const b=sim.service.branches.find(n=>n.kind==='platform'&&n.title.includes('Bretten Bahnhof'))
    assert.ok(b)
    sim.s=b.pos-3
    sim.doors=0;sim.doorMode='closed'
    const before=[0,5,10,19,32,37].map(d=>sim.track.frame(sim.s-d))
    assert.equal(sim.next.id,bretten)
    assert.equal(sim.next.railRef,'2')
    assert.equal(platformSide(sim.track,sim.next),reverse?-1:1)
    for(const [change,ref] of [[1,'3'],[-1,'2'],[-1,'1'],[1,'2']]){
      sim.switch(change)
      assert.equal(sim.next.railRef,ref)
      assert.equal(sim.switchInfo.target,'Gleis '+ref)
      for(const [i,d] of [0,5,10,19,32,37].entries()){
        assert.ok(separation(sim.track.frame(sim.s-d),before[i])<.001)
      }
    }
  }
})

test('All mapped boarding positions release doors only on a platform and each selected track is retained',()=>{
  const short=new Set(['08125:1565','08236:1494','de:08235:422:1:1','08216:32187'])
  const visited=new Set(),restricted=new Set()
  function check(track,stop){
    if(!hasRegionalPlatforms(stop))return
    const centers=unitDoorCentersFor(track.route),side=platformSide(track,stop)
    const mask=doorRelease(track,stop,stop.pos,centers,side)
    const count=mask.toString(2).replaceAll('0','').length
    assert.equal(count,short.has(stop.id)?2:centers.length,track.route.id+' '+stop.name+' '+stop.railRef)
    if(count<centers.length)restricted.add(stop.id)
    visited.add(stop.id)
  }
  for(const [i] of lines.entries())for(const rev of [false,true]){
    const s=route(i,rev)
    let t=new Track(s)
    for(const q of s.stops){
      check(t,q)
      if(!q.turnback)continue
      const rear=t.frame(q.pos-37)
      t=new Track(s,null,undefined,q.index)
      assert.equal(q.index,t.low)
      assert.ok(separation(rear,t.frame(q.pos))<.1,q.name)
      check(t,q)
    }
    for(const b of s.branches){
      if(b.kind!=='platform')continue
      for(const [k,opt] of b.options.entries()){
        if(k===b.index)continue
        const alt=chooseBranch(s,b,k-b.index)
        const q=alt.stops[b.stationIndex]
        assert.equal(q.railRef,opt.id,q.name)
        check(new Track(alt,null,undefined,q.index),q)
      }
    }
  }
  assert.equal(visited.size,270)
  assert.deepEqual(restricted,short)
})

test('A long platform accepts early and late stops without moving the train',()=>{
  for(const [service,offset] of [[initialRoute(),-30],[initialRoute(),27],[at('S4',rinklingen),-35],[at('S4',rinklingen),71]]){
    const sim=new Simulation(service)
    sim.toggleDoors()
    step(sim,2)
    const stop=sim.next,target=sim.stopTarget(stop),doors=doorCentersFor(service)
    const outside=target+offset+Math.sign(offset)
    assert.notEqual(releaseAt(sim.track,stop,outside,doors,platformSide(sim.track,stop)),(1<<doors.length)-1)
    sim.s=outside
    assert.equal(sim.inZone,false)
    assert.equal(sim.missed,offset>0)
    sim.s=target+offset
    assert.ok(sim.inZone)
    assert.equal(sim.missed,false)
    sim.toggleDoors()
    step(sim,2)
    assert.equal(sim.here,stop)
    assert.equal(sim.s,target+offset)
    assert.equal(sim.doorMask,(1<<doors.length)-1)
    sim.setFree(true)
    sim.setFree(false)
    assert.equal(sim.scheduledEvent.stop,stop)
  }
})

test('Free driving passes the stop only after the last valid position',()=>{
  const sim=new Simulation(initialRoute(),true)
  sim.toggleDoors()
  step(sim,2)
  const stop=sim.next,target=sim.stopTarget(stop)
  sim.s=target+27
  sim.step(.01)
  assert.equal(sim.next,stop)
  assert.ok(sim.inZone)
  sim.s=target+28
  sim.step(.01)
  assert.equal(sim.here,stop)
  assert.equal(sim.skipped,1)
})

test('Changing the vehicle on the same track updates the usable platform length',()=>{
  const sim=new Simulation(initialRoute(),true)
  sim.s=sim.stopTarget(sim.next)-40
  assert.equal(sim.inZone,false)
  assert.ok(sim.selectSprint(true))
  assert.ok(sim.inZone)
  assert.ok(sim.selectSprint(false))
  assert.equal(sim.inZone,false)
})

test('Stops without a bounded platform and special stops keep their usual tolerances',()=>{
  const sim=new Simulation(initialRoute())
  const kerb=sim.service.stops.find(s=>s.id==='k16')
  for(const stop of [kerb,...['technical','turnback','bay','loop'].map(flag=>({...sim.next,[flag]:true}))]){
    const target=sim.stopTarget(stop)
    assert.ok(atPlatform(stop,target+7,false,sim.track))
    assert.ok(!atPlatform(stop,target+8,false,sim.track))
    assert.ok(!atPlatform(stop,target-8,false,sim.track))
    assert.equal(atPlatform(stop,target-15,true,sim.track),!stop.technical)
  }
})

test('A missed stop can be recovered in a line service',()=>{
  const sim=new Simulation(initialRoute())
  sim.toggleDoors()
  step(sim,2)
  const target=sim.stopTarget(sim.next)
  sim.s=target+7
  assert.equal(sim.missed,false)
  sim.s=target+28
  assert.ok(sim.missed)
  sim.recover()
  assert.equal(sim.s,target)
  assert.ok(sim.inZone)
  sim.toggleDoors()
  step(sim,2)
  assert.equal(sim.here.id,'kr')
  assert.equal(sim.doorMode,'open')
  assert.equal(sim.results[0].score,65)
})

test('Express trains keep the platforms but skip calls in line mode',()=>{
  const skipped={
    '3':['k309'],'4':['k80'],'18':['k9','k10'],S4:['k1510'],
    S12:['k1206','k1207','k1208','k1209','k1210','08215:1220','08215:1237'],S52:['k1700']
  }
  for(const [key,ids] of Object.entries(skipped))for(const back of [false,true]){
    const service=route(findLine(key),back)
    assert.deepEqual(service.stops.filter(s=>s.nonstop).map(s=>s.id),back?[...ids].reverse():ids)
    const sim=new Simulation(service)
    const free=new Simulation(service,true)
    for(const s of service.stops.filter(s=>s.nonstop)){
      sim.current=free.current=s.index-1
      sim.s=s.pos
      free.s=stopTarget(free.track,s)
      assert.equal(sim.missed,false)
      assert.ok(sim.remaining>7)
      assert.ok(Math.abs(free.remaining)<1e-9)
      assert.equal(free.next.id,s.id)
    }
  }
  for(const line of ['S5','S51'])assert.equal(route(findLine(line)).stops.find(s=>s.id==='k1510').nonstop,false)
})

test('S12 only announces Wasen after the Albtalbahnhof. Free driving may serve the intervening stations',()=>{
  const sim=new Simulation(at('S12','k1201'))
  assert.equal(sim.next.id,'08215:1221')
  sim.auto=true
  while(!sim.results.length && sim.time<1200)sim.step(.1)
  assert.equal(sim.here.id,'08215:1221')
  assert.equal(sim.done,1)
  assert.equal(sim.skipped,0)
  assert.equal(sim.events.filter(e=>e.type==='announce').length,1)
  assert.equal(sim.events.find(e=>e.type==='announce').detail,sim.here.name)
  const midway=new Simulation(at('S12','k1201'))
  midway.toggleDoors();step(midway,2)
  const platform=midway.service.stops.find(s=>s.id==='k1208')
  midway.s=platform.pos+15
  midway.setFree(true)
  assert.equal(midway.next,platform)
  midway.setFree(false)
  midway.s=platform.pos+60
  midway.setFree(true)
  assert.equal(midway.next.id,'k1209')
  assert.equal(midway.skipped,0)
  midway.setFree(false)
  assert.equal(midway.next.id,'08215:1221')
})
