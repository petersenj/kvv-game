import * as T from 'three'
import { Batch,S } from '../../rendering/geometry.js'
import { marketRoutes,armPoint,gateDistance } from './market-layout.js'
import { marketLevel } from '../../track/tunnel-grade.js'

// The west side opens directly into Kaiserstraße. The south side meets
// the lower rectangular opening at the end of the Pyramide platforms.
// The eastern bore continues under Kaiserstraße towards Kronenplatz.
const origin=[398,-685]
const point=([x,z],h)=>[x-origin[0],h,z-origin[1]]
const wallHeight=6.38
const concrete=0x757b7c,iron=0x444b51
function profile(route,d){
  const {points,metres}=route
  const i=Math.min(Math.floor(d),metres-1),t=d-i
  const [a,b]=points[i],[c,e]=points[i+1]
  const [u,v]=d===0?armPoint(route.a,gateDistance(route.a)-1):d===metres?armPoint(route.b,gateDistance(route.b)+1):points[i]
  const [w,h]=d===0?points[0]:d===metres?points[metres]:points[i+1]
  const x=a+(c-a)*t,z=b+(e-b)*t
  const norm=Math.hypot(w-u,h-v),dx=(w-u)/norm,dz=(h-v)/norm
  return (side,y,along=0)=>point([x+dx*along-dz*side,z+dz*along+dx*side],y)
}
function slab(b,at,left,right,start,end,lo,hi,color,kind){
  const ring=d=>[at(left,lo,d),at(left,hi,d),at(right,hi,d),at(right,lo,d)]
  const head=ring(start),tail=ring(end)
  b.loft([head,tail],color,kind)
  b.fan(head.reverse(),color,kind);b.fan(tail,color,kind)
}
function clearance(route,d,index){
  const p=profile(route,d)(0,0)
  let gap=Infinity
  for(let i=0;i<index;i++){
    const other=marketRoutes[i]
    for(const [x,z] of other.points)
      gap=Math.min(gap,Math.hypot(p[0]-x+origin[0],p[2]-z+origin[1]))
  }
  return gap
}
function railSet(b,route,index){
  const {metres:n}=route
  const frames=Array.from({length:n+1},(_,i)=>profile(route,i))
  const gaps=frames.map((_,i)=>clearance(route,i,index))
  for(const centre of [-1.875,1.875]){
    for(const dir of [-1,1]){
      const x=centre+.755*dir
      // At a turnout taper the diverging stock rails into the same
      // railhead. Heights differ slightly at crossing noses.
      const rail=(width,base,height,col)=>{
        const rings=frames.map((at,i)=>{
          const w=width*.5*(index===0?1:Math.min(1,gaps[i]/.18))
          const y=base+.00066*index
          return [at(x-w,y),at(x-w,y+height),at(x+w,y+height),at(x+w,y)]
        })
        b.loft(rings,col,S.steel,false)
      }
      rail(.137,-.047,.034,0x6a5246)
      rail(.047,-.019,.066,0x675246)
      rail(.078,.039,.028,0xa7aeb1)
      rail(.043,.066,.005,0xd4d8da)
    }
    for(const y of [4.76,5.092]){
      b.loft(frames.map(at=>[at(centre-.013,y),at(centre,y-.013),at(centre+.013,y),at(centre,y+.013)]),
        y<5?0x8c6a49:0x43484d,S.steel)
    }
  }
  for(let k=0;k*2/3<n;k++){
    const d=k*2/3,at=profile(route,d),gap=gaps[Math.round(d)]
    if(index&&gap<1.53)continue
    for(const c of [-1.875,1.875]){
      const h=-.035-index*.003
      slab(b,at,c-1.3,c+1.3,-.127,.127,-.159,h,0x686865,S.concrete)
      for(const side of [-1,1]){
        const x=c+side*.755
        slab(b,at,x-.166,x+.166,-.081,.081,h,h+.025,0x35373a,S.rubber)
        slab(b,at,x+.148*side-.026,x+.148*side+.026,-.036,.036,h,h+.063,0x88745d,S.steel)
      }
    }
  }
  for(let i=5;i<n-2;i+=8){
    if(index&&gaps[i]<4.9)continue
    const at=frames[i]
    for(const c of [-1.875,1.875]){
      b.bar(at(c,5.27),at(c,6.37),.023,iron,S.steel,5)
      b.bar(at(c-.58,5.21),at(c+.58,5.21),.029,iron,S.steel,5)
      b.bar(at(c,4.76),at(c,5.28),.018,iron,S.steel,5)
      b.bar(at(c,5.25),at(c,5.51),.056,0x8a624a,S.steel,7)
    }
  }
  // Motor housings stand outside the swept track, at the ends of the
  // diverging blades. The moving direction indicator belongs to the train.
  const outer=index===0?-1:1
  for(const i of [6,n-6]){
    const at=frames[i]
    slab(b,at,outer*3.47,outer*3.98,-.53,.52,-.126,.081,iron,S.steel)
    slab(b,at,outer*3.51,outer*3.94,-.462,.448,.081,.118,0xf2bc2e,S.paint)
    slab(b,at,outer*1.04,outer*3.71,-.046,.046,-.074,-.021,iron,S.steel)
  }
}
function enclosure(b,route,index){
  const n=route.metres,d=index===0?-1:1
  const edge=(i,y,offset=0)=>{
    const south=route.a==='py'?i:route.b==='py'?n-i:Infinity
    const w=4.2+.887*Math.max(0,Math.min(1,(south-5)/4))
    return profile(route,i)(d*(w-offset),y)
  }
  const ceiling=wallHeight
  const mid=(y)=>[0,y,0]
  for(let i=0;i<n;i++){
    const p=(y,u)=>edge(i,y,u),q=(y,u)=>edge(i+1,y,u)
    b.quad(p(-.52),q(-.52),q(ceiling),p(ceiling),i%6?0x62696e:0x656c70,S.tunnel)
    for(const y of [-.156,ceiling])b.fan([mid(y),p(y),q(y)],y<0?0x4b4945:concrete,y<0?S.ballast:S.tunnel)
    b.quad(p(-.16,.862),p(.20,.862),q(.20,.862),q(-.16,.862),concrete,S.concrete)
    b.quad(p(.20),p(.20,.862),q(.20,.862),q(.20),0x868988,S.concrete)
    b.quad(p(.212,.731),p(.212,.82),q(.212,.82),q(.212,.731),0xe2dfcc,S.paint)
    for(let k=0;k<6;k++){
      const y=1.48+k*.14
      b.loft([p,q].map(a=>[a(y-.04,.042),a(y-.04,.134),a(y+.04,.134),a(y+.04,.042)]),
        k===3?0x964e32:0x292d30,S.rubber,false)
    }
    if(i>2&&i<n-2&&i%4===0){
      b.bar(p(.39,.21),p(2.46,.21),.049,iron,S.steel,5)
      b.bar(p(.38,.21),p(.38,.02),.043,iron,S.steel,5)
    }
    if(i>2&&i<n-2&&i%8===0){
      const at=profile(route,i)
      slab(b,at,d*4.86,d*5.11,-.16,.16,2.4,6.42,iron,S.steel)
      slab(b,at,d*4.679,d*4.91,-1.13,1.13,3.01,3.275,iron,S.steel)
      slab(b,at,d*4.63,d*4.68,-1.03,1.03,3.044,3.193,0xf5f8ff,S.light)
      slab(b,at,d*4.52,d*4.92,-.16,.16,.53,1.01,iron,S.steel)
      slab(b,at,d*4.50,d*4.53,-.115,.115,.604,.82,0x52cf9a,S.light)
    }
  }
  // Close the floor and soffit between the wall ends at each bore.
  const end=index===0?0:n
  const at=profile(route,end)
  for(const y of [-.156,ceiling]){
    const delta=end?.05:-.05
    b.fan([mid(y),at(-5.3,y,delta),at(5.3,y,delta)],y<0?0x4b4945:concrete,y<0?S.ballast:S.tunnel)
  }
}

