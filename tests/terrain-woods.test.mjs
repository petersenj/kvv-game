import test from 'node:test'
import assert from 'node:assert/strict'
import { woodlandMask } from '../src/terrain-woods.js'
import { Track,route } from '../src/simulation.js'
import { lines } from '../src/network.js'
import {durlachStachusTrees,durlachPestalozzischuleTrees} from '../src/roads-objects.js'
import {deckStreets} from '../src/road-decks-layout.js'
import {getRailGraph} from '../src/sidetracks-graph.js'
import {buildCityTile} from '../src/city.js'
import {Raycaster} from 'three'
import {reader} from '../src/roads-reader.js'
import roads from '../src/roads-data.json' with {type:'json'}
import {kuehlerKrugWoods} from '../src/kuehler-krug-woods.js'
import {kuehlerKrugTrees} from '../src/roads-objects.js'
import {Details} from '../src/scenery-atlas.js'

// Sample the same texel centres and linear interpolation as the shader.
function sample(field,x,z){
  const {uWoodsMask,uWoodsOrigin,uWoodsSize}=field.uniforms
  const {data,width}=uWoodsMask.value.image
  const scale=width/uWoodsSize.value
  const u=(x-uWoodsOrigin.value.x)*scale-.5,v=(z-uWoodsOrigin.value.y)*scale-.5
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
  function channel(c){
    const p=(j*width+i)*2+c,q=p+2*width
    return ((1-b)*((1-a)*data[p]+a*data[p+2])+b*((1-a)*data[q]+a*data[q+2]))/255
  }
  return [channel(0),channel(1)]
}

function inside(x,z,path){
  let result=false
  for(let i=0,j=path.length-1;i<path.length;j=i++){
    const a=path[i],b=path[j]
    if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)result=!result
  }
  return result
}

test('Durlach Stachus trees stay inside the mapped park and clear of roads, rails and buildings',()=>{
  const read=reader(roads['24,1']),parks=[]
  read.byte()
  while(read.more()){
    const kind=read.byte()
    if(kind<32){
      const n=read.count(),outline=read.path()
      const holes=Array.from({length:n},()=>read.path())
      if(kind===6)parks.push({outline,holes})
    }else if(kind<64){read.skip(2);read.path()}
    else if(kind===80)read.skip(144)
    else read.skip(kind===71||kind===72||kind===75?4:5)
  }
  const streets=[]
  for(let ix=23;ix<=25;ix++)for(let iz=0;iz<=2;iz++)streets.push(...deckStreets(ix,iz))
  const graph=getRailGraph(),mat={uniforms:{},shared:new Set()},city=buildCityTile(24,1,mat)
  city.updateMatrixWorld()
  const ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  for(const [x,z,,width] of durlachStachusTrees){
    assert.ok(parks.some(p=>inside(x-24*192,z-192,p.outline)&&
      !p.holes.some(h=>inside(x-24*192,z-192,h))),`Tree outside park at ${x},${z}`)
    for(const s of streets){
      const along=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      const dist=Math.hypot(x-s.x-along*s.dx,z-s.z-along*s.dz)
      assert.ok(dist>s.street.width/2+width/2,`Tree over road at ${x},${z}`)
    }
    for(const edge of graph.nearby(x,z,24))
      assert.ok(graph.project(edge,x,z).distance>6.3+width/2,`Tree over rail at ${x},${z}`)
    for(const [u,v] of [[0,0],[width/2,0],[-width/2,0],[0,width/2],[0,-width/2]]){
      ray.ray.origin.set(x+u,200,z+v)
      assert.equal(ray.intersectObject(city,true).length,0,`Tree over building at ${x},${z}`)
    }
  }
  city.traverse(o=>o.geometry?.dispose())
  for(const material of mat.shared)material.dispose()
})

test('Durlach Pestalozzischule trees stay on the green and clear of paths and buildings',()=>{
  const fields=[],mappedTrees=[],streets=[],cities=[],mat={uniforms:{},shared:new Set()}
  for(let ix=22;ix<=24;ix++)for(let iz=1;iz<=2;iz++){
    streets.push(...deckStreets(ix,iz))
    const raw=roads[ix+','+iz]
    if(raw){
      const read=reader(raw)
      read.byte()
      while(read.more()){
        const kind=read.byte()
        if(kind<32){
          const n=read.count(),outline=read.path().map(p=>({x:p.x+ix*192,y:p.y+iz*192}))
          const holes=Array.from({length:n},()=>read.path().map(p=>({x:p.x+ix*192,y:p.y+iz*192})))
          if(kind===11)fields.push({outline,holes})
        }else if(kind<64){read.skip(2);read.path()}
        else if(kind===80)read.skip(144)
        else{
          const p=read.point()
          if(kind===64||kind===65)mappedTrees.push([p.x+ix*192,p.y+iz*192])
          read.skip(kind===71||kind===72||kind===75?1:2)
        }
      }
    }
    const city=buildCityTile(ix,iz,mat)
    city.updateMatrixWorld()
    cities.push(city)
  }
  const graph=getRailGraph(),ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  for(const [x,z,,width] of durlachPestalozzischuleTrees){
    assert.ok(fields.some(p=>inside(x,z,p.outline)&&!p.holes.some(h=>inside(x,z,h))),`Tree outside green at ${x},${z}`)
    for(const s of streets){
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>s.reach+width/2,`Tree over path at ${x},${z}`)
    }
    for(const edge of graph.nearby(x,z,24))
      assert.ok(graph.project(edge,x,z).distance>6.3+width/2,`Tree over rail at ${x},${z}`)
    for(const [a,b] of mappedTrees)assert.ok(Math.hypot(x-a,z-b)>width/2+3,`Tree overlaps a mapped tree at ${x},${z}`)
    for(const [u,v] of [[0,0],[width/2,0],[-width/2,0],[0,width/2],[0,-width/2]]){
      ray.ray.origin.set(x+u,200,z+v)
      assert.equal(ray.intersectObjects(cities,true).length,0,`Tree over building at ${x},${z}`)
    }
  }
  for(const city of cities)city.traverse(o=>o.geometry?.dispose())
  for(const material of mat.shared)material.dispose()
})

