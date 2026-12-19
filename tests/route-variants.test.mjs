import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines,makeService,route,stopName} from '../src/network/network.js'
import {departures} from '../src/ui/visits.js'
import {closest} from '../src/network/berths.js'
import {Simulation,Track} from '../src/simulation/simulation.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {coupledVehicle,doorCentersFor,regionalVehicle,vehicleLength} from '../src/vehicles/vehicle-layout.js'
import {passages} from '../src/network/calls.js'
import {linePaint,paintStyle} from '../src/network/line-colors.js'
import {atPlatform,platformSignalZ,releaseAt,stopBoardLead,stopBoardOffset,stopBoardSources,stopTarget} from '../src/simulation/boarding.js'
import {hasRegionalPlatforms,platformSide} from '../src/stations/regional/regional-platforms-data.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {signalAlignment,signalTiles} from '../src/track/infrastructure/rail-signals-route.js'
import {signalModels} from '../src/track/infrastructure/rail-signals-models.js'

test('5, 6, E, S1, S11, S12, S31, S32 and FEX use white line-sign text',()=>{
  for(const key of ['5','6','E','S1','S1 Neureut - Bad Herrenalb','S11','S12','S31','S32','FEX Menzingen','FEX Odenheim']){
    assert.equal(linePaint(key).ink,'#fff',key)
    assert.ok(paintStyle(key).endsWith('color:#fff'),key)
    const [r,g,b]=linePaint(key).fill.slice(1).match(/../g).map(hex=>parseInt(hex,16)/255)
      .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
    assert.ok(1.05/(.05+.2126*r+.7152*g+.0722*b)>=4.5,key)
  }
  assert.equal(linePaint('4').ink,'#050d12')
})

test('Line 5 Durlach Bahnhof–Rheinhafen uses the requested stops forwards and backwards',()=>{
  const key='5'
  const line=lines.find(item=>item.id===key)
  assert.ok(line,key+' exists')
  assert.equal(linePaint('5').ink.toLowerCase(),'#fff')
  const expected=[
    'k802','k10','k9','k7','k624','k623','k622','k85','k71','k61e','k61','k62w',
    'k508','k507','k603','k505','k504','k503','k51s','k51w','k58','k501'
  ]
  assert.deepEqual(line.stops,expected)
  assert.deepEqual(line.back,[...expected].filter(id=>id!=='k51s').reverse())
  for(const [ids,reverse,destination] of [
    [line.stops,false,'Rheinhafen'],[line.back,true,'Durlach Bahnhof']
  ]){
    const service=makeService(ids,key,0,reverse)
    assert.equal(service.destination,destination)
    assert.equal(service.stops[service.stops.findIndex(stop=>stop.id==='k603')].platformCode,
      reverse?'2':'1')
  }
})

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

test('S2 shared estimated stop boards serve both vehicle lengths in both directions',()=>{
  const northern=['k231','k3102','k233','k3301','k3013','08215:1902','08215:1903',
    '08215:32030','08215:32031','08215:1906','08215:32033','08215:32704',
    '08215:32743','08215:33079','08215:32052','08215:32296']
  const ids=[...northern,'k203','k204','k205','k206','k209','08215:210','08215:212','08215:213','08215:214',
    '08215:215','08215:217','08215:218','08215:219','08215:220','08215:1500','08215:1501']
  const index=lines.findIndex(line=>line.id==='S2')
  for(const reverse of [false,true]){
    const service=route(index,reverse),sim=new Simulation(service)
    const single=new Simulation({...service,vehicle:'5'})
    for(const id of ids){
      const stop=service.stops.find(s=>s.id===id)
      const offset=stopBoardOffset(sim.track,stop)
      const active=stationProfiles(sim.track,stop,false).active
      const {minZ,maxZ}=active
      assert.notEqual(platformSignalZ(active),null,id)
      assert.ok(Math.abs(offset+platformSignalZ(active)+stopBoardLead)<.01,id)
      const target=stopTarget(sim.track,stop)
      assert.ok(Math.abs(target-stopTarget(single.track,stop))<.01,id)
      assert.ok(atPlatform(stop,target,false,sim.track),id)
      assert.ok(atPlatform(stop,target,false,single.track),id)
      const mask=releaseAt(sim.track,stop,target,doorCentersFor(service),platformSide(sim.track,stop))
      if(maxZ-minZ>=vehicleLength(service)+2)assert.equal(mask,255,id)
      if(northern.includes(id)||['k203','k204','k205'].includes(id)){
        assert.ok(-offset>=minZ&&vehicleLength(service)-offset<=maxZ,id+' fits on the platform')
        assert.equal(mask,255,id+' releases all coupled-unit doors')
      }
      if(id==='08215:217')assert.notEqual(mask,255,id+' retains partial door release')
      if(stop.index){
        sim.current=stop.index-1;sim.s=target;sim.v=0;sim.doors=0;sim.doorMode='closed'
        assert.ok(Math.abs(sim.remaining)<.01,id)
        sim.toggleDoors()
        assert.equal(sim.here.id,id)
        assert.equal(sim.doorMode,'opening')
      }
    }
    assert.equal(stopBoardOffset(sim.track,service.stops.find(s=>s.id==='k201')),null)
    assert.equal(stopBoardOffset(sim.track,service.stops.find(s=>s.id==='k404')),null)
  }
})

