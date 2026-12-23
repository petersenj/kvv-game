import {test} from 'node:test'
import assert from 'node:assert/strict'
import {linePaint} from '../src/network/line-colors.js'
import {polePlate} from '../src/stations/station-pole.js'

function badges(route,stop,ref=''){
  const result=[]
  let badge=false
  const g=new Proxy({},{
    get(target,key){
      if(key==='beginPath')return ()=>{badge=false}
      if(key==='roundRect')return (x,y,w,h)=>{badge=x===23&&w===66&&h===42}
      if(key==='fill')return ()=>{if(badge)result.push({fill:target.fillStyle})}
      if(key==='fillText')return (text,x)=>{
        if(x===56)Object.assign(result.at(-1),{id:text,ink:target.fillStyle})
      }
      return key in target?target[key]:()=>{}
    },
    set(target,key,value){target[key]=value;return true}
  })
  const texture={image:{getContext:()=>g}}
  assert.equal(polePlate(route,stop,false,ref,texture),texture)
  assert.equal(texture.needsUpdate,true)
  return result
}

test('Stop plates use shared badge and text colours for each line',()=>{
  assert.equal(linePaint('1').fill,'#e30613')
  for(const id of ['1','2','3','4','5','6','8','17','18','NL1','S1','S2','S4','S5','S11','S12','S51','1E','70']){
    const [badge]=badges({id,destination:'Ziel'}, {id:'test',name:'Test'})
    assert.deepEqual(badge,{id,fill:linePaint(id).fill,ink:linePaint(id).ink},id)
  }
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
