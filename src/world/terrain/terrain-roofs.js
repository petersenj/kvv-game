import * as T from 'three'
import { inflateBytes } from '../../shared/packed-data.js'
import { groundElevation } from './terrain-dem.js'
import data from '../../data/terrain-roofs.json' with {type:'json'}

// Beyond the foreground survey, use the centre, bearing, oriented bounds
// and measured or estimated height of each mapped OSM hillside building.
const tileSize=256
const key=(x,z)=>x*1024+z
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

// Four walls, two sloping roof faces and both gables. A flat roof has a
// ridge at eaves level, so the two gable triangles collapse automatically.
const faces=[
  0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0,
  4,8,9,4,9,5,6,9,8,6,8,7,5,9,6,7,8,4
]
function house(pos,origin,i,b){
  const {x,z,a}=b,{raw}=tiles,n=data.count
  const w=raw[a+2*n]/2,d=raw[a+3*n]/2,angle=raw[a+4*n]*(Math.PI/256)
  const flags=raw[a+5*n],h=flags&127
  const ridge=flags&128?0:Math.min(d*.53,h*.36)
  const c=Math.cos(angle),s=Math.sin(angle)
  const ground=groundElevation(x,z)
  function vertex(u,y,v){
    pos[i]=c*u-s*v;pos[i+1]=y;pos[i+2]=s*u+c*v
    origin[i]=x;origin[i+1]=ground;origin[i+2]=z
    i+=3
  }
  for(const y of [-Math.max(3,.3*w),h-ridge]){
    vertex(-w,y,-d);vertex(w,y,-d);vertex(w,y,d);vertex(-w,y,d)
  }
  vertex(-w,h,0);vertex(w,h,0)
}

// Interleave the houses between their terrain rows. This preserves valley
// occlusion without a second scene render or another depth buffer.
export function hillsideGeometry(positions,base,slots,stride,rail){
  const capacity=rail?.capacity||0
  const index=new Uint32Array(base.length+data.capacity*faces.length+6*capacity)
  const pos=new Float32Array(positions.length+30*data.capacity+12*capacity)
  const origin=new Float32Array(pos.length)
  pos.set(positions)
  index.set(base)
  const g=new T.BufferGeometry()
  const attr=(a,n)=>new T.BufferAttribute(a,n).setUsage(T.DynamicDrawUsage)
  g.setIndex(attr(index,1))
  g.setAttribute('position',attr(pos,3))
  g.setAttribute('houseOrigin',attr(origin,3))
  g.setDrawRange(0,base.length)
  let lastX,lastZ
  function update(x,z,railChanged=false){
    const cx=Math.round(x/stride)*stride,cz=Math.round(z/stride)*stride
    if(cx===lastX&&cz===lastZ&&!railChanged)return
    lastX=cx;lastZ=cz
    tiles??=readTiles()
    // Decode only the tiles that enter the 1.5 km window.
    const nearby=[]
    for(let i=Math.floor((cx-1536)/tileSize);i<=Math.floor((cx+1536)/tileSize);i++){
      for(let j=Math.floor((cz-1536)/tileSize);j<=Math.floor((cz+1536)/tileSize);j++){
        const tile=tiles.index.get(key(i,j))
        if(!tile)continue
        for(let l=tile[0];l<tile[1];l++){
          const a=tiles.offset+l
          const x=i*tileSize+tiles.raw[a],z=j*tileSize+tiles.raw[a+data.count]
          const dx=Math.abs(x-cx),dz=Math.abs(z-cz)
          const d2=dx*dx+dz*dz
          if(d2>1536**2||d2<184**2)continue
          nearby.push({x,z,a,d2,slot:slots[Math.floor(Math.max(dx,dz)/stride)]})
        }
      }
    }
    rail?.insert(nearby,slots)
    if(!nearby.length&&g.drawRange.count===base.length)return
    nearby.sort((a,b)=>a.slot-b.slot||b.d2-a.d2)
    const start=slots[1536/stride]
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
      const first=p/3
      for(const v of faces)index[k++]=first+v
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