export function buildMarketChamber(mat){
  const group=new T.Group(),b=new Batch()
  group.name='Marktplatz · Gleisdreieck'
  group.position.set(origin[0],marketLevel,origin[1])
  for(const [i,route] of marketRoutes.entries()){
    enclosure(b,route,i)
    railSet(b,route,i)
  }
  // A low central service island and roof supports sit well inside the
  // triangular clearance. Wall and soffit dimensions are estimates.
  b.box(0,.026,0,3.4,.353,2.79,0x777d7e,S.concrete)
  for(const x of [-.88,.88]){
    b.box(x,3.222,0,.68,6.246,.969,0x848786,S.concrete)
    for(const d of [-1,1]){
      b.box(x+d*.298,1.138,0,.082,1.82,.986,0x4b5357,S.steel)
      for(let j=0;j<4;j++)b.box(x+d*.312,.648+j*.226,0,.093,.083,1.002,0xb7af87,S.paint)
      b.box(x,3.37,d*.53,.459,1.65,.094,iron,S.steel)
      b.box(x,3.37,d*.584,.277,1.57,.026,0xe8f1fa,S.light)
    }
  }
  b.box(0,6.028,0,4.323,.716,2.641,concrete,S.concrete)
  b.mesh(mat.main,group)
  return group
}
