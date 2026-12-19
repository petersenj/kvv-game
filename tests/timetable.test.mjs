import { test } from 'node:test'
import assert from 'node:assert/strict'
import { departureRows,scheduledDepartures,timetableClock,timetableDate,timetableVersion } from '../src/simulation/timetable.js'
import { initialRoute,lines,network,route } from '../src/network/network.js'
import { Simulation } from '../src/simulation/simulation.js'

const row=q=>[q.line,q.target,q.ref,q.wait]

test('The packed KVV feed matches the route network and the cab clock',()=>{
  assert.equal(timetableVersion,network.version)
  assert.equal(timetableDate(),'2026-12-11')
  assert.equal(timetableClock(),'08:12')
  assert.equal(timetableClock(119),'08:13')
  assert.equal(timetableClock(120),'08:14')
  assert.deepEqual(scheduledDepartures('du',{ref:'1'}).map(row),[
    ['1','Heide','1',0],['S5','Wörth (Rhein) Badepark','1',2],['S2','Rheinstetten','1',5]
  ])
})

test('Own service leads on its platform without obscuring opposing departures',()=>{
  const service=initialRoute(),stop=service.stops.find(s=>s.id==='du')
  const own=departureRows(service,false,stop,'1',{s:stop.pos,time:0},5)
  assert.equal(own.length,5)
  assert.equal(own[0].own,true)
  assert.equal(own[0].target,service.destination)
  assert.equal(own.filter(q=>q.line===service.id&&q.when==='jetzt').length,1)
  const opposite=departureRows(service,true,stop,'2')
  assert.deepEqual(row(opposite[0]),['S5','Söllingen (b. Karlsruhe)','2',2])
  assert.ok(opposite.every(q=>!q.own && q.next==='go'))
  const rerouted={...service,destination:'Sonderfahrt'}
  assert.equal(departureRows(rerouted,false,stop,'1')[0].target,'Sonderfahrt')
  const justLeft=departureRows(service,false,stop,'1',{s:stop.pos+9,time:10})
  assert.deepEqual(row(justLeft[0]),['S5','Wörth (Rhein) Badepark','1',2])
  const after=departureRows(service,false,stop,'1',{s:stop.pos+9,time:60})
  assert.ok(after.every(q=>!q.own))
  assert.equal(after[0].when,'1 min')
  const later=departureRows(service,false,stop,'1',{s:stop.pos+100,time:600,legTime:590,here:stop})
  assert.deepEqual(row(later[0]),['1','Heide','1',0])
})

test('The four tram tracks on the forecourt have distinct schedules even from the mainline station',()=>{
  const expected=[['S1','Hochstetten','21',3],['3','Rintheim','22',2],
    ['6','Arbeitsagentur','23',1],['S1','Bad Herrenalb','24',1]]
  for(const sample of expected){
    const ref=sample[2]
    const rows=departureRows(null,false,{id:'k89'},ref,{time:0})
    assert.deepEqual(row(rows[0]),sample)
    assert.ok(rows.every(q=>q.ref===ref&&!q.own))
  }
})

test('Unnumbered departures follow a matching leg and do not claim a track elsewhere',()=>{
  const id='08215:1551',service=route(lines.findIndex(q=>q.id==='S4'&&q.stops.includes(id)))
  const stop=service.stops.find(q=>q.id===id)
  const board=departureRows(service,false,stop,stop.railRef)
  assert.equal(board[0].own,true)
  assert.deepEqual(row(board[1]),['S4','Flehingen','',9])
  assert.equal(board[1].next,service.stops[stop.index+1].id)
  assert.deepEqual(departureRows(null,false,stop,'6'),[])
  assert.deepEqual(scheduledDepartures('unmapped'),[])
})

test('Split stops share a parent timetable and keep platform suffixes separate',()=>{
  for(const id of ['k7n','k37w','k402s','k51w','k61e','k62w']){
    assert.deepEqual(scheduledDepartures(id),scheduledDepartures(id.slice(0,-1)))
  }
  const rows=scheduledDepartures('k7n',{ref:'1b',limit:20})
  assert.ok(rows.length>0)
  assert.ok(rows.every(q=>q.ref==='1b'||q.ref==='1'))
})

