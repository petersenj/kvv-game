import { S } from '../rendering/geometry.js'

// The Karlsruhe platform fence with solid grey panels, shared by the tram
// platforms and the surveyed platforms of the Albtalbahn. The caller passes
// point(s,h,u): metres along the fence, above the deck, and towards the train.
const steel=0x94a2a9,slate=0x52636c
export const fencePitch=1.53

function slab(b,point,[a,c],[low,high],[back,front],colour,finish){
  const q=(s,h,u)=>point(s,h,u)
  b.quad(q(a,low,back),q(a,high,back),q(a,high,front),q(a,low,front),colour,finish)
  b.quad(q(c,low,back),q(c,low,front),q(c,high,front),q(c,high,back),colour,finish)
  b.quad(q(a,low,back),q(c,low,back),q(c,high,back),q(a,high,back),colour,finish)
  b.quad(q(a,low,front),q(a,high,front),q(c,high,front),q(c,low,front),colour,finish)
  b.quad(q(a,high,back),q(c,high,back),q(c,high,front),q(a,high,front),colour,finish)
  b.quad(q(a,low,back),q(a,low,front),q(c,low,front),q(c,low,back),colour,finish)
}

export function fencePost(b,point,s){
  slab(b,point,[s-.0325,s+.0325],[0,1.046],[-.0275,.0275],slate,S.steel)
}
// One bay from post to post. Every fourth panel is a shade lighter.
export function fencePanel(b,point,a,c,index=0){
  slab(b,point,[a-.012,c+.012],[1.0095,1.0705],[-.0345,.0345],steel,S.steel)
  slab(b,point,[a,c],[.1055,.1525],[-.0265,.0265],steel,S.steel)
  slab(b,point,[a+.03,c-.03],[.1545,.9975],[-.009,.009],index%4===0?0x686b6b:0x646767,S.steel)
  slab(b,point,[a+.035,c-.035],[.937,.955],[.0085,.0215],0x85898a,S.steel)
}
// Two chains hang between posts that stand further apart.
export const chainPitch=2.4
export function fenceChain(b,point,a,c){
  const n=8
  for(const [top,sag] of [[.98,.13],[.55,.13]]){
    const at=i=>point(a+(c-a)*i/n,top-sag*4*(i/n)*(1-i/n),0)
    for(let i=0;i<n;i++)b.bar(at(i),at(i+1),.016,steel,S.steel,5)
  }
}
