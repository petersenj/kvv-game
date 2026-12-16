import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines,makeService,route,stopName} from '../src/network.js'
import {Simulation,Track} from '../src/simulation.js'
import {getRailGraph} from '../src/sidetracks-graph.js'
import {coupledVehicle,regionalVehicle,vehicleLength} from '../src/vehicle-layout.js'
import {passages} from '../src/calls.js'

test('A shortened route only uses aliases for the termini it actually reaches',()=>{
  const full=lines.find(l=>l.id==='1').stops
  const fromDurlacherTor=makeService(full.slice(full.indexOf('du')),'1')
  assert.equal(fromDurlacherTor.destination,'Heide')
  assert.equal(fromDurlacherTor.opposite,stopName('du'))
  const toDurlacherTor=makeService(full.slice(0,full.indexOf('du')+1),'1')
  assert.equal(toDurlacherTor.destination,stopName('du'))
  assert.equal(toDurlacherTor.opposite,'Durlach')
})

test('S2 short workings use the requested origins and destinations',()=>{
  const base=lines.find(line=>line.id==='S2').stops
  const variants=[
    ['S2 Reitschulschlag - Rheinstrandsiedlung','k3013','k206','Rheinstrandsiedlung'],
    ['S2 Reitschulschlag - Mörsch Bach-West','k3013','08215:1501','Rheinstetten'],
    ['S2 Blankenloch Nord - Rheinstrandsiedlung','08215:32033','k206','Rheinstrandsiedlung'],
    ['S2 Blankenloch Nord - Mörsch Bach-West','08215:32033','08215:1501','Rheinstetten']
  ]
  for(const [key,from,to,destination] of variants){
    const line=lines.find(item=>item.id===key)
    assert.ok(line,key+' exists')
    assert.deepEqual(line.stops,base.slice(base.indexOf(from),base.indexOf(to)+1),key+' follows S2')
    assert.equal(line.stops[0],from,key+' origin')
    assert.equal(line.stops.at(-1),to,key+' physical terminus')
    assert.equal(line.ends[0],destination,key+' displayed destination')
    const service=makeService(line.stops,key)
    assert.equal(service.destination,destination,key+' train destination')
    const reverse=makeService(line.back,key,0,true)
    assert.equal(reverse.destination,line.ends[1],key+' reverse destination')
    assert.equal(reverse.opposite,destination,key+' opposite direction label')
  }
  const opposing=counterServices({stops:[{id:'k206',pos:0},{id:'k205',pos:100}]},50).services
  assert.ok(opposing.some(service=>service.id==='S2'&&service.destination==='Rheinstrandsiedlung'))
})

test('S2 destination aliases apply to every affected service without renaming stops',()=>{
  const expected=[
    ['S2','Rheinstetten','Spöck'],
    ['S2 Rheinbergstraße','Knielingen Rheinbergstraße','Spöck'],
    ['S2 Reitschulschlag - Rheinstrandsiedlung','Rheinstrandsiedlung','Reitschulschlag'],
    ['S2 Reitschulschlag - Mörsch Bach-West','Rheinstetten','Reitschulschlag'],
    ['S2 Blankenloch Nord - Mörsch Bach-West','Rheinstetten','Blankenloch Nord']
  ]
  for(const [key,forward,back] of expected){
    const line=lines.find(item=>item.id===key)
    assert.deepEqual(line.ends,[forward,back])
    for(const [ids,reverse,destination] of [[line.stops,false,forward],[line.back,true,back]]){
      assert.equal(makeService(ids,key,0,reverse).destination,destination)
      const stops=[{id:ids[1],pos:0},{id:ids[0],pos:100}]
      assert.ok(counterServices({stops},50).services.some(q=>q.id==='S2'&&q.destination===destination))
    }
  }
  assert.equal(stopName('08215:32296'),'Spöck Richard-Hecht-Schule')
  assert.equal(stopName('k3013'),'Hagsfeld Reitschulschlag')
  assert.equal(stopName('08215:1501'),'Mörsch Bach-West')
})

