import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,BufferGeometry,MeshBasicMaterial,ShaderMaterial} from 'three'
import {clippable,renderClipped} from '../src/rendering/clipping.js'

const shader='#ifndef UNCLIPPED\nif(x)discard;\n#endif'
function scene(){
  const uniforms={uMirror:{value:0}}
  const shared=clippable(new ShaderMaterial({fragmentShader:shader,uniforms,defines:{GLAZING:1},transparent:true,depthWrite:false}))
  const root=new Group(),plain=new MeshBasicMaterial(),geometry=new BufferGeometry()
  root.add(new Mesh(geometry,shared),new Mesh(geometry,plain),new Mesh(geometry,shared))
  root.children[2].visible=false
  return {root,shared,plain,uniforms}
}

test('The visible picture leaves out the clipping that defeats the early depth test',()=>{
  const {shared,uniforms}=scene(),{clipped}=shared.userData
  assert.deepEqual(shared.defines,{GLAZING:1,UNCLIPPED:1})
  assert.deepEqual(clipped.defines,{GLAZING:1})
  assert.equal(clipped.fragmentShader,shared.fragmentShader)
  assert.equal(clipped.uniforms,uniforms)
  for(const key of ['side','transparent','depthWrite','forceSinglePass'])assert.equal(clipped[key],shared[key],key)
})

test('Reflections are drawn with clipping and put the materials back, even after an error',()=>{
  const {root,shared,plain}=scene()
  let seen
  const render=()=>{seen=root.children.map(o=>o.material)}
  renderClipped({render},root)
  assert.deepEqual(seen,[shared.userData.clipped,plain,shared])
  assert.ok(root.children.every((o,i)=>o.material===(i===1?plain:shared)))
  assert.throws(()=>renderClipped({render(){throw Error('lost')}},root),/lost/)
  assert.equal(root.children[0].material,shared)
})
