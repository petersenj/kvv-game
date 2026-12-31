import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshBasicMaterial,Raycaster,Vector3,DoubleSide } from 'three'
import { lines,route,Track } from '../src/simulation/simulation.js'
import { railSegments } from '../src/network/rail-segments.js'
import { stationProfiles } from '../src/stations/tram/station-profile.js'
import { Details } from '../src/world/scenery-atlas.js'
import { hedges,walls } from '../src/world/track-walls-data.js'
import { friedrichstalWallModel,trackWalls,trackWallModel } from '../src/world/track-walls.js'

const material=new MeshBasicMaterial({side:DoubleSide})
// The foliage counts as a part of the walls, without its texture.
Details.prototype.finish=function(mat,root){this.mesh(mat.main,root)}
const model=trackWallModel({main:material,glazing:material})
model.updateMatrixWorld(true)
const friedrichstal=friedrichstalWallModel({main:material,glazing:material})
friedrichstal.updateMatrixWorld(true)

test('The walls beside the tram leave the loading gauge clear on both railways',()=>{
  const rails=railSegments(),p=new Vector3()
  for(const mesh of [...model.children,...friedrichstal.children]){
    const {position}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
      assert(p.toArray().every(Number.isFinite))
      for(const q of rails.near(p.x,p.z)||[]){
        const u=p.x-q.x,v=p.z-q.z,t=Math.max(0,Math.min(q.len,u*q.dx+v*q.dz))
        const d=Math.hypot(u-t*q.dx,v-t*q.dz)
        assert(d>1.55,`${p.x} ${p.z}: ${d}`)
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

test('The platforms end at the wall behind them',()=>{
  for(const reverse of [false,true]){
    const r=route(lines.findIndex(l=>l.id==='S2'),reverse),track=new Track(r)
    for(const id of ['k3301','k233','k3102']){
      const stop=r.stops[r.ids.indexOf(id)],platforms=stationProfiles(track,stop)
      const p=Object.values(platforms).flat().find(p=>p?.wall)
      assert(p,id)
      const strips=p.wall.strips(p.minZ,p.maxZ)
      assert(strips.length*.25>(p.maxZ-p.minZ)*.8,id)
      // At a corner the wall may step back within one strip.
      let seen=0,corners=0
      for(const [i,{a,first}]of strips.entries()){
        if(i%4)continue
        const f=track.frame(stop.pos-a),gap=p.dir===1||platforms.single?0:2*track.railOffset(stop.pos-a)
        const point=(local,y)=>{
          const lateral=local*p.dir-gap
          return new Vector3(f.x+f.c*lateral,f.y+y,f.z+f.b*lateral)
        }
        const rear=p.at(p.fit(p.at(p.outer),a)),front=point(rear-.4,.6)
        // Nothing of the wall stands on the platform in front of the furniture.
        const way=new Vector3(f.c*p.dir,0,f.b*p.dir)
        const hit=new Raycaster(front,way,0,8).intersectObject(model)[0]
        assert(first>=0,`${id} ${reverse} ${a}`)
        if(hit)seen++
        if(hit&&Math.abs(hit.distance-.4-first)>.2)corners++
        const edge=new Raycaster(point(p.edge+.1,.6),way,0,rear-p.edge-.15)
        assert.equal(edge.intersectObject(model).length,0,`${id} ${reverse} ${a}`)
      }
      assert(seen>40&&corners<5,`${id} ${reverse}: ${seen} ${corners}`)
    }
  }
})

test('The white wall runs along Bruchsaler Straße without a gap and ends where it is mapped',()=>{
  const row=trackWalls.filter(w=>w.row==='railway'&&!w.place)
  assert(row.some(w=>w.kind==='worn')&&row.every(w=>w.kind==='worn'||w.kind==='glass'))
  const ends=row.map(w=>[w.runs[0][0],w.runs.at(-1).at(-1)])
  for(let i=1;i<ends.length;i++){
    const [a,b]=[ends[i-1][1],ends[i][0]]
    assert(Math.hypot(a.x-b.x,a.z-b.z)<.5,row[i].id)
  }
  assert.equal(Math.round(ends[0][0].z),-2376)
  assert.equal(Math.round(ends.at(-1)[1].z),-3373)
})

test('In Friedrichstal walls stand on both sides of the railway and beside the tram',()=>{
  const r=route(lines.findIndex(l=>l.id==='S2'),false),track=new Track(r)
  const total=row=>trackWalls.filter(w=>w.place&&w.row===row).flatMap(w=>w.runs)
    .reduce((n,run)=>n+Math.hypot(run[0].x-run.at(-1).x,run[0].z-run.at(-1).z),0)
  assert(total(undefined)>850&&total('railway')>1150&&total('tram')>250)
  // Look to the west, over the tracks of the railway.
  const {pos}=r.stops[r.ids.indexOf('08215:32743')]
  let seen=0
  for(let d=-60;d<=60;d+=6){
    const f=track.frame(pos+d)
    const ray=new Raycaster(new Vector3(f.x,f.y+1.5,f.z),new Vector3(-Math.abs(f.c),0,-f.b*Math.sign(f.c)),0,30)
    if(ray.intersectObject(friedrichstal).length)seen++
  }
  assert(seen>18,`${seen}`)
})

test('A high hedge continues the white wall up to Beuthener Straße',()=>{
  const [{points}]=hedges
  assert(walls.some(w=>w.points.some(([x,z])=>x===points[0][0]&&z===points[0][1])))
  assert(points.at(-1)[1]<-3460)
  for(const [i,[x,z]]of points.entries()){
    if(!i)continue
    const [a,b]=points[i-1],y=new Raycaster(new Vector3((x+a)/2,30,(z+b)/2),new Vector3(0,-1,0),0,40)
      .intersectObject(model)[0]?.point.y
    assert(y>12.5&&y<17,`${z}: ${y}`)
  }
})
