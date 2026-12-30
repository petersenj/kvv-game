import { S,tint } from '../../rendering/geometry.js'
import { reliefDrop } from '../terrain/relief.js'
import { coping } from './underpass-stairs-layout.js'

const size=192,datum=11.3,path=.023
const tread=.3,rest=1.3,riser=.17,parapet=.12
const concrete=0xb5b3a9,floor=0xbeb9ac,cap=0xc4c2b8,steel=0x899490,frame=0x596566

// Height above the road datum at the foot and the head, and every riser as
// [distance, lower edge, upper edge]. A flight has 18 risers at most
// (DIN 18065), so 20 mapped steps are two flights with a landing.
export function stairSteps(well,y){
  const low=y-datum+path,high=path-reliefDrop(well.u,well.v)
  const count=well.steps||Math.max(2,Math.round((high-low)/riser))
  const flights=Math.ceil(count/18),rise=(high-low)/count
  const depth=Math.min(tread,(well.length-well.cover-1-(flights-1)*rest)/(count-flights))
  const steps=[]
  let s=well.length
  for(let i=count;i>0;i--){
    steps.unshift([s,low+(i-1)*rise,low+i*rise])
    s-=i>1&&(count-i+1)%Math.ceil(count/flights)===0?rest:depth
  }
  return {low,high,steps}
}

function railing(b,points){
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i],n=Math.max(1,Math.round(Math.hypot(q[0]-p[0],q[2]-p[2])/1.3))
    const on=(t,h)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+h,p[2]+(q[2]-p[2])*t]
    for(let k=i>1?1:0;k<=n;k++)b.bar(on(k/n,-.05),on(k/n,1),.024,frame,S.steel,5)
    for(const h of [.25,.5,.75,1])b.bar(on(0,h),on(1,h),h===1?.028:.013,steel,S.steel,h===1?6:4)
  }
}

export function addStairwell(ctx,row,{well,side,y},height){
  const {b}=ctx,{half,length,cover}=well
  const wall=side>0?row.right:-row.left
  const at=(s,h,a)=>{const [x,z]=well.at(s,a);return [x-ctx.ix*size,h,z-ctx.iz*size]}
  const {low,high,steps}=stairSteps(well,y)
  const ceiling=y-datum+height
  const level=(s,h,to,a,z,color,m=S.concrete)=>b.quad(at(s,h,a),at(s,h,z),at(to,h,z),at(to,h,a),color,m)
  // The covered start of the passage, then the floor up to the first step.
  level(wall,low,cover,-half,half,tint(floor,.68),S.asphalt)
  level(cover,low,steps[0][0],-half,half,floor,S.asphalt)
  // The walls of the passage are chamfered below its ceiling.
  level(wall-.15,ceiling,cover,-half,half,0x686b68)
  steps.forEach(([s,from,to],i)=>{
    const end=steps[i+1]?.[0]??length+coping
    b.quad(at(s,from,-half),at(s,from,half),at(s,to,half),at(s,to,-half),0x85857e,S.concrete)
    level(s,to,s+.045,-half,half,0xdedbcf)
    level(s+.045,to,end,-half,half,concrete)
  })
  // The walls stand on the floor of the passage and end above the ground
  // on their outer side.
  const n=Math.ceil((length-cover)/1.5)
  const rims=[-1,1].map(d=>Array.from({length:n+1},(_,i)=>{
    const s=cover+(length-cover)*i/n
    const drop=Math.min(reliefDrop(...well.at(s,d*half)),reliefDrop(...well.at(s,d*(half+coping))))
    return [s,parapet-drop]
  }))
  for(const [j,d]of [-1,1].entries()){
    const inner=d*half,outer=d*(half+coping),rim=rims[j]
    b.quad(at(wall,low-.1,inner),at(wall,ceiling,inner),at(cover,ceiling,inner),at(cover,low-.1,inner),tint(concrete,.72),S.concrete)
    for(let i=1;i<rim.length;i++){
      const [s,h]=rim[i-1],[t,k]=rim[i]
      b.quad(at(s,low-.1,inner),at(s,h,inner),at(t,k,inner),at(t,low-.1,inner),concrete,S.concrete)
      b.quad(at(s,h,inner),at(s,h,outer),at(t,k,outer),at(t,k,inner),cap,S.concrete)
      b.quad(at(s,h,outer),at(s,h-.45,outer),at(t,k-.45,outer),at(t,k,outer),concrete,S.concrete)
    }
    const [s,h]=rim.at(-1)
    b.quad(at(s,h,inner),at(s,h,outer),at(s,h-.45,outer),at(s,h-.45,inner),concrete,S.concrete)
    // handrail=yes: along the wall, parallel to the steps.
    const nosing=[[steps[0][0]-.3,low]]
    steps.forEach(([s,,to],i)=>{
      const before=i?s-steps[i-1][0]:0,after=(steps[i+1]?.[0]??s+.3)-s
      if(!i||i===steps.length-1||before>.5||after>.5)nosing.push([s,to])
      if(after>.5&&i<steps.length-1)nosing.push([steps[i+1][0]-tread,to])
    })
    const rail=nosing.map(([s,h])=>at(s,h+.88,d*(half-.07)))
    for(let i=1;i<rail.length;i++)b.bar(rail[i-1],rail[i],.022,steel,S.steel,6)
    for(const [s,h]of nosing)b.bar(at(s,h+.88,d*(half-.07)),at(s,h+.84,inner),.012,frame,S.steel,4)
  }
  // The headwall over the passage, with the railing around three sides.
  const [l,r]=rims.map(rim=>rim[0][1])
  const out=half+coping
  b.quad(at(cover,ceiling,-half),at(cover,l,-half),at(cover,r,half),at(cover,ceiling,half),concrete,S.concrete)
  b.quad(at(cover,l,-out),at(cover-coping,l,-out),at(cover-coping,r,out),at(cover,r,out),cap,S.concrete)
  b.quad(at(cover-coping,l,-out),at(cover-coping,l-.45,-out),at(cover-coping,r-.45,out),at(cover-coping,r,out),concrete,S.concrete)
  for(const [d,h]of [[-out,l],[out,r]])
    b.quad(at(cover,h,d),at(cover-coping,h,d),at(cover-coping,h-.45,d),at(cover,h-.45,d),concrete,S.concrete)
  const middle=half+coping/2,back=cover-coping/2
  const line=(rim,a)=>[at(back,rim[0][1],a),...rim.slice(1).map(([s,h],i)=>at(i===rim.length-2?s-.05:s,h,a))]
  railing(b,line(rims[0],-middle))
  railing(b,line(rims[1],middle))
  railing(b,[at(back,l,-middle),at(back,r,middle)])
  return high
}
