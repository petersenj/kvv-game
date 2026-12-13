// Run with node --test tests/sidetracks-graph.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,MeshBasicMaterial,Raycaster,Vector3 } from 'three'
import { alignment } from '../src/alignment.js'
import { getRailGraph,platformPaths } from '../src/sidetracks-graph.js'
import { buildRailMask } from '../src/sidetracks-mask.js'
import { buildSidetracks } from '../src/sidetracks.js'
import { makeService } from '../src/network.js'
import { Track } from '../src/simulation.js'
import { railElevation } from '../src/gradients.js'

const bretten='08215:1551',rinklingen='de:08215:1550:1:1',stadtmitte='08215:1553'
const g=getRailGraph()

test('Bretten yard includes through tracks, sidings, switches and real ends',()=>{
  const x=21582.08,z=-3634.01
  const nodes=[...g.nodes.values()].filter(n=>Math.hypot(n.x-x,n.z-z)<=1000)
  const buffers=nodes.filter(n=>n.edges.some(id=>g.edges[id].flags&(g.edges[id].from===n.id?64:128)))
  assert.equal(nodes.filter(n=>n.edges.length>2).length,30)
  assert.equal(buffers.length,5)
  assert.ok(buffers.every(n=>n.edges.length===1))
  const refs=new Set(g.nearby(x,z,1000).map(e=>e.ref).filter(Boolean))
  assert.deepEqual([...refs].map(Number).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,21,33,36,37])
  assert.deepEqual(g.stops[bretten].map(([,ref])=>ref).sort(),['1','2','3','5','6'])
})

test('the S4 can use Bretten 1, 2 and 3 in both directions without reversing',()=>{
  for(const [a,b] of [[rinklingen,stadtmitte],[stadtmitte,rinklingen]]){
    const before=alignment(a,bretten).points,after=alignment(bretten,b).points
    const paths=platformPaths(before,bretten,after)
    assert.equal(paths[0].ref,'2')
    assert.deepEqual(paths.map(p=>p.ref).sort(),['1','2','3'])
    for(const {ref,points,stopIndex,entry,exit} of paths){
      assert.equal(entry,paths[0].entry)
      assert.equal(exit,paths[0].exit)
      assert.deepEqual(points[0],before[entry])
      assert.deepEqual(points.at(-1),after[exit])
      const [id]=g.stops[bretten].find(([,label])=>label===ref)
      const {x,z}=g.nodes.get(id)
      assert.deepEqual(points[stopIndex],[x,z])
      for(let j=1;j<points.length-1;j++){
        const [u,v]=points[j-1],[a,b]=points[j],[c,d]=points[j+1]
        const dot=(a-u)*(c-a)+(b-v)*(d-b)
        assert.ok(dot>.98*Math.hypot(a-u,b-v)*Math.hypot(c-a,d-b))
      }
    }
  }
})

test('a span crossing the active corridor or Hbf is clipped even with both ends outside',()=>{
  const track={route:{end:100},at:(s,off)=>[4000+s,11.5,4000+off+1.875]}
  const cut=(a,b)=>{
    const m=buildRailMask(track)(Math.floor(a.x/128),Math.floor((a.z+b.z)/256))
    const result=[]
    m.visible(a,b,false,(u,v)=>result.push([a.z+(b.z-a.z)*u,a.z+(b.z-a.z)*v]))
    return result
  }
  const pieces=cut({x:4050,z:3985},{x:4050,z:4015})
  assert.equal(pieces.length,2)
  assert.ok(pieces[0][1]+.8<=4000-3.8&&pieces[1][0]-.8>=4000+3.8)
  const hbf=cut({x:85,z:800},{x:85,z:1200})
  assert.equal(hbf.length,2)
  assert.ok(hbf[0][1]<986&&hbf[1][0]>1004)
  // The mainline approach at the west end of platforms 4 and 5 must stay visible.
  assert.deepEqual(cut({x:106,z:1085},{x:106,z:1160}),[[1085,1160]])
  track.singleRail=true
  assert.ok(cut({x:4050,z:3985},{x:4050,z:4015})[0][1]>3998)
  track.singleAt=()=>false
  assert.deepEqual(cut({x:4050,z:3985},{x:4050,z:4015}),pieces)
})

test('changing the driven track removes its OSM duplicate but keeps both rails of every neighbour',()=>{
  const main=new MeshBasicMaterial({side:DoubleSide})
  const group=buildSidetracks({main}),down=new Vector3(0,-1,0)
  let released=0,loaded=0
  for(const selected of ['1','2','3']){
    const service=makeService([rinklingen,bretten,stadtmitte],'S4',0,false,{1:selected})
    const sim={track:new Track(service),s:service.stops[1].pos}
    assert.equal(service.stops[1].railRef,selected)
    for(let i=0;i<48;i++)group.userData.update(sim)
    assert.equal(released,loaded)
    assert.ok(group.children.length>0&&group.children.length<40)
    for(const m of group.children){
      assert.equal(m.material,main)
      m.geometry.addEventListener('dispose',()=>released++)
      loaded++
    }
    group.updateMatrixWorld()
    for(const [id,ref] of g.stops[bretten]){
      const {x,z,edges}=g.nodes.get(id),e=g.edges[edges[0]]
      const [u,v]=e.from===id?e.points[1]:e.points.at(-2)
      const k=.755/Math.hypot(u-x,v-z)
      for(const d of [-1,1]){
        const top=11.57+railElevation(e,e.from===id?0:e.length)
        const ray=new Raycaster(new Vector3(x+d*(z-v)*k,top+9,z+d*(u-x)*k),down)
        const rail=ray.intersectObject(group).some(h=>Math.abs(h.point.y-top)<.002)
        assert.equal(rail,ref!==selected,'driving '+selected+', ray on '+ref)
      }
    }
  }
  group.userData.update({s:0,track:{route:{ramps:[]},frame:()=>({x:0,y:0,z:0})}})
  assert.equal(released,loaded)
  assert.equal(group.children.length,0)
  main.dispose()
})
