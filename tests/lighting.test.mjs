import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch, S} from '../src/rendering/geometry.js'
import {createLamps} from '../src/rendering/lens-lamps.js'
import {reliefTile} from '../src/world/terrain/relief.js'
import {drape} from '../src/world/terrain/relief-mesh.js'

// Keep the lamp at the same height above each platform. Recentring the
// scene must preserve the light's brightness and radius, even in a valley.
function platformLight(height,underground=false){
  const scene=new T.Scene(),root=new T.Group()
  root.userData={marker:true,underground}
  root.position.set(21592,height,-3615)
  scene.position.set(-21592,0,3615)
  scene.add(root)
  const uniforms={uLampGrid:{value:new T.Vector2()},uLamps:{},uLampFloor:{}}
  const main=new T.MeshBasicMaterial()
  const batch=new Batch()
  batch.box(0,4.629,0,.51,.049,.259,0xfffaeb,S.light)
  const fixture=batch.mesh(main,root)
  createLamps()(scene,{main,uniforms})
  const {width,data}=uniforms.uLamps.value.image
  const levels=uniforms.uLampFloor.value.image.data
  const origin=uniforms.uLampGrid.value
  const i=(root.position.z-origin.y)*width+root.position.x-origin.x
  const floor=(levels[i*2]*256+levels[i*2+1])/64-64
  const intensity=distance=>data[(i+distance)*4+1]
  const result={floor,near:intensity(0),around:intensity(6),far:intensity(25)}
  uniforms.uLamps.value.dispose()
  uniforms.uLampFloor.value.dispose()
  fixture.geometry.dispose()
  main.dispose()
  return result
}

test('Platform lighting stays local at low, urban and Black Forest elevations',()=>{
  const reference=platformLight(11.5)
  assert.ok(reference.near>20)
  assert.ok(reference.around>0&&reference.around<reference.near)
  for(const height of [-2.5,11.5,66.07,627]){
    const sample=platformLight(height)
    assert.ok(Math.abs(sample.floor-(height-.2))<.01)
    assert.equal(sample.near,reference.near)
    assert.equal(sample.around,reference.around)
    assert.equal(sample.far,0)
  }
  assert.equal(platformLight(0,true).near,0)
})

test('Bretten embankment heights and shading match across both tile borders',()=>{
  const mat=new T.MeshBasicMaterial()
  mat.uniforms={uCover:{value:null}}
  function tile(x,z){
    const root=new T.Group()
    root.position.set(x*192,11.3,z*192)
    const {mesh}=drape(new Batch(),reliefTile(x,z),mat,root)
    const {position,normal}=mesh.geometry.attributes
    mesh.geometry.dispose()
    return i=>[position.getY(i),normal.getX(i),normal.getY(i),normal.getZ(i)]
  }
  const west=tile(106,-19),east=tile(107,-19),south=tile(106,-18)
  let slopes=0
  for(let i=0;i<97;i++){
    assert.deepEqual(west(i*97+96),east(i*97))
    assert.deepEqual(west(96*97+i),south(i))
    if(west(i*97+96)[2]<.99)slopes++
  }
  assert.ok(slopes>0)
  mat.dispose()
})