test('The Rappenwört woodland leaves the approaching track and road open and retains both forest edges',()=>{
  const field=woodlandMask()
  field.update(-6600,347)
  let left=0,right=0
  for(let s=0;s<610;s+=2){
    const x=-6599.92-.95446*s,z=346.79+.29833*s
    const at=v=>sample(field,x-.29833*v,z-.95446*v)
    const [range,cover]=at(0)
    assert(range<.07&&cover<.24,'rail at '+s)
    assert(at(5.5)[0]<.09,'adjacent street at '+s)
    if(at(-30)[1]>.6)left++
    if(at(30)[1]>.6)right++
  }
  assert(left>245&&right>245,[left,right].join(' / '))
  field.dispose()
})

test('Coverage is stable across a window shift, a journey elsewhere and a reversal',()=>{
  const field=woodlandMask(),texture=field.uniforms.uWoodsMask.value
  const values=()=>{
    const result=[]
    for(let i=0;i<420;i++)result.push(...sample(field,-6260-i*1.98,299+i*.39))
    return result
  }
  field.update(-6623,350)
  const before=values(),version=texture.version
  field.update(-6622,344)
  assert.equal(texture.version,version)
  field.update(-6800,450)
  assert.equal(texture.version,version+1)
  assert(values().every((n,i)=>Math.abs(n-before[i])<1e-10))
  for(const [x,z] of [[85,1120],[-3400,38500],[35000,-27000],[13450,-19520],[60700,-15230]])field.update(x,z)
  field.update(-6623,350)
  assert.deepEqual(values(),before)
  let disposals=0
  texture.addEventListener('dispose',()=>disposals++)
  field.dispose()
  assert.equal(disposals,1)
})

test('Tramway gaps in the secondary rail graph and high forest curves both follow the service axis',()=>{
  const field=woodlandMask()
  for(const [n,a,b] of [['1',11720,12150],['4',6310,6600],['S8',54100,57300]]){
    const track=new Track(route(lines.findIndex(l=>l.id===n),false))
    for(let s=a;s<=b;s+=5){
      const {x,z}=track.frame(s)
      field.update(x,z)
      const [range,cover]=sample(field,x,z)
      assert(range<.075&&cover<.24,'route '+n+' at '+s+' m')
    }
  }
  field.dispose()
})

test('Kühler Krug foliage fills the B10 side while leaving paths, fields, water and buildings clear',()=>{
  const points=[],streets=[],clearAreas=[],cities=[],mat={uniforms:{},shared:new Set()}
  for(let ix=-17;ix<=-11;ix++)for(let iz=-5;iz<=0;iz++){
    streets.push(...deckStreets(ix,iz))
    const raw=roads[ix+','+iz]
    if(raw){
      const read=reader(raw)
      read.byte()
      while(read.more()){
        const kind=read.byte()
        if(kind<32){
          const n=read.count()
          const path=()=>read.path().map(p=>({x:p.x+ix*192,y:p.y+iz*192}))
          const outline=path(),holes=Array.from({length:n},path)
          if(kind===10||kind===12)clearAreas.push({outline,holes})
        }else if(kind<64){read.skip(2);read.path()}
        else if(kind===80)read.skip(144)
        else read.skip(kind===71||kind===72||kind===75?4:5)
      }
    }
    const city=buildCityTile(ix,iz,mat)
    city.updateMatrixWorld()
    cities.push(city)
    const tile=kuehlerKrugWoods(ix,iz)
    points.push(...tile)
    if(tile.length){
      const d=new Details()
      kuehlerKrugTrees({ix,iz,d,drop:()=>2})
      assert.equal(d.p.length,tile.length*2*4*3)
      assert.ok(d.p.some((n,i)=>i%3===1&&n===-2))
    }
  }
  assert.ok(points.length>=90)
  const line=lines.findIndex(l=>l.id==='19'),track=new Track(route(line,false))
  for(let s=2600;s<=3100;s+=50){
    const p=track.frame(s)
    assert.ok(points.filter(([x,z])=>Math.hypot(x-p.x,z-p.z)<80&&
      (x-p.x)*p.c+(z-p.z)*p.b>0).length>=5,`sparse B10 side at ${s}`)
  }
  const graph=getRailGraph(),ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  for(const [x,z] of points){
    for(const s of streets){
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>=s.reach+5.6,`path at ${x},${z}`)
    }
    for(const edge of graph.nearby(x,z,16))
      assert.ok(graph.project(edge,x,z).distance>=12,`rail at ${x},${z}`)
    for(const [u,v] of [[0,0],[4.6,0],[-4.6,0],[0,4.6],[0,-4.6]]){
      ray.ray.origin.set(x+u,200,z+v)
      assert.equal(ray.intersectObjects(cities,true).length,0,`building at ${x},${z}`)
      assert.ok(!clearAreas.some(p=>inside(x+u,z+v,p.outline)&&
        !p.holes.some(h=>inside(x+u,z+v,h))),`field or water at ${x},${z}`)
    }
  }
  for(const city of cities)city.traverse(o=>o.geometry?.dispose())
  for(const material of mat.shared)material.dispose()
})
