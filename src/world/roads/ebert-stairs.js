// The two flights of stairs from the bus platforms at Ebertstraße down to
// the footpath below the street, with 24 and 25 steps.
// © OpenStreetMap contributors, 2026-12-25, ODbL 1.0 (ways 49996075,
// 49996076, 131578820, 131578822). The northern flight is moved by up to
// 0.8 m so it clears the lane beside it. Width and railings are estimated.
import {S,tint} from '../../rendering/geometry.js'

const flights=[
  {from:[-214.6,974.4],to:[-204.4,975.7],steps:24,side:-201.15},
  {from:[-215.8,982.75],to:[-205.7,984.05],steps:25,side:-202.17}
]
const top=11.75,floor=7.73,half=.92,wall=.12,ceiling=2.55
const wells=flights.map(({from:[x,z],to:[u,v],steps,side})=>{
  const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
  // Where the axis meets the western wall of the passage.
  const meet=(side-x)/dx
  return {x,z,dx,dz,length,steps,meet,middle:z+meet*dz}
})
const here=ctx=>ctx.ix===-2&&ctx.iz===5
const near=(ctx,p,x,z)=>Math.hypot(ctx.ix*192+p.x-x,ctx.iz*192+p.y-z)<.15

// Both flights are also part of the footpath network at street level.
export function flatEbertStairs(ctx,kind,points){
  return here(ctx)&&kind===36&&points.length===2&&
    [[-214.6,973.6,-204.4,974.9],[-215.9,982.75,-205.7,984.1]].some(([x,z,u,v])=>
      near(ctx,points[0],x,z)&&near(ctx,points[1],u,v))
}

// The southern carriageway widens to 12 m about its axis and would cover the
// stairs. Its northern kerb continues in line with the sections either side.
export function fitEbertRoad(ctx,kind,width,points){
  if(!here(ctx))return
  if(kind===32&&width===12&&near(ctx,points[0],-217.7,986.8))return {width:8.6,shift(path){
    const a=points[0],b=points.at(-1),l=Math.hypot(b.x-a.x,b.y-a.y),dx=(b.x-a.x)/l,dz=(b.y-a.y)/l
    for(const p of path){p.x-=1.7*dz;p.y+=1.7*dx}
  }}
  const by=kind===43&&(near(ctx,points[0],-207.6,984.6)?2.7:near(ctx,points[0],-208.3,989.9)?1:0)
  if(by)return {width,shift(path){for(const p of path)p.y+=by}}
}

export function ebertStairsCut(origin,n,cut){
  if(origin.x!==-384||origin.z!==960)return cut
  for(const {x,z,dx,dz,length} of wells){
    const x0=Math.floor((x-3-origin.x)/2),x1=Math.ceil((x+length+3-origin.x)/2)
    const z0=Math.max(0,Math.floor((z-3-origin.z)/2)),z1=Math.ceil((z+5-origin.z)/2)
    for(let k=z0;k<=z1;k++)for(let j=x0;j<=x1;j++)for(let t=0;t<2;t++){
      const corners=(t?[[1,0],[0,1],[1,1]]:[[0,0],[1,0],[0,1]]).map(([a,b])=>{
        const p=origin.x+2*(j+a)-x,q=origin.z+2*(k+b)-z
        return [p*dx+q*dz,q*dx-p*dz]
      })
      const range=i=>[Math.min(...corners.map(c=>c[i])),Math.max(...corners.map(c=>c[i]))]
      const [s0,s1]=range(0),[d0,d1]=range(1)
      if(s1<0||s0>length||d1<-half||d0>half)continue
      cut??=new Uint8Array((n-1)*n*2)
      cut[2*(k*n+j)+t]=1
    }
  }
  return cut
}

// Two doorways in the western wall of the passage.
export function ebertOpenings(row){
  const [x,z]=row.points[0]
  if(Math.hypot(x+201.15,z-1002.04)>.1)return
  const bounds=wells.map(w=>[w.middle-half,w.middle+half])
  return {
    split(rows){
      const result=[rows[0]]
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i]
        for(const v of bounds.flat().filter(v=>(v-a.z)*(v-b.z)<0).sort((p,q)=>(p-q)*(b.z-a.z))){
          const t=(v-a.z)/(b.z-a.z),p={...a}
          for(const key of ['x','z','s','y','nx','nz'])p[key]=a[key]+(b[key]-a[key])*t
          result.push(p)
        }
        result.push(b)
      }
      return result
    },
    at(a,b,side){
      const z=(a.z+b.z)*.5,west=Math.sign(side*(a.nx+b.nx))<0
      return west&&bounds.some(([lo,hi])=>z>lo&&z<hi)
    }
  }
}

