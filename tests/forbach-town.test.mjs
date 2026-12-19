import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial,Vector3} from 'three'
import {buildFootprints} from '../src/world/buildings/city.js'
import {forbachTownBuildings} from '../src/world/buildings/region.js'
import {buildForbachChurch} from '../src/world/buildings/forbach-town.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {dispose} from '../src/rendering/geometry.js'
import {reliefDrop,reliefTile} from '../src/world/terrain/relief.js'

test('Forbach housing is batched per tile and stays outside the rail corridor',()=>{
  const tiles=[[-19,186],[-19,187],[-18,185],[-18,186],[-18,187],[-17,185],[-17,186],[-17,187]]
  const main=new MeshBasicMaterial()
  const mat={main,uniforms:{},shared:new Set([main])}
  const graph=getRailGraph()
  let count=0
  for(const [ix,iz] of tiles){
    const buildings=forbachTownBuildings(ix,iz)
    if(!buildings.length)continue
    const group=buildFootprints(ix,iz,mat,buildings)
    assert.equal(group.children.length,1,`${ix},${iz} should use one merged mesh`)
    assert.equal(group.userData.buildings,buildings.length)
    for(const [,coords] of buildings){
      let x=0,z=0
      for(let i=0;i<coords.length;i+=2){x+=coords[i];z+=coords[i+1]}
      x=ix*192+x/(coords.length/2)
      z=iz*192+z/(coords.length/2)
      assert.equal(graph.nearby(x,z,175).length,0,`Building in ${ix},${iz} entered the rail corridor`)
    }
    count+=buildings.length
    dispose(group,mat.shared)
  }
  assert.ok(count>=200&&count<300)
  for(const material of mat.shared)material.dispose()
  main.dispose()
})

test('St. Johannes der Täufer is a compact, two-mesh landmark at the mapped location',()=>{
  const main=new MeshBasicMaterial()
  const mat={main,uniforms:{},shared:new Set([main])}
  const church=buildForbachChurch(mat)
  assert.equal(church.children.length,2)
  assert.ok(Math.abs(church.position.x+3338.37)<.1)
  assert.ok(Math.abs(church.position.z-35847.01)<.1)
  assert.ok(new Vector3(0,0,1).applyEuler(church.rotation).x>.99)
  const body=church.children[0]
  body.geometry.computeBoundingBox()
  const bounds=body.geometry.boundingBox
  assert.ok(bounds.max.z-bounds.min.z>60)
  assert.ok(bounds.max.y>48)
  assert.ok(bounds.max.x-bounds.min.x<25)
  church.traverse(object=>{
    if(object.isMesh)object.geometry.dispose()
  })
  for(const material of mat.shared)material.dispose()
  main.dispose()
})

test('Forbach terrain extension meets the railway survey and grounds every house',()=>{
  const tiles=[[-19,186],[-19,187],[-18,185],[-18,186],[-18,187],[-17,185],[-17,186],[-17,187]]
  for(const [ix,iz] of tiles){
    const grid=reliefTile(ix,iz)
    assert.ok(grid,`Missing terrain at ${ix},${iz}`)
    for(const [dx,dz] of [[1,0],[0,1]]){
      const neighbor=reliefTile(ix+dx,iz+dz)
      if(!neighbor)continue
      for(let i=0;i<97;i++){
        const a=dx?i*97+96:96*97+i
        const b=dx?i*97:i
        assert.equal(grid[a],neighbor[b],`Terrain seam at ${ix},${iz}`)
      }
    }
    for(const [,coords] of forbachTownBuildings(ix,iz)){
      const drops=[]
      for(let i=0;i<coords.length;i+=2){
        const x=ix*192+coords[i],z=iz*192+coords[i+1]
        assert.ok(reliefTile(Math.floor(x/192),Math.floor(z/192)),`Missing terrain under ${x},${z}`)
        drops.push(reliefDrop(x,z))
      }
      assert.ok(Math.max(...drops)-Math.min(...drops)<8,'Unexpectedly tall foundation')
      assert.ok(drops.every(drop=>drop< -150),'Building uses the flat Karlsruhe datum')
    }
  }
  const main=new MeshBasicMaterial()
  const mat={main,uniforms:{},shared:new Set([main])}
  for(const [ix,iz] of tiles){
    const group=buildFootprints(ix,iz,mat,forbachTownBuildings(ix,iz))
    const position=group.children[0].geometry.attributes.position
    for(let i=0;i<position.count;i++){
      assert.ok(position.getY(i)>150&&position.getY(i)<240,'Building mesh is outside the town elevation')
    }
    dispose(group,mat.shared)
  }
  main.dispose()
})
