// The Enz height raster contains bits of the bridge decks. The sections
// below use mapped banks and water levels interpolated from the adjacent
// open channel. Coordinates are [south, west bank, east bank, height] in m.
const enz=[
  [27915,10898,10920,318.2],[27940,10884,10903,318.35],
  [27960,10872,10890,318.45],[27970,10865.5,10879,318.5],
  [27990,10853,10865.5,318.55],[28000,10848.5,10860,318.65],
  [28014,10845.5,10857,318.8],[28030,10847,10857,319],
  [28050,10853,10862.5,319.2],[28098,10870.5,10880,319.7],
  [28140,10881,10891,320],[28170,10887,10896,320.2],
  [28190,10891,10901,320.35],[28210,10897,10906.5,320.55],
  [28230,10904,10913.5,320.8],[28260,10916,10926,321],
  [28288,10928,10938,321.3]
]
const limit=t=>Math.max(0,Math.min(1,t))
const blend=(a,b,t)=>a+(b-a)*limit(t)

// Share one incline between the hillside approaches and their foundations.
// Leave a level landing where the road surface and rails meet.
export const bank=[10863.5625,27948.9375,320.96],bridge=[10872.9375,27957.25,321.16]
export const approaches=[
  {from:bank,to:[10816.75,27936.8125,329.29],width:3.9,
    via:[[10852.125,27943.125],[10844.5,27940.625],[10829.375,27938.25]]},
  {from:[10895.875,28226.5625,323.46],to:[10865.5625,28236.0625,330.42],flat:2.7,width:4.75},
  {from:bank,to:[10913.125,27859.75,320.57],width:3.9,valley:true},
  {from:[10866.75,28235.6875,330.14],to:[10875.375,28259.4375,325.52],width:4.75},
  {from:bridge,to:[10885,27968.0625,322.14],width:3.9,deck:true},
  {from:[10888.75,28189.375,322.98],to:[10901.0625,28186.125,323.04],width:3.9,deck:true}
]
export function approachHeight({from:a,to:b,flat=0,valley},x,z){
  const u=b[0]-a[0],v=b[1]-a[1],length=Math.hypot(u,v)
  const s=((x-a[0])*u+(z-a[1])*v)/length
  if(valley)return s<62?blend(a[2],320.16,s/62):blend(320.16,b[2],(s-62)/(length-62))
  return blend(a[2],b[2],(s-flat)/(length-flat))
}

export function wildbadGround(grid,ix,iz,n){
  // Use world coordinates on both copies of a shared tile edge.
  const shape=(i,target,t,lowerOnly)=>{
    if(t<=0)return
    const h=11.3-.05*grid[i]
    if(!lowerOnly||h>target)grid[i]=Math.round((11.3-blend(h,target,t))*20)
  }
  for(let row=0;row<n;row++){
    const z=iz*192+2*row
    const i=enz.findIndex(p=>p[0]>=z)
    if(i<=0)continue
    const a=enz[i-1],b=enz[i],f=(z-a[0])/(b[0]-a[0])
    const west=blend(a[1],b[1],f),east=blend(a[2],b[2],f),water=blend(a[3],b[3],f)
    const fade=limit(Math.min(z-enz[0][0],enz.at(-1)[0]-z)/14)
    for(let col=0;col<n;col++){
      const x=ix*192+2*col,index=row*n+col
      shape(index,water,limit(Math.min(x-west,east-x)*.5)*fade,true)
    }
  }
  // Where roads meet, a higher approach must not cover the lower one.
  const ceilings=new Map()
  for(const approach of approaches){
    const {from,to,via=[],width,deck}=approach
    const points=[from,...via,to]
    for(let i=1;i<points.length;i++){
      const [x0,z0]=points[i-1],[x1,z1]=points[i],u=x1-x0,v=z1-z0
      const r=width+4
      for(let row=0;row<n;row++){
        const z=iz*192+2*row
        if(z<Math.min(z0,z1)-r||z>Math.max(z0,z1)+r)continue
        for(let col=0;col<n;col++){
          const x=ix*192+2*col
          const t=limit(((x-x0)*u+(z-z0)*v)/(u*u+v*v))
          const distance=Math.hypot(x-x0-t*u,z-z0-t*v)
          if(distance>=r)continue
          const index=row*n+col,floor=approachHeight(approach,x,z)-.11
          const weight=(r-distance)/2.5
          if(!deck&&!approach.valley&&t>0&&t<1)shape(index,floor,weight,false)
          if(weight>=1)ceilings.set(index,Math.min(floor,ceilings.get(index)??Infinity))
          else shape(index,floor,weight,true)
        }
      }
    }
  }
  for(const [index,level] of ceilings)shape(index,level,1,true)
}
