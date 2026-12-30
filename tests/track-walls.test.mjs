import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshBasicMaterial,Raycaster,Vector3,DoubleSide } from 'three'
import { lines,route,Track } from '../src/simulation/simulation.js'
import { railSegments } from '../src/network/rail-segments.js'
import { stationProfiles } from '../src/stations/tram/station-profile.js'
import { trackWalls,trackWallModel } from '../src/world/track-walls.js'

const material=new MeshBasicMaterial({side:DoubleSide})
const model=trackWallModel({main:material,glazing:material})
model.updateMatrixWorld(true)

test('The walls beside the tram in Hagsfeld leave the loading gauge clear on both railways',()=>{
  const rails=railSegments(),p=new Vector3()
  for(const mesh of model.children){
    const {position}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
      assert(p.toArray().every(Number.isFinite))
      for(const q of rails.near(p.x,p.z)||[]){
        const u=p.x-q.x,v=p.z-q.z,t=Math.max(0,Math.min(q.len,u*q.dx+v*q.dz))
        const d=Math.hypot(u-t*q.dx,v-t*q.dz)
        assert(d>1.6,`${p.x} ${p.z}: ${d}`)
      }
    }
  }
})

test('A wall separates the tram from the railway at the platforms from Jenaer Straße to Hagsfeld Bahnhof',()=>{
  const r=route(lines.findIndex(l=>l.id==='S2'),false),track=new Track(r)
  for(const id of ['k3301','k233','k3102']){
    const {pos}=r.stops[r.ids.indexOf(id)]
    // The mapped wall has short openings, so look along the platform.
    let seen=0
    for(let d=-30;d<=30;d+=3){
      const f=track.frame(pos+d),ray=new Raycaster(new Vector3(f.x,f.y+1.5,f.z),new Vector3(-f.c,0,-f.b),0,16)
      if(ray.intersectObject(model).length)seen++
    }
    assert(seen>15,`${id}: ${seen}`)
  }
})

test('Every imported wall is drawn, with a height even where OSM has none',()=>{
  assert.equal(new Set(trackWalls.map(w=>w.id)).size,trackWalls.length)
  for(const {id,height,runs}of trackWalls){
    assert(height>=1&&height<=3,id)
    assert(runs.length&&runs.every(q=>q.length>1),id)
  }
})

test('Only the platforms in front of the walls do without their fence',()=>{
  for(const reverse of [false,true]){
    const r=route(lines.findIndex(l=>l.id==='S2'),reverse),track=new Track(r)
    for(const id of ['k3301','k233','k3102','k231']){
      const stop=r.stops[r.ids.indexOf(id)]
      for(const profile of Object.values(stationProfiles(track,stop)).flat().filter(p=>p?.fences)){
        // The walls are east of the tram, on the left of a southbound train.
        const walled=id!=='k231'&&profile.dir===(reverse?1:-1)
        for(const [a,c]of profile.fences)for(let z=a+.8;z<c;z+=1.5)
          assert.equal(profile.walled(z),walled,`${id} ${reverse} ${z}`)
      }
    }
  }
})
