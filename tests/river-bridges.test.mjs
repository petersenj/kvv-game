import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,Raycaster,ShaderMaterial } from 'three'
import { Track,lines,route } from '../src/simulation/simulation.js'
import { bridgePath } from '../src/world/bridges/river-bridges-data.js'
import { bridgeGrade } from '../src/world/bridges/river-bridges-grade.js'
import { elevationNear } from '../src/track/gradients.js'
import { catenaryRoute } from '../src/track/infrastructure/catenary-route.js'
import { reliefDrop } from '../src/world/terrain/relief.js'
import { regionalBuildings } from '../src/world/buildings/region.js'
import { suppressRiverFootprint } from '../src/world/bridges/river-bridges-heilbronn.js'
import { profile } from '../src/world/bridges/river-bridges-supports.js'
import { bridgeModel,buildRiverBridges,riverBridges,riverBridgeAt,riverBridgeDepth } from '../src/world/bridges/river-bridges.js'

const name=b=>b.name||b.river||String(b.ways[0])
const material=()=>{
  const main=new ShaderMaterial({side:DoubleSide})
  return {main,shared:new Set([main])}
}

function landingHeight(root,point,expected){
  const ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  ray.ray.origin.set(point[0],expected+.21,point[1])
  ray.far=.53
  root.updateMatrixWorld()
  const hits=ray.intersectObject(root)
  assert(hits.some(h=>Math.abs(h.point.y-expected)<.09),root.name+' landing '+point)
}

test('Railway decks preserve both Maxau alignments and each mapped crossing',()=>{
  const seen=new Set()
  assert(riverBridges.length>=106)
  for(const span of riverBridges){
    for(const id of span.ways){
      assert(!seen.has(id),String(id))
      seen.add(id)
    }
    const p=span.frame(span.length/2)
    assert(riverBridgeAt(p.x,p.z),name(span))
    assert(Math.abs(riverBridgeDepth(p.x,p.z)-span.length/2)<.1,name(span))
    assert(span.outline.length>2)
    const [a,c]=[span.axis[0],span.axis.at(-1)]
    assert(Math.hypot(a[0]-c[0],a[1]-c[1])>span.length*.87,name(span))
  }
  const maxau=riverBridges.find(q=>q.name==='Rheinbrücke Maxau')
  assert.deepEqual(maxau.ways,[5043743,88060787])
  assert.deepEqual(maxau.road.ways,[5043513,153678336])
  const [a,b]=maxau.axes.map(bridgePath)
  for(let i=1;i<20;i++){
    const [x,z]=a.sample(a.length*i/20)
    const [u,v]=b.sample(b.length*i/20)
    const gap=Math.hypot(u-x,v-z)
    assert(gap>7.44&&gap<8.5)
    assert(riverBridgeAt(x,z,-2.61)&&riverBridgeAt(u,v,-2.61))
  }
  const road=bridgePath(maxau.road.axis)
  assert(!riverBridgeAt(...road.sample(174),4))
  assert(riverBridgeDepth(...maxau.sample(-14))<0)
  assert(!riverBridgeAt(...maxau.sample(-14),5))
})

test('The B10 approach and the two Maxau staircases meet the surveyed paths',()=>{
  const span=riverBridges.find(q=>q.name==='Rheinbrücke Maxau')
  const {road}=span,grade=bridgeGrade(span),model=bridgeModel(span,material())
  const [west,east]=road.steps
  assert.equal(road.approach.deck,520965941)
  assert.deepEqual(road.paths.find(p=>p.way===991536468).points.at(-1),west.points[0])
  assert.equal(east.count,67)
  assert.equal(east.points.length,7)
  for(const point of [west.points.at(-1),east.points[0]])
    landingHeight(model,point,11.3-reliefDrop(...point,true))
  for(const point of [west.points[0],east.points.at(-1)])
    landingHeight(model,point,11.334+grade.height(...point))
  const axis=bridgePath(road.axis)
  for(let i=8;i<294;i+=5){
    const p=axis.sample(i)
    assert(Math.abs(grade.height(...p)+reliefDrop(...p,2))<.09,'B10 carriageway at '+i)
  }
  model.children[0].geometry.dispose()
})

