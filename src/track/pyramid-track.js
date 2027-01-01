import { S } from '../rendering/geometry.js'
import { baySide,bayDepth,crossing,joint,turnout,projection } from './pyramid.js'

// Local coordinates of the cut-and-cover branching chamber. Positive u
// is east of track 4. Positive d is south of the middle of the platform.
// Geometry and wheel position are driven by the same two easing curves.
export function pyramidApproach(b,from,to,stop,north){
  const sign=north?1:-1
  const projected=s=>projection(stop.pos,sign,s)
  const half=53
  const lo=Math.max(half,Math.min(projected(from),projected(to)))
  const hi=Math.min(204,Math.max(projected(from),projected(to)))
  if(hi-lo<.001)return
  const axis=u=>north?u:-3.75-u
  const at=(u,y,d)=>[axis(u),y,12+sign*d-stop.pos]
  const wall=d=>3.16+14.02*turnout(d-6)
  const span=(d,up)=>[at(-6.91,up,d),at(wall(d),up,d)]
  const loZ=at(0,0,lo)[2],hiZ=at(0,0,hi)[2]
  const maxY=6.294
  // Vault and cable conduits follow the outside of the turnout.
  b.loft([span(lo,maxY),span(hi,maxY)],0x515354,S.tunnel,false)
  b.loft([span(lo,-.48),span(hi,-.48)],0x494848,S.ballast,false)
  for(const x of [()=>-6.91,wall]){
    const face=d=>[at(x(d),-.49,d),at(x(d),maxY,d)]
    b.loft([face(lo),face(hi)],0x4b5053,S.tunnel,false)
    const inset=x(lo)<0?1:-1
    const base=d=>[at(x(d),.14,d),at(x(d)+.86*inset,.14,d),
      at(x(d)+.86*inset,-.44,d),at(x(d),-.44,d)]
    b.loft([base(lo),base(hi)],0x696b69,S.concrete,false)
    for(let i=0;i<5;i++){
      const conduit=d=>at(x(d)+.097*inset,1.81+i*.16,d)
      b.bar(conduit(lo),conduit(hi),.048,i===3?0x98603b:0x262729,S.rubber,5)
    }
    for(let d=Math.ceil(lo/6)*6;d<hi;d+=6){
      const p=at(x(d)+.193*inset,3.55,d)
      b.box(...p,.29,6.11,.22,0x535657,S.steel)
      if(d%12===0){
        const lamp=at(x(d)+.33*inset,2.978,d)
        b.box(...lamp,.143,.247,2.181,0x5b6468,S.steel)
        b.box(lamp[0]+inset*sign*.09,lamp[1],lamp[2],.067,.133,2.073,0xe9f3f5,S.light)
      }
    }
  }
  for(let d=Math.ceil(lo/8)*8;d<hi;d+=8){
    const w=wall(d)+6.91
    b.box(...at(w/2-6.91,6.136,d),w,.322,.265,0x616664,S.concrete)
    const paths=[0,-3.75]
    if(d<joint-5)paths.push(turnout(d)*baySide)
    for(const x of paths){
      b.box(...at(x,5.673,d),.024,1.16,.024,0x5d6061,S.steel)
      b.box(...at(x,5.243,d),1.051,.045,.042,0x67696a,S.steel)
      b.box(...at(x,5.049,d),.24,.386,.034,0x394049,S.steel)
    }
  }
  const link=lo>=158&&lo<198
  if(lo>=joint&&!link)return
  branchTrack(b,at,lo,hi,link)
  if(hiZ!==loZ&&[joint-1,160,197].some(d=>lo<=d&&hi>d)){
    b.box(...at(1.41,.039,(lo+hi)/2),.523,.226,.649,0x383c3d,S.steel)
    b.box(...at(1.41,.154,(lo+hi)/2),.377,.036,.448,0xdda639,S.paint)
  }
}

// The diverging track itself. The last metres of the bay inside the hall use
// the same curve as the chamber outside. at() takes the distance from track 4.
export function branchTrack(b,at,lo,hi,link=false,wires=[4.76,5.092]){
  const offset=d=>link?-crossing(d)*3.75:turnout(d)*baySide
  const y=d=>link?0:turnout(d)*bayDepth
  const coord=(d,x,h)=>at(offset(d)+x,y(d)+h,d)
  const width=d=>Math.min(1,Math.abs(offset(d))/.27,link?Math.abs(3.75+offset(d))/.27:1)
  for(const side of [-1,1]){
    const edge=(d,h,r)=>coord(d,(.755+r*width(d))*side,h)
    const rail=d=>[edge(d,-.014,-.032),edge(d,.066,-.039),
      edge(d,.071,.039),edge(d,-.014,.032)]
    b.loft([rail(lo),rail(hi)],0xa9afb4,S.steel,false)
    b.quad(edge(lo,.071,-.021),edge(hi,.071,-.021),edge(hi,.071,.021),edge(lo,.071,.021),0xc3c8cc,S.steel)
  }
  if(!link){
    const bed=d=>[coord(d,-1.86,-.43),coord(d,-1.86,-.151),coord(d,1.86,-.151),coord(d,1.86,-.43)]
    b.loft([bed(lo),bed(hi)],0x585652,S.ballast,false)
    for(let d=Math.ceil(lo*1.5)/1.5;d<hi;d+=2/3){
      if(offset(d)<.99)continue
      const length=Math.min(2.526,offset(d)+1.16)
      const mid=1.263-length/2
      b.box(...coord(d,mid,-.097),length,.117,.235,0x666766,S.concrete)
      for(const s of [-1,1])b.box(...coord(d,s*.755,-.033),.304,.049,.172,0x313336,S.rubber)
    }
  }
  for(const h of wires){
    const wire=d=>coord(d,0,h)
    b.bar(wire(lo),wire(hi),h>5?.008:.013,0x7d604b,S.steel,5)
  }
}
