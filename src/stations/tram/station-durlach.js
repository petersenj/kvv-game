import { S,canvas } from '../../rendering/geometry.js'
import { platformClock } from '../station-furniture.js'
import { trackNumber } from '../../rendering/signage.js'

function underpassBoard(){
  return canvas(896,180,(g,w,h)=>{
    g.fillStyle='#13243b';g.fillRect(0,0,w,h)
    g.fillStyle='#f9c630';g.fillRect(0,0,h,h)
    g.strokeStyle='#142231';g.lineWidth=12;g.lineJoin='miter'
    g.beginPath();g.moveTo(37,34);g.lineTo(117,114)
    g.moveTo(61,114);g.lineTo(117,114);g.lineTo(117,58);g.stroke()
    g.lineWidth=7;g.beginPath();g.moveTo(26,86)
    for(let i=0;i<4;i++){g.lineTo(26+i*30,102+i*14);g.lineTo(56+i*30,102+i*14)}
    g.stroke()
    g.textBaseline='middle'
    g.fillStyle='#f7f8f6';g.font='650 70px Inter';g.fillText('Bahnhof · Busse',213,57,w-238)
    g.fillStyle='#d5e0e9';g.font='525 45px Inter';g.fillText('Gleise 1, 2, 5, 6 und 9',216,133,w-244)
  })
}