test('Only the matching theatre ship and sculpture are removed from the Heilbronn building layer',()=>{
  const {quay}=riverBridges.find(q=>q.quay)
  assert.deepEqual([quay.ship.way,quay.house.way],[34306031,686159723])
  assert.deepEqual(quay.stairs.map(s=>s.count),[14,13])
  const replaced=regionalBuildings(311,-80).filter(([h,o])=>suppressRiverFootprint(311,-80,h,o))
  assert.equal(replaced.length,2)
  for(const [h,o]of replaced){
    assert(!suppressRiverFootprint(310,-80,h,o))
    assert(!suppressRiverFootprint(311,-80,h+.1,o))
    assert(!suppressRiverFootprint(311,-80,h,[o[0]+.1,...o.slice(1)]))
  }
})

test('The Bannwaldallee paths meet on a common landing before the 32 shared steps',()=>{
  const span=riverBridges.find(b=>b.name==='Bannwaldbrücke')
  const [left,right]=span.stairs
  assert.deepEqual([left.count,right.count],[30,62])
  assert.deepEqual(left.points[2],right.points[2])
  assert.equal(right.count-left.count,32)
  assert(span.project(...left.start).cross<0)
  assert(span.project(...right.start).cross>0)
  assert.equal(left.points.length,3)
  assert.equal(right.points.length,4)
  const [x,z]=right.points.at(-1),landing=11.3-reliefDrop(x,z)
  const model=bridgeModel(span,material())
  landingHeight(model,[x,z],landing)
  for(const point of [left.points[0],right.points[0]])
    landingHeight(model,point,11.72+bridgeGrade(span).height(...point))
  model.children[0].geometry.dispose()
})

test('Deck surfaces follow the measured grades of all the rails within the surveyed outline',()=>{
  const mat=material(),ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  ray.far=.5
  let samples=0
  for(const span of riverBridges){
    const root=bridgeModel(span,mat)
    root.updateMatrixWorld()
    let count=0
    for(const path of span.axes.map(bridgePath))for(let s=1;s<path.length-.55;s+=3){
      const {x,z,b,c}=path.frame(s)
      // Some OSM ways continue past a skew abutment onto the approach.
      if(!riverBridgeAt(x,z,-.08))continue
      const level=11.5+elevationNear(x,z,b,-c,9,NaN)
      ray.ray.origin.set(x,level,z)
      assert(ray.intersectObject(root).some(h=>Math.abs(h.distance-.167)<.045),
        name(span)+' at '+x+' '+z)
      count++
    }
    assert(count>0,name(span))
    samples+=count
    root.children[0].geometry.dispose()
  }
  assert(samples>3200)
})

test('Seven surveyed abutments and piers use their mapped outlines and seat the Holdereck trusses',()=>{
  const surveyed=[]
  const mat=material()
  for(const span of riverBridges.filter(s=>s.supports)){
    const root=bridgeModel(span,mat),g=root.children[0].geometry
    const vertices=g.attributes.position
    const points=Array.from({length:vertices.count},(_,i)=>
      [vertices.getX(i)+root.position.x,vertices.getZ(i)+root.position.z,vertices.getY(i)+root.position.y])
    for(const deck of [span,span.road].filter(Boolean)){
      const path=bridgePath(deck.axis)
      for(const foot of deck.supports){
        surveyed.push(foot.way)
        const [u,v]=path.sample(foot.at)
        const floor=11.3-reliefDrop(u,v)
        if(foot.material==='steel'){
          const section=points.filter(([x,z])=>Math.abs(path.project(x,z).s-foot.at)<1.9)
          assert(section.some(([, ,y])=>y<floor-.5))
          for(const d of [-1,1]){
            assert(section.some(([x,z,y])=>y>15.2+bridgeGrade(span).height(x,z)&&d*path.project(x,z).cross>2.42))
          }
          continue
        }
        for(const [x,z]of foot.outline){
          assert(points.some(([a,b,y])=>Math.abs(a-x)<.002&&Math.abs(z-b)<.002&&y<floor-.41),String(foot.way))
        }
      }
    }
    g.dispose()
  }
  assert.deepEqual(surveyed.sort((a,b)=>a-b),[520965942,520965943,520993704,520993705,568740913,1530674706,1530674707])
})

