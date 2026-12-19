import { S } from '../../rendering/geometry.js'
import { bridgePath } from './river-bridges-data.js'
import { lift,mix } from './river-bridges-shapes.js'

// Ex-freighter Roanber. Roof, cabin and broadside proportions follow the
// aerial photograph and the quay view at Wikimedia Commons, file
// Heilbronn-theaterschiff.jpg. The hull and access pier retain their OSM
// vertices. The Neckar here is in the lower terrain layer, below the tram.
const white=0xd6d6ce,blue=0x275877,steel=0x7d8988,dark=0x343d3d
export function theatreShip(b,quay,water){
  const {outline}=quay.ship
  const axis=bridgePath([mix(outline[7],outline[12],.5),mix(outline[6],outline[0],.5)])
  const pt=b.on(axis),deck=water+1.723
  const p=(s,x,y)=>pt(s-4,x,deck+y)
  const beam=(a,c,w,h,col,mat=S.steel)=>b.member(a,c,w,h,col,mat)
  b.slab(outline,deck,2.547,white,S.paint)
  for(let i=0;i<outline.length;i++){
    const [x,z]=outline[i],[u,v]=outline[(i+1)%outline.length]
    const a=b.world(x,deck-.031,z),c=b.world(u,deck-.031,v)
    beam(a,c,.052,.167,blue)
    beam(lift(a,.178),lift(c,.178),.064,.261,steel)
    beam(lift(a,.333),lift(c,.333),.093,.094,dark)
  }
  // The wheelhouse sits at the narrow end nearest the bridge. The
  // long lower salon has round windows rather than flat shopfronts.
  beam(p(4.41,0,.648),p(7.43,0,.648),3.101,1.278,steel)
  beam(p(4.36,0,1.588),p(7.52,0,1.588),3.218,.786,0x596665,S.window)
  beam(p(4.202,0,2.034),p(7.683,0,2.034),3.44,.125,0xc2c5bd)
  beam(p(8.81,0,.134),p(32.4,0,.134),4.813,.243,0x858782)
  beam(p(11.62,0,1.36),p(32.31,0,1.36),3.374,2.287,0x4a6066,S.window)
  beam(p(8.54,0,2.568),p(33.07,0,2.568),4.625,.163,0xa9aea9)
  beam(p(12.2,0,2.695),p(31.87,0,2.695),3.915,.125,0x90999b)
  for(const d of [-1,1]){
    const x=2.411*d
    for(let i=0;i<=17;i++){
      const s=8.75+i*1.41
      beam(p(s,2.117*d,.192),p(s,2.117*d,2.508),.079,.111,0x9ca6a2)
      if(i>=2)beam(p(s,1.72*d,.218),p(s,1.72*d,2.503),.126,.111,0xb6b8ac)
    }
    for(let i=0;i<4;i++)beam(p(4.47+i*.983,1.619*d,1.1),p(4.47+i*.983,1.619*d,2.008),.081,.074,steel)
    for(const [a,c]of d>0?[[7.132,33.64]]:[[7.132,26.341],[28.161,33.64]]){
      b.rails(p(a,x,.158),p(c,x,.158),blue,{height:1.027,pitch:1.56})
      for(let i=0;i<4;i++)beam(p(a,x,.32+i*.094),p(c,x,.32+i*.094),.07,.081,0x969b96)
    }
    for(const s of [13.242,16.414,19.586,22.758,25.93,29.102,33.13]){
      b.bar(p(s,2.436*d,-.747),p(s,2.664*d,-.747),.33,0x9d9587,S.steel,16)
      b.bar(p(s,2.715*d,-.747),p(s,2.656*d,-.747),.263,0x334149,S.window,16)
      beam(p(s-.26,2.742*d,-.747),p(s+.26,2.742*d,-.747),.045,.043,0xbfbaa7)
    }
    for(const s of [6.8,30.23]){
      b.bar(p(s,x+.184*d,.235),p(s+.36,x+.294*d,-1.041),.108,0x222829,S.rubber,7)
    }
    for(const s of [3.19,7.143,33.251]){
      b.bar(p(s,d*1.499,.02),p(s,d*1.499,.439),.096,dark,S.steel)
      b.bar(p(s,d*1.499,.397),p(s,d*1.499,.477),.166,dark,S.steel)
    }
  }
  b.bar(p(3.895,0,.041),p(3.895,0,4.876),.044,0xbfc6bf,S.steel)
  beam(p(3.895,-.59,3.985),p(3.895,.59,3.985),.056,.068,white)
  b.bar(p(3.895,0,4.861),p(3.895,0,5.01),.075,0xf5ebca,S.light)
  for(const s of [14.246,25.873,31.514]){
    beam(p(s,0,2.753),p(s+.981,0,2.753),1.241,.231,white)
    for(let j=0;j<7;j++)beam(p(s+.05+j*.142,-.449,2.884),p(s+.05+j*.142,.449,2.884),.069,.037,steel)
  }
  const pier=quay.piers[0].outline
  const [a,c,d,e]=pier
  const shore=11.334-11.5-b.drop(59744.98,-15252,true)
  const side=(q,h)=>b.world(q[0],h,q[1])
  const curb=mix(a,e,.5),boat=mix(c,d,.5)
  beam(side(curb,shore),side(boat,deck+.11),1.725,.193,0x889495)
  b.rails(side(a,shore+.069),side(c,deck+.193),blue,{pitch:1.38})
  b.rails(side(e,shore+.069),side(d,deck+.193),blue,{pitch:1.38})
  const bank=[59744.98,-15252]
  beam(side(curb,shore),side(bank,shore),1.763,.165,0x888a82)
  // The concrete riverside walk is above the Neckar even when an
  // averaged ground sample at its edge falls below the waterline.
  // Shore points are from the outer ring of OSM relation 7890373.
  const rim=bridgePath([[59741.53,-15247.97],[59743.57,-15253.16],[59758,-15288.72],
    [59761.2,-15288.7],[59769.91,-15321.99]])
  const edge=b.on(rim),n=Math.ceil(rim.length/2.5),sections=[]
  for(let i=0;i<=n;i++){
    const s=i*rim.length/n
    const y=d=>{
      const {x,z,b:dx,c}=rim.frame(s)
      return -.182-b.drop(x+d*c,z+d*dx,true)
    }
    sections.push([edge(s,.04,water-.64),edge(s,.04,y(.88)),
      edge(s,2.184,y(2.184)),edge(s,2.184,water-.64)])
  }
  b.loft(sections,0xac9f87,S.concrete,false)
  for(const q of [a,e])b.bar(side(q,water-.592),side(q,shore+.258),.094,steel,S.steel,8)
  for(const [t,col]of [[0,0x9b4436],[1,0x425b93]]){
    const base=side(mix(a,e,t),shore)
    b.bar(base,lift(base,4.68),.044,white,S.steel)
    const flag=(x,y)=>[base[0]+x,base[1]+4.62-y,base[2]+.311*x]
    b.quad(flag(0,0),flag(.924,.124),flag(.661,1.291),flag(0,1.197),col)
  }
}
