import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Raycaster,ShaderMaterial} from 'three'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {reliefDrop,reliefTile} from '../src/world/terrain/relief.js'
import {localHeights} from '../src/world/terrain/terrain-local.js'
import {Details} from '../src/world/scenery-atlas.js'

test('Die inneren Geländeringe behalten die Höhe an einem festen Ort im Murgtal',()=>{
  const field=localHeights(32)
  const {uLocalOrigin,uLocalGround}=field.uniforms
  const x=-3008,z=36064
  for(const dx of [-352,0,320]){
    field.update(x+dx,z)
    const {data,width}=uLocalGround.value.image
    const origin=uLocalOrigin.value
    const i=2*((x-origin.x)/32+width*(z-origin.y)/32)
    assert.equal(data[i+1],1)
    assert.ok(Math.abs(data[i]-(11.3-reliefDrop(x,z)))<.13)
  }
  field.dispose()
})

test('Die ferne Landschaft nutzt überall die aktuelle Vermessung und läuft daneben weich aus',()=>{
  const field=localHeights(32)
  const {uLocalOrigin,uLocalGround}=field.uniforms
  for(const [x,z] of [[-3008,36064],[10869,28260],[21343,-3673],[7000,15000]]){
    field.update(x,z)
    const {data,width}=uLocalGround.value.image,origin=uLocalOrigin.value
    let surveyed=0,fading=0
    for(let j=4;j<width-4;j+=3)for(let i=4;i<width-4;i+=3){
      const k=2*(j*width+i),u=origin.x+32*i,v=origin.y+32*j
      if(data[k+1]===1){
        surveyed++
        assert.ok(Math.abs(data[k]-(11.3-reliefDrop(u,v)))<.13,
          'Run node scripts/build-far-ground.mjs, survey changed at '+u+','+v)
      }else{
        if(data[k+1])fading++
        for(const d of [2,2*width])assert.ok(Math.abs(data[k+1]-data[k+1+d])<.25)
      }
    }
    assert.ok(surveyed>100&&fading>100)
  }
  field.dispose()
})

test('Gerenderte Straßen liegen in drei Regionen über dem Boden, ohne die Vermessung zu ändern',t=>{
  t.mock.method(Details.prototype,'finish',()=>{})
  const mat={main:new ShaderMaterial({side:DoubleSide}),shared:new Set()}
  const roots=[]
  t.after(()=>{
    for(const root of roots)root.traverse(o=>o.geometry?.dispose())
    for(const m of mat.shared)m.dispose()
    mat.main.dispose()
  })
  const ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  for(const [x,z] of [[-2976.58,36095.54],[10869.31,28260.38],[21342.90,-3672.69]]){
    const ix=Math.floor(x/192),iz=Math.floor(z/192)
    const survey=reliefTile(ix,iz),copy=survey.slice()
    const root=buildRoadTile(ix,iz,mat)
    roots.push(root)
    root.updateMatrixWorld()
    const ground=root.getObjectByName('OSM Landnutzung')
    // Without depth the far side of a hill is drawn over the near one.
    assert.equal(ground.material.depthWrite,true)
    const street=root.children.find(c=>c.material===mat.main)
    ray.ray.origin.set(x,1000,z)
    const bank=ray.intersectObject(ground)[0].point.y-.012
    const road=ray.intersectObject(street).find(h=>street.geometry.attributes.tone.getW(h.face.a)===13)
    assert.ok(road)
    assert.ok(11.288-reliefDrop(x,z)>road.point.y,'The uncorrected survey covers the street')
    assert.ok(road.point.y>bank,`Pavement at ${x},${z} covered by ${bank-road.point.y} m`)
    assert.deepEqual(survey,copy)
  }
  const adjacent=buildRoadTile(56,146,mat)
  roots.push(adjacent)
  const south=roots[1].getObjectByName('OSM Landnutzung').geometry.attributes.position
  const north=adjacent.getObjectByName('OSM Landnutzung').geometry.attributes.position
  for(let i=0;i<97;i++)assert.equal(north.getY(96*97+i),south.getY(i))
})
