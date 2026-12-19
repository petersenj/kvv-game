import {test} from 'node:test'
import assert from 'node:assert/strict'
import {coupledVehicle,shortVehicle,shortLength,couplerGap,unitLength,vehicleLength,doorCentersFor,unitDoorCentersFor,shortLengths,shortPitch} from '../src/vehicles/vehicle-layout.js'

test('Services 1, 5 and S2 run short GT6 vehicles of 29.9 m plus articulation gaps',()=>{
  for(const id of ['1','5','S2']){
    assert.ok(shortVehicle({id}),id)
    assert.equal(unitLength({id}),shortLength,id)
  }
  assert.equal(shortLength,29.9)
  assert.ok(Math.abs(shortLengths.reduce((a,b)=>a+b)+2*shortPitch-shortLength)<1e-9)
  for(const id of ['S1','S11','S4']) assert.ok(!shortVehicle({id}),id)
})

test('Services 1, S1, S11, S2 and S5 are coupled from two units',()=>{
  for(const id of ['1','S1','S11','S2','S5']){
    const service={id}
    assert.ok(coupledVehicle(service),id)
    assert.equal(vehicleLength(service),2*unitLength(service)+couplerGap,id)
    const units=unitDoorCentersFor(service),doors=doorCentersFor(service)
    assert.equal(doors.length,2*units.length,id)
    assert.deepEqual(doors.slice(units.length).map(d=>+(d-unitLength(service)-couplerGap).toFixed(6)),units,id)
  }
  for(const id of ['5','S4']) assert.ok(!coupledVehicle({id}),id)
})

test('The vehicle field overrides the service id and sprint vehicles are never coupled',()=>{
  assert.ok(coupledVehicle({id:'x',vehicle:'S1'}))
  assert.ok(shortVehicle({id:'x',vehicle:'1'}))
  assert.ok(!coupledVehicle({id:'1',sprint:true}))
  assert.equal(vehicleLength({id:'1',sprint:true}),20)
})
