import test from 'node:test'
import assert from 'node:assert/strict'
import { ShaderMaterial } from 'three'
import { Track,lines,route } from '../src/simulation/simulation.js'
import { reliefDrop,reliefTile,roadDrop } from '../src/world/terrain/relief.js'
import { tunnels } from '../src/world/tunnels/line-tunnels-path.js'
import { tunnelGrade } from '../src/world/tunnels/line-tunnels-grade.js'
import { carveCutting,hasCutting,levelCrossing,sharedDeck } from '../src/world/tunnels/walled-cuttings.js'
import { shapeRoadBed } from '../src/world/roads/road-bed.js'
import { BufferAttribute,BufferGeometry } from 'three'

const s1=route(lines.findIndex(l=>l.id==='S1'),false),track=new Track(s1)
const stop=name=>s1.stops.find(q=>q.name===name).pos
const tube=tunnels.find(t=>t.underpass==='Linkenheimer Landstraße')
const rows=[]
for(let s=stop('Eggenstein Süd');s<stop('Neureut Kirchfeld');s+=4){
  const f=track.frame(s)
  if(f.z>-6350&&f.z< -5850)rows.push({...f,s,h:f.y-11.5})
}
assert(rows.length>100)

test('The trough reaches its surveyed depth with even ramps',()=>{
  const low=Math.min(...rows.map(r=>r.h))
  assert(low<-8.8&&low>-9.2,`${low}`)
  for(let i=1;i<rows.length;i++)
    assert(Math.abs(rows[i].h-rows[i-1].h)<.036*(rows[i].s-rows[i-1].s)+.01)
})

test('The land and the roads cross the trough at street level',()=>{
  for(const r of rows){
    const land=-reliefDrop(r.x,r.z)
    if(r.z>-6310&&r.z< -5900)assert(land>-3.6&&land<-1.8,`${r.z}: ${land}`)
  }
  for(let s=1;s<tube.length;s+=2){
    const f=tube.frame(s),road=11.3-roadDrop(f.x,f.z)
    const gap=road-11.5-tunnelGrade(tube)(s)-tube.height
    assert(gap>.3&&gap<1.4,`${s}: ${gap}`)
  }
})

// Draw the ground of every tile and compare it with both running rails.
test('The drawn ground is cut open along the bend, below both tracks',()=>{
  let count=0
  for(const r of rows){
    const portal=(r.x-tube.frames[0].x)*tube.frames[0].b-(r.z-tube.frames[0].z)*tube.frames[0].c
    if(portal>-3&&portal<tube.length+3)continue
    for(const d of [-1.4,0,1.4]){
      const x=r.x+d*r.c,z=r.z+d*r.b,ix=Math.floor(x/192),iz=Math.floor(z/192)
      assert(hasCutting(ix,iz))
      const grid=carveCutting(reliefTile(ix,iz),ix,iz)
      const i=Math.floor((x-ix*192)/2),j=Math.floor((z-iz*192)/2)
      for(const k of [j*97+i,j*97+i+1,(j+1)*97+i,(j+1)*97+i+1])
        assert(-grid[k]*.05<r.h+.15,`${x},${z}: ${-grid[k]*.05} over ${r.h}`)
      count++
    }
  }
  assert(count>200)
})

test('A road beside the walls never fills the drawn cutting again',()=>{
  const pos=new Float32Array(97*97*3)
  for(let i=0;i<97*97;i++)pos.set([2*(i%97),-8,2*Math.floor(i/97)],3*i)
  const geometry=new BufferGeometry().setAttribute('position',new BufferAttribute(pos,3))
  shapeRoadBed(geometry,new ShaderMaterial(),{x:0,z:0},new Map([[500,-3],[600,-9]]))
  assert.equal(geometry.attributes.position.getY(500),-8)
  assert.equal(geometry.attributes.position.getY(600),-9)
  geometry.dispose()
})

test('The bridges of the junction share one deck without railings between them',()=>{
  const ctx={ix:-3,iz:-32},local=(x,z)=>({x:x+576,y:z+6144})
  assert(sharedDeck(ctx,[local(-434.8,-6096),local(-423.7,-6089.7)]))
  assert(!sharedDeck(ctx,[local(-277,-6742),local(-280,-6711)]))
})

test('The footpath behind the northern walls crosses level with the rails',()=>{
  const near=rows.reduce((a,b)=>Math.abs(b.z+6339)<Math.abs(a.z+6339)?b:a)
  const ix=-2,iz=-34,path=[{x:near.x+384,y:near.z+6528,drop:-near.h-1.2}]
  levelCrossing(ix,iz,path)
  assert(path[0].fixedDrop)
  assert(Math.abs(-path[0].drop-near.h-.15)<.05)
  const away=[{x:near.x+384+40,y:near.z+6528,drop:-near.h-1.2}]
  levelCrossing(ix,iz,away)
  assert(!away[0].fixedDrop)
})
