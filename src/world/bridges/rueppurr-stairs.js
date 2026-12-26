import { S } from '../../rendering/geometry.js'

// The footbridge at Schloss Rüppurr has a staircase down to either platform.
// Both wind around a central column. Flights, landings and step counts are
// mapped (© OpenStreetMap contributors, ODbL 1.0, 2026-12-26). Every flight
// runs upwards. Widths, landing depths and the steelwork are estimates.
export const bridgeStairs=[
  {tile:[2,13],width:1.6,steps:13,top:[384.75,2499.57],flights:[ // northbound
    [383.7,2492.3,384.88,2499.25],[386.86,2498.92,385.8,2492.62],[383.64,2492.98,384.75,2499.57]]},
  {tile:[1,13],width:1.9,steps:10,ramp:true,top:[371.92,2507.01],flights:[ // southbound
    [374.62,2506.66,376.06,2513.34],[373.68,2513.83,372.36,2507.33],
    [375.09,2506.78,376.5,2513.64],[373.43,2514.27,371.92,2507.01]]}
]
const size=192,datum=11.3,foot=.023
const steel=0x9ca8ac,frame=0x475c63,concrete=0xa7a8a1

// The street survey has no height for the two short decks between the bridge
// and the stairs. They continue level with the bridge.
const stubs=[[371.92,2507.01,-7.16],[384.75,2499.57,-7.27]]
export function fitBridgeStairs(ctx,points){
  if(ctx.iz!==13||ctx.ix<1||ctx.ix>2)return
  const a=points[0],c=points.at(-1)
  if(Math.hypot(a.x-c.x,a.y-c.y)>3)return
  for(const [x,z,drop] of stubs){
    if(![a,c].some(p=>Math.hypot(ctx.ix*size+p.x-x,ctx.iz*size+p.y-z)<.2))continue
    for(const p of points)p.drop=drop
  }
}
const deckHeight=([x,z])=>foot-stubs.find(s=>s[0]===x&&s[1]===z)[2]

// Heights above the road datum at the lower and upper end of each flight.
export function stairLevels(stair){
  const rise=(deckHeight(stair.top)-foot)/stair.flights.length
  return stair.flights.map((_,i)=>[foot+i*rise,foot+(i+1)*rise])
}

function railing(b,p,q){
  const length=Math.hypot(q[0]-p[0],q[2]-p[2])
  if(length<.1)return
  const on=(t,h)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+h,p[2]+(q[2]-p[2])*t]
  const n=Math.max(1,Math.round(length/1.2))
  for(let i=0;i<=n;i++)b.bar(on(i/n,-.2),on(i/n,1.02),.028,frame,S.steel,4)
  for(const h of [.2,.47,.74,1.02])b.bar(on(0,h),on(1,h),h>1?.03:.015,steel,S.steel,5)
}

function flight(b,at,f,width,steps,ramp,[low,high]){
  const half=width/2,length=f.length,tread=length/steps,rise=(high-low)/steps
  for(let i=0;i<steps;i++){
    const h=low+(i+1)*rise,s=i*tread,t=s+tread
    b.quad(at(f,-half,h-rise,s),at(f,half,h-rise,s),at(f,half,h,s),at(f,-half,h,s),0x6e777c,S.concrete)
    b.quad(at(f,-half,h,s),at(f,half,h,s),at(f,half,h,s+.045),at(f,-half,h,s+.045),0xeceadb,S.concrete)
    b.quad(at(f,-half,h,s+.045),at(f,half,h,s+.045),at(f,half,h,t),at(f,-half,h,t),concrete,S.concrete)
  }
  b.quad(at(f,-half,low-.2,0),at(f,half,low-.2,0),at(f,half,high-.2,length),at(f,-half,high-.2,length),0x76838a,S.concrete)
  for(const d of [-half,half]){
    b.quad(at(f,d,low-.22,0),at(f,d,low+rise+.05,0),at(f,d,high+rise*.3+.05,length),at(f,d,high-.22,length),frame,S.steel)
    railing(b,at(f,d,low+rise*.5,0),at(f,d,high,length))
  }
  if(!ramp)return
  // Two strips for the wheels of a pram, on either side of the middle rail.
  for(const d of [-.62,-.18])b.quad(at(f,d,low+rise,0),at(f,d+.2,low+rise,0),
    at(f,d+.2,high+rise*.2,length),at(f,d,high+rise*.2,length),0xc3c3ba,S.concrete)
  railing(b,at(f,.15,low+rise*.5,0),at(f,.15,high,length))
}

export function addBridgeStairs({b,ix,iz}){
  for(const stair of bridgeStairs){
    if(stair.tile[0]!==ix||stair.tile[1]!==iz)continue
    const {width,steps,ramp}=stair,half=width/2,depth=width*.8
    const levels=stairLevels(stair)
    const at=(f,a,y,s)=>[f.x+f.dx*s-f.dz*a-ix*size,y,f.z+f.dz*s+f.dx*a-iz*size]
    const flights=stair.flights.map(([x,z,u,v])=>{
      const length=Math.hypot(u-x,v-z)
      return {x,z,u,v,length,dx:(u-x)/length,dz:(v-z)/length}
    })
    flights.forEach((f,i)=>flight(b,at,f,width,steps,ramp,levels[i]))
    // Mean of the lower turns, in the well between the flights.
    const [f,g]=flights
    const cx=(f.x+f.u+g.x+g.u)/4-ix*size,cz=(f.z+f.v+g.z+g.v)/4-iz*size
    const top=levels.at(-1)[1]
    b.bar([cx,-.1,cz],[cx,top-.1,cz],.17,0x9a9d98,S.concrete,12)
    for(let i=1;i<flights.length;i++){
      const p=flights[i-1],q=flights[i],y=levels[i][0]
      // Which side of the arriving flight does the next one leave from?
      const side=Math.sign((q.z-p.v)*p.dx-(q.x-p.u)*p.dz)
      const far=side*((q.z-p.v)*p.dx-(q.x-p.u)*p.dz)+half
      const next=(q.x-p.u)*p.dx+(q.z-p.v)*p.dz
      const on=(a,h,s)=>at(p,side*a,h,p.length+s)
      const ring=[[-half,0],[far,next],[far,Math.max(next,0)+depth],[-half,Math.max(next,0)+depth]]
      const plate=(h,c,m)=>b.quad(...ring.map(([a,s])=>on(a,h,s)),c,m)
      plate(y,0xb6b8af,S.concrete)
      plate(y-.22,0x76838a,S.concrete)
      ring.forEach(([a,s],j)=>{
        const [c,t]=ring[(j+1)%4]
        b.quad(on(a,y-.24,s),on(a,y+.05,s),on(c,y+.05,t),on(c,y-.24,t),frame,S.steel)
        // The inner edge is open to both flights and closed over the well.
        if(j)railing(b,on(a,y,s),on(c,y,t))
      })
      railing(b,on(half,y,0),on(far-width,y,next))
      const end=ring[2][1]
      b.bar([cx,y-.32,cz],on((far-half)/2,y-.32,end-.1),.1,frame,S.steel,4)
      for(const a of [-half+.12,far-.12]){
        const [x,,z]=on(a,0,end-.12)
        b.bar([x,-.1,z],[x,y-.2,z],.075,frame,S.steel,8)
      }
    }
  }
}
