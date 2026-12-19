import test from 'node:test'
import assert from 'node:assert/strict'
import { woodlandMask } from '../src/world/terrain/terrain-woods.js'
import { Track,Simulation,route } from '../src/simulation/simulation.js'
import { lines,makeService } from '../src/network/network.js'
import {entenfangWoods} from '../src/world/terrain/entenfang-woods.js'
import {durlachStachusTrees,durlachPestalozzischuleTrees,parkTrees,
  huebschMedianTrees,huebschMedianCars,huebschParkingAngle,medianObjects} from '../src/world/roads/roads-objects.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {Batch,random} from '../src/rendering/geometry.js'
import * as scenery from '../src/world/scenery-atlas.js'
import {Raycaster} from 'three'
import {reader} from '../src/world/roads/roads-reader.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'
import roads from '../src/data/roads-data.json' with {type:'json'}
import {kuehlerKrugWoods} from '../src/world/terrain/kuehler-krug-woods.js'
import {kuehlerKrugTrees} from '../src/world/roads/roads-objects.js'
import {Details} from '../src/world/scenery-atlas.js'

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

test('Entenfang foliage fills the park while clearing roads, rails, buildings and existing trees',()=>{
  const parks=[],clearAreas=[],mappedTrees=[],streets=[],cities=[],mat={uniforms:{},shared:new Set()}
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
          if(kind===10||kind===12)clearAreas.push({outline,holes})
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
  const points=[...entenfangWoods(-16,-4),...entenfangWoods(-15,-4)],radius=4.2
  assert.ok(points.length>=80)
  assert.ok(points.some(([x])=>x< -3000))
  assert.ok(points.some(([x])=>x> -2850))
  for(const [x,z] of points){
    assert.ok(parks.some(p=>inside(x,z,p.outline)&&!p.holes.some(h=>inside(x,z,h))),`Foliage outside park at ${x},${z}`)
    for(const s of streets){
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>=s.reach+radius+1,`Foliage over road at ${x},${z}`)
    }
    for(const edge of graph.nearby(x,z,24))
      assert.ok(graph.project(edge,x,z).distance>=6.3+radius,`Foliage over rail at ${x},${z}`)
    for(const [a,b,r] of mappedTrees)
      assert.ok(Math.hypot(x-a,z-b)>=radius+r,`Foliage overlaps a mapped tree at ${x},${z}`)
    for(const [u,v] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]]){
      ray.ray.origin.set(x+u,200,z+v)
      assert.equal(ray.intersectObjects(cities,true).length,0,`Foliage over building at ${x},${z}`)
      assert.ok(!clearAreas.some(p=>inside(x+u,z+v,p.outline)&&
        !p.holes.some(h=>inside(x+u,z+v,h))),`Foliage over water or field at ${x},${z}`)
    }
  }
  for(const ix of [-16,-15]){
    const d=new scenery.Details(),b=new Batch(),tile=entenfangWoods(ix,-4)
    parkTrees({ix,iz:-4,b,d,r:random(42),drop:()=>2})
    assert.equal(d.crowns.length/7,tile.length)
    assert.equal(d.p.length,tile.length*2*4*3)
    assert.equal(b.p.length,0)
    assert.ok(d.p.some((n,i)=>i%3===1&&n===-2))
  }
  for(const city of cities)city.traverse(o=>o.geometry?.dispose())
  for(const material of mat.shared)material.dispose()
})

