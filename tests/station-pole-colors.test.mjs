import {test} from 'node:test'
import assert from 'node:assert/strict'
import {linePaint} from '../src/network/line-colors.js'
import {polePlate,streetPole} from '../src/stations/station-pole.js'
import {directionLines,platformLines} from '../src/stations/pole-lines.js'
import {lines,makeService,route} from '../src/network/network.js'

function badges(route,stop,ref=''){
  const result=[]
  let badge=false
  const g=new Proxy({},{
    get(target,key){
      if(key==='beginPath')return ()=>{badge=false}
      if(key==='roundRect')return (x,y,w)=>{badge=x===23&&w===66}
      if(key==='fill')return ()=>{if(badge)result.push({fill:target.fillStyle})}
      if(key==='fillText')return (text,x)=>{
        if(x===56)Object.assign(result.at(-1),{id:text,ink:target.fillStyle})
      }
      return key in target?target[key]:()=>{}
    },
    set(target,key,value){target[key]=value;return true}
  })
  const texture={image:{height:678,getContext:()=>g}}
  assert.equal(polePlate(route,stop,false,ref,texture),texture)
  assert.equal(texture.needsUpdate,true)
  return result
}

test('Stop plates use shared badge and text colours for each line',()=>{
  assert.equal(linePaint('1').fill,'#e30613')
  const seen=new Set()
  for(const [i,line] of lines.entries()){
    if(line.id.includes(' '))continue
    const service=route(i)
    for(const stop of service.stops)for(const {id,fill,ink} of badges(service,stop)){
      seen.add(id)
      assert.deepEqual({fill,ink},{fill:linePaint(id).fill,ink:linePaint(id).ink},id)
    }
  }
  for(const id of ['1','2','3','4','5','6','8','17','18','NL1','S1','S2','S4','S5','S11','S12','S51'])
    assert.ok(seen.has(id),id)
})

const service=(id,reverse=false)=>route(lines.findIndex(line=>line.id===id),reverse)
const listed=(id,stopId,reverse)=>{
  const trip=service(id,reverse)
  return directionLines(trip,false,trip.stops.find(stop=>stop.id===stopId)).map(([line])=>line)
}

test('Yorckstraße lists every main line towards Mühlburger Tor',()=>{
  const expected=['2','3','9','17','S1','S2','S5','S11','S12','S51']
  assert.deepEqual(platformLines('k41','2').map(([line])=>line),expected)
  assert.deepEqual(badges({}, {id:'k41',name:'Yorckstraße'},'2').map(row=>row.id),expected)
})

test('A long plate grows up and down and the pole ends at its lower edge',()=>{
  const build=height=>{
    const bars=[],signs=[]
    streetPole({bar:(...a)=>bars.push(a),box(){}},{add:(map,pos,w,h)=>signs.push({map,pos,h})},
      {pole:{image:{height}},map:{}},{at:x=>x,outer:3,dir:1},0)
    const plate=signs.find(s=>s.map.image),panel=signs.find(s=>!s.map.image)
    const bottom=plate.pos[1]-plate.h/2
    assert.ok(Math.abs(bars[0][1][1]-bottom)<.01)
    assert.ok(panel.pos[1]+panel.h/2<bottom)
    return plate
  }
  const normal=build(678),long=build(678+363)
  assert.equal(normal.h,1.363)
  assert.equal(long.pos[1],normal.pos[1])
  assert.ok(long.h>normal.h+.7)
})

test('Hauptfriedhof signs match the travel direction where a trip starts or ends',()=>{
  const code=(id,...ids)=>{
    const trip=makeService(ids,'3')
    return trip.stops[ids.indexOf(id)].platformCode
  }
  const targets=ref=>platformLines('k402s',ref).map(([,target])=>target)
  for(const ids of [['k402s','k402','k401'],['k310','k402s','k402'],['k310','k402s']])
    assert.equal(code('k402s',...ids),'4',ids.join())
  for(const ids of [['k401','k402','k402s'],['k402','k402s','k310'],['k402s','k310']])
    assert.equal(code('k402s',...ids),'3',ids.join())
  assert.equal(code('k402','k310','k402s','k402'),'1')
  assert.equal(code('k402','k402','k402s','k310'),'2')
  assert.ok(targets('4').includes('Rappenwört')&&targets('4').includes('Spöck'))
  assert.ok(targets('3').includes('Rintheim')&&targets('3').includes('Rheinstetten'))
})

test('Stop plates never list extras or lines that only pass as special workings',()=>{
  for(const [i] of lines.entries())for(const reverse of [false,true]){
    const trip=route(i,reverse)
    for(const stop of trip.stops)for(const other of [false,true])
      for(const [id] of directionLines(trip,other,stop))assert.doesNotMatch(id,/^\d*E$| /)
  }
  assert.deepEqual(listed('1E','k4499',true),[])
  assert.deepEqual(listed('4E','k72'),[])
  // Line 1 uses the tunnel. Its surface diversion must not appear above it.
  for(const id of ['k3','k85','k80'])assert.ok(!listed('1 Oberirdisch',id).includes('1'),id)
})

test('Stop plates keep regular branches and do not depend on the driven service',()=>{
  assert.ok(listed('4 Kriegsstraße','k85').includes('4'))
  assert.ok(listed('S4 Grötzingen','de:08215:1526:1:1').includes('S4'))
  assert.deepEqual(listed('1','k7',true),listed('NL2','k7'))
})

test('Fixed multi-line stop plates use each route’s own colours',()=>{
  for(const [stop,ref,expected] of [
    ['k18','1',['1','NL1']],
    ['k18','2',['8','18']],
    ['k58','3',['S5','S51']],
    ['k58','1',['5','17','S12']]
  ]){
    const rows=badges({}, {id:stop,name:'Test'},ref)
    assert.deepEqual(rows.map(row=>row.id),expected)
    for(const row of rows){
      const {fill,ink}=linePaint(row.id)
      assert.deepEqual(row,{id:row.id,fill,ink})
    }
  }
})