test('Estimated stop boards remain separate at platforms without a signal',()=>{
  const service=route(lines.findIndex(line=>line.id==='S2'))
  const sim=new Simulation(service)
  const stop={...service.stops.find(s=>s.id==='k206')}
  const profile={...stationProfiles(sim.track,stop,false).active,signOnly:true}
  assert.equal(platformSignalZ(profile),null)
  assert.ok(Math.abs(stopBoardOffset(sim.track,stop,profile)+profile.minZ+2)<.01)
})

test('S2 terminal loops preserve the shared stopping position when reversing',()=>{
  for(const reverse of [false,true]){
    const sim=new Simulation(route(lines.findIndex(line=>line.id==='S2'),reverse),true)
    sim.current=sim.service.stops.length-1
    sim.s=stopTarget(sim.track,sim.here)
    const before=sim.track.frame(sim.s)
    sim.reverse()
    const after=sim.track.frame(sim.s)
    assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<.1)
    assert.ok(atPlatform(sim.here,sim.s,true,sim.track))
  }
})

test('S1 and S11 use reviewed boards and platform signals for each vehicle length',()=>{
  const expected=[
    ['k1103',[],[]],['k1104',[],[]],['k1105',[],[]],['k1106',[],[]],
    ['k1110',[4433086059,4433086059],[]],
    ['k1111',[12909787926,12909787926],[12909787912,12909787912]],
    ['k1114',[12922888992,12922888992],[]],
    ['k1115',[12927976094,12927976094],[4434071429,5200884119]],
    ['08215:1124',[12985787615,12985800758],[]],
    ['08215:1120',[12966941155,1656875634],[5109192552,5109192552]],
    ['08215:1122',[5109192563,5109192563],[12966870963,12966870962]],
    ['08215:1123',[5109192572,5109192572],[12974152621,null]],
    ['08215:1131',[12987893975,12987893974],[5109192580,5109192581]],
    ['08215:1132',[12988012092,12988012092],[12988012099,12988012099]],
    ['08215:1133',[4580140310,4580140310],[12809499468,12988135161]],
    ['08215:1151',[12966255613,12966255620],[12966255618,12966255618]],
    ['08215:1152',[12971443003,12971443002],[12966252586,12966252586]],
    ['08215:1153',[],[]],['08215:1154',[],[]],['08215:1155',[],[]],
    ['08215:1156',[],[]],['08215:1157',[],[]]
  ]
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  for(const key of ['S1','S11'])for(const reverse of [false,true]){
    const service=route(lines.findIndex(line=>line.id===key),reverse)
    const single=new Simulation({...service,vehicle:'S12'}),coupled=new Simulation(service)
    const align=signalAlignment(coupled.track)
    for(const [id,south,north] of expected){
      const stop=service.stops.find(s=>s.id===id),wanted=reverse?north:south
      const sources=stopBoardSources(coupled.track,stop)
      assert.equal(sources?.single?.id??null,wanted[0]??null,id+' single')
      assert.equal(sources?.coupled?.id??null,wanted[1]??null,id+' coupled')
      for(const [i,sim] of [single,coupled].entries()){
        const target=stopTarget(sim.track,stop),source=wanted[i]&&sites.get(wanted[i])
        assert.ok(atPlatform(stop,target,false,sim.track),id)
        if(source){
          const frame=sim.track.frame(target+stopBoardLead)
          assert.ok(Math.hypot(frame.x-source.axisX,frame.z-source.axisZ)<1.5,id)
          const state=align(source)
          assert.ok(state?.active,id+' visible source')
          assert.equal(state.stopBoard,source.kind!=='ne5',id)
        }else{
          const active=stationProfiles(sim.track,stop,false).active
          const signal=platformSignalZ(active)
          const offset=signal===null||hasRegionalPlatforms(stop)?-active.minZ-2:-signal-stopBoardLead
          assert.ok(Math.abs(target-stop.pos-offset)<.01,id+' estimated target')
        }
        const mask=releaseAt(sim.track,stop,target,doorCentersFor(sim.service),platformSide(sim.track,stop))
        assert.notEqual(mask,0,id+' has a usable door')
        if(i===1&&id==='08215:1131')assert.equal(mask,0x3ff,id)
        if(i===1&&!reverse&&id==='k1110')assert.equal(mask,0x3fe,id)
        if(i===1&&!reverse&&id==='k1106')assert.equal(mask,0x3ff,id)
        if(stop.index){
          sim.current=stop.index-1;sim.s=target;sim.v=0;sim.doors=0;sim.doorMode='closed'
          sim.toggleDoors()
          assert.equal(sim.here.id,id)
          assert.equal(sim.doorMode,'opening',id)
        }
        for(const id of reverse?[5200884119,12966870962,5109192581]:
          [12971443002,12985800758,12987893974]){
          assert.equal(align(sites.get(id))?.singleBoard,false,String(id))
        }
        for(const id of reverse?[4434071429,5109192580]:[12987893975])
          assert.equal(align(sites.get(id))?.singleBoard,true,String(id))
      }
    }
    assert.equal(stopBoardOffset(coupled.track,service.stops.find(s=>s.id==='k1101')),null)
  }
})