// Karlsruhe-Durlach 11 / 12. The two 1993 roof footprints are wider than
// the platforms. Both protect a recessed stair and an upper side landing.
export function durlachCanopy(b,glass,signs,p,roof,art,shadow){
  const {at,dir,outer}=p
  const {z,length,depth,back,stair,slope}=roof
  const steel=0x899498,trim=0x39464d,edge=0x526068
  const front=back-depth,centre=back-depth*.5
  const start=z-length*.5,end=z+length*.5,h=4.025
  b.box(at(centre),h,z,depth,.187,length,0x80776e,S.steel)
  b.box(at(centre),h-.118,z,depth-.086,.058,length-.106,0xc0c3bc,S.steel)
  for(const x of [front,back]){
    b.box(at(x),h-.054,z,.072,.296,length+.084,trim,S.steel)
    b.box(at(x-.033),h+.048,z,.027,.093,length+.079,steel,S.steel)
  }
  for(const q of [start,end])b.box(at(centre),h-.051,q,depth,.28,.072,trim,S.steel)
  for(let i=1;i<depth/.645;i++)b.box(at(front+i*.645),h+.09,z,.039,.037,length-.035,0x645f56,S.steel)
  const span=(length-2.28)/5
  for(let i=0;i<=5;i++){
    const u=start+1.14+i*span
    b.box(at(centre),h-.242,u,depth-.034,.215,.159,edge,S.steel)
    b.box(at(centre),h-.351,u,depth-.018,.029,.238,trim,S.steel)
    for(const x of [outer-.108,back-.28]){
      b.box(at(x),2.021,u,.124,3.32,.154,trim,S.steel)
      b.box(at(x),.622,u,.247,.519,.263,0x777e81,S.concrete)
      b.box(at(x-.082),2.06,u,.045,3.12,.166,steel,S.steel)
      b.bar([at(x),h-1.024,u],[at(x-.92),h-.351,u],.064,edge,S.steel,5)
    }
    if(i===5)continue
    for(const x of [front+.472,back-1.127]){
      b.box(at(x),h-.226,u+span*.5,.189,.146,span-.179,trim,S.steel)
      b.box(at(x),h-.301,u+span*.5,.154,.038,span-.537,0xfff9e3,S.light)
    }
  }
  // The mapped stair on either side has 25 treads and three intermediate
  // landings. Fade the lower flight under the outer roof into the passage.
  const a=stair-7.256*slope,c=stair+7.256*slope
  const rear=z+slope*length*.5,first=z-slope*length*.5
  const x0=outer+.099,x1=outer+3.066
  const paving=(from,to)=>{
    const l=Math.abs(to-from),m=(from+to)*.5
    b.box(at(outer+1.548),-.2575,m,3.1,1.26,l,0x8c9493,S.concrete)
    b.quad([at(outer),.375,from],[at(outer+3.1),.375,from],[at(outer+3.1),.375,to],[at(outer),.375,to],0x999d9c,S.pavers)
  }
  paving(c,rear)
  paving(first,a)
  const mid=(x0+x1)*.5
  const board=(x,z,width,height,texture)=>{
    b.box(at(x),3.059,z,width+.059,height+.059,.115,trim,S.steel)
    for(const d of [-1,1]){
      b.box(at(x+d*width*.36),3.632,z,.047,.596,.059,steel,S.steel)
      signs.add(texture,[at(x),3.059,z+.065*d],width,height,d===1?0:Math.PI)
    }
    b.box(at(x),3.064-height*.5,z,width*.931,.031,.129,0xfff8d7,S.light)
  }
  board(mid,c+.42*slope,2.687,.545,underpassBoard())
  const track=trackNumber(p.ref)
  for(const v of [start+2.01,end-2.01])board(outer-1.312,v,1.624,.534,track)
  const y=t=>.369-.393*t
  for(let i=0;i<25;i++){
    const d=7.256-(i+.5)*.58
    const u=stair+d*slope,t=(i+1)/25
    const tone=Math.floor(119-93*t)*0x010101
    b.box(at(mid),y(t)-.05,u,x1-x0,.095,.581,tone,S.concrete)
    b.box(at(mid),y(t),u-.266*slope,x1-x0,.008,.034,tone+0x303235,S.concrete)
  }
  for(const x of [x0,x1]){
    b.box(at(x),.464,stair,.124,.974,14.693,0x989d9a,S.concrete)
    b.box(at(x),.971,stair,.156,.057,14.732,steel,S.steel)
    for(let i=0;i<=5;i++)b.box(at(x),1.142,stair+7.294-i*2.914,.051,.451,.052,edge,S.steel)
    b.box(at(x),1.366,stair,.069,.061,14.682,steel,S.steel)
    b.box(at(x),1.163,stair,.029,.025,14.679,edge,S.steel)
  }
  for(const x of [mid,x1-.16]){
    b.bar([at(x),1.372,c],[at(x),.157,a],.035,steel,S.steel,8)
    for(let i=0;i<6;i++)b.box(at(x),.855-i*.124,c-slope*i*2.203,.048,1.016-i*.114,.048,edge,S.steel)
  }
  b.box(at(mid),.574,a,x1-x0,.748,.149,edge,S.steel)
  b.box(at(mid),.967,a,x1-x0,.078,.164,steel,S.steel)
  // Wind screens along the back of the stair, clear above the parapet.
  for(let i=0;i<5;i++){
    const u=start+1.14+i*span
    const x=at(back-.271)
    glass.quad([x,.863,u],[x,3.594,u],[x,3.594,u+span],[x,.863,u+span],0x8b9b9e,S.window)
    for(const y of [.873,1.466,3.573])b.box(x,y,u+span*.5,.061,.041,span,steel,S.steel)
    for(let j=1;j<3;j++)b.box(x,2.24,u+j*span/3,.056,2.734,.047,edge,S.steel)
  }
  const clockZ=p.clocks[0]??stair+13.9*slope
  platformClock(b,signs,art.clock,at(front+.587),3.051,clockZ,h-.143)
  const nameZ=stair-3.85*slope
  b.box(at(outer-.207),3.114,nameZ,.098,.677,3.288,trim,S.steel)
  signs.add(art.name,[at(outer-.268),3.114,nameZ],3.174,.622,-dir*Math.PI/2)
  for(const d of [-1,1])b.box(at(outer-.212),3.671,nameZ+d*1.181,.044,.536,.053,steel,S.steel)
  shadow(at(outer-.147),z,1.331,length+.3)
}
