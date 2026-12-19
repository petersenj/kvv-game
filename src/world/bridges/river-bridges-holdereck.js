import { S,tint } from '../../rendering/geometry.js'
import { lift,mix } from './river-bridges-shapes.js'

// Holdereck, just before the Hauler tunnel. The current bridge dates
// from 1946–47. Its rails pass between the two 4.2 m deep trusses.
// https://www.karl-gotsch.de/Monatsbruecken/2021Sep.htm
const paint=0x76886d,shade=0x52654e,plate=0x626e53
const sides=[-1,1]

function frame(b,foot){
  // The mapped footprints are the plan of the pair of steel columns,
  // rather than the size of the concrete footings below.
  const [a,c,d,e]=foot.outline
  const edge=(u,v)=>mix(u,v,.5)
  const ends=[edge(a,e),edge(c,d)]
  const at=(x,y)=>{
    const [u,v]=mix(...ends,(x+1)/2)
    return b.world(u,y,v)
  }
  const top=-1.24,base=-22.14,step=(top-base)/4
  const cross=(y,w,h,col)=>b.member(at(-1,y),at(1,y),w,h,col)
  for(const s of sides){
    b.member(at(.872*s,base),at(.872*s,top),.778,.774,paint)
    for(let i=0;i<4;i++){
      const y=top-step*i
      b.member(at(.872*s,y),at(.872*s,y-.719),.85,.85,plate)
      b.member(at(.872*s,y-.389*step),at(0,y),.234,.241,shade)
      b.member(at(.872*s,y-.61*step),at(0,y-step),.234,.241,shade)
      b.member(at(.872*s,y-.372*step),at(.872*s,y-.628*step),.874,.81,plate)
    }
    b.member(at(.872*s,base),at(.872*s,base-.75),.861,.837,shade)
  }
  for(let i=1;i<4;i++){
    cross(top-step*i,.271,.309,shade)
    b.member(at(-.157,top-step*i),at(.157,top-step*i),.443,.838,plate)
  }
  cross(top,.837,.978,shade)
  cross(base,.846,.858,shade)
  const y=b.foundation(foot.at,4,2.77,26),head=base-.46
  b.member(at(-1.26,(y+head)/2),at(1.26,(y+head)/2),2.63,head-y,0x897d6b,S.concrete)
  b.member(at(-1.3,base-.71),at(1.3,base-.71),2.773,.369,0x9a9483,S.concrete)
}

// Paired flanges and regularly spaced battens leave the visible slots
// through which the cab looks out at the Murg and the other bank.
function web(b,a,c,colour){
  const dx=c[0]-a[0],dy=c[1]-a[1],dz=c[2]-a[2]
  const f=b.bridge.frame(0),d=dx*f.b-dz*f.c
  const l=Math.hypot(dy,d)
  const off=[f.b*dy/l,-d/l,-f.c*dy/l]
  const p=(u,v)=>mix(a,c,u).map((w,j)=>w+off[j]*v)
  for(const i of sides)b.member(p(0,i*.135),p(1,i*.135),.308,.094,colour)
  const n=Math.ceil(l/.481)
  for(let i=0;i<n;i++){
    const t=(i+.5)/n
    // Both side faces of each plate, closed by the thick flanges.
    for(const k of sides){
      const corner=(u,v)=>{
        const [x,y,z]=p(u,v)
        return [x+k*.147*f.c,y,z+k*.147*f.b]
      }
      const j=.083/l
      b.quad(corner(t+j,.093),corner(t-j,.093),corner(t-j,-.093),corner(t+j,-.093),colour,S.steel)
    }
  }
}

export function holdereck(b){
  const {bridge}=b,pt=b.on(bridge),w=2.66,low=-.403,top=3.797
  const anchors=[.39,...bridge.supports.map(s=>s.at),bridge.length-.321]
  for(const foot of bridge.supports)frame(b,foot)
  for(const s of [anchors[0],anchors.at(-1)]){
    const p=(x,y)=>pt(s,x,y)
    const bottom=b.foundation(s,3.2,1.4,12.21)
    b.member(p(-3.17,(bottom-.64)/2),p(3.17,(bottom-.64)/2),1.371,-bottom-.64,0x827a69,S.concrete)
    b.member(p(-3.23,-1.055),p(3.23,-1.055),1.61,.574,0x827e72,S.concrete)
  }
  for(let j=1;j<anchors.length;j++){
    const a=anchors[j-1],c=anchors[j],n=14
    for(const i of sides){
      const x=w*i
      for(const h of [low,top]){
        b.member(pt(a,x,h),pt(c,x,h),.426,.49,paint)
        b.member(pt(a,x,h+.236),pt(c,x,h+.236),.466,.039,tint(paint,1.18))
        b.member(pt(a,x,h-.241),pt(c,x,h-.241),.459,.034,shade)
      }
      b.rails(pt(a,x-.226*i,-.102),pt(c,x-.226*i,-.102),shade,{pitch:3.49,height:1.174})
      for(let k=0;k<n;k++){
        const s=a+(c-a)*k/n,t=a+(c-a)*(k+1)/n
        const joint= k===0&&j===1
        web(b,pt(s,x,low),pt(s,x,top),joint?0xc0c6b8:paint)
        web(b,pt(s,x,k%2===0?top:low),pt(t,x,k%2===0?low:top),paint)
        b.member(pt(s,x,-.726),pt(t,-x,-.726),.129,.161,shade)
        for(const y of [low+.191,top-.193]){
          b.member(pt(s-.312,x,y),pt(s+.312,x,y),.445,.641,plate)
          for(const d of sides){
            const p=pt(s+.183*d,x-.228*i,y)
            b.member(lift(p,-.181),lift(p,.181),.067,.063,shade)
          }
        }
      }
      if(j===anchors.length-1)web(b,pt(c,x,low),pt(c,x,top),0xc0c6b8)
    }
  }
}
