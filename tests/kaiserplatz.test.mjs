import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial} from 'three'
import {buildKaiserplatz,kaiserplatzHeight,kaiserplatzTile} from '../src/world/kaiserplatz.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

const mesh=buildKaiserplatz({main:new MeshBasicMaterial()})
const [{geometry}]=mesh.children
const {position:p,normal,tone}=geometry.attributes

test('The lawn at Kaiserplatz rises gently and stays clear of the tram ring',()=>{
  const graph=getRailGraph()
  for(let i=0;i<p.count;i++){
    if(tone.getW(i)!==18)continue
    const x=p.getX(i)+mesh.position.x,z=p.getZ(i)+mesh.position.z
    assert.ok(normal.getY(i)>.97)
    for(const e of graph.nearby(x,z,3))assert.ok(graph.project(e,x,z).distance>1.9,x+' '+z)
  }
  assert.ok(kaiserplatzHeight(-685.4,-779.4)<=1.2&&kaiserplatzHeight(-685.4,-779.4)>1)
  assert.equal(kaiserplatzHeight(-760,-779),0)
})

test('Lawn and statue are a single small mesh in one landscape tile',()=>{
  assert.equal(mesh.children.length,1)
  assert.ok(geometry.index.count/3<2000)
  assert.ok(kaiserplatzTile(Math.floor(mesh.position.x/192),Math.floor(mesh.position.z/192)))
})
