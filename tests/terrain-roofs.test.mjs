import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,MeshBasicMaterial,Vector3} from 'three'
import {buildForbachChurch} from '../src/world/buildings/forbach-town.js'
import {churchSite,hillsideBuildings,hillsideGeometry} from '../src/world/terrain/terrain-roofs.js'
import {hasReliefTile} from '../src/world/terrain/relief.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

test('Entfernte Gebäude ohne Vermessung bleiben in der Nähe stehen',()=>{
  const stride=32,slots=Array.from({length:49},(_,i)=>48-i)
  const field=hillsideGeometry(new Float32Array(3),new Uint32Array(48),slots,stride)
  // Ettlingen Neuwiesenreben: an 11-storey block and a church 230 m from the track.
  field.update(104,5597)
  const {houseOrigin}=field.geometry.attributes,marks=new Map()
  for(let i=1;i<houseOrigin.count;i+=10){
    const x=houseOrigin.getX(i)
    marks.set(Math.floor(x)+','+houseOrigin.getZ(i),x%1)
  }
  assert.equal(marks.get('410,5594'),.5)
  assert.equal(marks.get('197,6042'),.5)
  field.geometry.dispose()
})

test('Vermessene Hanggebäude erhalten ein Gebäude auf festem Boden neben der Strecke',()=>{
  const graph=getRailGraph()
  let count=0
  for(let ix=-32;ix<-8;ix++)for(let iz=130;iz<230;iz++){
    for(const [height,coords] of hillsideBuildings(ix,iz)){
      count++
      assert.ok(height>=4&&coords.length===8)
      for(let i=0;i<8;i+=2){
        const x=ix*192+coords[i],z=iz*192+coords[i+1]
        assert.ok(hasReliefTile(Math.floor(x/192),Math.floor(z/192)))
        assert.equal(graph.nearby(x,z,20).length,0)
      }
    }
  }
  assert.ok(count>300)
})

test('Die Forbacher Kirche behält aus der Ferne ihre Türme an der Stelle des Modells',()=>{
  const main=new MeshBasicMaterial(),mat={main,uniforms:{},shared:new Set([main])}
  const church=buildForbachChurch(mat)
  church.updateMatrixWorld(true)
  const model=new Box3().setFromObject(church.children[0],true),far=new Box3()
  const slots=Array.from({length:49},(_,i)=>48-i)
  const field=hillsideGeometry(new Float32Array(3),new Uint32Array(48),slots,32)
  field.update(churchSite.x-900,churchSite.z)
  const {position:p,houseOrigin:o}=field.geometry.attributes
  let parts=0
  for(let i=1;i<p.count;i+=10){
    if(Math.hypot(o.getX(i)-churchSite.x,o.getZ(i)-churchSite.z)>churchSite.radius)continue
    assert.equal(o.getZ(i)%1,.5,'No generic house stands in for the church')
    parts++
    for(let j=i;j<i+10;j++)far.expandByPoint(new Vector3(p.getX(j)+churchSite.x,p.getY(j),p.getZ(j)+churchSite.z))
  }
  assert.equal(parts,4)
  for(const axis of ['x','z'])for(const side of ['min','max'])assert.ok(Math.abs(far[side][axis]-model[side][axis])<2)
  assert.ok(far.max.y>46)
  field.geometry.dispose()
  church.traverse(o=>o.geometry?.dispose())
  for(const material of mat.shared)material.dispose()
})