test('Regional displays follow the surveyed rail without losing a KVV suffix or a shared platform',()=>{
  const sample=[
    ['k1210','4','k1209'],['k1210','3','08215:1220'],
    ['08215:1223','3','08215:1231'],['08215:1223','2','08215:1221'],
    ['08125:1110','11','08215:32093'],['08125:1110','2','08125:5404'],
    ['08215:1855','2a','08215:1854'],['08215:1855','1a','08215:1856']
  ]
  for(const [id,ref,next] of sample){
    const rows=scheduledDepartures(id,{ref})
    assert.ok(rows.length,id+' '+ref)
    assert.ok(rows.every(q=>q.ref===ref&&q.next===next),id+' '+ref)
  }
  assert.deepEqual(scheduledDepartures('k1210',{ref:'1'}),[])
  const island=scheduledDepartures('08215:1408',{ref:'3',time:-120*60})
  assert.ok(island.length&&island.every(q=>q.ref==='3'))
})

test('Calendar changes, midnight and holiday departures use the feed service date',()=>{
  const midnight=(24*60-492)*60
  assert.equal(timetableClock(midnight),'00:00')
  assert.equal(timetableDate(midnight),'2026-12-12')
  assert.deepEqual(scheduledDepartures('du',{ref:'1',time:midnight+120}).map(q=>q.wait),[7,8,12])
  assert.deepEqual(scheduledDepartures('du',{ref:'1',time:86400}).map(q=>q.wait),[2,3,7])
  assert.deepEqual(scheduledDepartures('du',{ref:'1',time:14*86400}).map(q=>q.wait),[2,5,16])
  assert.deepEqual(scheduledDepartures('du',{ref:'1',time:365*86400}),[])
})

test('Night lines appear on the platform board at their scheduled time regardless of lighting',()=>{
  const service=initialRoute(),stop=service.stops.find(s=>s.id==='du')
  const time=(25*60+5-492)*60
  for(const night of [false,true]){
    const board=departureRows(service,false,stop,'1',{s:stop.pos,time,night},5)
    assert.deepEqual(board.slice(1,3).map(q=>[q.line,q.wait]),[['NL2',3],['NL1',4]])
  }
})

test('Night mode starts the timetable at 02:00 without changing simulation time',()=>{
  const sim=new Simulation()
  sim.time=123.5
  const stop=sim.service.stops.find(s=>s.id==='du')
  sim.night=true
  assert.equal(sim.time,123.5)
  assert.equal(timetableClock(sim.timetableTime),'02:00')
  assert.equal(timetableDate(sim.timetableTime),'2026-12-12')
  assert.deepEqual(departureRows(sim.service,false,stop,'1',sim,4).slice(1,3)
    .map(q=>[q.line,q.wait]),[['NL2',8],['NL1',9]])
  sim.time+=61
  sim.night=true
  assert.equal(timetableClock(sim.timetableTime),'02:01')
  sim.night=false
  assert.equal(sim.time,184.5)
  assert.equal(timetableClock(sim.timetableTime),'08:15')
  assert.equal(timetableDate(sim.timetableTime),'2026-12-11')
})

test('Every served stop shows the train first. Through platforms show only scheduled departures',()=>{
  for(let i=0;i<lines.length;i++)for(const back of [false,true]){
    const service=route(i,back)
    for(const stop of service.stops){
      const ref=stop.railRef||stop.platformCode
      const board=departureRows(service,false,stop,ref,{time:75,s:stop.pos})
      if(stop.nonstop){
        assert.ok(board.every(q=>!q.own))
        const free=departureRows(service,false,stop,ref,{time:75,s:stop.pos,free:true})
        assert.equal(free[0].own,true)
      }else assert.equal(board[0].own,true)
      const plan=stop.nonstop?board:board.slice(1)
      assert.ok(plan.every((q,i)=>q.wait>=0&&q.wait<=120&&(!i||q.wait>=plan[i-1].wait)))
      assert.ok(plan.every(q=>q.target&&q.line&&!q.own))
      assert.ok(departureRows(service,true,stop,stop.oppositeCode).every(q=>!q.own))
    }
  }
})