test('Intermediate foundations extend into the sampled terrain on the downstream side too',()=>{
  const mat=material()
  let count=0
  for(const span of riverBridges){
    if(span.road||span.ways[0]===4283121)continue
    const {spans}=profile(span)
    if(spans.length<2)continue
    const f=span.length/spans.reduce((a,t)=>a+t,0)
    const root=bridgeModel(span,mat),g=root.children[0].geometry
    const vertices=g.attributes.position
    let s=0
    for(const interval of spans.slice(0,-1)){
      s+=interval*f
      const p=span.frame(s)
      let bottom=Infinity
      for(let i=0;i<vertices.count;i++){
        const y=vertices.getY(i)+root.position.y
        if(y>=bottom)continue
        const x=vertices.getX(i)+root.position.x,z=vertices.getZ(i)+root.position.z
        if(Math.abs((x-p.x)*p.b-(z-p.z)*p.c)<3.54)bottom=y
      }
      const w=span.half*.841
      for(let j=-w;j<=w;j+=.55)for(const k of [-1,0,1]){
        const floor=11.3-reliefDrop(p.x+j*p.c+k*p.b,p.z+j*p.b-k*p.c)
        assert(bottom<floor-.25,name(span)+' at '+s)
      }
      count++
    }
    g.dispose()
  }
  assert(count>=79)
})

test('The bridge renderer streams only local indexed geometry and releases it after driving away',()=>{
  const mat=material(),bridges=buildRiverBridges(mat)
  for(const span of riverBridges){
    const sim={track:span,s:span.length/2}
    let disposed=0
    bridges.userData.update(sim)
    const q=bridges.children.find(parent=>parent.position.x===span.axis[0][0]&&parent.position.z===span.axis[0][1])
    assert(q,name(span))
    assert.equal(q.position.y,11.5+bridgeGrade(span).at(0))
    assert.equal(q.children.length,1)
    const g=q.children[0].geometry
    assert(g.attributes.position.array.every(Number.isFinite),name(span))
    assert(g.index.array.every(v=>v<g.attributes.position.count),name(span))
    assert(g.index.count<165000,name(span))
    g.addEventListener('dispose',()=>disposed++)
    bridges.userData.update(sim)
    assert.equal(disposed,0)
    bridges.userData.update({track:{frame:()=>({x:-1e4,z:1e5})},s:0})
    assert.equal(disposed,1)
    assert.equal(bridges.children.length,0)
  }
})

test('Sidewalks, fences and structural members clear the scheduled train and its return track',()=>{
  const mat=material(),used=new Set()
  let passes=0
  for(let n=0;n<lines.length;n++)for(const back of [false,true]){
    const service=route(n,back)
    for(const first of new Set([0,...service.stops.filter(s=>s.turnback).map(s=>s.index)])){
      const track=new Track(service,undefined,undefined,first)
      const align=catenaryRoute(track)
      for(const span of riverBridges){
        const f=span.frame(span.length/2)
        const {dist,part,at}=align.nearest(f.x,f.z)
        if(dist>span.width+.5||at<service.stops[track.low].pos||at>service.stops[track.high].pos)continue
        if(Math.abs(part.dx*f.b-part.dz*f.c)<.75*part.length)continue
        const mesh=bridgeModel(span,mat,align)
        const g=mesh.children[0].geometry
        const vertices=g.attributes.position
        const unique=new Set()
        const grade=bridgeGrade(span)
        const level=Float64Array.from({length:vertices.count},(_,i)=>
          vertices.getY(i)+mesh.position.y-11.5-grade.height(
            vertices.getX(i)+mesh.position.x,vertices.getZ(i)+mesh.position.z))
        let min=Infinity
        function probe(x,z){
          const key=Math.round(x*50)*1e7+Math.round(z*50)
          if(unique.has(key))return
          unique.add(key)
          min=Math.min(min,align.nearest(x,z).dist)
        }
        // The ends of diagonal truss members are below the deck or above
        // the wires. Sample their triangle edges at cab and roof height.
        for(let j=0;j<g.index.count;j++){
          const k=g.index.array[j],l=g.index.array[j%3===2?j-2:j+1]
          const a=level[k],b=level[l]
          if((a<.109&&b<.109)||(a>4.42&&b>4.42))continue
          const x=vertices.getX(k)+mesh.position.x,z=vertices.getZ(k)+mesh.position.z
          if(a>=.109&&a<=4.42)probe(x,z)
          if(Math.abs(b-a)<.4)continue
          for(const y of [.31,1.53,3.985])if((a-y)*(b-y)<=0){
            const t=(y-a)/(b-a)
            probe(x+t*(vertices.getX(l)-vertices.getX(k)),z+t*(vertices.getZ(l)-vertices.getZ(k)))
          }
        }
        assert(min>1.8,[service.id,name(span),min].join(' '))
        g.dispose()
        passes++
        used.add(span)
      }
    }
  }
  assert(used.size>=99&&passes>=520,used.size+' crossings '+passes+' traversals')
})
