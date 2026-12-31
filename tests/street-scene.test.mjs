import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial} from 'three'
import {buildStreetScene} from '../src/world/street-scene.js'
import {scenes} from '../src/world/street-scenes-data.js'
import {reliefDrop} from '../src/world/terrain/relief.js'
import {graphicsSettings,presets} from '../src/rendering/graphics.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

const size=192,mat={main:new MeshBasicMaterial()}
const tiles=[...new Set(scenes.map(o=>Math.floor(o.x/size)+','+Math.floor(o.z/size)))].map(k=>k.split(',').map(Number))
const build=([ix,iz],scenery)=>{
  const root=buildStreetScene(ix,iz,mat)
  root.userData.update((ix+.5)*size,(iz+.5)*size,{scenery})
  return root
}
const graph=getRailGraph()
const railDistance=(x,z)=>Math.min(99,...graph.nearby(x,z,6).map(e=>graph.project(e,x,z).distance))

test('Stalls, terraces and people keep clear of the trams',()=>{
  for(const tile of tiles){
    const root=build(tile,1)
    for(const {geometry} of root.children){
      const p=geometry.attributes.position
      for(let i=0;i<p.count;i++){
        if(p.getY(i)+root.position.y>16.5)continue
        const x=p.getX(i)+root.position.x,z=p.getZ(i)+root.position.z
        assert.ok(railDistance(x,z)>1.75,x.toFixed(1)+' '+z.toFixed(1))
      }
    }
  }
})

test('Everything in the street stands on the ground',()=>{
  for(const tile of tiles){
    const p=build(tile,0).children[0].geometry.attributes.position
    for(let i=0;i<p.count;i++)assert.ok(p.getY(i)>-reliefDrop(p.getX(i)+tile[0]*size,p.getZ(i)+tile[1]*size)-.35)
  }
})

test('People and goods are only built for the lively setting and nearby',()=>{
  const [tile]=tiles,plain=build(tile,0),full=build(tile,1)
  assert.equal(plain.children.length,1)
  assert.ok(full.children.length>=3&&full.children.length<12)
  full.userData.update(tile[0]*size+800,tile[1]*size,{scenery:1})
  assert.ok(!full.visible&&!full.children[1].visible)
  full.userData.update((tile[0]+.5)*size,(tile[1]+.5)*size,{scenery:0})
  assert.ok(full.visible&&full.children[0].visible&&!full.children[1].visible)
  for(const t of tiles){
    const [solid,...rest]=build(t,1).children
    assert.ok(solid.geometry.index.count/3<14000)
    const drawn=rest.reduce((n,{geometry:{index,drawRange:r}})=>n+Math.min(r.count,index.count-r.start)/3,0)
    assert.ok(drawn<130000,t+' '+drawn)
  }
})

test('Nobody is out at night',()=>{
  for(const tile of tiles){
    const root=buildStreetScene(...tile,mat),at=night=>{
      root.userData.update((tile[0]+.5)*size,(tile[1]+.5)*size,{scenery:1},1,night)
      return root.children.filter(m=>m.visible).length
    }
    assert.equal(at(true),1)
    assert.ok(at(false)>2)
    assert.equal(at(true),1)
  }
})

test('Passers-by keep walking',()=>{
  const walk=scenes.find(o=>o.kind==='walk'),tile=[walk.x,walk.z].map(v=>Math.floor(v/size))
  const root=build(tile,1),at=time=>{
    root.userData.update((tile[0]+.5)*size,(tile[1]+.5)*size,{scenery:1},time)
    return Array.from(root.children.at(-1).geometry.attributes.position.array.slice(0,300))
  }
  const a=at(1),b=at(2)
  assert.ok(a.every(Number.isFinite))
  assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[2]-b[2])-1.2)<.5)
})

test('Saved graphics settings without the option follow their profile',()=>{
  for(const p of presets){
    const {scenery,name,...old}=p
    assert.equal(graphicsSettings(old).scenery,scenery,name)
  }
})