test('Hübschstraße median trees and diagonal cars clear both tracks and crossing traffic',()=>{
  const parking=[],graph=getRailGraph()
  for(let ix=-12;ix<=-9;ix++){
    const raw=roads[ix+',-2']
    if(!raw)continue
    const read=reader(raw)
    read.byte()
    while(read.more()){
      const kind=read.byte()
      if(kind<32){
        const n=read.count(),outline=read.path().map(p=>({x:p.x+ix*192,y:p.y-384}))
        const holes=Array.from({length:n},()=>read.path().map(p=>({x:p.x+ix*192,y:p.y-384})))
        if(kind===14)parking.push({outline,holes})
      }else if(kind<64){read.skip(2);read.path()}
      else if(kind===80)read.skip(144)
      else read.skip(kind===71||kind===72||kind===75?4:5)
    }
  }
  const line=lines.find(item=>item.id==='9')
  const sim=new Simulation(makeService(line.back,line.id,0,true)),flow=new TrafficFlow(),lanes=new Map()
  for(let s=0;s<=700;s+=150){
    sim.s=s
    flow.update(sim)
    for(const stream of flow.streams.values())lanes.set(stream.lane.id,stream.lane)
  }
  function trafficClearance(x,z){
    let best=Infinity
    for(const lane of lanes.values()){
      const p=lane.points
      for(let i=0;i<p.length-3;i+=3){
        const dx=p[i+3]-p[i],dz=p[i+4]-p[i+1]
        const t=Math.max(0,Math.min(1,((x-p[i])*dx+(z-p[i+1])*dz)/(dx*dx+dz*dz)))
        best=Math.min(best,Math.hypot(x-p[i]-t*dx,z-p[i+1]-t*dz)-lane.width/2)
      }
    }
    return best
  }
  for(const [x,z] of huebschMedianTrees){
    const rails=graph.nearby(x,z,5).map(e=>graph.project(e,x,z).distance).sort((a,b)=>a-b)
    assert.ok(rails.length>=2&&rails[0]>3.2&&rails[1]<5,`Tree outside median at ${x},${z}`)
    assert.ok(trafficClearance(x,z)>1.3,`Tree in traffic at ${x},${z}`)
  }
  assert.ok(Math.abs(Math.sin(2*huebschParkingAngle))>.8)
  const c=Math.cos(huebschParkingAngle),s=Math.sin(huebschParkingAngle)
  for(const [i,[x,z]] of huebschMedianCars.entries()){
    for(const u of [-2.4,-1.2,0,1.2,2.4])for(const v of [-.95,0,.95]){
      const a=x+c*u-s*v,b=z+s*u+c*v
      assert.ok(parking.some(p=>inside(a,b,p.outline)&&!p.holes.some(h=>inside(a,b,h))),
        `Car outside parking at ${x},${z}`)
      for(const edge of graph.nearby(a,b,4))
        assert.ok(graph.project(edge,a,b).distance>1.4,`Car too close to rail at ${x},${z}`)
      assert.ok(trafficClearance(a,b)>.25,`Car in traffic at ${x},${z}`)
    }
    for(const [a,b] of huebschMedianTrees)
      assert.ok(Math.hypot(x-a,z-b)>4,`Car overlaps tree at ${x},${z}`)
    for(const [a,b] of huebschMedianCars.slice(0,i))
      assert.ok(Math.hypot(x-a,z-b)>5,`Cars overlap at ${x},${z}`)
  }
  for(let ix=-12;ix<=-9;ix++){
    const d=new scenery.Details(),stamp=d.stamp.bind(d)
    let wheels=0
    d.stamp=(tile,...args)=>{if(tile==='wheel')wheels++;stamp(tile,...args)}
    medianObjects({ix,iz:-2,b:new Batch(),d,r:random(42)})
    assert.equal((d.crowns?.length||0)/7,huebschMedianTrees.filter(([x])=>Math.floor(x/192)===ix).length)
    assert.equal(wheels,4*huebschMedianCars.filter(([x])=>Math.floor(x/192)===ix).length)
  }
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

test('Nordstadt trees use the mapped coordinates and clear the tracks in adjacent tiles',async()=>{
  const {default:trees}=await import('../src/data/nordstadt-trees.json',{with:{type:'json'}})
  const graph=getRailGraph(),seen=[]
  for(const [key,points] of Object.entries(trees)){
    const [ix,iz]=key.split(',').map(Number)
    assert.ok(roads[key])
    const d=new Details(),b=new Batch()
    parkTrees({ix,iz,d,b,r:()=>assert.fail('Changed the road tile random sequence')})
    assert.equal(d.crowns.length,7*points.length)
    for(const [i,[u,v]] of points.entries()){
      assert.deepEqual([d.crowns[i*7+2],d.crowns[i*7+4]],[u/10,v/10])
      const x=ix*192+u/10,z=iz*192+v/10
      assert.equal(graph.nearby(x,z,8.99).length,0)
      assert.ok(seen.every(([a,b])=>Math.hypot(a-x,b-z)>=5.59))
      seen.push([x,z])
    }
  }
  assert.ok(seen.length>400)
})
