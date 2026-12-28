import * as T from 'three'
import {inflateBytes} from '../../shared/packed-data.js'
import {groundElevation} from './terrain-dem.js'
import data from '../../data/far-ground-data.json' with {type:'json'}

// The distant mesh uses a 32 m grid. Feed it from the same elevation samples
// as the 2 m foreground. The elevation model alone is up to 50 m off in the
// narrow valleys, so a late change to the survey moves whole hillsides.
// See scripts/build-far-ground.mjs. The complete layer is small enough to
// keep loaded and does not depend on the districts streamed by the web game.
const spacing=32,cells=6
let tiles
function survey(){
  if(tiles)return tiles
  tiles=new Map()
  const raw=inflateBytes(data.records),n=raw.length/2,record=2+cells*cells
  const at=i=>(raw[i]+256*raw[n+i])<<16>>16
  for(let p=0;p<n;p+=record){
    const heights=new Float32Array(cells*cells)
    let h=0
    for(let i=0;i<heights.length;i++){
      h+=at(p+2+i)
      heights[i]=11.30-h*.25
    }
    tiles.set(at(p)*65536+at(p+1),heights)
  }
  return tiles
}

// The survey ends a few hundred metres beside the railway, often halfway up
// a slope. Continue its correction outwards and let it fade over 256 m.
const apron=8
export const surveyRange=[1500,2950]
export function localHeights(stride){
  if(stride!==spacing)throw Error('Geländeraster und Vermessung passen nicht zusammen')
  // Leave room to travel 128 m before the window needs to move.
  const half=100,width=2*half+1,slack=4*stride
  const pixels=new Float32Array(width*width*2)
  const offsets=new Float32Array(width*width),level=new Uint8Array(width*width)
  const map=new T.DataTexture(pixels,width,width,T.RGFormat,T.FloatType)
  const origin=new T.Vector2(Infinity,Infinity)
  const around=[-1,1,-width,width]
  function update(x,z){
    if(Math.max(Math.abs(x-origin.x-half*stride),Math.abs(z-origin.y-half*stride))<=slack)return
    const a=Math.round(x/stride)-half,b=Math.round(z/stride)-half
    origin.set(a*stride,b*stride)
    pixels.fill(0);level.fill(0)
    const source=survey()
    for(let i=Math.floor(a/cells);i<=Math.floor((a+width-1)/cells);i++){
      for(let j=Math.floor(b/cells);j<=Math.floor((b+width-1)/cells);j++){
        const heights=source.get(i*65536+j)
        if(!heights)continue
        for(let dz=0;dz<cells;dz++)for(let dx=0;dx<cells;dx++){
          const col=i*cells+dx-a,row=j*cells+dz-b
          if(col<0||row<0||col>=width||row>=width)continue
          const k=row*width+col
          pixels[2*k]=heights[dz*cells+dx]
          pixels[2*k+1]=1
          level[k]=1
        }
      }
    }
    const ground=k=>groundElevation(origin.x+stride*(k%width),origin.y+stride*Math.floor(k/width))
    const inside=k=>{const c=k%width;return c>0&&c<width-1&&k>=width&&k<width*(width-1)}
    let front=[]
    for(let k=width;k<width*(width-1);k++){
      if(!level[k]||!inside(k)||around.every(d=>level[k+d]))continue
      offsets[k]=pixels[2*k]-ground(k)
      front.push(k)
    }
    // Each ring averages the corrections of the ring before it.
    for(let ring=2;ring<apron+2;ring++){
      const next=[]
      for(const k of front)for(const d of around){
        const q=k+d
        if(level[q]||!inside(q))continue
        level[q]=ring
        next.push(q)
      }
      const weight=1-T.MathUtils.smoothstep(ring-1,0,apron+1)
      for(const q of next){
        let sum=0,n=0
        for(const d of around)if(level[q+d]===ring-1&&inside(q+d)){sum+=offsets[q+d];n++}
        offsets[q]=sum/n
        pixels[2*q]=ground(q)+offsets[q]
        pixels[2*q+1]=weight
      }
      front=next
    }
    map.needsUpdate=true
  }
  return {update,uniforms:{uLocalGround:{value:map},uLocalOrigin:{value:origin}},dispose:()=>map.dispose()}
}
