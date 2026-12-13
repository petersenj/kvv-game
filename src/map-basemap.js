import {unzlibSync} from 'fflate'
import terrain from './terrain-data.json' with {type:'json'}
import roads from './roads-data.json' with {type:'json'}
import city from './city-data.json' with {type:'json'}
import {regionalBuildings} from './region.js'
import {mapOrigin} from './map-tracks.js'
import {getRailGraph,railTileSize} from './sidetracks-graph.js'

const [x0,z0]=mapOrigin
const clamp=t=>Math.max(0,Math.min(1,t))
function decode(data){
  return unzlibSync(Uint8Array.fromBase64?Uint8Array.fromBase64(data):
    Uint8Array.from(atob(data),c=>c.charCodeAt(0)))
}

// The distant landscape already contains a 256 m height and land cover
// sample for the whole region. A single shared shaded relief image replaces
// schematic park and river outlines at regional zoom levels.
let relief
function regional(){
  const raw=decode(terrain.horizon)
  const n=raw.length/3,heights=new Uint16Array(n)
  const width=terrain.width/(terrain.step*4)+1,height=n/width
  const chart=document.createElement('canvas')
  chart.width=width;chart.height=height
  const ctx=chart.getContext('2d'),image=ctx.createImageData(width,height),pixels=image.data
  for(let i=0,v=0;i<n;i++){
    v=(v+raw[i]+256*raw[i+n])&65535
    heights[i]=v
  }
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=y*width+x,c=raw[i+2*n],type=c&3,trees=c>>2
    const light=clamp(.5+(heights[i+1]+heights[i+width]-heights[i-1]-heights[i-width])/310)*19-9
    const tone=light+(type===2?5:0)
    pixels[i*4]=type===3?30:15+tone+trees*.55
    pixels[i*4+1]=type===3?71:30+tone+trees*3.1
    pixels[i*4+2]=type===3?91:44+tone+trees*.8
    pixels[i*4+3]=255*clamp(Math.min(x,y,width-x,height-y)/108)
  }
  ctx.putImageData(image,0,0)
  return chart
}

// At street scale, read only the linework near the viewport. The same
// 192 m tiles drive the simulation, with x and z packed into three bytes.
// All areas and street lines precede the individual furniture records.
const size=192,cache=new Map()
const layers=[
  ['#203d40',0],['#1b4960',0],['#354b5e',2],['#3a5265',4.5],['#486273',8],['#236080',5]
]
function streetTile(key,x,y){
  if(cache.has(key))return cache.get(key)
  const bytes=decode(roads[key]),paths=[]
  let pos=1
  function count(){
    let n=0,shift=0,b
    do{b=bytes[pos++];n|=(b&127)<<shift;shift+=7}while(b&128)
    return n
  }
  while(pos<bytes.length){
    const kind=bytes[pos++]
    if(kind>=64)break
    const polygon=kind<32
    let layer=-1
    if(polygon){
      if(kind>=6&&kind<=10)layer=0
      if(kind===12)layer=1
    }else{
      if(kind<=34)layer=kind===32?4:kind===33?3:2
      if(kind===39)layer=5
      pos+=2
    }
    const rings=polygon?count()+1:1
    for(let i=0;i<rings;i++){
      const n=count()
      if(layer<0){pos+=3*n;continue}
      const path=paths[layer]??=new Path2D()
      for(let j=0;j<n;j++){
        const a=bytes[pos++],m=bytes[pos++],b=bytes[pos++]
        const u=x+(a+((m&15)<<8))/16,v=y+((m>>4)+(b<<4))/16
        if(j)path.lineTo(u,v)
        else path.moveTo(u,v)
      }
      if(polygon)path.closePath()
    }
  }
  if(cache.size>=480)cache.delete(cache.keys().next().value)
  cache.set(key,paths)
  return paths
}

