import test from 'node:test'
import assert from 'node:assert/strict'
import {crossingRise,slantedCrossings,slantedCrossingAt} from '../src/network/slanted-crossings.js'
import {slantedCrossingSurfaces} from '../src/world/roads/slanted-crossings.js'
import {surfaceAt} from '../src/network/city-street-rails.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {railElevation} from '../src/track/gradients.js'
import {reliefDrop,roadDrop} from '../src/world/terrain/relief.js'
import {Batch} from '../src/rendering/geometry.js'

const PAVED=8192,graph=getRailGraph()
// Every metre of tram track on or near a crossing.
function* rails({box:[a,b,c,d]}){
  for(const edge of graph.nearby((a+b)/2,(c+d)/2,Math.hypot(b-a,d-c)/2)){
    if(!(edge.flags&1))continue
    for(let i=1;i<edge.points.length;i++){
      const [x,z]=edge.points[i-1],[u,v]=edge.points[i],l=edge.chain[i]-edge.chain[i-1]
      for(let s=0;s<l;s++)yield {edge,s:edge.chain[i-1]+s,x:x+(u-x)*s/l,z:z+(v-z)*s/l}
    }
  }
}

test('the crossings on Haid-und-Neu-Straße are slanted',()=>{
  assert.ok(slantedCrossingAt(3608,-2184))
  assert.ok(slantedCrossingAt(2493,-1218))
  assert.ok(!slantedCrossingAt(3590,-2190))
})

for(const crossing of slantedCrossings)test(crossing.name+': the paving follows the road and is level with the rails',()=>{
  const b=new Batch(),[x0,x1,z0,z1]=crossing.box
  const tops=[]
  for(let ix=Math.floor(x0/192);ix<=Math.floor(x1/192);ix++)for(let iz=Math.floor(z0/192);iz<=Math.floor(z1/192);iz++){
    const first=b.p.length
    slantedCrossingSurfaces({b,ix,iz})
    for(let i=first;i<b.p.length;i+=3)tops.push([b.p[i]+ix*192,b.p[i+1],b.p[i+2]+iz*192])
  }
  assert.ok(tops.length>500)
  // Nothing of it lies beside the road.
  for(const [x,,z] of tops)assert.ok(slantedCrossingAt(x,z,.25),x+','+z)
  let on=0
  for(const {edge,s,x,z} of rails(crossing)){
    if(!(crossingRise(x,z)===1))continue
    on++
    // No square slab remains, and the road meets the paving.
    assert.equal(surfaceAt(x,z,1|PAVED)&PAVED,0)
    const rail=railElevation(edge,s),close=tops.filter(p=>Math.hypot(p[0]-x,p[2]-z)<.8)
    const top=Math.max(...close.map(p=>p[1]))
    assert.ok(Math.abs(top-.241-rail)<.03,`paving ${top-rail} at ${x},${z}`)
    assert.ok(Math.abs(.034-roadDrop(x,z)-.241-rail)<.03,`road at ${x},${z}`)
    // The track bed keeps the surveyed ground.
    assert.ok(-reliefDrop(x,z)<rail+.1)
  }
  assert.ok(on>20)
  // At either end the surface has come down to the road.
  for(const [x,z] of [crossing.points[0],crossing.points.at(-1)]){
    const end=tops.filter(p=>Math.hypot(p[0]-x,p[2]-z)<.5).map(p=>p[1])
    assert.ok(Math.abs(Math.max(...end)-.034+roadDrop(x,z))<.03)
  }
})
