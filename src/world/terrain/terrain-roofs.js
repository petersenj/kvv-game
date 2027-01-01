import * as T from 'three'
import { inflateBytes } from '../../shared/packed-data.js'
import { groundElevation } from './terrain-dem.js'
import { hasReliefTile } from './relief.js'
import data from '../../data/terrain-roofs.json' with {type:'json'}

// Beyond the foreground survey, use the centre, bearing, oriented bounds
// and measured or estimated height of each mapped OSM hillside building.
const tileSize=256
const key=(x,z)=>x*1024+z

// The outline of St. Johannes in Forbach from a distance, with the measures
// of buildForbachChurch. Each part is a house along the axis of the church:
// centre u,v, half length and width, eaves, top and half length of the ridge.
// A ridge without any length makes a spire.
export const churchSite={x:-3338,z:35847,yaw:-1.631+Math.PI,radius:20}
const churchParts=[
  [0,0,25.8,9.5,14.5,21,25.8],[-28.3,0,3.9,6.6,10.8,15.2,3.9],
  [25.2,-5.05,3.55,3.55,31.2,46.5,0],[25.2,5.05,3.55,3.55,31.2,46.5,0]
].map(([u,v,w,d,eaves,h,ridge])=>{
  const angle=Math.PI/2-churchSite.yaw,c=Math.cos(angle),s=Math.sin(angle)
  return {x:churchSite.x+c*u-s*v,z:churchSite.z+s*u+c*v,w,d,eaves,h,ridge,angle,church:true}
})

// The keep on the Turmberg above Durlach, way 371970579 in OSM. It is the
// only building drawn beyond the window of the houses, from a distance
// where the hill still stands out against the sky.
export const turmberg={x:6367.9,z:763.8,w:5.05,d:4.6,h:25,angle:.933,range:5400}
const keep={...turmberg,eaves:turmberg.h,ridge:turmberg.w,kind:.75}
const atChurch=(x,z)=>Math.hypot(x-churchSite.x,z-churchSite.z)<churchSite.radius
let tiles
function readTiles(){
  const raw=inflateBytes(data.records)
  const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  const size=view.getUint16(0,true),offset=2+6*size
  const index=new Map()
  let i=0
  for(let p=2;p<offset;p+=6){
    const x=view.getInt16(p,true),z=view.getInt16(p+2,true),count=view.getUint16(p+4,true)
    index.set(key(x,z),[i,i+count])
    i+=count
  }
  return {index,raw,offset}
}

function shape(x,z,a){
  const {raw}=tiles,n=data.count,flags=raw[a+5*n]
  return {x,z,a,w:raw[a+2*n]/2,d:raw[a+3*n]/2,h:flags&127,flat:!!(flags&128),angle:raw[a+4*n]*(Math.PI/256)}
}
function corners({x,z,w,d,angle}){
  const c=Math.cos(angle),s=Math.sin(angle)
  return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[x+c*u-s*v,z+s*u+c*v])
}
// A detailed building needs surveyed ground under its whole outline. Most
// hillside buildings are beyond it. Nothing would replace them close up.
const surveyed=b=>corners(b).every(([x,z])=>hasReliefTile(Math.floor(x/192),Math.floor(z/192)))

// The buildings of a 192 m tile that need a detailed version, in the format
// of region.js: height and outline from the origin of the tile.
export function hillsideBuildings(ix,iz){
  tiles??=readTiles()
  const found=[],x0=ix*192,z0=iz*192
  for(let i=Math.floor(x0/tileSize);i<=Math.floor((x0+191)/tileSize);i++){
    for(let j=Math.floor(z0/tileSize);j<=Math.floor((z0+191)/tileSize);j++){
      const [from,to]=tiles.index.get(key(i,j))||[0,0]
      for(let l=from;l<to;l++){
        const a=tiles.offset+l,x=i*tileSize+tiles.raw[a],z=j*tileSize+tiles.raw[a+data.count]
        if(x<x0||x>=x0+192||z<z0||z>=z0+192)continue
        const b=shape(x,z,a)
        if(!atChurch(x,z)&&surveyed(b))found.push([b.h,corners(b).flatMap(([u,v])=>[u-x0,v-z0])])
      }
    }
  }
  return found
}