test('S1 and S11 preserve the stopping position through the Hochstetten loop',()=>{
  for(const key of ['S1','S11']){
    const sim=new Simulation(route(lines.findIndex(line=>line.id===key),true),true)
    sim.current=sim.service.stops.length-1
    sim.s=stopTarget(sim.track,sim.here)
    const before=sim.track.frame(sim.s)
    sim.reverse()
    const after=sim.track.frame(sim.s)
    assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<.1,key)
    assert.ok(atPlatform(sim.here,sim.s,true,sim.track),key)
  }
})

test('Length-specific H boards distinguish single units without inferring 2',t=>{
  const previous=globalThis.document,labels=[]
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},save(){},translate(){},scale(){},restore(){},fillText:text=>labels.push(text)
  })})}
  const service=route(lines.findIndex(line=>line.id==='S1'),true)
  const align=signalAlignment(new Simulation(service).track)
  const alignSouth=signalAlignment(new Simulation(route(lines.findIndex(line=>line.id==='S1'),false)).track)
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  function render(site,state=align(site)){
    labels.length=0
    const root=signalModels([site],()=>state,0,0,false,{main:null,flare:{}})
    for(const child of root.children){
      child.geometry.dispose()
      child.material?.map?.dispose?.()
      child.material?.dispose()
    }
    return [...labels]
  }
  assert.deepEqual(render(sites.get(5200884119)),['GT 8+8'])
  assert.deepEqual(render(sites.get(5109192580)),['1'])
  assert.deepEqual(render(sites.get(12987893975),alignSouth(sites.get(12987893975))),['1'])
  assert.deepEqual(render(sites.get(12809499468)),['1'])
  assert.deepEqual(render(sites.get(12988135161)),[])
  assert.deepEqual(render(sites.get(12988012099)),[])
  assert.deepEqual(render(sites.get(12966870963)),['1'])
  assert.deepEqual(render(sites.get(12966870962)),['2 GT 8+8'])
  assert.deepEqual(render(sites.get(4434071429)),['1'])
  const single={...sites.get(5200884119),ref:'GT 8'}
  assert.deepEqual(render(single,{active:true,singleBoard:true}),['GT 8','1'])
})

