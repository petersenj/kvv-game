import * as T from 'three'
import { unzlibSync } from 'fflate'

// Three bytes encode a pair of unsigned, tile-relative 1/16 metre coordinates.
// Inflate only the currently loaded square, and release the bytes after meshing.
export function reader(encoded) {
  const packed=Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded)
    : Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
  const bytes=unzlibSync(packed)
  let i=0
  function count() {
    let n=0,shift=0,b
    do {b=bytes[i++];n|=(b&127)<<shift;shift+=7} while(b&128)
    return n
  }
  function point() {
    const x=bytes[i++],mid=bytes[i++],z=bytes[i++]
    return new T.Vector2((x+((mid&15)<<8))/16,((mid>>4)+(z<<4))/16)
  }
  function path() {
    const points=[]
    for(let n=count();n>0;n--){
      const p=point()
      if(!points.length || !p.equals(points[points.length-1]))points.push(p)
    }
    return points
  }
  const skip=n=>{i+=n}
  return {point,path,count,skip,byte:()=>bytes[i++],more:()=>i<bytes.length}
}
