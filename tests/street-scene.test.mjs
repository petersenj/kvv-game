import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CatmullRomCurve3,MeshBasicMaterial,ShaderMaterial,Vector3} from 'three'
import {buildStreetScene,groundAt} from '../src/world/street-scene.js'
import {buildCityTile,hasCityTile} from '../src/world/buildings/city.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {scenes} from '../src/world/street-scenes-data.js'
import {reliefDrop} from '../src/world/terrain/relief.js'
import {graphicsSettings,presets} from '../src/rendering/graphics.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

const size=192,mat={main:new MeshBasicMaterial()}
const tiles=[...new Set(scenes.map(o=>Math.floor(o.x/size)+','+Math.floor(o.z/size)))].map(k=>k.split(',').map(Number))
const build=([ix,iz],scenery)=>{
  const root=buildStreetScene(ix,iz,mat)
  root.userData.update((ix+.5)*size,(iz+.5)*size,{scenery})
  return root
}
const graph=getRailGraph()
const railDistance=(x,z)=>Math.min(99,...graph.nearby(x,z,6).map(e=>graph.project(e,x,z).distance))

test('Stalls, terraces and people keep clear of the trams',()=>{
  for(const tile of tiles){
    const root=build(tile,1)
    for(const {geometry} of root.children){
      const p=geometry.attributes.position
      for(let i=0;i<p.count;i++){
        if(p.getY(i)+root.position.y>16.5)continue
        const x=p.getX(i)+root.position.x,z=p.getZ(i)+root.position.z
        assert.ok(railDistance(x,z)>1.75,x.toFixed(1)+' '+z.toFixed(1))
      }
    }
  }
})

test('Everything in the street stands on the ground',()=>{
  for(const tile of tiles){
    const p=build(tile,0).children[0].geometry.attributes.position
    for(let i=0;i<p.count;i++)assert.ok(p.getY(i)>-reliefDrop(p.getX(i)+tile[0]*size,p.getZ(i)+tile[1]*size)-.35)
  }
})

// Houses, walls, hedges, tree trunks and lamps of a tile, cut half a metre
// above the ground, as segments in world metres.
const obstacles=new Map()
function slice(ix,iz){
  const key=ix+','+iz
  if(obstacles.has(key))return obstacles.get(key)
  const found=[],mat={main:new ShaderMaterial(),shared:new Set(),uniforms:{}}
  obstacles.set(key,found)
  for(const [root,lift] of [[buildRoadTile(ix,iz,mat),0],[hasCityTile(ix,iz)&&buildCityTile(ix,iz,mat),11.295]]){
    if(!root)continue
    root.updateMatrixWorld(true)
    root.traverse(({isMesh,geometry,matrixWorld:{elements:m}})=>{
      if(!isMesh)return
      const {attributes:{position:p},index}=geometry
      for(let i=0;i<(index?index.count:p.count);i+=3){
        const t=[0,1,2].map(k=>index?index.getX(i+k):i+k).map(v=>[p.getX(v)+m[12],p.getY(v)+m[13]+lift,p.getZ(v)+m[14]])
        if(Math.max(t[0][1],t[1][1],t[2][1])<11)continue
        const y=groundAt(t[0][0],t[0][2])+.5,cut=[]
        for(let k=0;k<3;k++){
          const a=t[k],b=t[(k+1)%3]
          if((a[1]<y)===(b[1]<y))continue
          const f=(y-a[1])/(b[1]-a[1])
          cut.push([a[0]+f*(b[0]-a[0]),a[2]+f*(b[2]-a[2])])
        }
        if(cut.length===2)found.push(cut)
      }
    })
  }
  return found
}

test('Terraces stand clear of houses, walls and trees',()=>{
  const blocked=[]
  for(const o of scenes.filter(o=>o.kind==='cafe')){
    const c=Math.cos(o.yaw),s=Math.sin(o.yaw),rows=o.rows||1,w=o.tables*(o.gap||1.75)/2+.7,depth=rows*1.05-.2
    const near=new Set([-1,1].flatMap(i=>[-1,1].map(j=>Math.floor((o.x+i*12)/size)+','+Math.floor((o.z+j*12)/size))))
    const hit=([x,z])=>{
      const u=(x-o.x)*c-(z-o.z)*s,v=(x-o.x)*s+(z-o.z)*c
      // The menu board stands in front of the last table.
      return Math.abs(u)<w&&Math.abs(v)<depth||Math.abs(u-w+.55)<.3&&Math.abs(v-rows*1.05-.1)<.25
    }
    for(const tile of near)for(const [a,b] of slice(...tile.split(',').map(Number))){
      const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.15)||1
      for(let i=0;i<=n;i++){
        const p=[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]
        if(hit(p)){blocked.push(o.x+' '+o.z+' at '+p.map(v=>v.toFixed(1)).join(' '));break}
      }
    }
  }
  assert.deepEqual(blocked,[])
})

