import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector2} from 'three'
import {outsideRoads} from '../src/world/roads/road-mouths.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'

const ctx={ix:30,iz:2},size=192
// A straight strip in steps of about 2 m, with the normals road() sets.
function line(x,z,u,v){
  const len=Math.hypot(u-x,v-z),n=Math.ceil(len/2)
  return Array.from({length:n+1},(_,i)=>{
    const p=new Vector2(x+(u-x)*i/n-ctx.ix*size,z+(v-z)*i/n-ctx.iz*size)
    return Object.assign(p,{nx:-(v-z)/len,nz:(u-x)/len,cross:0,drop:0,start:len*i/n,lengthToNext:i<n?len/n:0})
  })
}
const main=deckStreets(30,2).filter(s=>!s.raised&&s.street.kind===32&&s.street.width===9.8)
const toMain=(p,o)=>Math.min(...main.map(s=>{
  const x=ctx.ix*size+p.x+p.nx*o-s.x,z=ctx.iz*size+p.y+p.nz*o-s.z,t=Math.max(0,Math.min(s.length,x*s.dx+z*s.dz))
  return Math.hypot(x-t*s.dx,z-t*s.dz)-s.street.width/2
}))

test('the pavements of Lamprechtstraße end at the carriageway of Grötzinger Straße',()=>{
  const r=2.8,street=line(5882.2,344.9,5845.2,404)
  for(const [left,right] of [[-r-1.95,-r],[r,r+1.95]]){
    assert.ok(toMain(street.at(-1),left)<-3,'the mapped line reaches the middle of the road')
    const runs=outsideRoads(ctx,street,left,right)
    assert.equal(runs.length,1)
    const end=runs[0].at(-1),gap=Math.min(toMain(end,left),toMain(end,right))
    assert.ok(Math.abs(gap+.3)<.12,`ends ${gap} m from the kerb`)
    assert.equal(end.lengthToNext,0)
    assert.ok(runs[0].length>5)
  }
  // The street keeps its own points.
  assert.ok(street.slice(0,-1).every(p=>p.lengthToNext>0))
})

test('a path across a road is interrupted and its own pavement is not',()=>{
  const s=main.find(q=>q.length>18),mx=s.x+s.dx*s.length/2,mz=s.z+s.dz*s.length/2
  const runs=outsideRoads(ctx,line(mx-s.dz*9,mz+s.dx*9,mx+s.dz*9,mz-s.dx*9),-.8,.8)
  assert.equal(runs.length,2)
  const edge=s.street.width/2,own=line(mx-s.dx*3,mz-s.dz*3,mx+s.dx*3,mz+s.dz*3)
  const kept=outsideRoads(ctx,own,edge,edge+1.95)
  assert.equal(kept.length,1)
  assert.equal(kept[0].length,own.length)
})
