import {test} from 'node:test'
import assert from 'node:assert/strict'
import fleet from '../src/data/vehicle-types.js'
import {lines,route} from '../src/network/network.js'
import * as dual from '../src/vehicles/models/gt8-100c-2s.js'
import {dualVehicle,rightSideOnly,regionalVehicle,entrance,coupledVehicle,shortVehicle,longVehicle,vehicleType,vehicleMaxSpeed,shortLength,longLength,longLengths,longPitch,longDoors,couplerGap,unitLength,vehicleLength,doorCentersFor,unitDoorCentersFor,shortLengths,shortPitch,shortDoors} from '../src/vehicles/vehicle-layout.js'

test('GT6 shares its end and short centre sections with GT8 and is 29.686 m over couplers',()=>{
  for(const id of ['1','5','S2']){
    assert.ok(shortVehicle({id}),id)
    assert.equal(unitLength({id}),shortLength,id)
  }
  assert.equal(shortLength,29.686)
  assert.ok(Math.abs(shortLengths.reduce((a,b)=>a+b)+2*shortPitch-shortLength)<1e-9)
  assert.deepEqual(shortLengths,[longLengths[0],longLengths[1],longLengths[4]])
  assert.equal(shortLengths[1],Math.min(...longLengths))
  assert.ok(shortLengths[1]>2.7&&shortLengths[1]<3.1)
  assert.ok(shortLengths[0]>12.6&&shortLengths[0]<13)
  assert.ok(Math.abs(shortDoors[0]-6.7)<.15)
  assert.ok(Math.abs(shortDoors[1]-10.96)<.15)
  for(let i=0;i<2;i++)assert.ok(Math.abs(shortDoors[i]+shortDoors[3-i]-shortLength)<1e-9)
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

test('GT8 services have five sections, four joints and five doors in a single 39.686 m unit',()=>{
  assert.ok(Math.abs(longLengths.reduce((a,b)=>a+b)+4*longPitch-longLength)<1e-9)
  for(const id of ['2','4']){
    const service={id}
    assert.ok(longVehicle(service))
    assert.ok(!coupledVehicle(service))
    assert.equal(vehicleLength(service),39.686)
    assert.deepEqual(doorCentersFor(service),longDoors)
    let start=0,doorCount=0
    for(const len of longLengths){
      doorCount+=longDoors.filter(d=>d>start&&d<start+len).length
      start+=len+longPitch
    }
    assert.equal(doorCount,5)
  }
})

test('GT8-100C/2S has three sections, four doors on both sides and is 37.61 m over couplers',()=>{
  for(const id of ['6','S31','S32']){
    const service={id}
    assert.ok(dualVehicle(service),id)
    assert.ok(regionalVehicle(service),id)
    assert.ok(!rightSideOnly(service),id)
    assert.equal(vehicleLength(service),37.61)
    assert.deepEqual(doorCentersFor(service),dual.doors)
  }
  assert.ok(Math.abs(dual.lengths.reduce((a,b)=>a+b)+2*dual.pitch-dual.length)<1e-9)
  for(let i=0;i<2;i++)assert.ok(Math.abs(dual.doors[i]+dual.doors[3-i]-dual.length)<1e-9)
  // The published bogie spacing fixes the two joints.
  assert.ok(Math.abs(dual.lengths[1]+dual.pitch-9.77)<1e-9)
  let start=0
  dual.lengths.forEach((len,car)=>{
    const doors=dual.doors.filter(d=>d>start&&d<start+len).map(d=>d-start)
    assert.equal(doors.length,car===1?0:2)
    for(const [a,b] of dual.windows[car]){
      assert.ok(a>=0&&b<=len&&a<b)
      assert.ok(doors.every(d=>b<=d-.78||a>=d+.78),`window ${a} in section ${car} is clear of the doors`)
    }
    start+=len+dual.pitch
  })
  // The plan shows 100 seats: 32 in each end section and 36 in the middle.
  const seats=dual.seatRows.map((rows,car)=>2*dual.wallSeats[car].length+rows.reduce((n,row)=>n+(row[2]?3:4),0))
  assert.deepEqual(seats,[32,36,32])
  const {floor,stairs}=entrance({id:'S31'})
  assert.ok(Math.abs(floor+stairs-1)<1e-9)
  assert.equal(entrance({id:'S4'}).stairs,0)
  assert.equal(entrance({id:'3'}).floor,.43)
})

test('Explicit line and vehicle mappings take precedence over prefix and default fallbacks',()=>{
  assert.equal(vehicleType({id:'3'}),'local')
  assert.equal(vehicleType({id:'S2'}),'short')
  assert.equal(vehicleType({id:'S99'}),'regional')
  assert.equal(vehicleType({id:'FEX'}),'regional')
  assert.equal(vehicleType({id:'99'}),'local')
  assert.equal(vehicleType({id:'S99',vehicle:'2'}),'long')
})

test('Each explicitly assigned line belongs to only one vehicle type',()=>{
  const assigned=new Map()
  for(const [type,config] of Object.entries(fleet.types))for(const line of config.lines){
    assert.ok(!assigned.has(line),`${line} is assigned to both ${assigned.get(line)} and ${type}`)
    assigned.set(line,type)
  }
})

test('Selected routes use their assigned type, consist and line-driving speed',()=>{
  for(const [id,type,coupled,speed] of [
    ['1','short',true,80],['2','long',false,80],['3','local',false,80],
    ['4','long',false,80],['5','short',false,80],['S2','short',true,80],
    ['S1','local',true,80],['S4','regional',false,100],['6','dual',false,100],
    ['S31','dual',false,100],['S32','dual',false,100],
    ['S31 Bruchsal - Odenheim','dual',false,100],['S32 Bruchsal - Menzingen','dual',false,100],
    ['S2 Hauptbahnhof - Messe','regional',true,100]
  ]){
    const index=lines.findIndex(line=>line.id===id)
    assert.notEqual(index,-1,id)
    const service=route(index)
    assert.equal(vehicleType(service),type,id)
    assert.equal(coupledVehicle(service),coupled,id)
    assert.equal(vehicleMaxSpeed(service),speed,id)
  }
})

test('The vehicle field overrides the service id and sprint vehicles are never coupled',()=>{
  assert.ok(coupledVehicle({id:'x',vehicle:'S1'}))
  assert.ok(shortVehicle({id:'x',vehicle:'1'}))
  assert.ok(!coupledVehicle({id:'1',sprint:true}))
  assert.equal(vehicleLength({id:'1',sprint:true}),20)
})