// Four walls, two sloping roof faces and both gables. A flat roof has a
// ridge at eaves level, so the two gable triangles collapse automatically.
const faces=[
  0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0,
  4,8,9,4,9,5,6,9,8,6,8,7,5,9,6,7,8,4
]
// Limits of the foot of a wall, relative to the floor. All eaves are higher.
export const deepest=16,highest=1
function house(pos,origin,i,b){
  const part=b.church||b.kind?b:shape(b.x,b.z,b.a),{w,d,h,angle}=part
  const eaves=part.eaves??h-(part.flat?0:Math.min(d*.53,h*.36)),ridge=part.ridge??w
  // All parts of the church stand on the same ground and fade as one.
  const {x,z}=b.church?churchSite:b.kind?{x:Math.floor(b.x),z:Math.floor(b.z)}:b,dx=b.x-x,dz=b.z-z
  const c=Math.cos(angle),s=Math.sin(angle)
  const ground=groundElevation(x,z)
  // Positions are whole metres. Half a metre marks a building that stays.
  // In z it marks the church, three quarters mark the Turmberg.
  const mark=surveyed(part)?0:.5,kind=b.church?.5:b.kind||0
  function vertex(u,y,v){
    pos[i]=dx+c*u-s*v;pos[i+2]=dz+s*u+c*v
    // The walls end at the ground under each corner. The shader corrects it
    // by the survey. A plinth of a fixed depth would lie in front of the house.
    pos[i+1]=y??Math.max(-deepest,Math.min(highest,groundElevation(x+pos[i],z+pos[i+2])-ground))
    origin[i]=x+mark;origin[i+1]=ground;origin[i+2]=z+kind
    i+=3
  }
  for(const y of [undefined,eaves]){
    vertex(-w,y,-d);vertex(w,y,-d);vertex(w,y,d);vertex(-w,y,d)
  }
  vertex(-ridge,h,0);vertex(ridge,h,0)
}

// Interleave the houses between their terrain rows. This preserves valley
// occlusion without a second scene render or another depth buffer.
export function hillsideGeometry(positions,base,slots,stride,rail){
  const capacity=rail?.capacity||0
  const houses=data.capacity+churchParts.length+1
  const index=new Uint32Array(base.length+houses*faces.length+6*capacity)
  const pos=new Float32Array(positions.length+30*houses+12*capacity)
  const origin=new Float32Array(pos.length)
  pos.set(positions)
  index.set(base)
  const g=new T.BufferGeometry()
  const attr=(a,n)=>new T.BufferAttribute(a,n).setUsage(T.DynamicDrawUsage)
  g.setIndex(attr(index,1))
  g.setAttribute('position',attr(pos,3))
  g.setAttribute('houseOrigin',attr(origin,3))
  g.setDrawRange(0,base.length)
  let lastX,lastZ,first=slots[1536/stride]
  function update(x,z,railChanged=false){
    const cx=Math.round(x/stride)*stride,cz=Math.round(z/stride)*stride
    if(cx===lastX&&cz===lastZ&&!railChanged)return
    lastX=cx;lastZ=cz
    tiles??=readTiles()
    // Decode only the tiles that enter the 1.5 km window.
    const nearby=[]
    const add=b=>{
      const dx=Math.abs(b.x-cx),dz=Math.abs(b.z-cz),d2=dx*dx+dz*dz
      if(d2>1536**2||d2<96**2)return
      // Close to the line only the detailed buildings remain, if there are any.
      if(d2<184**2&&(b.church||surveyed(shape(b.x,b.z,b.a))))return
      nearby.push({...b,d2,slot:slots[Math.floor(Math.max(dx,dz)/stride)]})
    }
    churchParts.forEach(add)
    for(let i=Math.floor((cx-1536)/tileSize);i<=Math.floor((cx+1536)/tileSize);i++){
      for(let j=Math.floor((cz-1536)/tileSize);j<=Math.floor((cz+1536)/tileSize);j++){
        const tile=tiles.index.get(key(i,j))
        if(!tile)continue
        for(let l=tile[0];l<tile[1];l++){
          const a=tiles.offset+l
          const x=i*tileSize+tiles.raw[a],z=j*tileSize+tiles.raw[a+data.count]
          if(!atChurch(x,z))add({x,z,a})
        }
      }
    }
    // The rows widen further out, so look for the one that holds the tower.
    const reach=Math.max(Math.abs(keep.x-cx),Math.abs(keep.z-cz))
    const slot=reach<1536?slots[Math.floor(reach/stride)]:slots.far?.find(row=>row.radius<=reach)?.slot
    if(reach<keep.range&&slot!==undefined)nearby.push({...keep,d2:(keep.x-cx)**2+(keep.z-cz)**2,slot})
    rail?.insert(nearby,slots)
    if(!nearby.length&&g.drawRange.count===base.length)return
    nearby.sort((a,b)=>a.slot-b.slot||b.d2-a.d2)
    // Also restore the rows that the tower moved in the previous update.
    const outer=Math.min(slots[1536/stride],nearby[0]?.slot??Infinity),start=Math.min(first,outer)
    first=outer
    let from=start,k=start,p=positions.length
    for(const b of nearby){
      const {slot}=b
      if(slot>from){
        index.set(base.subarray(from,slot),k)
        k+=slot-from;from=slot
      }
      if(b.row){
        rail.write(pos,origin,p,index,k,b)
        p+=12;k+=6
        continue
      }
      house(pos,origin,p,b)
      const corner=p/3
      for(const v of faces)index[k++]=corner+v
      p+=30
    }
    index.set(base.subarray(from),k)
    const count=k+base.length-from
    g.setDrawRange(0,count)
    g.index.clearUpdateRanges()
    g.index.addUpdateRange(start,count-start)
    g.index.needsUpdate=true
    for(const a of Object.values(g.attributes))if(p>positions.length){
      a.clearUpdateRanges()
      a.addUpdateRange(positions.length,p-positions.length)
      a.needsUpdate=true
    }
  }
  return {geometry:g,update}
}
