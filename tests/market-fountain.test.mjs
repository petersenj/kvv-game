import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial} from 'three'
import {buildMarketFountain,fountainTile} from '../src/world/market-fountain.js'
import {reliefDrop} from '../src/world/terrain/relief.js'

test('The fountain is one small mesh standing on the market square',()=>{
  const root=buildMarketFountain({main:new MeshBasicMaterial()}),{x,y,z}=root.position
  assert.equal(root.children.length,1)
  const {geometry}=root.children[0]
  assert.ok(geometry.index.count/3<6000)
  geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox
  // The plinth reaches a little into the ground, the spire is 6.6 m high.
  assert.ok(min.y>-.3&&min.y<0&&max.y>6&&max.y<7&&max.x<3.2&&max.z<3.2)
  assert.ok(Math.abs(y+reliefDrop(x,z)-11.3)<1e-9)
  assert.ok(fountainTile(27,2)&&!fountainTile(27,3)&&!fountainTile(26,2))
})
