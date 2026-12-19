import * as T from 'three'
import { random } from '../../rendering/geometry.js'

// A pair of repeatable masks for the outer crowns in the WorldCover tree
// cells. Each pair of channels stores light and coverage. Mipmaps filter
// the branches to sub-pixel sizes as they recede across the valley.
const w=1024,h=128
let atlas
function branches(){
  const pixels=new Uint8Array(w*h*4)
  const rnd=random(7145)
  for(const band of [0,2]){
    const fir=band===0
    for(let i=0;i<58;i++){
      const centre=Math.floor((i+rnd())*w/58)
      const height=Math.floor(h*(.5+.47*rnd()))
      const spread=height*(fir?.145+.089*rnd():.23+.176*rnd())
      const shade=.55+.47*rnd()
      const lean=(rnd()-.5)*8
      let left=0,right=0
      for(let y=height;y>=0;y--){
        const t=y/height
        const base=fir?Math.pow(1-t,.72):Math.sqrt(Math.max(0,1-(t-.569)**2/.187))
        const bough=fir?(1-.45*((height-y)%9)/9):1
        left=left*.64+.36*rnd()
        right=right*.64+.36*rnd()
        const l=Math.round(spread*base*bough*(.67+.55*left))
        const r=Math.round(spread*base*bough*(.67+.55*right))
        const light=shade*(.31+.5*t+.21*bough)
        const x=centre+Math.round(lean*t)
        for(let j=-l;j<=r;j++){
          const side=j/(spread+.01)
          const k=4*(y*w+((x+j+w)%w))+band
          if(Math.abs(j)>2&&rnd()<.06)continue
          pixels[k]=Math.min(255,182*light*(1+side*.24+.61*(rnd()-.5)))
          pixels[k+1]=255
        }
      }
    }
  }
  return pixels
}
export function treeline(){
  atlas??=branches()
  const map=new T.DataTexture(atlas,w,h,T.RGBAFormat)
  map.wrapS=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
