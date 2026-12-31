import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reliefDrop} from '../src/world/terrain/relief.js'

// The street rises 25 cm from the rails to the square. A rail search that
// stopped at a cell boundary once turned this into a step at z=512.
test('The square in Durlach meets the lower street without a step',()=>{
  for(let x=5326;x<=5362;x+=4)for(let z=500;z<=524;z+=2){
    const rise=reliefDrop(x,z)-reliefDrop(x,z+2)
    assert.ok(Math.abs(rise)<.13,x+' '+z+' '+rise.toFixed(2))
  }
})
