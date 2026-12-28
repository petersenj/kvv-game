import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,ShaderMaterial} from 'three'
import {Details} from '../src/world/scenery-atlas.js'

test('Leaf shadows use the outline and wind of the visible leaves without their lighting',()=>{
  const mat={shared:new Set(),main:new ShaderMaterial({
    vertexShader:'void main(){\n gl_Position=vec4(position,1.);\n}',
    fragmentShader:'void main(){\n gl_FragColor=vec4(1.);\n}'
  })}
  const root=new Group(),leaves=new Details()
  leaves.stamp('oak',[0,0,0],[1,0,0],[1,1,0],[0,1,0],0xffffff,22)
  leaves.finish(mat,root)
  const {material}=root.children[0],{shadow}=material.userData
  assert.equal(shadow.vertexShader,material.vertexShader)
  assert.equal(shadow.uniforms,material.uniforms)
  assert.deepEqual(shadow.defines,material.defines)
  const discards=s=>s.match(/if\([^\n]*\)discard;/g)
  assert.ok(discards(shadow.fragmentShader).length>=3)
  assert.deepEqual(discards(shadow.fragmentShader),discards(material.fragmentShader))
  assert.ok(!shadow.fragmentShader.includes('leafLight'))
  // The depth pass would otherwise replace it by a solid card.
  assert.equal(shadow.allowOverride,false)
  assert.ok(mat.shared.has(shadow))
})
