import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,MeshBasicMaterial,Vector3} from 'three'
import {buildForbachChurch} from '../src/world/buildings/forbach-town.js'
import {churchSite,deepest,highest,hillsideBuildings,hillsideGeometry,turmberg} from '../src/world/terrain/terrain-roofs.js'
import {hasReliefTile} from '../src/world/terrain/relief.js'
import {groundElevation} from '../src/world/terrain/terrain-dem.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {Track,lines,route} from '../src/simulation/simulation.js'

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

test('Sechs Häuser an der S11 bleiben auch beim Vorbeifahren stehen',()=>{
  const slots=Array.from({length:49},(_,i)=>48-i),track=new Track(route(lines.findIndex(l=>l.id==='S11')))
  const field=hillsideGeometry(new Float32Array(3),new Uint32Array(48),slots,32)
  const houses=[[7860,15289],[7869,15252],[7874,15281],[7856,15308],[7873,15231],[7877,15211]]
  let closest=Infinity
  for(let s=track.begin;s<=track.finish;s+=16){
    const {x,z}=track.frame(s),distance=Math.min(...houses.map(([u,v])=>Math.hypot(u-x,v-z)))
    if(distance>400)continue
    closest=Math.min(closest,distance)
    field.update(x,z)
    const {array}=field.geometry.attributes.houseOrigin,end=field.geometry.drawRange.count,drawn=new Set()
    for(let k=0;k<end;k++){
      const i=3*field.geometry.index.array[k]
      drawn.add(Math.floor(array[i])+','+array[i+2])
    }
    for(const house of houses)assert.ok(drawn.has(house.join()),house+' at '+s)
  }
  assert.ok(closest<190)
  field.geometry.dispose()
})

test('Die Wände entfernter Gebäude enden am Boden unter jeder Ecke',()=>{
  const slots=Array.from({length:49},(_,i)=>48-i)
  const field=hillsideGeometry(new Float32Array(3),new Uint32Array(48),slots,32)
  // The flat village of Ittersbach and the steep valley at Forbach.
  for(const [x,z] of [[7730,15180],[-3300,35500]]){
    field.update(x,z)
    const {position:p,houseOrigin:o}=field.geometry.attributes
    const used=new Set(field.geometry.index.array.subarray(0,field.geometry.drawRange.count))
    let feet=0
    for(let i=1;i<p.count;i+=10)if(used.has(i))for(let j=i;j<i+4;j++){
      const u=Math.floor(o.getX(j)),v=Math.floor(o.getZ(j)),y=p.getY(j)
      const land=groundElevation(u+p.getX(j),v+p.getZ(j))-o.getY(j)
      assert.ok(Math.abs(y-Math.max(-deepest,Math.min(highest,land)))<.01)
      // The shader tells the feet from the eaves by their height.
      assert.ok(y<=highest&&p.getY(j+4)>highest)
      feet++
    }
    assert.ok(feet>400)
  }
  field.geometry.dispose()
})

test('Der Turm auf dem Turmberg steht schon ab der Untermühlstraße zwischen den Geländezeilen',()=>{
  const slots=Array.from({length:49},(_,i)=>48*(50+48-i))
  slots.far=Array.from({length:50},(_,i)=>({radius:1536+64*(49-i),slot:48*(i+1)}))
  const base=Uint32Array.from({length:48*100},(_,i)=>i%3)
  const field=hillsideGeometry(new Float32Array(9),base,slots,32)
  const {position:p,houseOrigin:o}=field.geometry.attributes
  const at=(line,id)=>{
    const track=new Track(route(lines.findIndex(l=>l.id===line)))
    return track.frame(track.route.stops.find(s=>s.id===id).pos)
  }
  // First index of the tower, or -1. It is the only part marked by .75.
  const tower=()=>field.geometry.index.array.subarray(0,field.geometry.drawRange.count).findIndex(i=>i>2&&o.getZ(i)%1===.75)
  for(const [line,id] of [['1','k10'],['S5','k1510'],['1','k18']]){
    const {x,z}=at(line,id)
    field.update(x,z)
    const first=tower()
    assert.ok(first>=0,id)
    const reach=Math.max(Math.abs(turmberg.x-Math.round(x/32)*32),Math.abs(turmberg.z-Math.round(z/32)*32))
    if(reach>1536)assert.equal(first,slots.far.find(r=>r.radius<=reach).slot,'Drawn right after the land it stands on')
    const i=field.geometry.index.array[first]
    assert.ok(Math.abs(p.getX(i)+Math.floor(o.getX(i))-turmberg.x)<8)
    assert.ok(Math.abs(p.getZ(i)+Math.floor(o.getZ(i))-turmberg.z)<8)
  }
  // Out of sight, the rows that made room for it are complete again.
  field.update(-3000,-3000)
  assert.equal(tower(),-1)
  assert.deepEqual(field.geometry.index.array.slice(0,slots[48]),base.slice(0,slots[48]))
  field.geometry.dispose()
})
