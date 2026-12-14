import {test} from 'node:test'
import assert from 'node:assert/strict'
import {counterServices,lines,makeService} from '../src/network.js'

test('S2 short workings use the requested origins and destinations',()=>{
  const base=lines.find(line=>line.id==='S2').stops
  const variants=[
    ['S2 Reitschulschlag Rheinstrandsiedlung','k3013','k206','Rheinstrandsiedlung'],
    ['S2 Reitschulschlag Mörsch Bach-West','k3013','08215:1501','Mörsch Bach-West'],
    ['S2 Blankenloch Nord Rheinstrandsiedlung','08215:32033','k206','Rheinstrandsiedlung'],
    ['S2 Blankenloch Nord Mörsch Bach-West','08215:32033','08215:1501','Mörsch Bach-West']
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
    assert.equal(reverse.opposite,destination,key+' opposite direction label')
  }
  const opposing=counterServices({stops:[{id:'k206',pos:0},{id:'k205',pos:100}]},50).services
  for(const key of ['S2 Reitschulschlag Rheinstrandsiedlung','S2 Blankenloch Nord Rheinstrandsiedlung'])
    assert.ok(opposing.some(service=>service.id===key&&service.destination==='Rheinstrandsiedlung'),key+' counter destination')
})
