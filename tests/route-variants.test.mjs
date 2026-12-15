import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines,makeService,stopName} from '../src/network.js'
import {departures} from '../src/visits.js'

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
    assert.equal(service.destination,stopName(ids.at(-1)))
    assert.equal(service.stops.filter(s=>s.nonstop).length,0)
    assert.ok(service.stops.find(s=>s.id===terminus).railRef)
  }
})
