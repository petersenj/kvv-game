import test from 'node:test'
import assert from 'node:assert/strict'
import { railProfile } from '../src/world/terrain/terrain-rails.js'
import { lineTunnelAt } from '../src/world/tunnels/line-tunnels-path.js'
import { Track,route } from '../src/simulation/simulation.js'
import { lines } from '../src/network/network.js'

function ribbons(field,sim){
  const {x,z}=sim.track.frame(sim.s)
  field.update(sim,x,z)
  const pieces=[]
  field.insert(pieces,Array.from({length:49},(_,i)=>49-i))
  assert(pieces.length<=field.capacity)
  assert(pieces.every(p=>Number.isFinite(p.slot)))
  return pieces
}

test('A remote rail ribbon uses the actual elevation, the opposite offset and the correct bed',()=>{
  const field=railProfile(32)
  const track={
    begin:0,finish:4000,bed:new Uint16Array(4600).fill(4096),
    frame:s=>({x:28000,z:30000-s,y:-5+s*.016,level:11.5,c:1,b:0,offset:1.858})
  }
  const sim={track,s:1800}
  const pieces=ribbons(field,sim)
  assert(pieces.length>1000)
  assert(pieces.some(p=>p.start.y<11.38))
  assert(pieces.some(p=>p.start.y>43))
  assert.equal(pieces.filter(p=>p.opposite).length,pieces.length/2)
  const p=new Float64Array(12),uv=new Float64Array(12),index=new Uint32Array(6)
  for(const piece of pieces){
    field.write(p,uv,0,index,0,piece)
    assert(Math.abs(p[1]-piece.start.y-.007)<1e-8)
    assert(Math.abs(p[10]-piece.end.y-.007)<1e-8)
    assert(Math.abs((p[0]+p[3])/2-(28000-(piece.opposite?3.716:0)))<1e-8)
    assert.equal(uv[2],piece.start.s)
    assert.equal(uv[11],piece.end.s)
    assert(index.every(j=>j<4))
  }
  const {x,z}=track.frame(sim.s)
  assert(!field.update(sim,x,z))
  assert(field.update({...sim,track:{...track}},x,z))
  assert(ribbons(field,{s:0,track}).every(p=>p.start.s>=0))
  field.dispose()
})

test('The distant rendering leaves the inside of a regional tunnel to the actual bore',()=>{
  const track=new Track(route(lines.findIndex(l=>l.id==='S8'),false))
  const field=railProfile(32)
  const pieces=ribbons(field,{track,s:56500})
  assert(pieces.length>200)
  const at=s=>{const f=track.frame(s);return lineTunnelAt(f.x,f.z)}
  assert(at(56900))
  for(const part of pieces){
    assert(!at(part.start.s)&&!at(part.end.s))
    assert(part.end.s-part.start.s<=4)
  }
  field.dispose()
})
