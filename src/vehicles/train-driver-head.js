import { clampToStart as clamp } from '../shared/math.js'
import {Batch,S} from '../rendering/geometry.js'
import {passengerFace} from '../passengers/passenger-face.js'


// Use the close-up portrait mesh in all three driving cabs. Only the head
// has its own transform. The jacket, arms and hands stay in the car batch.
export function driverHead(car,mat,at,kind){
  const sprint=kind==='sprint',regional=kind==='regional'
  const b=new Batch(),hair=sprint?0x372b25:regional?0x49382c:0x44332a
  const seed=sprint?259:regional?681:639
  const lids=[]
  passengerFace(b,seed,false,0xd7a37e,hair,0x293848,false,true,lids)
  for(let i=0;i<b.p.length;i+=3){
    const x=-b.p[i+2],z=b.p[i],y=b.p[i+1]-1.51
    b.p[i]=x*1.044;b.p[i+1]=y;b.p[i+2]=z
    const a=4*i/3
    if(b.attr[a+3]===S.matte)b.attr[a+3]=S.cab
    const temple=clamp((Math.abs(x)-.055)*32,0,1)
    const grey=temple*clamp((y-.062)*17,0,1)*clamp((.197-y)*22,0,1)
    // The windscreen throws soft fill light onto the driver's face.
    // Keep a cooler nape and a little variation along the temples.
    const eye=Math.max(0,1-Math.abs(Math.abs(x)-.03)*43)*Math.max(0,1-Math.abs(y-.107)*43)
    const light=1.008-.51*z+.019*Math.max(0,1-Math.abs(y-.084)*12)-.122*eye
    const sideburn=b.attr[a]<.4&&z>-.088?grey*(regional?.132:.073):0
    const beard=!sprint&&y<.086&&z<-.065?
      .224*clamp((.046+Math.abs(x)*.61-y)*61,0,1):0
    for(let j=0;j<3;j++)b.attr[a+j]=b.attr[a+j]*(light-beard)+sideburn
  }
  for(const lid of lids){lid.y=b.p[lid.i+1];lid.z=b.p[lid.i+2]}
  const head=b.mesh(mat.main,car)
  head.position.set(...at)
  const pos=head.geometry.attributes.position
  const first=lids[0]?.i??0,last=lids.at(-1)?.i??0
  let lastBlink=0
  return sim=>{
    const t=sim.time||0,v=Math.abs(sim.v||0)
    // At a stop, check the boarding side. At speed, follow the tangent a
    // short distance ahead of the cab, even as the leading bogie turns.
    const door=sim.doors??(sim.doorMode==='open'?1:0)
    const boarding=door&&v<1.5?door*(1-v/1.5)*(sim.platformSide||1):0
    const ahead=v>0&&Number.isFinite(sim.s)&&sim.track?.frame?.(sim.s+10+Math.min(16,v*.32))
    const turn=Number.isFinite(ahead?.a)?clamp(-Math.sin(ahead.a+car.rotation.y)*.71,-.257,.257):0
    const scan=boarding*(.154+.207*Math.sin(t*.92+.72))
    const glance=clamp((Math.sin(t*.56-1.6)-.928)*14,0,1)
    const yaw=turn*clamp(v/2,0,1)-scan+.016*Math.sin(t*1.56)
    head.rotation.set(-.043-.086*glance+.008*Math.cos(t*2.52),yaw,.011*Math.sin(t*1.117),'YXZ')
    head.position.y=at[1]+.002*Math.sin(t*2.19)
    // Move just the eyelids during a blink, keeping their corners fixed.
    // No geometry uploads are needed on the intervening frames.
    const phase=(t+1.73+.26*Math.sin(t*.94))%4.86
    const blink=Math.max(0,1-Math.abs(phase-2.95)/.102)
    if(blink!==lastBlink&&lids.length){
      for(const lid of lids){
        pos.array[lid.i+1]=lid.y+lid.dy*blink
        pos.array[lid.i+2]=lid.z+lid.dz*blink
      }
      pos.clearUpdateRanges()
      pos.addUpdateRange(first,last-first+3)
      pos.needsUpdate=true
      lastBlink=blink
    }
  }
}
