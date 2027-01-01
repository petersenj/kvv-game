import test from 'node:test'
import assert from 'node:assert/strict'
import {ShaderMaterial} from 'three'
import beds from '../src/data/river-beds.json' with {type:'json'}
import {inflateBytes} from '../src/shared/packed-data.js'
import {reliefDrop,reliefTile} from '../src/world/terrain/relief.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {riverBridgeAt} from '../src/world/bridges/river-bridges-data.js'
import {Details} from '../src/world/scenery-atlas.js'
import {around,crossing,deckDepth,deckHeight,isDeck,isStream,segments} from '../scripts/build-river-beds.mjs'

const height=(x,z)=>11.3-reliefDrop(x,z)

test('The Alb near Wasen flows below the road and the railway instead of across a dam',()=>{
  // Road bridge, a survey artefact, the railway bridge and a second artefact.
  for(const [x,z] of [[54,6370.6],[0,6334.5],[-29.8,6314.5],[-61,6294]]){
    assert.ok(height(x,z)<20.8,`Water at ${x},${z} stands at ${height(x,z)} m`)
  }
  // The road itself lies at 23.1 m.
  const deck=around(54,6369,8).find(isDeck)
  assert.ok(deckHeight(deck,54,6369)-deckDepth(deck)-height(54,6369)>1)
})

test('Bridges over streams have air above the water',()=>{
  const seen=new Set()
  let count=0,blocked=0
  for(const rows of segments.values())for(const water of rows.filter(isStream)){
    for(const s of around(water.x,water.z,water.length+10).filter(isDeck)){
      const c=crossing(water,s)
      if(!c)continue
      const key=Math.round(c.x)+','+Math.round(c.z)
      if(seen.has(key))continue
      seen.add(key);count++
      if(deckHeight(s,c.x,c.z)-deckDepth(s)-height(c.x,c.z)<.2)blocked++
    }
  }
  assert.ok(count>600)
  // Short footbridges squeezed between roads and houses keep the ground of their banks.
  assert.ok(blocked<=45,`${blocked} of ${count} bridges lie on the ground`)
})

test('River beds never undercut a railway beside its bridge and match at tile borders',()=>{
  const graph=getRailGraph()
  let count=0
  for(const [key,packed] of Object.entries(beds.tiles)){
    const [ix,iz]=key.split(',').map(Number),grid=reliefTile(ix,iz),bytes=inflateBytes(packed)
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    assert.ok(grid,key)
    for(let i=0;i<bytes.length;i+=4){
      const k=view.getUint16(i,true),u=k%97,v=Math.floor(k/97),x=ix*192+2*u,z=iz*192+2*v
      assert.ok(grid[k]>=view.getInt16(i+2,true),key)
      assert.ok(riverBridgeAt(x,z,2)||!graph.nearby(x,z,4.9).length,`Track at ${x},${z}`)
      if(u===96){const east=reliefTile(ix+1,iz);if(east)assert.equal(east[k-96],grid[k],key)}
      if(v===96){const south=reliefTile(ix,iz+1);if(south)assert.equal(south[u],grid[k],key)}
      count++
    }
  }
  assert.ok(count>70000)
})

test('Water does not climb the walls beside a narrow bridge',t=>{
  t.mock.method(Details.prototype,'finish',()=>{})
  // Berghausen, Söllingen, Etzenrot and Bad Wildbad.
  for(const [ix,iz] of [[42,-3],[58,14],[19,66],[58,140]]){
    const root=buildRoadTile(ix,iz,{main:new ShaderMaterial(),shared:new Set()})
    t.after(()=>root.traverse(o=>o.geometry?.dispose()))
    const ground=root.getObjectByName('OSM Landnutzung')
    ground.onBeforeRender()
    const pixels=ground.material.uniforms.uCover.value.image.data,at=(x,z)=>height(ix*192+x,iz*192+z)
    let water=0
    for(let j=0;j<384;j++)for(let i=0;i<384;i++){
      if(pixels[4*(j*384+i)+3]!==25)continue
      const x=(i+.5)/2,z=(j+.5)/2,rise=4*Math.hypot(at(x+.12,z)-at(x-.12,z),at(x,z+.12)-at(x,z-.12))
      water++
      // The sample can straddle an edge of the 2 m grid.
      assert.ok(rise<.9||[[.12,0],[-.12,0],[0,.12],[0,-.12]].some(([a,b])=>{
        const u=(x+a)%2,v=(z+b)%2
        return u<.3||v<.3||u>1.7||v>1.7||Math.abs(u+v-2)<.3
      }),`Water on a wall at ${ix*192+x},${iz*192+z}`)
    }
    assert.ok(water>2000,`${ix},${iz}`)
  }
})

test('Water crosses the corner of four tiles near Wasen without a gap',t=>{
  t.mock.method(Details.prototype,'finish',()=>{})
  const water=new Map()
  for(const ix of [-1,0])for(const iz of [32,33]){
    const root=buildRoadTile(ix,iz,{main:new ShaderMaterial(),shared:new Set()})
    t.after(()=>root.traverse(o=>o.geometry?.dispose()))
    const ground=root.getObjectByName('OSM Landnutzung')
    ground.onBeforeRender()
    water.set(ix+','+iz,ground.material.uniforms.uCover.value.image.data)
  }
  // The Alb runs at 33 degrees across the corner at 0,6336.
  for(let along=-6;along<=6;along+=.5)for(let across=-3.5;across<=3.5;across+=.5){
    const x=.83*along-.557*across,z=6334.5+.557*along+.83*across,ix=Math.floor(x/192),iz=Math.floor(z/192)
    const pixel=4*(Math.floor((z-iz*192)*2)*384+Math.floor((x-ix*192)*2))+3
    assert.equal(water.get(ix+','+iz)[pixel],25,`No water at ${x.toFixed(1)},${z.toFixed(1)}`)
  }
})