test('The S2 event service reverses beyond Hallenbad and returns through the Leichtsand siding',()=>{
  const index=lines.findIndex(line=>line.id==='S2 Hauptbahnhof - Messe')
  assert.ok(index>=0)
  const out=route(index),back=route(index,true)
  assert.deepEqual(out.ids.slice(0,8),['k89','k98','au','ko','et','py','ka','eu'])
  assert.deepEqual(out.ids.slice(-3),['08215:210','08215:212','special:hallenbad-turn'])
  assert.deepEqual(back.ids.slice(0,4),['special:hallenbad-turn','08215:212','special:leichtsand-siding','08215:210'])
  assert.deepEqual(back.ids.slice(-8),['mu','k37w','k37','k61','k62','k63','k91','k89'])
  assert.equal(out.destination,'Messe/Leichtsandstraße')
  assert.equal(back.destination,'Hauptbahnhof')
  for(const service of [out,back]){
    assert.ok(regionalVehicle(service)&&coupledVehicle(service))
    assert.equal(vehicleLength(service),74.9)
    assert.ok(service.stops.find(stop=>stop.id==='08215:212').nonstop)
    assert.ok(passages(service.ids,service.key).includes('08215:212'))
  }
  for(const reverse of [false,true]){
    const regular=route(lines.findIndex(line=>line.id==='S2'),reverse)
    assert.equal(regular.stops.find(stop=>stop.id==='08215:212').nonstop,false)
  }
  const outboundSim=new Simulation(out,false)
  outboundSim.current=out.stops.findIndex(stop=>stop.id==='08215:210')
  assert.equal(outboundSim.next.id,'special:hallenbad-turn')
  const graph=getRailGraph(),returnTrack=new Track(back)
  const siding=back.stops.find(stop=>stop.id==='special:leichtsand-siding')
  assert.ok(siding.technical)
  for(const d of [0,37,74.9]){
    const f=returnTrack.frame(siding.pos-d)
    assert.ok(graph.nearby(f.x,f.z,2).some(edge=>(edge.flags&4)&&graph.project(edge,f.x,f.z).distance<.7))
  }
  const regular=route(lines.findIndex(line=>line.id==='S2'),true)
  const hall=back.stops.find(stop=>stop.id==='08215:212')
  const regularHall=regular.stops.find(stop=>stop.id==='08215:212')
  const a=returnTrack.frame(hall.pos),b=new Track(regular).frame(regularHall.pos)
  assert.equal(hall.platformCode,'2')
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.5)
  for(const free of [false,true]){
    const sim=new Simulation(out,free)
    sim.current=out.stops.length-2
    sim.s=out.end
    sim.doors=0;sim.doorMode='closed'
    const before=[0,37,74.9].map(d=>sim.track.frame(sim.s-d))
    sim.arrive()
    assert.equal(sim.finished,false)
    assert.equal(sim.service.reverse,true)
    assert.equal(sim.free,free)
    assert.equal(sim.next.id,free?'08215:212':'special:leichtsand-siding')
    for(const [i,d] of [74.9,37.9,0].entries()){
      const after=sim.track.frame(sim.s-d)
      assert.ok(Math.hypot(after.x-before[i].x,after.z-before[i].z)<.35)
      assert.ok(Math.cos(after.a-before[i].a)<-.999)
    }
  }
  for(const [from,to] of [['k98','k89'],['k89','k98'],['k37w','mu'],['mu','k37w']]){
    const services=counterServices({stops:[{id:from,pos:0},{id:to,pos:100}]},50).services
    assert.ok(!services.some(q=>q.id==='S2'&&['Messe/Leichtsandstraße','Hauptbahnhof'].includes(q.destination)))
  }
})

test('Services terminating at Bad Herrenalb use its destination alias',()=>{
  for(const key of ['S1','S1 Neureut - Bad Herrenalb','FEX Menzingen','FEX Odenheim']){
    const line=lines.find(item=>item.id===key)
    assert.equal(stopName(line.stops.at(-1)),'Bad Herrenalb Bahnhof')
    assert.equal(makeService(line.stops,key).destination,'Bad Herrenalb')
    const back=makeService(line.back,key,0,true)
    assert.equal(back.destination,stopName(line.stops[0]))
    assert.equal(back.opposite,'Bad Herrenalb')
    const stops=[{id:line.stops.at(-1),pos:0},{id:line.stops.at(-2),pos:100}]
    assert.ok(counterServices({stops},50).services.some(q=>q.id===key.split(' ')[0]&&q.destination==='Bad Herrenalb'))
  }
})

test('Line 3 uses Rappenwört as its destination without renaming the stop',()=>{
  const line=lines.find(item=>item.id==='3')
  assert.equal(stopName(line.stops.at(-1)),'Daxlanden Rappenwört')
  assert.equal(makeService(line.stops,line.id).destination,'Rappenwört')
  const back=makeService(line.back,line.id,0,true)
  assert.equal(back.destination,stopName(line.stops[0]))
  assert.equal(back.opposite,'Rappenwört')
  const stops=[{id:line.stops.at(-1),pos:0},{id:line.stops.at(-2),pos:100}]
  assert.ok(counterServices({stops},50).services.some(q=>q.id==='3'&&q.destination==='Rappenwört'))
})
