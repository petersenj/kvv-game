import * as T from 'three'
import { inflateBytes } from '../../shared/packed-data.js'
import data from '../../data/terrain-data.json' with {type:'json'}

// See scripts/build-terrain.py. Indices run east, then south, starting at
// the NW sample centre. Both resolutions are on the same projected grid.
const {origin:[x0,z0],step,block,width,height,datum}=data
const columns=width/(step*block)
const coarseWidth=width/(4*step)+1,coarseHeight=height/(4*step)+1
const pages=new Int32Array(columns*height/(step*block)).fill(-1)
data.blocks.forEach((key,i)=>{pages[key]=i*block*block})
const cityRadius=2200,blendWidth=2000
const surface=11.30
let detail,horizon

function decode(encoded){
  const raw=inflateBytes(encoded),n=raw.length/3,heights=new Uint16Array(n)
  let h=0
  for(let i=0;i<n;i++){
    // The accumulator wraps at 16 bits, including for negative deltas.
    h=(h+raw[i]+(raw[n+i]<<8))&65535
    heights[i]=h
  }
  return {heights,land:raw.slice(2*n)}
}

function address(i,j){
  if(i<0||j<0||i>=width/step||j>=height/step)return -1
  const page=pages[Math.floor(j/block)*columns+Math.floor(i/block)]
  return page<0?-1:page+(j%block)*block+i%block
}
function gridHeight(i,j){
  const index=address(i,j)
  if(index>=0)return detail.heights[index]
  // Points beyond the fine rail corridor still have full regional coverage.
  horizon??=decode(data.horizon)
  const x=i/4,z=j/4,a=Math.floor(x),b=Math.floor(z),k=b*coarseWidth+a
  const h=horizon.heights,right=Math.min(k+1,b*coarseWidth+coarseWidth-1)
  const below=b<coarseHeight-1?coarseWidth:0
  return (h[k]*(1-x+a)+h[right]*(x-a))*(1-z+b)
    +(h[k+below]*(1-x+a)+h[right+below]*(x-a))*(z-b)
}

// Game metres, not above sea level. The three cuttings and the downtown
// station model must retain their common level. Elsewhere this is a filtered
// surface estimate, including vegetation, not a surveyed railway profile.
export function groundElevation(x,z){
  const r=Math.hypot(x,z)
  if(r<=cityRadius)return surface
  detail??=decode(data.detail)
  const a=Math.max(0,Math.min(width/step,(x-x0)/step))
  const b=Math.max(0,Math.min(height/step,(z-z0)/step))
  const i=Math.min(width/step-1,Math.floor(a)),j=Math.min(height/step-1,Math.floor(b))
  const fx=a-i,fz=b-j
  const h=(gridHeight(i,j)*(1-fx)+gridHeight(i+1,j)*fx)*(1-fz)
    +(gridHeight(i,j+1)*(1-fx)+gridHeight(i+1,j+1)*fx)*fz
  const t=Math.min(1,(r-cityRadius)/blendWidth)
  return surface+(h-datum)*t*t*(3-2*t)
}

const half=T.DataUtils.toHalfFloat
const heightBits=Uint16Array.from({length:2048},(_,i)=>half(i))
const forestBits=Uint16Array.from([0,.25,.5,.75,1],half)
const typeBits=Uint16Array.from([0,1,-1,0],half)
function store(pixels,index,source,i){
  const c=source.land[i]
  pixels[index]=heightBits[source.heights[i]]
  pixels[index+1]=forestBits[c>>2]
  pixels[index+2]=typeBits[c&3]
  pixels[index+3]=(c&3)===3?heightBits[1]:0
}
function texture(w,h){
  const t=new T.DataTexture(new Uint16Array(w*h*4),w,h,T.RGBAFormat,T.HalfFloatType)
  t.minFilter=t.magFilter=T.LinearFilter
  return t
}

// Keep just a moving 6 km square of the 64 m layer on the GPU. Its origin
// always lies on a sample, so updating the window never moves a ridge.
export function elevationMaps(){
  const span=97
  const local=texture(span,span),regional=texture(coarseWidth,coarseHeight)
  const center=new T.Vector2(Infinity,Infinity)
  const uniforms={
    uRegional:{value:regional},uDetail:{value:local},
    uRegionalOrigin:{value:new T.Vector2(x0,z0)},uDetailOrigin:{value:new T.Vector2()},
    uStep:{value:step},uDatum:{value:datum},uCity:{value:new T.Vector2(cityRadius,blendWidth)}
  }
  function update(x,z){
    if(Math.max(Math.abs(x-center.x),Math.abs(z-center.y))<step*7)return
    if(!Number.isFinite(center.x)){
      horizon??=decode(data.horizon)
      detail??=decode(data.detail)
      const pixels=regional.image.data
      for(let i=0;i<horizon.heights.length;i++)store(pixels,i*4,horizon,i)
      regional.needsUpdate=true
    }
    const i=Math.round((x-x0)/step),j=Math.round((z-z0)/step),halfSpan=(span-1)/2
    center.set(x0+i*step,z0+j*step)
    uniforms.uDetailOrigin.value.copy(center).addScalar(-step*halfSpan)
    const pixels=local.image.data
    for(let b=0;b<span;b++)for(let a=0;a<span;a++){
      const u=i-halfSpan+a,v=j-halfSpan+b,k=address(u,v),p=(b*span+a)*4
      if(k>=0)store(pixels,p,detail,k)
      else store(pixels,p,horizon,Math.round(v/4)*coarseWidth+Math.round(u/4))
    }
    local.needsUpdate=true
  }
  function dispose(){local.dispose();regional.dispose()}
  return {uniforms,update,dispose}
}
