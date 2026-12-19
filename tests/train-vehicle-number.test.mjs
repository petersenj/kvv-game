import {test} from 'node:test'
import assert from 'node:assert/strict'
import {vehicleNumber} from '../src/vehicles/train.js'
import {vehicleType} from '../src/vehicles/vehicle-layout.js'
import {lines,route} from '../src/network/network.js'
import fleet from '../src/data/vehicle-types.json' with {type:'json'}

test('Generated numbers stay inside their configured non-overlapping ranges',()=>{
  for(const [type,config] of Object.entries(fleet.types)){
    const numbers=new Set()
    for(let i=0;i<1000;i++)for(const traffic of [false,true]){
      const number=Number(vehicleNumber({id:String(i),vehicle:config.lines[0]},traffic))
      assert.ok(number>=config.numberRange[0]&&number<=config.numberRange[1],type)
      numbers.add(number)
    }
    if(type==='long')assert.equal(numbers.size,25)
  }
  const ranges=Object.values(fleet.types).map(type=>type.numberRange)
  for(let i=0;i<ranges.length;i++)for(let j=i+1;j<ranges.length;j++)
    assert.ok(ranges[i][1]<ranges[j][0]||ranges[j][1]<ranges[i][0])
})

test('Player and traffic numbering for every line uses the assigned vehicle range',()=>{
  for(const line of lines){
    const service=route(lines.indexOf(line))
    const type=vehicleType(service),[min,max]=fleet.types[type].numberRange
    for(const traffic of [false,true]){
      const number=Number(vehicleNumber(service,traffic))
      assert.ok(number>=min&&number<=max,`${line.id}: ${number} is outside ${type} range`)
    }
  }
})

test('An explicitly assigned vehicle number takes precedence',()=>{
  assert.equal(vehicleNumber({id:'1',number:842}), '842')
  assert.equal(vehicleNumber({id:'2',number:301}), '301')
  assert.throws(()=>vehicleNumber({id:'1',number:325}),/reserved/)
  assert.throws(()=>vehicleNumber({id:'2',number:326}),/outside the range/)
})
