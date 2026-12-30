import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch} from '../src/rendering/geometry.js'
import {pathBanks} from '../src/world/roads/path-banks.js'

const r=1.2
const at=(p,w,h)=>[p.x+p.nx*w,h-p.drop+p.cross*w,p.y+p.nz*w]
// A level path runs along x. `height` gives the land across it, along z.
function banks(height,extra={}){
  const b=new Batch()
  const points=[0,2,4,6].map(x=>({x,y:0,nx:0,nz:1,drop:0,cross:0,...extra}))
  pathBanks({b,drop:(x,z)=>-height(z)},points,r,at)
  assert(b.p.every(Number.isFinite))
  return Array.from({length:b.p.length/3},(_,i)=>b.p.slice(3*i,3*i+3))
}

test('a path across a slope gets a bank down to the land on its lower side only',()=>{
  const slope=z=>-.4*z
  const v=banks(slope)
  assert.equal(v.length,12)
  assert(v.every(([,,z])=>z>=r-1e-6))
  const foot=v.filter(([,,z])=>z>r+.01)
  assert.equal(foot.length,6)
  for(const [,y,z] of foot)assert(y<slope(z)&&y>slope(z)-.35,`foot at ${y}, land at ${slope(z)}`)
  for(const [,y] of v.filter(([,,z])=>z<=r+.01))assert(Math.abs(y-.018)<1e-6)
})

test('level ground, bridges and paths with set heights get no bank',()=>{
  assert.equal(banks(()=>0).length,0)
  assert.equal(banks(()=>-4).length,0)
  assert.equal(banks(z=>-.4*z,{fixedDrop:true}).length,0)
})

test('beside a drop out of reach the bank only closes the edge',()=>{
  const v=banks(z=>z>r+.05?-1.2-3*(z-r):0)
  assert(v.every(([,y,z])=>z<=r+.11&&y>=-.95))
})
