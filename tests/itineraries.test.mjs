import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines,makeService,plannedService,shortestPath,stations} from '../src/network.js'
import {counterChance,counterDistance,counterDue,counterLines,counterOptions,counterTiming,counterWeight,cycleRoll,pickCounter} from '../src/counter-traffic.js'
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

test('Counter services use display codes, one entry per code and destination',()=>{
  const {services}=counterServices({stops:[{id:'k10',pos:0},{id:'k11',pos:100}]},50)
  assert.ok(services.every(q=>!q.id.includes(' ')&&q.vehicle===q.id))
  assert.equal(new Set(services.map(q=>q.id+'/'+q.destination)).size,services.length)
})

test('Night shows night lines and S-Bahn, day excludes the night lines',()=>{
  const all=[{id:'NL1',destination:'a'},{id:'NL2',destination:'b'},{id:'S5',destination:'c'},{id:'2',destination:'d'}]
  assert.deepEqual(counterOptions(all,true).map(q=>q.id),['NL1','NL2','S5'])
  assert.deepEqual(counterOptions(all,false).map(q=>q.id),['S5','2'])
  assert.deepEqual(counterOptions([all[3]],true),[])
})

test('Depot and special workings are picked less often than regular services',()=>{
  for(const id of ['E','17','18','1E','4E'])assert.ok(counterWeight({id})<counterWeight({id:'S5'}))
  const options=[{id:'E',destination:'a'},{id:'S5',destination:'b'}]
  // The weighted ranges are E [0,.12/1.12) and S5 after that.
  assert.equal(pickCounter(options,null,()=>.05).id,'E')
  assert.equal(pickCounter(options,null,()=>.2).id,'S5')
  let rarePicks=0
  for(let i=0;i<1000;i++)if(pickCounter(options,null,()=>i/1000).id==='E')rarePicks++
  assert.ok(rarePicks>80&&rarePicks<140)
})

test('Counter traffic frequency grows with the number of line codes on the segment',()=>{
  const one=[{id:'S5',destination:'a'},{id:'S5',destination:'b'},{id:'S5',destination:'c'}]
  assert.equal(counterLines(one),1)
  assert.equal(counterLines([...one,{id:'2',destination:'d'}]),2)
  assert.ok(counterChance(1)<counterChance(2)&&counterChance(2)<counterChance(3))
  assert.equal(counterChance(0),0)
  assert.equal(counterChance(9),1)
  const share=n=>{
    let due=0
    for(let cycle=0;cycle<4000;cycle++)if(counterDue(cycle,n))due++
    return due/4000
  }
  assert.equal(share(0),0)
  assert.equal(share(4),1)
  assert.ok(Math.abs(share(1)-.25)<.04)
  assert.ok(Math.abs(share(2)-.5)<.04)
  assert.equal(cycleRoll(7),cycleRoll(7))
})

test('Counter spacing varies only on multi-line segments and remains stable within a cycle',()=>{
  const single=counterTiming(0,1,null,()=>{throw Error('single line should not randomize')})
  assert.equal(single.offset,0)
  const early=counterTiming(1,2,single,()=>0)
  assert.equal(early.offset,-208)
  assert.equal(counterTiming(1,1,early,()=>{throw Error('cycle should not change')}),early)
  const late=counterTiming(2,2,early,()=>1)
  assert.equal(late.offset,208)
  const passingPhase=timing=>timing.cycle*1040+counterDistance(timing.cycle*1040,timing)
  assert.equal((passingPhase(late)-passingPhase(early))/10.4,140)
  const next=counterTiming(3,2,late,()=>0)
  assert.equal((passingPhase(next)-passingPhase(late))/10.4,60)
  for(const timing of [early,late]){
    assert.ok(counterDistance(timing.cycle*1040,timing)>212)
    assert.ok(counterDistance((timing.cycle+1)*1040-.001,timing)<-212)
  }
  assert.equal(counterTiming(4,1,next,()=>.5).offset,0)
})

test('Counter selection varies from the current service when possible',()=>{
  const options=[{id:'S5',destination:'a'},{id:'2',destination:'b'}]
  assert.equal(pickCounter(options,options[0],()=>0).id,'2')
  assert.equal(pickCounter(options,options[1],()=>.99).id,'S5')
  assert.equal(pickCounter([options[0]],options[0]).id,'S5')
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
