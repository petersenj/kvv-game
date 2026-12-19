import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,MeshBasicMaterial,Raycaster,Vector2} from 'three'
import {Batch,S} from '../src/rendering/geometry.js'
import {addRoadDeck} from '../src/world/roads/road-decks.js'
import {deckSite,deckStreets} from '../src/world/roads/road-decks-layout.js'
import {applyStreetGrade} from '../src/track/street-grades.js'
import {reliefDrop} from '../src/world/terrain/relief.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {railElevation} from '../src/track/gradients.js'

const at=(p,w,h)=>[p.x+p.nx*w,h-p.drop+p.cross*w,p.y+p.nz*w]
const vertices=b=>Array.from({length:b.p.length/3},(_,i)=>
  ({x:b.p[i*3],y:b.p[i*3+1],z:b.p[i*3+2],material:b.attr[4*i+3]}))

function built(street){
  const {ix,iz,kind,flags,width,path}=street
  const b=new Batch()
  const ctx={b,ix,iz,drop:(x,z,road)=>reliefDrop(x+192*ix,z+192*iz,road)}
  const points=[path[0].clone()]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],c=path[i],n=Math.ceil(a.distanceTo(c)/2.15)
    for(let j=1;j<=n;j++)points.push(a.clone().lerp(c,j/n))
  }
  applyStreetGrade(ctx,points,kind-16,true)
  for(let i=0;i<points.length;i++){
    const a=points[i-1]||points[i],c=points[i+1]||points[i]
    const d=c.clone().sub(a).normalize()
    Object.assign(points[i],{nx:-d.y,nz:d.x,cross:0})
  }
  addRoadDeck(ctx,kind-16,width,flags,points,at)
  assert(b.p.every(Number.isFinite)&&b.attr.every(Number.isFinite))
  assert(b.idx.every(i=>i>=0&&i<b.p.length/3))
  return {ctx,b,points}
}

test('B35 at Bretten has two grounded returns and clears both Westbahn tracks through the full skew',()=>{
  const ix=106,iz=-20
  const road=deckStreets(ix,iz).find(r=>r.raised&&r.street.kind===48&&Math.hypot(r.x-20374,r.z+3665)<1)
  const {b,ctx,points}=built(road.street)
  const graph=getRailGraph()
  const edges=graph.nearby(20380,-3668,3.8)
  assert.equal(edges.length,2)
  const material=new MeshBasicMaterial({side:DoubleSide})
  const mesh=b.mesh(material,new Group())
  mesh.position.set(192*ix,11.3,192*iz)
  mesh.updateMatrixWorld()
  const ray=new Raycaster()
  ray.ray.direction.set(0,1,0)
  for(const edge of edges){
    const {x,z,s}=graph.project(edge,20380,-3668)
    const j=edge.chain.findIndex(v=>v>s)
    const [a,c]=edge.points[j-1],[u,v]=edge.points[j]
    const dx=(u-a)/(edge.chain[j]-edge.chain[j-1]),dz=(v-c)/(edge.chain[j]-edge.chain[j-1])
    for(const offset of [-1.6,0,1.6]){
      let covered=0
      for(let d=-10;d<=10;d+=.25){
        const height=11.5+railElevation(edge,s+d)
        ray.ray.origin.set(x+dx*d-dz*offset,height,z+dz*d+dx*offset)
        const hit=ray.intersectObject(mesh)[0]
        if(!hit)continue
        assert(hit.distance>=6.1,'road structure at '+hit.distance+' m over '+edge.id)
        if(hit.distance<7.2)covered++
      }
      assert(covered>15,'missing underside on '+edge.id)
    }
  }
  const site=deckSite(ctx,points,-3.25,3.25)
  const p=points[0],length=points.at(-1).start
  const local=(x,z)=>[x-ix*192,z-iz*192]
  assert(!site.open(...local(20380,-3668),.6),'railway')
  assert(!site.open(...local(20360,-3660),.6),'continuing road')
  assert(site.open(...local(20360,-3675),.6),'open land')
  const verts=vertices(b),ends=new Set()
  for(const {x,y,z,material} of verts){
    if(y> -p.drop-2||material!==S.concrete)continue
    assert(site.railGap(x,z)>3.4,'skewed seat too close to track')
    if(y> -ctx.drop(x,z))continue
    const s=(x-p.x)*p.nz-(z-p.y)*p.nx
    if(s< -4)ends.add('west')
    if(s>length+4)ends.add('east')
  }
  assert.equal(ends.size,2)
  assert(verts.some(q=>q.material===S.steel&&q.y> -p.drop+1.17))
  material.dispose()
  mesh.geometry.dispose()
})

test('A tramway sharing the bridge leaves its adjacent road parapet open',()=>{
  const ix=-18,iz=-14
  // The cycle track and pavement have their own OSM lines here.
  const rows=deckStreets(ix,iz).filter(r=>r.raised&&Math.abs(r.x+3264)<.1)
  const parts=rows.map(r=>built(r.street))
  assert(parts.length>=2)
  const v=parts.flatMap(({b})=>vertices(b))
  const g=getRailGraph(),rails=g.nearby(-3280,-2527,4)
  assert(rails.length>0)
  const guards=v.filter(q=>q.material===S.steel&&q.y> -parts[0].points[0].drop+.7)
  assert(guards.length>10,'outer parapet is missing')
  for(const q of guards)for(const edge of rails)
    assert(g.project(edge,q.x+ix*192,q.z+iz*192).distance>1.85)
})

test('A curved viaduct carries a raised footway and bearings, with no free-standing piers at tile seams',()=>{
  const ctx={ix:-200,iz:-200,drop:()=>0,b:new Batch()}
  const points=[]
  for(let i=0;i<=96;i++){
    const p=new Vector2(2*i,92+8*Math.sin(i/24))
    const d=new Vector2(2,Math.cos(i/24)/3).normalize()
    const start=i?points.at(-1).start+p.distanceTo(points.at(-1)):0
    points.push(Object.assign(p,{start,drop:-8-i*.01,cross:.025,nx:-d.y,nz:d.x}))
  }
  addRoadDeck(ctx,32,6,8,points,at)
  const v=vertices(ctx.b)
  assert(ctx.b.p.every(Number.isFinite))
  const feet=v.filter(q=>q.y<0)
  assert(feet.length>50)
  assert(feet.every(q=>q.x>8&&q.x<184))
  assert(v.some(q=>q.material===S.rubber))
  for(const p of [points[0],points[44],points.at(-1)]){
    const [x,y,z]=at(p,-5.077,1.363)
    assert(v.some(q=>q.material===S.steel&&Math.hypot(q.x-x,q.y-y,q.z-z)<.1))
  }
})

test('The custom Maxau, Neckar, Maihälden and Stegwiesen decks have no duplicate bridge kit',()=>{
  const spans=[
    [[-6932,-3799.3],[-6916,-3796.2]],
    [[59709,-15313.85],[59724,-15310.8]],
    [[20447.73,12317.07],[20452.36,12330.69]],
    [[14656.88,-14727.48],[14676.63,-14705.23]]
  ]
  for(const pair of spans){
    const ix=Math.floor(pair[0][0]/192),iz=Math.floor(pair[0][1]/192)
    const path=pair.map(([x,z])=>new Vector2(x-ix*192,z-iz*192))
    const {b}=built({ix,iz,path,width:7,flags:2,kind:48})
    assert.equal(b.idx.length,0,String(pair))
  }
})
