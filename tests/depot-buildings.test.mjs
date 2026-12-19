import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial} from 'three'
import {buildCityTile} from '../src/world/buildings/city.js'
import {regionalBuildings} from '../src/world/buildings/region.js'
import {buildStationBuildings,hasStationBuildings,suppressStationBuilding,
  suppressCityStationBuilding} from '../src/stations/regional/depot-buildings.js'
import data from '../src/data/depot-buildings-data.json' with {type:'json'}
import durlach from '../src/data/depot-buildings-durlach.json' with {type:'json'}
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {dispose} from '../src/rendering/geometry.js'
import {reliefDrop} from '../src/world/terrain/relief.js'

const tiles={...data.tiles,'24,1':[...(data.tiles['24,1']||[]),durlach]}
const models=Object.values(tiles).flat()

test('Station replacements suppress only their original city and regional footprints',()=>{
  const found=[]
  buildCityTile(24,1,{},o=>{
    if(suppressCityStationBuilding(o))found.push(o)
    return true
  })
  assert.equal(found.length,1)
  assert.equal(suppressCityStationBuilding({...found[0],x:found[0].x+1}),false)
  assert.equal(suppressCityStationBuilding({...found[0],style:0}),false)
  for(const [key,hidden] of Object.entries(data.suppress)){
    const [ix,iz]=key.split(',').map(Number)
    const matches=regionalBuildings(ix,iz).filter(([h,ring])=>suppressStationBuilding(ix,iz,h,ring))
    assert.equal(matches.length,hidden.length,key)
    for(const [h,ring] of matches){
      assert(!suppressStationBuilding(ix,iz,h+.01,ring))
      const shifted=ring.slice()
      shifted[0]+=.05
      assert(!suppressStationBuilding(ix,iz,h,shifted))
    }
  }
})

test('The surveyed facades still face the right way after importing new building data',()=>{
  // OSM key, facade index, width and height in metres, outward compass
  // bearing and number of mapped doors. A reordered survey needs review
  // before reusing a hand-positioned tower, portico or entrance grille.
  const anchors=[
    ['w33354672',12,15.65,6.31,149,1], // Karlsruhe-Durlach
    ['w63209118',44,5.51,8.42,126,1], // Baden-Baden
    ['w233827347',11,11.33,12.14,-57,1], // Rastatt
    ['w641540751',10,40.35,8.23,154,3], // Heilbronn Hbf
    ['w318089987',0,13.59,8.1,-178,3], // Pforzheim Hbf, hall
    ['w852156821',6,27.92,7.01,2,2], // Pforzheim Hbf, offices
    ['w101930414',59,50.79,8.11,-67,1], // Bruchsal
    ['w32887874',6,33.19,8.68,94,0], // Bad Wildbad
    ['w88956305',16,34.69,5.48,-28,3], // Eppingen
    ['w45355781',2,16.05,10.8,112,2], // Neckarsulm
    ['w191000550',3,35.06,11.21,-164,1], // Öhringen
    ['w1110681813',2,20.46,8.27,23,2], // Sinsheim
    ['w142429379',5,13.37,12.58,81,1], // Bad Rappenau
    ['w87421730',7,45.16,4.81,-180,1], // Freudenstadt Stadt
    ['w208757644',31,11.89,5.34,158,1], // Freudenstadt Hbf
    ['w48442435',10,12.89,10.16,130,0], // Bad Friedrichshall
    ['w104128315',16,2.4,12.72,142,0], // Lauffen
    ['w52033217',19,11.2,10.98,34,1], // Wörth
    ['w180708768',16,13.96,8.54,-130,0], // Germersheim, old station
    ['w37516141',2,39.96,10.43,168,0], // Eutingen im Gäu
    ['w37132490',1,6.87,9.67,-118,0], // Kochendorf
    ['w92430796',16,12.02,11.07,173,0], // Schwaigern
    ['w88280572',17,4.3,11.18,115,0], // Weinsberg
    ['w39166641',4,16.42,8.46,123,1], // Bühl
    ['w172283024',4,15.34,9.42,122,0] // Weingarten
  ]
  for(const [id,index,width,height,angle,doorCount] of anchors){
    const model=models.find(m=>m.osm[0]===id)
    assert(model?.facades[index],id)
    const {name,vertices:v}=model,[a,b,h,doors]=model.facades[index]
    const dx=v[3*b]-v[3*a],dz=v[3*b+2]-v[3*a+2]
    assert(Math.abs(Math.hypot(dx,dz)/100-width)<.1,name)
    assert(Math.abs(h/100-height)<.1,name)
    assert(Math.cos(Math.atan2(-dz,-dx)-angle*Math.PI/180)>.9997,name)
    assert.equal(doors.length,doorCount,name)
  }
})

// Limit the clearance check to rail segments within two metres of the
// tile's actual geometry. A large station often spans several map tiles.
function nearbySegments(geometry,position){
  geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox
  const x=position.x+(min.x+max.x)/2,z=position.z+(min.z+max.z)/2
  const range=Math.hypot(max.x-min.x,max.z-min.z)/2+2
  const tests=[]
  for(const edge of getRailGraph().nearby(x,z,range)){
    if(edge.flags&1)continue
    for(let i=1;i<edge.points.length;i++){
      const [x0,z0]=edge.points[i-1],[x1,z1]=edge.points[i]
      const a=x0-position.x,b=z0-position.z,dx=x1-x0,dz=z1-z0
      const l=Math.min(a,a+dx)-2,r=Math.max(a,a+dx)+2
      const t=Math.min(b,b+dz)-2,u=Math.max(b,b+dz)+2
      if(r<min.x||l>max.x||u<min.z||t>max.z)continue
      const length=Math.hypot(dx,dz)
      if(length>0)tests.push({a,b,dx:dx/length,dz:dz/length,length,l,r,t,u})
    }
  }
  return tests
}

