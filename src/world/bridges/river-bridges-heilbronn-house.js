import { S,tint } from '../../rendering/geometry.js'
import { mix } from './river-bridges-shapes.js'

// One Man House I, island tip in Heilbronn. The south-facing round
// opening is cut through the facade and gives a view into a timber box.
// https://museen.heilbronn.de/museum-im-deutschhof/ausstellungen/museum-draussen/one-man-house.html
export function oneManHouse(b,outline,floor){
  const [a,c,d]=outline
  const o=mix(a,d,.5),w=Math.hypot(d[0]-c[0],d[1]-c[1])
  const x=(d[0]-c[0])/w,z=(d[1]-c[1])/w
  const p=(u,v,h)=>b.world(o[0]+u*x-v*z,floor+h,o[1]+u*z+v*x)
  const half=w*.498,base=2.708,mid=base+half,top=base+2*half
  const red=0xc12d26,edge=0x9ca6a8
  const beam=(a,c,width,height,col,mat=S.matte)=>b.member(a,c,width,height,col,mat)
  beam(p(-1.765,0,base*.5),p(1.765,0,base*.5),3.893,base,red)
  beam(p(-1.83,0,.088),p(1.83,0,.088),3.966,.177,0x928981,S.concrete)
  for(const s of [-1,1]){
    beam(p(s*half,-half,mid),p(s*half,half,mid),.112,2*half,red)
    beam(p(-half,0,mid+s*half),p(half,0,mid+s*half),2*half,.061,s>0?edge:0x735049)
    const seam=(i,j,a,c)=>beam(p(i,j,a),p(i,j,c),.031,.039,0x92221d)
    for(let i=0;i<30;i++){
      const u=2*(i+.5)/30-1
      seam(s*(half+.067),u*half,base,top)
      seam(u*1.74,s*1.954,.182,base)
      seam(s*1.786,u*1.937,.182,base)
      seam(u*half,-half-.064,base,top)
    }
    b.bar(p(s*(half+.042),-1.11,mid),p(s*(half+.139),-1.11,mid),.408,edge,S.steel,24)
    b.bar(p(s*(half+.129),-1.11,mid),p(s*(half+.151),-1.11,mid),.33,0xd39860,S.light,24)
  }
  beam(p(-half,-half,mid),p(half,-half,mid),.118,2*half,red)
  beam(p(-half-.14,0,top+.036),p(half+.14,0,top+.036),2*half+.204,.116,0xb7b9b8,S.steel)
  const aperture=half*.726
  for(let i=0;i<30;i++){
    const u=(2*(i+.5)/30-1)*half
    beam(p(u,-half+.128,base),p(u,-half+.128,top),.178,.122,
      tint(0xd0995b,.949+.086*Math.sin(i*17)),S.bright)
    const h=Math.abs(u)>aperture+.021?0:Math.sqrt((aperture+.021)**2-u*u)
    for(const s of [-1,1])beam(p(u,half+.018,mid+s*h),p(u,half+.018,mid+s*half),.032,.04,0x91241e)
  }
  for(const s of [-1,1]){
    // Visible interior walls and small warm lights deep inside the box.
    b.quad(p(s*(half-.13),-half,base),p(s*(half-.13),half,base),
      p(s*(half-.13),half,top),p(s*(half-.13),-half,top),0xbc8450,S.bright)
    b.bar(p(s*1.414,-half+.193,mid),p(s*1.414,-half+.428,mid),.135,0xffedb5,S.light,12)
  }
  const n=64
  const ring=(r,v,square=false)=>Array.from({length:n},(_,i)=>{
    const a=2*Math.PI*i/n,dx=Math.cos(a),dy=Math.sin(a)
    const size=square?r/Math.max(Math.abs(dx),Math.abs(dy)):r
    return p(size*dx,v,mid+size*dy)
  })
  b.loft([ring(half,half,true),ring(aperture,half)],red,S.matte)
  b.loft([ring(aperture+.032,half-.02),ring(aperture+.032,half+.608),
    ring(aperture+.065,half+.624),ring(aperture+.065,half+.721),
    ring(aperture-.106,half+.727)],edge,S.steel)
  b.loft([ring(aperture-.106,half+.727),ring(aperture-.106,half-.156)],0xebb977,S.bright)
}
