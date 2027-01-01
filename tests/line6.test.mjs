import test from 'node:test'
import assert from 'node:assert/strict'
import {doors as dualDoors} from '../src/vehicles/models/gt8-100c-2s.js'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {doorCentersFor,dualVehicle,regionalVehicle,vehicleLength} from '../src/vehicles/vehicle-layout.js'

test('Line 6 uses the two-cab train at every stop and after changing ends',()=>{
  const line=lines.findIndex(l=>l.id==='6')
  for(const reverse of [false,true]){
    const service=route(line,reverse)
    const sim=new Simulation(service,true)
    assert.ok(dualVehicle(service))
    assert.equal(vehicleLength(service),37.61)
    assert.deepEqual(doorCentersFor(service),dualDoors)
    for(const stop of service.stops){
      sim.current=stop.index
      sim.s=sim.stopTarget(stop)
      assert.equal(sim.doorMask,0b1111,stop.name)
    }
    const terminus=sim.here.id
    sim.reverse()
    assert.equal(sim.here.id,terminus)
    assert.equal(sim.service.destination,service.stops[0].name)
    assert.equal(regionalVehicle(sim.service),true)
    assert.equal(sim.doorMask,0b1111)
  }
})

test('Only the exact line 6 vehicle code selects the regional layout',()=>{
  assert.equal(regionalVehicle({id:'6'}),true)
  assert.equal(regionalVehicle({id:'60'}),false)
  assert.equal(regionalVehicle({id:'6',vehicle:'3'}),false)
  assert.equal(regionalVehicle({id:'3',vehicle:'6'}),true)
})