test('S1 numbered H boards use the corresponding unit-length targets',()=>{
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  const cases=[
    [false,'08215:1124','1','2 GT 8+8'],
    [false,'08215:1120','1','2'],
    [true,'08215:1122','1','2 GT 8+8'],
    [true,'08215:1123','1',null],
    [false,'08215:1151','1','2'],
    [false,'08215:1152','1;2','2 GT 8+8']
  ]
  for(const [reverse,id,single,coupled] of cases){
    const sim=new Simulation(route(lines.findIndex(line=>line.id==='S1'),reverse))
    const sources=stopBoardSources(sim.track,sim.service.stops.find(stop=>stop.id===id))
    assert.equal(sites.get(sources.single.id).ref,single,id+' single caption')
    assert.equal(sources.coupled?sites.get(sources.coupled.id).ref:null,coupled,id+' coupled caption')
  }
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

test('S5 short workings follow the regular route in both directions',()=>{
  const base=lines.find(line=>line.id==='S5').stops
  for(const [key,from,to] of [
    ['S5 Rheinbergstraße - Berghausen','k107','08215:2008'],
    ['S5 Rheinbergstraße - Wörth','k107','07334:1731'],
    ['S5 Rheinbergstraße - Söllingen','k107','08215:1617'],
    ['S5 Wörth Badepark - Berghausen','07334:1738','08215:2008'],
    ['S5 Wörth Badepark - Söllingen','07334:1738','08215:1617']
  ]){
    const line=lines.find(item=>item.id===key)
    const a=base.indexOf(from),b=base.indexOf(to)
    const expected=a<b?base.slice(a,b+1):base.slice(b,a+1).reverse()
    assert.deepEqual(line.stops,expected,key)
    assert.deepEqual(line.back,[...expected].reverse(),key)
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.equal(service.stops[0].id,ids[0])
      assert.equal(service.stops.at(-1).id,ids.at(-1))
      assert.equal(service.stops.filter(s=>s.nonstop).length,0)
    }
  }
})

test('S4 short workings use the regular stopping pattern and short destination labels',()=>{
  const base=lines.find(line=>line.id==='S4').stops
  for(const [key,terminus,destination] of [
    ['S4 Albtalbahnhof - Bretten','08215:1551','Bretten'],
    ['S4 Albtalbahnhof - Flehingen','08215:32092','Flehingen']
  ]){
    const line=lines.find(item=>item.id===key)
    assert.deepEqual(line.stops,base.slice(0,base.indexOf(terminus)+1))
    assert.deepEqual(line.back,[...line.stops].reverse())
    assert.equal(stopName(terminus),destination+' Bahnhof')
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.equal(service.destination,reverse?'Albtalbahnhof':destination)
      assert.equal(service.opposite,reverse?destination:'Albtalbahnhof')
      assert.deepEqual(service.stops.filter(s=>s.nonstop).map(s=>s.id),['k1510'])
    }
    const stops=[{id:line.stops[1],pos:0},{id:line.stops[0],pos:100}]
    assert.ok(counterServices({stops},50).services.some(q=>q.id==='S4'&&q.destination===destination))
  }
})

test('S6 services reach Bad Wildbad via Pforzheim with the requested calls',()=>{
  const base=lines.find(line=>line.id==='S5').stops
  const wildbad=lines.find(line=>line.id==='S6').stops
  const pforzheim=base.indexOf('08231:50')
  const sollingen=base.indexOf('08215:1617')
  for(const [key,expected,skipped] of [
    ['S6 Rheinbergstraße - Bad Wildbad Kurpark',
      [...base.slice(base.indexOf('k107'),pforzheim+1),...wildbad.slice(1)],[]],
    ['S6 Hauptbahnhof - Bad Wildbad Kurpark',
      ['k90','k801','k1521',...base.slice(sollingen,pforzheim+1),...wildbad.slice(1)],['k1521']]
  ]){
    const line=lines.find(item=>item.id===key)
    assert.deepEqual(line.stops,expected)
    assert.deepEqual(line.back,[...expected].reverse())
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.deepEqual(service.stops.filter(s=>s.nonstop).map(s=>s.id),skipped)
      assert.ok(service.stops.find(s=>s.id==='08231:50').turnback)
    }
  }
  const key='S6 Hauptbahnhof - Bad Wildbad Kurpark'
  assert.ok(departures('k801').some(trip=>trip.key===key&&trip.next==='08215:1617'))
  assert.ok(!departures('k1521').some(trip=>trip.key===key))
})

test('S8, S31 and S32 short workings follow their regular routes in both directions',()=>{
  for(const [key,baseKey,from,to] of [
    ['S8 Freudenstadt Hbf','S8','k7','08237:1050'],
    ['S31 Bruchsal - Odenheim','S31','08215:1856','08215:31008'],
    ['S32 Bruchsal - Menzingen','S32','08215:1856','08215:32009']
  ]){
    const base=lines.find(line=>line.id===baseKey).stops
    const line=lines.find(item=>item.id===key)
    const expected=base.slice(base.indexOf(from),base.indexOf(to)+1)
    assert.deepEqual(line.stops,expected,key)
    assert.deepEqual(line.back,[...expected].reverse(),key)
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.equal(service.destination,stopName(ids.at(-1)))
      assert.equal(service.opposite,stopName(ids[0]))
      assert.deepEqual(service.stops.filter(s=>s.nonstop).map(s=>s.id),[])
    }
  }
})