function assertClear(geometry,segments,key){
  if(!segments.length)return
  const points=geometry.attributes.position,indices=geometry.index.array
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if(Math.min(points.getY(a),points.getY(b),points.getY(c))>5.2)continue
    const x=points.getX(a),z=points.getZ(a),u=points.getX(b),v=points.getZ(b)
    const r=points.getX(c),s=points.getZ(c)
    const left=Math.min(x,u,r),right=Math.max(x,u,r),top=Math.min(z,v,s),bottom=Math.max(z,v,s)
    for(const q of segments){
      if(right<q.l||left>q.r||bottom<q.t||top>q.u)continue
      // Check the whole projected triangle. A canopy with vertices on
      // opposite sides of the track can still obstruct a passing train.
      const along=(x,z)=>(x-q.a)*q.dx+(z-q.b)*q.dz
      const lateral=(x,z)=>(x-q.a)*q.dz-(z-q.b)*q.dx
      const A=along(x,z),B=along(u,v),C=along(r,s)
      if(Math.min(A,B,C)>q.length||Math.max(A,B,C)<0)continue
      const D=lateral(x,z),E=lateral(u,v),F=lateral(r,s)
      if(Math.min(D,E,F)>=2||Math.max(D,E,F)<=-2)continue
      // Check separation on the remaining three axes at a segment end.
      const separates=(x,z,u,v,r,s)=>{
        const nx=v-z,nz=x-u
        if(nx===0&&nz===0)return false
        const line=nx*x+nz*z,point=nx*r+nz*s
        const cap=q.length*nx,k=2*Math.abs(nz)
        return Math.max(line,point)<=Math.min(0,cap)-k||
          Math.min(line,point)>=Math.max(0,cap)+k
      }
      assert(separates(A,D,B,E,C,F)||separates(B,E,C,F,A,D)||separates(C,F,A,D,B,E),
        key+' structure enters the 2 m rail clearance')
    }
  }
}

test('Station meshes retain all measured walls and roofs and stay clear of surveyed rail axes',t=>{
  const main=new MeshBasicMaterial()
  const mat={main,uniforms:{},shared:new Set([main])}
  const finishes=new Map()
  let triangles=0,largest=0
  for(const [key,buildings] of Object.entries(tiles)){
    const [ix,iz]=key.split(',').map(Number)
    assert(hasStationBuildings(ix,iz))
    const root=buildStationBuildings(ix,iz,mat)
    assert.deepEqual(root.position.toArray(),[ix*192,11.3,iz*192])
    assert.equal(root.userData.stationBuildings,buildings.length)
    const points=new Set(),kinds=new Set()
    // Each surveyed building now has a distinct foundation elevation.
    // It still has just the original two surface batches in Node.
    assert.equal(root.children.length,buildings.length,key)
    for(const [index,b] of root.children.entries()){
      assert.equal(b.children.length,2,key)
      const {vertices}=buildings[index]
      const levels=[]
      for(let i=0;i<vertices.length;i+=3){
        if(vertices[i+1]<30)levels.push(-reliefDrop(ix*192+vertices[i]/100,iz*192+vertices[i+2]/100))
      }
      if(levels.length)assert.ok(b.position.y>=Math.min(...levels)&&b.position.y<=Math.max(...levels),key)
    }
    let count=0
    for(const mesh of root.children.flatMap(b=>b.children)){
      const g=mesh.geometry,attr=g.attributes
      for(const a of Object.values(attr)){
        assert.equal(a.count,attr.position.count,key)
        assert(a.array.every(Number.isFinite),key)
      }
      assert(g.index.array.every(i=>i<attr.position.count),key)
      const n=attr.normal.array
      for(let i=0;i<n.length;i+=3)assert(Math.hypot(n[i],n[i+1],n[i+2])>.99,key)
      count+=g.index.count/3
      assertClear(g,nearbySegments(g,root.position),key)
      if(!attr.panel)continue
      for(let i=0;i<attr.position.count;i++){
        const k=attr.tone.getW(i)
        kinds.add(k)
        if(k>4)continue
        const p=attr.position
        points.add([p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*100)).join(','))
      }
    }
    for(const m of buildings){
      if(m.osm[0])finishes.set(m.osm[0],kinds)
      for(const i of new Set([...m.walls,...m.roofs])){
        assert(points.has(m.vertices.slice(3*i,3*i+3).join(',')),m.name+' vertex '+i)
      }
    }
    assert(count>0&&count<20000,key)
    largest=Math.max(largest,count)
    triangles+=count
    dispose(root,mat.shared)
  }
  for(const material of mat.shared)material.dispose()
  for(const id of ['w33354672','w63209118','w233827347','w641540751','w318089987','w32887874']){
    assert(finishes.get(id).has(8),id+' missing its clock')
  }
  for(const id of ['w641540751','w318089987','w101930414','w48442435']){
    assert(finishes.get(id).has(9),id+' missing its glass front')
  }
  assert(finishes.get('w318089987').has(10),'Pforzheim mosaic')
  t.diagnostic([Object.keys(tiles).length,'model tiles,',triangles,'triangles,',largest,'in the largest tile'].join(' '))
})
