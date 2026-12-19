import { S } from '../../rendering/geometry.js'
import { lift,mix } from './river-bridges-shapes.js'

// Coordinates in the current structure's local frame, from low to high.
// The optional flat portion between the flights stays at constant height.
export function flight(b,low,high,count,width,colour=0x465059,dense=true){
  const dx=high[0]-low[0],dz=high[2]-low[2],len=Math.hypot(dx,dz)
  const dy=(high[1]-low[1])/count
  const p=(u,v,h=0)=>{
    const [x,y,z]=mix(low,high,u)
    return [x-dz*v/len,y+h,z+dx*v/len]
  }
  const w=width*.5
  for(let i=0;i<count;i++){
    const u=i/count,v=(i+1)/count
    // A flat tread, riser and two dark side faces. The sloping beam
    // below closes the soffit without covering the front of the steps.
    b.quad(p(u,-w,dy),p(u,w,dy),p(v,w),p(v,-w),0xaba9a2,S.concrete)
    b.quad(p(u,-w),p(u,w),p(u,w,dy),p(u,-w,dy),0x727574,S.concrete)
    b.quad(p(u,-w,.006+dy),p(u,w,.006+dy),p(u+.107/count,w,.006+dy*.893),
      p(u+.107/count,-w,.006+dy*.893),0xd6d2c3,S.concrete)
  }
  b.member(lift(low,-.133),lift(high,-.133),width+.102,.261,0x69716e,S.concrete)
  for(const d of [-1,1]){
    const x=(w+.009)*d
    const a=p(0,x,.121),c=p(1,x,.121)
    b.member(lift(a,-.187),lift(c,-.187),.091,.512,colour)
    b.rails(a,c,colour,{height:.977,pitch:1.591,dense,bottom:false})
    b.member(p(0,x-.097*d,.864),p(1,x-.097*d,.864),.044,.053,0x909a9d)
  }
}