test('The beer garden stands inside its wall, the kerb in front of it is clear',()=>{
  const wall=scenes.find(o=>o.kind==='wall'),p=wall.points
  const bed=scenes.find(o=>o.kind==='bed').points
  for(const line of [p,[...bed,bed[0]]])for(let i=1;i<line.length;i++){
    if(line[i].gate)continue
    const [a,b]=line[i-1],dx=line[i][0]-a,dz=line[i][1]-b
    for(const cut of slice(Math.floor(a/size),Math.floor(b/size)))for(const [x,z] of cut){
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
      assert.ok(Math.hypot(x-a-t*dx,z-b-t*dz)>.1,'wall at '+x.toFixed(1)+' '+z.toFixed(1))
    }
  }
  const inside=(x,z)=>p.reduce((n,[a,b],i)=>{
    const [c,d]=p[(i+1)%p.length]
    return n!==((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)
  },false)
  const tables=scenes.filter(o=>o.benches)
  assert.ok(tables.length)
  for(const o of tables)for(const i of [-1,1])for(const j of [-1,1]){
    const c=Math.cos(o.yaw),s=Math.sin(o.yaw),u=i*(o.tables*o.gap/2+.1),v=j*((o.rows||1)*1.05+.1)
    assert.ok(inside(o.x+u*c+v*s,o.z+v*c-u*s),o.x+' '+o.z+' '+i+' '+j)
  }
  for(const o of scenes.filter(o=>o.kind==='walk'))for(const [x,z] of o.points)assert.ok(!inside(x,z))
})

test('Walks lead around houses, walls, trees and terraces',()=>{
  const blocked=[],tables=scenes.filter(o=>o.kind==='cafe')
  for(const o of scenes.filter(o=>o.kind==='walk')){
    const path=new CatmullRomCurve3(o.points.map(([x,z])=>new Vector3(x,0,z)),true)
    for(const {x,z} of path.getSpacedPoints(Math.ceil(path.getLength()/.3))){
      const solid=slice(Math.floor(x/size),Math.floor(z/size)).some(([a,b])=>{
        const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)))
        return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<.3
      })
      const terrace=tables.some(t=>{
        const c=Math.cos(t.yaw),s=Math.sin(t.yaw),rows=t.rows||1
        const u=(x-t.x)*c-(z-t.z)*s,v=(x-t.x)*s+(z-t.z)*c
        return Math.abs(u)<t.tables*(t.gap||1.75)/2+.9&&Math.abs(v)<rows*1.05
      })
      if(solid||terrace)blocked.push((solid?'solid ':'terrace ')+x.toFixed(1)+' '+z.toFixed(1))
    }
  }
  assert.deepEqual(blocked,[])
})

test('People and goods are only built for the lively setting and nearby',()=>{
  const [tile]=tiles,plain=build(tile,0),full=build(tile,1)
  assert.equal(plain.children.length,1)
  assert.ok(full.children.length>=3&&full.children.length<12)
  full.userData.update(tile[0]*size+800,tile[1]*size,{scenery:1})
  assert.ok(!full.visible&&!full.children[1].visible)
  full.userData.update((tile[0]+.5)*size,(tile[1]+.5)*size,{scenery:0})
  assert.ok(full.visible&&full.children[0].visible&&!full.children[1].visible)
  for(const t of tiles){
    const [solid,...rest]=build(t,1).children
    assert.ok(solid.geometry.index.count/3<14000)
    const drawn=rest.reduce((n,{geometry:{index,drawRange:r}})=>n+Math.min(r.count,index.count-r.start)/3,0)
    assert.ok(drawn<130000,t+' '+drawn)
  }
})

test('Nobody is out at night',()=>{
  for(const tile of tiles){
    const root=buildStreetScene(...tile,mat),at=night=>{
      root.userData.update((tile[0]+.5)*size,(tile[1]+.5)*size,{scenery:1},1,night)
      return root.children.filter(m=>m.visible).length
    }
    assert.equal(at(true),1)
    assert.ok(at(false)>2)
    assert.equal(at(true),1)
  }
})

test('Passers-by keep walking',()=>{
  const walk=scenes.find(o=>o.kind==='walk'),tile=[walk.x,walk.z].map(v=>Math.floor(v/size))
  const root=build(tile,1),at=time=>{
    root.userData.update((tile[0]+.5)*size,(tile[1]+.5)*size,{scenery:1},time)
    return Array.from(root.children.at(-1).geometry.attributes.position.array.slice(0,300))
  }
  const a=at(1),b=at(2)
  assert.ok(a.every(Number.isFinite))
  assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[2]-b[2])-1.2)<.5)
})

test('Saved graphics settings without the option follow their profile',()=>{
  for(const p of presets){
    const {scenery,name,...old}=p
    assert.equal(graphicsSettings(old).scenery,scenery,name)
  }
})
