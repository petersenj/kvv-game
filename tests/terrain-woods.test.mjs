import test from 'node:test'
import assert from 'node:assert/strict'
import { woodlandMask } from '../src/terrain-woods.js'
import { Track,route } from '../src/simulation.js'
import { lines } from '../src/network.js'
import {durlachStachusTrees,durlachPestalozzischuleTrees,entenfangTrees,parkTrees} from '../src/roads-objects.js'
import {deckStreets} from '../src/road-decks-layout.js'
import {getRailGraph} from '../src/sidetracks-graph.js'
import {buildCityTile} from '../src/city.js'
import {Batch,random} from '../src/geometry.js'
import {Details} from '../src/scenery-atlas.js'
import {Raycaster} from 'three'
import {reader} from '../src/roads-reader.js'
import roads from '../src/roads-data.json' with {type:'json'}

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

test('Entenfang trees fill the park while clearing roads, rails, buildings and existing trees',()=>{
  const parks=[],mappedTrees=[],streets=[],cities=[],mat={uniforms:{},shared:new Set()}
  for(let ix=-17;ix<=-15;ix++)for(let iz=-5;iz<=-4;iz++){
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
          if(kind===6)parks.push({outline,holes})
        }else if(kind<64){read.skip(2);read.path()}
        else if(kind===80){
          for(let i=0;i<576;i+=4){
            let bits=read.byte()
            for(let j=i;bits;j++,bits>>=2){
              if((bits&3)!==1&&(bits&3)!==2)continue
              const u=Math.floor(j/24),v=j%24
              const h=Math.imul(ix*24+u,73856093)^Math.imul(iz*24+v,19349663)
              const hash=Math.imul(h^(h>>>13),0x7feb352d)
              mappedTrees.push([ix*192+u*8+4+((hash&255)-127.5)*.019,
                iz*192+v*8+4+(((hash>>>8)&255)-127.5)*.019,4.9])
            }
          }
        }else{
          const p=read.point()
          if(kind===64||kind===65){
            read.byte()
            mappedTrees.push([p.x+ix*192,p.y+iz*192,(read.byte()&127)/20])
          }else read.skip(kind===71||kind===72||kind===75?1:2)
        }
      }
    }
    const city=buildCityTile(ix,iz,mat)
    city.updateMatrixWorld()
    cities.push(city)
  }
  const graph=getRailGraph(),ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  assert.ok(entenfangTrees.length>=54)
  assert.ok(entenfangTrees.some(([x,z])=>x>-2800&&z<-630))
  assert.ok(entenfangTrees.filter(([x,z])=>x>=-2852&&x<=-2747&&z>=-741&&z<=-628).length>=18)
  for(const [i,[x,z,,width]] of entenfangTrees.entries()){
    assert.ok(parks.some(p=>inside(x,z,p.outline)&&!p.holes.some(h=>inside(x,z,h))),`Tree outside park at ${x},${z}`)
    for(const s of streets){
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>s.reach+width/2,`Tree over road at ${x},${z}`)
    }
    for(const edge of graph.nearby(x,z,24))
      assert.ok(graph.project(edge,x,z).distance>6.3+width/2,`Tree over rail at ${x},${z}`)
    for(const [a,b,r] of mappedTrees)
      assert.ok(Math.hypot(x-a,z-b)>width/2+r,`Tree overlaps a mapped tree at ${x},${z}`)
    for(const [a,b,,w] of entenfangTrees.slice(0,i))
      assert.ok(Math.hypot(x-a,z-b)>(width+w)/2,`Trees overlap at ${x},${z}`)
    for(const [u,v] of [[0,0],[width/2,0],[-width/2,0],[0,width/2],[0,-width/2]]){
      ray.ray.origin.set(x+u,200,z+v)
      assert.equal(ray.intersectObjects(cities,true).length,0,`Tree over building at ${x},${z}`)
    }
  }
  for(const ix of [-16,-15]){
    const d=new Details()
    parkTrees({ix,iz:-4,b:new Batch(),d,r:random(42)})
    assert.equal(d.crowns.length/7,entenfangTrees.filter(([x])=>Math.floor(x/192)===ix).length)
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
