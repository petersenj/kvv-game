// Exercise the game decoder, terrain renderer and resource disposal on the current routes.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {inflateSync} from 'node:zlib'
import {buildTerrain,groundElevation} from '../src/world/terrain/terrain.js'
import terrain from '../src/data/terrain-data.json' with {type:'json'}
import roofs from '../src/data/terrain-roofs.json' with {type:'json'}
import {dispose} from '../src/rendering/geometry.js'
import {Track,lines,route} from '../src/simulation/simulation.js'

const digest=createHash('sha256').update(await readFile('src/data/rail-data.json')).digest('hex')
if(roofs.pathsSHA256!==digest){
  console.warn('Warning: distant roofs were imported for a different rail-data.json. Checking the current routes.')
}

const {origin:[x0,z0],step,block,blocks,width,height}=terrain
const pages=new Set(blocks)
assert.equal(pages.size,blocks.length)
const size=step*block,columns=width/size
for(const [key,n] of [['detail',pages.size*block**2],
                      ['horizon',(width/(4*step)+1)*(height/(4*step)+1)]]){
  const bytes=inflateSync(Buffer.from(terrain[key],'base64'))
  assert.equal(bytes.length,n*3)
  let h=0,trees=0,fields=0
  for(let i=0;i<n;i++){
    h=(h+bytes[i]+256*bytes[i+n])&65535
    assert.ok(h>60&&h<1300)
    const land=bytes[2*n+i]
    assert.ok(land<20)
    if(land>=12)trees++
    if(land%4===1)fields++
  }
  assert.ok(trees>.1*n&&fields>.03*n)
}
const raw=inflateSync(Buffer.from(roofs.records,'base64'))
const end=2+6*raw.readUInt16LE(0),n=roofs.count
let total=0
for(let i=2;i<end;i+=6)total+=raw.readUInt16LE(i+4)
assert.equal(total,n)
assert.equal(raw.length,end+6*n)
for(let p=end;p<end+n;p++){
  assert.ok(raw[p+2*n]>=raw[p+3*n]&&raw[p+3*n]>=4)
  assert.ok((raw[p+5*n]&127)>=4)
}
for(const [x,z] of [[1622,-546],[1804,-491],[-809,-799],[-931,-806],[338,242],[354,416],[85,994]]){
  assert.equal(groundElevation(x,z),11.3)
}
// Absolute surface spot checks along the Murgtal and up to Freudenstadt.
for(const [x,z,m] of [[-4745,26087,160],[-3000,35853,318],[-3771,39810,406],
                      [-2394,55505,548],[1769,60384,667]]){
  assert.ok(Math.abs(groundElevation(x,z)-11.3+terrain.datum-m)<5)
}
const group=buildTerrain({main:{},uniforms:{}})
const mesh=group.children[0],geometry=mesh.geometry,base=geometry.drawRange.count
let samples=0,tunnels=0,visible=0,peak=0
for(let l=0;l<lines.length;l++){
  const service=route(l)
  let track=new Track(service),previous
  for(let s=0;s<service.end;s+=64){
    if(s>service.stops[track.high].pos){
      track=new Track(service,null,undefined,track.high)
      previous=undefined
    }
    const {x,z}=track.frame(s)
    assert.ok(Math.min(x-x0,z-z0,width-x+x0,height-z+z0)>34000)
    assert.ok(Number.isFinite(groundElevation(x,z)))
    group.userData.update({track,s})
    if(group.visible){
      const reference=mesh.material.uniforms.uReference.value
      assert.ok(Number.isFinite(reference))
      if(previous!==undefined)assert.ok(Math.abs(reference-previous)<=64*.066)
      previous=reference
      // A house adds 42 indices and 30 position components. Each piece
      // of track shares this buffer and adds 6 indices and 12 components.
      const extra=geometry.drawRange.count-base
      const xyz=extra ? geometry.attributes.position.updateRanges[0].count : 0
      const houses=(2*extra-xyz)/54
      const rails=(extra-42*houses)/6
      assert.ok(Number.isInteger(rails)&&rails>=0)
      assert.ok(Number.isInteger(houses)&&houses>=0&&houses<=roofs.capacity)
      peak=Math.max(peak,houses)
    }else previous=undefined
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8
      const u=Math.floor((x-x0+2400*Math.cos(a))/size)
      const v=Math.floor((z-z0+2400*Math.sin(a))/size)
      assert.ok(pages.has(v*columns+u),lines[l].id+' at '+s+' m')
    }
    samples++
  }
  track=new Track(service)
  for(const [index,stop] of service.stops.entries()){
    if(index>track.high)track=new Track(service,null,undefined,track.high)
    group.userData.update({track,s:stop.pos})
    assert.equal(group.visible,stop.surface)
    if(group.visible)visible++
    else tunnels++
  }
}
assert.ok(tunnels&&visible&&peak)
for(const a of Object.values(geometry.attributes))assert.ok(a.array.every(Number.isFinite))
assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
assert.equal(mesh.renderOrder,981)
assert.equal(mesh.frustumCulled,false)
assert.equal(mesh.material.depthTest,true)
assert.equal(mesh.material.depthWrite,false)
let released=0
const textures=['uDetail','uRegional','uWoodline','uWoodsMask','uBedHeights','uLocalGround']
for(const k of textures){
  mesh.material.uniforms[k].value.addEventListener('dispose',()=>released++)
}
dispose(group)
assert.equal(released,textures.length)
console.log(lines.length+' routes, '+samples+' track samples, '+visible+' surface and '
  +tunnels+' tunnel stops checked. Peak '+peak+' of '+roofs.capacity+' buildings. Terrain textures released.')
