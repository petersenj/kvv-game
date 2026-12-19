import {test} from 'node:test'
import assert from 'node:assert/strict'
import {vehicleNumber} from '../src/vehicles/train.js'

test('Short trains use 2xx vehicle numbers while Citylinks remain in the 3xx range',()=>{
  for(const id of ['1','5','S2']){
    assert.match(vehicleNumber({id}),/^2\d\d$/,id)
  }
  assert.match(vehicleNumber({id:'S1'}),/^3\d\d$/)
  assert.match(vehicleNumber({id:'S1'},true),/^3\d\d$/)
})

test('An explicitly assigned vehicle number takes precedence',()=>{
  assert.equal(vehicleNumber({id:'1',number:842}), '842')
})
