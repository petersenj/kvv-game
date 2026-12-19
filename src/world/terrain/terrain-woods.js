import * as T from 'three'
import roads from '../../data/roads-data.json' with {type:'json'}
import routes from '../../data/rail-data.json' with {type:'json'}
import { getRailGraph,railTileSize } from '../../network/sidetracks-graph.js'
import { inflateBytes } from '../../shared/packed-data.js'

// The WorldCover layer is too coarse to retain a railway cutting through
// a forest. Within the surveyed corridor use the same eight-metre cells
// as roads-objects. The reader skips the road geometry without meshing it.
const tile=192,step=8,cells=tile/step,span=16,width=span*cells
const masks=new Map()
// Scheduled track axes can include sections missing from the secondary
// rail graph, e.g. around Otto-Sachs-Straße. Keep those openings too.
const paths=Object.values(routes).map(points=>{
  const x=points.map(p=>p[0]),z=points.map(p=>p[1])
  return {points,x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z)}
})
function woodland(encoded){
  const bytes=inflateBytes(encoded)
  let i=1
  function count(){
    let n=0,shift=0,b
    do {b=bytes[i++];n|=(b&127)<<shift;shift+=7} while(b&128)
    return n
  }
  function path(){
    const n=count()
    i+=3*n
  }
  while(i<bytes.length){
    const kind=bytes[i++]
    if(kind===80)return bytes.subarray(i,i+cells*cells/4)
    if(kind<32){
      for(let j=count();j>=0;j--)path()
    }else if(kind<64){
      i+=2
      path()
    }else i+=kind===71||kind===72||kind===75?4:5
  }
}

// Measure the opening exactly at each rail. A two-pass chamfer transform
// extends the distances across the wider forest transition. The padded
// border includes segments just outside the tile.
const pad=14,stride=cells+2*pad,grid=new Uint8Array(stride*stride)
function spread(i,dx,dz){
  grid[i]=Math.min(grid[i],grid[i+dx]+21,grid[i+dz]+21,
    grid[i+dx+dz]+30,grid[i+dz-dx]+30)
}
const reach=16,margin=reach+16
function raster(x,z,points,first,last){
  for(let k=first;k<last;k++){
    const [a,b]=points[k],[c,d]=points[k+1]
    const dx=c-a,dz=d-b
    if(dx===0&&dz===0)continue
    const inv=1/(dx*dx+dz*dz)
    const i0=Math.max(0,Math.ceil((Math.min(a,c)-reach-x)/step))
    const i1=Math.min(stride-1,Math.floor((Math.max(a,c)+reach-x)/step))
    const j0=Math.max(0,Math.ceil((Math.min(b,d)-reach-z)/step))
    const j1=Math.min(stride-1,Math.floor((Math.max(b,d)+reach-z)/step))
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const rx=x+step*i-a,rz=z+step*j-b
      const t=Math.max(0,Math.min(1,(rx*dx+rz*dz)*inv))
      const distance=Math.sqrt((rx-dx*t)**2+(rz-dz*t)**2)
      const p=j*stride+i
      grid[p]=Math.min(grid[p],Math.round(distance*255/96))
    }
  }
}

// Red is the distance to the nearest mapped rail, including sidings.
// Green is the actual woodland occupancy in the densely sampled strip.
// Outside that strip the OSM tree grid is deliberately thinned for the
// foreground. Return gradually to the full regional canopy there.
export function tileMask(ix,iz){
  const name=ix+','+iz,encoded=roads[name]
  if(!encoded)return
  if(masks.has(name))return masks.get(name)
  const trees=woodland(encoded),graph=getRailGraph()
  const mask=new Uint8Array(cells*cells*2).fill(255)
  grid.fill(255)
  const x=ix*tile+step*(.5-pad),z=iz*tile+step*(.5-pad)
  const cell=p=>Math.floor(p/railTileSize)
  for(let u=cell(x-margin);u<=cell(x+stride*step+margin);u++){
    for(let v=cell(z-margin);v<=cell(z+stride*step+margin);v++){
      const ranges=graph.ranges(u,v)
      if(!ranges)continue
      for(const {edge,first,last} of ranges)raster(x,z,edge.points,first,last)
    }
  }
  for(const path of paths){
    if(path.x1<x-reach||path.z1<z-reach||path.x0>x+stride*step+reach||path.z0>z+stride*step+reach)continue
    raster(x,z,path.points,0,path.points.length-1)
  }
  for(let i=stride+1;i<grid.length-stride-1;i++)spread(i,-1,-stride)
  for(let i=grid.length-stride-2;i>stride;i--)spread(i,1,stride)
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
    const p=2*(j*cells+i),k=i*cells+j
    const kind=trees?(trees[k>>2]>>((k&3)*2))&3:0
    mask[p]=grid[(j+pad)*stride+i+pad]
    if(kind!==1&&kind!==2)mask[p+1]=Math.round(255*T.MathUtils.smoothstep(mask[p],143,255))
  }
  if(masks.size>=512)masks.delete(masks.keys().next().value)
  masks.set(name,mask)
  return mask
}

// The window moves only by whole survey tiles. Reusing the same texel
// centres in every overlapping window prevents a change when driving
// over a tile boundary or reversing through a switch.
export function woodlandMask(){
  const data=new Uint8Array(width*width*2)
  const texture=new T.DataTexture(data,width,width,T.RGFormat)
  texture.minFilter=texture.magFilter=T.LinearFilter
  const origin=new T.Vector2(Infinity,Infinity)
  function update(x,z){
    const a=Math.round(x/tile)-span/2,b=Math.round(z/tile)-span/2
    if(origin.x===a*tile&&origin.y===b*tile)return
    origin.set(a*tile,b*tile)
    data.fill(255)
    for(let j=0;j<span;j++)for(let i=0;i<span;i++){
      const source=tileMask(a+i,b+j)
      if(!source)continue
      for(let row=0;row<cells;row++){
        const p=2*row*cells,q=2*((j*cells+row)*width+i*cells)
        data.set(source.subarray(p,p+2*cells),q)
      }
    }
    texture.needsUpdate=true
  }
  return {uniforms:{uWoodsMask:{value:texture},uWoodsOrigin:{value:origin},
    uWoodsSize:{value:span*tile}},update,dispose:()=>texture.dispose()}
}