test('S7 short working serves Baden-Baden station in both directions',()=>{
  const base=lines.find(line=>line.id==='S7').stops
  const line=lines.find(item=>item.id==='S7 Baden-Baden')
  const terminus='08211:1847'
  assert.deepEqual(line.stops,base.slice(0,base.indexOf(terminus)+1))
  assert.deepEqual(line.back,[...line.stops].reverse())
  for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
    const service=makeService(ids,line.id,0,reverse)
    assert.equal(service.destination,line.ends[reverse?1:0])
    assert.equal(service.stops.filter(s=>s.nonstop).length,0)
    assert.ok(service.stops.find(s=>s.id===terminus).railRef)
  }
})

test('S7 Baden-Baden switches near the terminus and uses the requested platforms',()=>{
  const line=lines.find(item=>item.id==='S7 Baden-Baden')
  const service=makeService(line.stops,line.id)
  for(const [from,to,points] of [
    ['08216:1844','08211:35110',[[-13639.26,17353.04],[-13643.74,18455.17],[-13657.53,19562.87],[-13728.41,20111.88]]],
    ['08211:35110','08211:1847',[[-14458.77,21888.47],[-14716.03,22372.68],[-15092.35,23041.33],[-15204.27,23229.8]]]
  ]){
    const index=service.ids.indexOf(from)
    assert.equal(service.ids[index+1],to)
    for(const point of points)assert.ok(closest(service.legs[index],point).d<1,`${from} to ${to} at ${point}`)
  }
  assert.equal(service.stops.find(s=>s.id==='08211:35110').railRef,'2')
  assert.equal(service.stops.at(-1).railRef,'1')
  const back=makeService(line.back,line.id,0,true)
  assert.equal(back.stops[0].railRef,'1')
  assert.equal(back.stops.find(s=>s.id==='08211:35110').railRef,'1')
  assert.ok(closest(back.legs[0],[-14712.43,22374.63]).d<1)
  const returnLeg=back.legs[back.ids.indexOf('08211:35110')]
  assert.ok(closest(returnLeg,[-13724.42,20112.67]).d<1)
  assert.ok(closest(returnLeg,[-13728.41,20111.88]).d>3)

  const index=service.ids.indexOf('08216:1844')
  const sim=new Simulation(service,true)
  sim.s=service.stops[index].pos+closest(service.legs[index],[-13728.41,20111.88]).at
  assert.equal(sim.limit,160)
  assert.equal(sim.limitEstimated,false)
  assert.ok(Number.isFinite(sim.track.frame(sim.s).y))
})

test('S7 changes direction at Baden-Baden track 1 without jumping tracks',()=>{
  const line=lines.find(item=>item.id==='S7 Baden-Baden')
  const service=makeService(line.stops,line.id)
  const sim=new Simulation(service,true)
  sim.current=service.stops.length-2
  sim.s=service.end
  const before=sim.track.frame(sim.s)
  sim.reverse()
  const after=sim.track.frame(sim.s)
  assert.equal(sim.here.id,'08211:1847')
  assert.equal(sim.here.platformCode,'1')
  assert.equal(sim.here.railRef,'1')
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)<.1)
  assert.ok(Math.cos(after.a-before.a)<-.999)
})

test('Nordstadt, Schillerstraße and Heilbronn stop targets keep every scheduled door at the platform',()=>{
  const reviewed=new Set(['k7003','k5','k8','k12','k7009','k40','k602',
    '08121:31002','08121:31001','08121:31003','08121:31004','08121:31501'])
  const visits=new Set()
  for(const line of lines)for(const ids of [line.stops,line.back]){
    if(!ids.some(id=>reviewed.has(id)))continue
    const service=makeService(ids,line.id,0,ids===line.back),track=new Track(service)
    const doors=doorCentersFor(service)
    for(const stop of service.stops.filter(s=>reviewed.has(s.id))){
      const label=line.id+' '+stop.name+' towards '+service.destination
      const profile=stationProfiles(track,stop,regionalVehicle(service)).active
      const target=stopTarget(track,stop),offset=target-stop.pos
      assert.equal(releaseAt(track,stop,target,doors,platformSide(track,stop)),(1<<doors.length)-1,label)
      const signal=platformSignalZ(profile)
      assert.ok(Math.abs(offset+(signal===null?profile.minZ+2:signal+stopBoardLead))<.01,label)
      assert.ok(vehicleLength(service)-offset<=profile.maxZ,label)
      visits.add(stop.id)
    }
  }
  assert.deepEqual(visits,reviewed)
})
