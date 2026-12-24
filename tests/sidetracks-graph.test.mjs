// Run with node --test tests/sidetracks-graph.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,MeshBasicMaterial,Raycaster,Vector3 } from 'three'
import { alignment } from '../src/track/alignment.js'
import { getRailGraph,platformPaths } from '../src/network/sidetracks-graph.js'
import { buildRailMask } from '../src/track/infrastructure/sidetracks-mask.js'
import { buildSidetracks } from '../src/track/infrastructure/sidetracks.js'
import { lines,makeService,plannedService,route } from '../src/network/network.js'
import { Track,Simulation } from '../src/simulation/simulation.js'
import { railElevation } from '../src/track/gradients.js'

const bretten='08215:1551',rinklingen='de:08215:1550:1:1',stadtmitte='08215:1553'
const g=getRailGraph()

test('Weinweg to Untermühlstraße remains double-track through the narrow section',()=>{
  const line=lines.find(item=>item.id==='1')
  for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
    const service=makeService(ids,line.id,0,reverse)
    const index=service.ids.indexOf(reverse?'k9':'k10')
    assert.equal(service.ids[index+1],reverse?'k10':'k9')
    const track=new Track(service)
    const weinweg=service.stops[reverse?index:index+1].pos
    for(let d=280;d<=440;d++){
      const s=weinweg+(reverse?d:-d)
      assert.ok(!track.singleAt(s),`single track ${d} m from Weinweg, reverse=${reverse}`)
    }
  }
})

test('Philippstraße to Entenfang remains double-track through the narrow section',()=>{
  for(const id of ['3','S2']){
    const line=lines.find(item=>item.id===id)
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,line.id,0,reverse)
      const index=service.ids.indexOf(reverse?'k51':'k45')
      assert.equal(service.ids[index+1],reverse?'k45':'k51')
      const track=new Track(service)
      const philippstrasse=service.stops[reverse?index+1:index].pos
      for(let d=80;d<=240;d++){
        const s=philippstrasse+(reverse?-d:d)
        assert.ok(!track.singleAt(s),`single track ${d} m from Philippstraße, line=${id}, reverse=${reverse}`)
      }
    }
  }
})

test('Sudetenstraße to Pionierstraße remains double-track in both directions',()=>{
  for(const id of ['2','E Händelstraße']){
    const line=lines.find(item=>item.id===id)
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,line.id,0,reverse)
      const towardPionier=service.ids.indexOf('k237')<service.ids.indexOf('k238')
      const index=service.ids.indexOf(towardPionier?'k237':'k238')
      assert.equal(service.ids[index+1],towardPionier?'k238':'k237')
      const track=new Track(service)
      const pionier=service.stops[towardPionier?index+1:index].pos
      for(let d=65;d<=220;d++){
        const s=pionier+(towardPionier?-d:d),gap=2*track.railOffset(s)
        assert.ok(gap>=2.9&&gap<5.2,`${gap} m gap ${d} m from Pionierstraße, line=${id}, reverse=${reverse}`)
      }
    }
  }
})