export function addEbertStairs(ctx){
  if(!here(ctx))return
  const {b}=ctx
  for(const {x,z,dx,dz,length,steps,meet} of wells){
    const at=(s,d,h)=>[x+s*dx-d*dz-ctx.ix*192,h-11.3,z+s*dz+d*dx-ctx.iz*192]
    const run=length/steps,rise=(top-floor)/steps
    for(let i=0;i<steps;i++){
      const y=top-i*rise,low=y-rise,u=i*run,v=u+run
      const shade=1-.42*i/steps
      b.quad(at(u,-half,y),at(u,half,y),at(u,half,low),at(u,-half,low),tint(0x8c8d88,shade),S.concrete)
      b.quad(at(u,-half,low),at(v,-half,low),at(v,half,low),at(u,half,low),tint(0xb3b2aa,shade),S.concrete)
      b.quad(at(v-.05,-half,low+.004),at(v,-half,low+.004),at(v,half,low+.004),at(v-.05,half,low+.004),tint(0xe2dfd2,shade),S.concrete)
    }
    // A smooth strip beside the steps to push a bicycle.
    b.quad(at(0,half-.27,top+.01),at(length,half-.27,floor+.01),at(length,half,floor+.01),at(0,half,top+.01),0x94958f,S.concrete)
    for(const side of [-1,1]){
      const d=side*half,out=side*(half+wall)
      b.quad(at(0,d,top),at(0,d,floor),at(length,d,floor),at(length,d,top),0xa09f97,S.concrete)
      b.quad(at(0,out,top),at(0,out,11.1),at(length,out,11.1),at(length,out,top),0xa8a79f,S.concrete)
      b.quad(at(0,d,top),at(length+wall,d,top),at(length+wall,out,top),at(0,out,top),0xc1c0b7,S.concrete)
      const e=side*(half+wall*.5),n=Math.round(length/1.7)
      for(const h of [.5,1])b.bar(at(0,e,top+h),at(length,e,top+h),.026,0x707b80,S.steel,6)
      for(let i=0;i<=n;i++)b.bar(at(i*length/n,e,top),at(i*length/n,e,top+1),.024,0x59656b,S.steel,5)
      // Handrail along the flight.
      b.bar(at(.2,side*(half-.07),top+.85),at(length-.1,side*(half-.07),floor+.95),.022,0xa8b0b3,S.steel,6)
      // The short level corridor to the passage.
      b.quad(at(length,d,floor),at(length,d,floor+ceiling),at(meet,d,floor+ceiling),at(meet,d,floor),0x6f6f6a,S.concrete)
    }
    const roof=floor+ceiling
    b.quad(at(length,-half,floor),at(meet,-half,floor),at(meet,half,floor),at(length,half,floor),0x77766f,S.pavers)
    b.quad(at(length,-half,roof),at(meet,-half,roof),at(meet,half,roof),at(length,half,roof),0x4d4f4d,S.concrete)
    b.quad(at(length,-half,top),at(length,half,top),at(length,half,roof),at(length,-half,roof),0x9d9c94,S.concrete)
    b.quad(at(length,-half,top),at(length+wall,-half,top),at(length+wall,half,top),at(length,half,top),0xc1c0b7,S.concrete)
    b.quad(at(length+wall,-half-wall,top),at(length+wall,half+wall,top),at(length+wall,half+wall,11.1),at(length+wall,-half-wall,11.1),0xa8a79f,S.concrete)
    for(const h of [.5,1])b.bar(at(length+wall*.5,-half-wall*.5,top+h),at(length+wall*.5,half+wall*.5,top+h),.026,0x707b80,S.steel,6)
    // Paving in place of the terrain cells removed around the opening.
    const y=11.303,r=half+wall-.03,wide=r+2.3
    const plate=(s,t,d,e)=>b.quad(at(s,d,y),at(t,d,y),at(t,e,y),at(s,e,y),0xaaa79d,S.pavers)
    plate(-2.4,length+2.4,-wide,-r)
    plate(-2.4,length+2.4,r,wide)
    plate(-2.4,0,-r,r)
    plate(length+wall-.03,length+2.4,-r,r)
  }
}
