import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines,makeService,plannedService,serviceStopLabel,shortestPath,stations,stopName} from '../src/network.js'
import {boardingChoice,departures} from '../src/visits.js'
import {Track,Simulation} from '../src/simulation.js'
import {tripPlanner} from '../src/trip-plan.js'

test('All ordered origin and destination pairs use a continuous itinerary',()=>{
  const keys=Object.keys(stations)
  const links=new Set()
  for(const l of lines)for(const path of [l.stops,l.back]){
    for(let i=1;i<path.length;i++)links.add(path[i-1]+'/'+path[i])
  }
  const plan=tripPlanner(lines)
  let pairs=0
  for(const origin of keys)for(const target of keys){
    if(origin===target)continue
    const path=plan.path(origin,target)
    if(path[0]!==origin||path.at(-1)!==target)assert.fail('Unreachable '+origin+' / '+target)
    for(let i=1;i<path.length;i++){
      if(!links.has(path[i-1]+'/'+path[i]))assert.fail('Unconnected stops '+path[i-1]+' '+path[i])
    }
    pairs++
  }
  assert.equal(pairs,keys.length*(keys.length-1))
  assert.deepEqual(shortestPath('du','missing'),[])
  assert.deepEqual(shortestPath('missing','du'),[])
})

test('Counter services only include lines running opposite on the current track segment',()=>{
  const service={stops:[{id:'k10',pos:0},{id:'k11',pos:100}]}
  const result=counterServices(service,50)
  assert.equal(result.from,'k10')
  assert.equal(result.to,'k11')
  assert.ok(result.services.some(q=>q.id==='2'))
  assert.ok(result.services.every(q=>lines.some(line=>line.id.split(' ')[0]===q.id&&
    [[line.stops,line.ends[0]],[line.back,line.ends[1]]].some(([path,end])=>
      end===q.destination&&path.some((id,i)=>id==='k11'&&path[i+1]==='k10')))))
  assert.deepEqual(counterServices(service,100).services,[])
})

test('Line 1 uses direction-specific destination labels without renaming stops',()=>{
  const line=lines.find(l=>l.id==='1')
  assert.deepEqual(line.ends,['Heide','Durlach'])
  assert.equal(stopName(line.stops[0]),'Durlach Turmberg')
  assert.equal(stopName(line.stops.at(-1)),'Neureut-Heide')
  for(const [ids,reverse,destination,opposite] of [
    [line.stops,false,'Heide','Durlach'],
    [line.back,true,'Durlach','Heide']
  ]){
    const service=makeService(ids,line.id,0,reverse)
    assert.equal(service.destination,destination)
    assert.equal(service.opposite,opposite)
    assert.equal(serviceStopLabel(service,service.stops.at(-1)),destination)
    const stops=[{id:ids[2],pos:0},{id:ids[1],pos:100}]
    assert.ok(counterServices({stops},50).services.some(q=>q.id==='1'&&q.destination===destination))
  }
})

test('Arriving at Mühlburger Tor uses the continuation of the selected platform',()=>{
  for(const [prev,code,next] of [['eu','1','k7003'],['eu','S5','k41'],['k37w','2','k41'],['k7003','1','eu']]){
    const end=makeService([prev,'mu'],code),through=makeService([prev,'mu',next],code)
    assert.equal(end.stops[1].north,through.stops[1].north)
    const a=new Track(end),b=new Track(through)
    for(let d=-96;d<=0;d++){
      const p=a.frame(end.end+d),q=b.frame(through.stops[1].pos+d)
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1.2,code+' '+prev+' at '+d)
      assert(Math.cos(p.a-q.a)>.984)
    }
  }
})

test('Switching cabs at a reversing station preserves the physical track',()=>{
  for(const [a,id,b] of [['08125:4595','08125:519','08125:4557'],['08236:1717','08231:50','08231:3993']]){
    for(const ids of [[a,id,b],[b,id,a]]){
      const trip=plannedService(shortestPath(ids[0],ids[2]))
      const stop=trip.stops.find(s=>s.id===id)
      assert.ok(stop?.turnback)
      const arriving=new Track(trip,null,undefined,stop.index-1)
      const departing=new Track(trip,null,undefined,stop.index)
      for(let d=0;d<=37;d++){
        const p=arriving.frame(stop.pos-d),q=departing.frame(stop.pos-37+d)
        assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.55,ids+' at '+d)
        assert.ok(Math.cos(p.a-q.a)<-.985)
      }
    }
  }
})

test('Street junctions keep their actual numbered platforms on short and depot services',()=>{
  for(const [ids,code,number] of [
    [['k51','k51w','k58'],'17','3'],[['k58','k51w','k503'],'19','4'],
    [['k45','k51','k58'],'E Betriebshof West','1'],
    [['k37','k37w','mu'],'2','5'],[['k38','k37w','k510'],'E Vorplatz','6'],
    [['k626','k7n','k7'],'18','3'],[['k7','k7n','de:k9021:1:1'],'E','4'],
    [['k9','k7','k7n'],'18','1a'],[['go','k7','k9'],'S4','2b'],
    [['k51','k58','k101'],'S5','3'],[['k51w','k58','k501'],'5','1'],
    [['k501','k58','k51w'],'5','2']
  ])assert.equal(makeService(ids,code).stops[1].platformCode,number,code+' '+ids)
  for(const [code,track] of [['S41','3'],['S42','3'],['S4','2']]){
    const trip=departures('08121:1114',code).find(s=>s.code===code&&s.next==='08121:137')
    assert.equal(boardingChoice(trip).selected,track)
    for(const ref of ['2','3']){
      const sim=new Simulation(boardingChoice(trip,ref).service)
      assert.equal(sim.here.railRef,ref)
      assert.equal(sim.platformSide,ref==='2'?1:-1)
    }
  }
})

test('Cruise selected during passenger exchange waits for all doors to close',()=>{
  const sim=new Simulation(undefined,true)
  sim.dwell=.5;sim.cruise=true
  for(let i=0;i<20;i++)sim.step(1/60,{power:true})
  assert.equal(sim.doorMode,'open')
  for(let i=0;i<40;i++)sim.step(1/60,{power:true})
  assert.equal(sim.doorMode,'closing')
  assert.equal(sim.v,0)
  for(let i=0;i<80;i++)sim.step(1/60,{power:true})
  assert.equal(sim.doorMode,'closed')
  assert(sim.v>0)
})

test('Söllingen turnbacks and through trains use the boarding code of their actual approach',()=>{
  for(const [key,back,refs] of [
    ['S5',false,['1','2']],['S5',true,['2','1']],
    ['S51',false,['3','31']],['S51',true,['3','31']]
  ]){
    const l=lines.find(q=>q.id===key)
    const service=makeService(back?l.back:l.stops,key,0,back)
    for(const [i,id]of ['08215:1616','08215:1617'].entries()){
      const stop=service.stops.find(s=>s.id===id)
      assert.equal(stop.platformCode,refs[i])
      assert.equal(stop.railRef,refs[i])
    }
  }
})