test('Haus Bethlehem loop rails remain visible on through services',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide})
  const sides=buildSidetracks({main:mat})
  const a=[-1528.47,-3456.12],b=[-1529.83,-3456.58]
  const length=Math.hypot(b[0]-a[0],b[1]-a[1])
  const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  const incoming=plannedService(['k1105','k1106'])
  const outgoing=plannedService(['k1106','k1105'])
  const returning=new Simulation(outgoing,false,incoming.stops.at(-1).loop)
  let nearest={distance:Infinity}
  for(let s=returning.track.begin;s<outgoing.end;s++){
    const f=returning.track.frame(s),distance=Math.hypot(f.x-x,f.z-z)
    if(distance<nearest.distance)nearest={distance,s,y:f.y}
  }
  assert.ok(nearest.distance<2)
  for(const id of ['S1','S11'])for(const reverse of [false,true]){
    const service=route(lines.findIndex(line=>line.id===id),reverse)
    const sim=new Simulation(service,true)
    sim.s=service.stops.find(stop=>stop.id==='k1106').pos
    for(let i=0;i<32;i++)sides.userData.update(sim)
    sides.updateMatrixWorld()
    for(const dir of [-1,1]){
      ray.ray.origin.set(x-dir*.755*(b[1]-a[1])/length,20,z+dir*.755*(b[0]-a[0])/length)
      assert.ok(ray.intersectObject(sides).some(hit=>Math.abs(hit.point.y-nearest.y)<.5),
        `missing loop rail for ${id}, reverse=${reverse}, side=${dir}`)
    }
    const [u,v]=[[-1560.11,-3362.98],[-1558.01,-3368.72]]
    const dx=v[0]-u[0],dz=v[1]-u[1],span=Math.hypot(dx,dz)
    for(const dir of [-1,1]){
      ray.ray.origin.set((u[0]+v[0])/2-dir*.755*dz/span,20,(u[1]+v[1])/2+dir*.755*dx/span)
      assert.ok(ray.intersectObject(sides).some(hit=>Math.abs(hit.point.y-nearest.y)<.7),
        `missing loop approach for ${id}, reverse=${reverse}, side=${dir}`)
    }
  }
  const arriving=new Simulation(incoming,true)
  arriving.s=incoming.end
  returning.s=nearest.s
  for(const sim of [arriving,returning]){
    for(let i=0;i<32;i++)sides.userData.update(sim)
    sides.updateMatrixWorld()
    for(const dir of [-1,1]){
      ray.ray.origin.set(x-dir*.755*(b[1]-a[1])/length,20,z+dir*.755*(b[0]-a[0])/length)
      assert.ok(!ray.intersectObject(sides).some(hit=>Math.abs(hit.point.y-nearest.y)<.5),
        'the driven loop does not duplicate its background geometry')
    }
  }
  for(const mesh of sides.children)mesh.geometry.dispose()
  mat.dispose()
})

test('the restored Rastatt track connects with continuous elevations',()=>{
  const x=-13716.93,z=20051.46
  const edge=g.nearby(x,z,1).find(e=>g.project(e,x,z).distance<.1)
  assert.ok(edge)
  const start=g.nodes.get(edge.from),end=g.nodes.get(edge.to)
  assert.equal(start.edges.length,2)
  assert.equal(end.edges.length,3)
  for(const node of [start,end]){
    const height=railElevation(edge,node===start?0:edge.length)
    for(const id of node.edges){
      const other=g.edges[id]
      assert.equal(railElevation(other,other.from===node.id?0:other.length),height)
    }
  }
})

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

test('Durlach keeps the unused crossover and both approach curves through the double-track mask',()=>{
  const service=makeService(['k17','k16','k11','k10'],'1')
  const sim=new Simulation(service,true)
  const mat=new MeshBasicMaterial({side:DoubleSide})
  const sides=buildSidetracks({main:mat})
  const ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  sim.current=1
  sim.s=service.stops[1].pos+200
  function check(x,z){
    const edge=g.nearby(x,z,.1)[0]
    const point=g.project(edge,x,z)
    const j=edge.chain.findIndex(s=>s>=point.s-.01)
    const [a,b]=edge.points[j-1],[u,v]=edge.points[j]
    const l=Math.hypot(u-a,v-b),height=11.57+railElevation(edge,point.s)
    for(const dir of [-1,1]){
      let hit=false
      for(let d=.47;d<=1.05;d+=.045){
        ray.ray.origin.set(x-dir*d*(v-b)/l,height+1,z+dir*d*(u-a)/l)
        if(ray.intersectObject(sides).some(p=>Math.abs(p.point.y-height)<.04)){hit=true;break}
      }
      assert.ok(hit,'Missing branch rail at '+[x,z,dir])
    }
  }
  for(const turn of [0,1,-1]){
    if(turn)sim.switch(turn)
    for(let i=0;i<32;i++)sides.userData.update(sim)
    sides.updateMatrixWorld()
    if(turn===1){
      assert.equal(sim.next.id,'k4499')
      check(4861.13,397.82)
      check(4838.07,417.63)
    }else{
      assert.equal(sim.next.id,'k11')
      check(4696.355,336.045)
      check(4883.57,411.87)
      check(4872.26,408.62)
      check(4831.47,382.72)
    }
  }
  for(const m of sides.children)m.geometry.dispose()
  mat.dispose()
})