// Show the station in the same city blocks seen from the driver's window.
// Retain the roof polygons only. They are the horizontal footprint already
// present in the city mesh and do not require creating any WebGL objects.
const blocks=new Map()
function footprints(key,i,j){
  if(blocks.has(key))return blocks.get(key)
  const u=i*size,v=j*size,path=new Path2D()
  // A station plan can be opened far beyond the currently active line.
  // Leave the cache empty until this district has arrived.
  if(typeof __WEB__!=='undefined'&&__WEB__&&!globalThis.__railWeb.tile(i,j))return path
  for(const [,coords] of regionalBuildings(i,j)){
    path.moveTo(u+coords[0],v+coords[1])
    for(let k=2;k<coords.length;k+=2)path.lineTo(u+coords[k],v+coords[k+1])
    path.closePath()
  }
  if(city.tiles[key]){
    const bytes=decode(city.tiles[key])
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    const count=view.getUint32(0,true)
    let cursor=12
    const read=()=>{
      let n=0,shift=0,b
      do{b=bytes[cursor++];n|=(b&127)<<shift;shift+=7}while(b&128)
      return n
    }
    for(let n=0;n<count;n++){
      const style=bytes[cursor],flags=bytes[cursor+1]
      cursor+=4+(flags&64?3:0)+(flags&128?3:0)
      const vertices=read(),faces=read(),base=cursor
      cursor+=6*vertices
      for(let f=0;f<faces;f++){
        const tag=read(),len=3+(tag>>4),roof=(tag&1)&&style!==12
        if(tag&4)cursor++
        for(let k=0;k<len;k++){
          const index=base+4*read()
          if(!roof)continue
          const x=u+96+view.getInt16(index,true)*.02,y=v+96+view.getInt16(index+2,true)*.02
          if(k)path.lineTo(x,y)
          else path.moveTo(x,y)
        }
        if(roof)path.closePath()
        if(tag&2)for(let k=read();k>0;k--)read()
      }
    }
  }
  if(blocks.size>=72)blocks.delete(blocks.keys().next().value)
  blocks.set(key,path)
  return path
}

export function geography(ctx,w,h,{x,y,z},rails=true,access=false){
  const u=x*1000+x0,v=y*1000+z0,scale=z/1000
  ctx.save()
  ctx.translate(w/2-u*scale,h/2-v*scale)
  ctx.scale(scale,scale)
  if(z<165){
    relief??=regional()
    const step=terrain.step*4
    ctx.globalAlpha=clamp((165-z)/165)
    ctx.drawImage(relief,terrain.origin[0]-step/2,terrain.origin[1]-step/2,
      relief.width*step,relief.height*step)
  }
  if(z>145){
    const a=w/(2*scale),b=h/(2*scale),visible=[]
    for(let i=Math.floor((u-a)/size);i<=(u+a)/size;i++){
      for(let j=Math.floor((v-b)/size);j<=(v+b)/size;j++){
        const key=i+','+j
        if(roads[key])visible.push(streetTile(key,i*size,j*size))
      }
    }
    ctx.globalAlpha=(access?.84:rails?.61:.35)*clamp((z-145)/135)
    for(const [i,[colour,width]] of layers.entries()){
      ctx.fillStyle=ctx.strokeStyle=colour
      ctx.lineWidth=Math.max(1/scale,width)
      for(const paths of visible)if(paths[i]){
        if(width)ctx.stroke(paths[i])
        else ctx.fill(paths[i],'evenodd')
      }
    }
    if(!rails&&z>500){
      ctx.globalAlpha=.72*clamp((z-500)/540)
      ctx.fillStyle=access?'#334d60':'#203447'
      for(let i=Math.floor((u-a-84)/size);i<=(u+a+84)/size;i++){
        for(let j=Math.floor((v-b-84)/size);j<=(v+b+84)/size;j++)ctx.fill(footprints(i+','+j,i,j))
      }
    }
    // A quiet reference for the individual yard and platform tracks. Use
    // the simulator's spatial index, without building any of the 3D meshes.
    if(rails&&z>335){
      const graph=getRailGraph(),tile=railTileSize
      ctx.globalAlpha=.54*clamp((z-335)/220)
      ctx.strokeStyle='#638196';ctx.lineWidth=1.1/scale
      ctx.beginPath()
      for(let i=Math.floor((u-a-16)/tile);i<=(u+a+16)/tile;i++){
        for(let j=Math.floor((v-b-16)/tile);j<=(v+b+16)/tile;j++){
          for(const {edge,first,last} of graph.ranges(i,j)||[]){
            ctx.moveTo(...edge.points[first])
            for(let k=first+1;k<=last;k++)ctx.lineTo(...edge.points[k])
          }
        }
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}
