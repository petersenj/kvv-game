import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { S,dispose } from '../src/rendering/geometry.js'
import { getRailGraph } from '../src/network/sidetracks-graph.js'
import { lines,route } from '../src/network/network.js'
import { Track } from '../src/track/track.js'
import { regionalSurvey } from '../src/stations/regional/regional-platforms-data.js'
import { buildParkedTrams,inTheWay,parkedPlan } from '../src/vehicles/parked-trams.js'

const graph=getRailGraph()

test('three trams are parked at Ettlingen Stadt and two at Albgaubad, clear of crossings and other tracks',()=>{
  const plan=parkedPlan()
  assert.equal(plan.filter(p=>p.name.startsWith('Ettlingen Stadt')).length,3)
  assert.equal(plan.filter(p=>p.name==='Ettlingen Albgaubad').length,2)
  for(const [i,p] of plan.entries()){
    for(const [x,z] of p.samples){
      const near=graph.nearby(x,z,2.9).map(e=>({e,d:graph.project(e,x,z).distance}))
      assert.ok(near.some(({d})=>d<.05),`${p.name} off the rails`)
      for(const {e,d} of near){
        assert.ok(p.path.edges.has(e.id),`${p.name} fouls track ${e.ref} by ${d}`)
        assert.ok(!(e.flags&8192)||d>.3,`${p.name} blocks a crossing`)
      }
      for(const q of plan.slice(0,i))assert.ok(q.samples.every(([u,v])=>Math.hypot(u-x,v-z)>2.9))
      for(const id of ['08215:1231','08215:1235']){
        const {origin,platforms}=regionalSurvey({id})
        for(const {outline} of platforms)for(const [j,[a,b]] of outline.entries()){
          const [c,d]=outline[(j+1)%outline.length],dx=c-a,dz=d-b,u=x-origin[0]-a,v=z-origin[1]-b
          const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)))
          assert.ok(Math.hypot(u-t*dx,v-t*dz)>1.35,`${p.name} touches a platform at ${x},${z}`)
        }
      }
    }
  }
  for(const reverse of [false,true]){
    const track=new Track(route(lines.findIndex(l=>l.id==='S1'),reverse))
    for(const p of plan)assert.ok(!inTheWay(track,p),`${p.name} blocks the S1`)
  }
})

test('parked trams are switched off, and leave the track to the player',()=>{
  const prev=globalThis.document
  globalThis.document={createElement(){
    const canvas={getContext:()=>new Proxy({canvas},{get:(o,k)=>o[k]??(()=>{}),set:()=>true})}
    return canvas
  }}
  try{
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),doorLight:()=>{}}
    const root=buildParkedTrams(mat),plan=parkedPlan(),own=plan[0]
    const beside={begin:0,finish:100,frame:s=>({x:own.x+30,z:own.z+s-50})}
    root.userData.update({track:beside,s:50})
    assert.equal(root.children.filter(o=>o.visible).length,5)
    root.traverse(o=>{
      assert.ok(!o.isSprite,'glowing lamp')
      const tone=o.geometry?.attributes.tone
      if(tone)for(let i=0;i<tone.count;i++)assert.notEqual(tone.getW(i),S.light)
    })
    // The same siding, now taken by the player.
    const taken={begin:0,finish:30,frame:s=>{const [x,,z]=own.path.at(own.head-s);return {x,z}}}
    root.userData.update({track:taken,s:10})
    assert.equal(root.children.filter(o=>o.visible).length,4)
    dispose(root)
  }finally{
    if(prev===undefined)delete globalThis.document
    else globalThis.document=prev
  }
})
