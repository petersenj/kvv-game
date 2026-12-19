import * as T from 'three'
import {reliefTile} from './relief.js'

// The distant mesh uses a 32 m grid. Feed its inner rings from the same
// elevation samples as the 2 m foreground. Using the train's elevation for
// every point on a ring flattened whole valleys as the camera approached.
export function localHeights(stride){
  const half=20,width=2*half+1,step=stride/2
  const pixels=new Float32Array(width*width*2)
  const map=new T.DataTexture(pixels,width,width,T.RGFormat,T.FloatType)
  const origin=new T.Vector2(Infinity,Infinity)
  function update(x,z){
    const u=stride*(Math.round(x/stride)-half),v=stride*(Math.round(z/stride)-half)
    if(u===origin.x&&v===origin.y)return
    origin.set(u,v)
    pixels.fill(0)
    // Read each streamed 192 m square once. The sample range remains
    // inside the web loader's required district window.
    for(let i=Math.floor(u/192);i<=Math.floor((u+2*half*stride)/192);i++){
      for(let j=Math.floor(v/192);j<=Math.floor((v+2*half*stride)/192);j++){
        const grid=reliefTile(i,j)
        if(!grid)continue
        const a=(i*192-u)/stride,b=(j*192-v)/stride
        for(let dz=0;dz<192/stride;dz++)for(let dx=0;dx<192/stride;dx++){
          const col=a+dx,row=b+dz
          if(col<0||row<0||col>=width||row>=width)continue
          const k=2*(row*width+col)
          pixels[k]=11.30-grid[(dz*97+dx)*step]*.05
          pixels[k+1]=1
        }
      }
    }
    // Taper the height correction along the boundary of the DGM survey.
    for(let j=1;j<width-1;j++)for(let i=1;i<width-1;i++){
      const k=2*(j*width+i)+1
      if(pixels[k]&&(!pixels[k-2]||!pixels[k+2]||!pixels[k-2*width]||!pixels[k+2*width]))pixels[k]=.35
    }
    map.needsUpdate=true
  }
  return {update,uniforms:{uLocalGround:{value:map},uLocalOrigin:{value:origin}},dispose:()=>map.dispose()}
}
