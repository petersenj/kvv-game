import { S } from '../../rendering/geometry.js'
import { axis,ceilingAt } from './station-tunnel-plan.js'

// Two tiers of three tension wires support ten short tubes per side.
// Sources: https://www.ingo-maurer.com/de/projekte/stadtbahn-karlsruhe/
// https://norka.com/de/projects/stadtbahn-karlsruhe-led-beleuchtung
const cable=0x46525b, clamp=0x6a7377
const jacket=0x1e2529
const lamp=0xfffefa

function bulb(b,x,y,z,length,across=false){
  const at=(d,u=0,v=0)=>across?[x+d,y+v,z+u]:[x+u,y+v,z+d]
  const end=length*.5
  const ring=(d,r)=>Array.from({length:6},(_,i)=>at(d,r*Math.sin(i*Math.PI/3),r*Math.cos(i*Math.PI/3)))
  b.loft([ring(-end,.045),ring(end,.045)],lamp,S.light)
  for(const s of [-1,1]){
    const a=ring(s*(end+.058),.047)
    b.loft([ring(s*end,.047),a],jacket,S.rubber)
    b.fan(a,jacket,S.rubber)
  }
}

function insulated(b,x,y,z){
  b.box(x,y,z,.356,.036,.038,clamp,S.steel)
  b.bar([x-.056,y,z],[x+.056,y,z],.05,0xacc5eb,S.glass,6)
  b.bar([x-.013,y,z],[x+.013,y,z],.087,0x788cc2,S.paint,7)
}

// Rectangular fixing plates and two projecting clevises match the anchors
// visible above the last row of white stone panels.
function anchor(b,side,r,z,outward=1){
  const {at}=side
  const u=at(r-.019*outward)
  b.box(u,4.633,z,.051,.907,.318,0x53585a,S.steel)
  b.box(at(r-.047*outward),4.633,z,.014,.865,.273,0xd1d2cd,S.matte)
  for(const height of [4.368,4.907]){
    const color=0x465059
    b.box(at(r-.109*outward),height,z,.142,.118,.139,color,S.steel)
    b.box(at(r-.191*outward),height,z,.089,.057,.05,clamp,S.steel)
  }
}

function cableWall(side,d){
  let r=side.wall
  for(const a of side.flights){
    const t=(d-a.d)*a.rise/a.run
    if(t>=0&&t<=1)r=Math.min(r,a.inside-.082+a.drift*t)
  }
  for(const [v,x] of side.lifts)if(Math.abs(d-v)<1.224)r=Math.min(r,x-1.071)
  return r
}

function loop(b,x,y,z,dir){
  // A pair of narrow ribbons reads as a wire at driver distance.
  let a=[x,y,z]
  for(let i=1;i<=5;i++){
    const t=i*.2
    const c=[x+.11*Math.sin(t*Math.PI),y-.23*Math.sin(t*Math.PI),z+dir*.386*t]
    b.quad(a,c,[c[0]+.012,c[1]+.012,c[2]],[a[0]+.012,a[1]+.012,a[2]],jacket,S.rubber)
    a=c
  }
}

function rgbLamp(b,x,y,z){
  const colors=[0xff294e,0x10f18c,0x2698ff]
  b.box(x,y+.13,z,.59,.041,.08,cable,S.steel)
  for(let i=-1;i<=1;i++){
    const u=x+i*.231,v=z+(i?-.04:.101)
    b.bar([u,y+.052,v],[u,y+.16,v],.082,clamp,S.steel,8)
    b.bar([u,y-.027,v],[u,y+.052,v],.11,0xadb8ba,S.steel,8)
    b.bar([u,y-.062,v],[u,y-.027,v],.095,colors[i+1],S.light,8)
  }
}

function railSuspension(b,x,z,h,short){
  const top=Math.max(5.25,h-.08)
  b.box(x,top,z,.135,.062,.141,clamp,S.steel)
  b.box(x,(5.14+top)*.5,z,.021,top-5.14,.021,cable,S.steel)
  b.box(x,5.104,z,.145,.084,.093,cable,S.steel)
  b.box(x,4.914,z,.022,.286,.019,0x694638,S.steel)
  b.box(x,4.786,z,.193,.039,.056,cable,S.steel)
  if(short)return
  for(const s of [-1,1]){
    b.bar([x,top,z],[x+s*.696,5.24,z],.008,clamp,S.steel,4)
  }
}

// The low station at Kongresszentrum uses transverse lights and has no
// intermediate concourse. Higher halls use staggered longitudinal tubes.
export function lightRig(b,plan){
  const {sides,z,daylight}=plan
  for(let k=-7;k<=7;k++){
    const d=k*7,mid=z(d)
    const crossing=plan.bridges.some(([v,w])=>Math.abs(v-d)<w*.5)
    const h=crossing?5.67:ceilingAt(plan,d)
    const low=daylight||h<6.4
    for(const x of [0,-3.75])railSuspension(b,x,mid,h,low)
    if(daylight){
      for(const side of sides){
        const {at,wall}=side
        for(let i=0;i<5;i++){
          const zz=z(d+(i-2)*1.32)
          const u=at(i%2?3.44:4.48),y=i%2?4.47:4.99
          for(const off of [-.501,.501])b.box(u+off,(y+h)/2,zz,.013,h-y,.013,clamp,S.steel)
          bulb(b,u,y,zz,1.43,true)
          if(i%2===0){
            for(const off of [-.501,.501])b.box(at(wall-3.89)+off,(y+h+.08)/2,zz+.49,.013,h-y-.08,.013,clamp,S.steel)
            bulb(b,at(wall-3.89),y+.08,zz+.49,1.43,true)
            loop(b,u-.73,y,zz,1)
          }
        }
        if(k%2===0){
          rgbLamp(b,at(3.92),4.34,mid)
          b.box(at(3.92),(4.47+h)*.5,mid,.014,h-4.47,.014,clamp,S.steel)
        }
      }
      continue
    }
    for(let i=-1;i<=1;i++)for(let level=0;level<2;level++){
      const v=z(d+i*1.03)
      const y=4.368+level*.539
      // Wires kink upward before the vehicle envelope.
      for(const side of sides){
        const {at}=side
        const wall=cableWall(side,d+i*1.03)
        const n=at(wall)
        b.box((n+at(2.07))*.5,y,v,wall-2.07,.014,.013,cable,S.steel)
        if(!level)anchor(b,side,wall,v)
        b.bar([at(2.07),y,v],[at(1.38),5.24+level*.167,v],.0078,cable,S.steel,4)
        if(i!==0&&!level)insulated(b,at(2.073),y,v)
        if(!level&&i===0){
          const top=h-.025
          b.box(at(2.077),(top+y)*.5,v,.014,top-y,.015,clamp,S.steel)
          b.box(at(2.077),top,v,.101,.056,.091,clamp,S.steel)
        }
      }
      b.box(axis,5.24+level*.167,v,6.51,.013,.013,cable,S.steel)
    }
    for(const side of sides){
      const {at,location}=side
      const wall=Math.min(cableWall(side,d-1.32),cableWall(side,d+1.32),cableWall(side,d))
      // Six downlights interleaved with four above the cable net. Keep a
      // different rhythm at the two edges, even when the route is reversed.
      const shift=((k+8)*7+(location+1)*3)%10
      const count=Math.max(1,Math.min(10,Math.floor((wall-2.09)/.399)))
      for(let j=0;j<count;j++){
        const i=(j*3+shift)%10
        const level=i<6?0:1
        const offset=i%2?-.53:.53
        const x=at(2.425+j*(wall-2.903)/Math.max(1,count-1))
        const y=4.418+level*.539,v=z(d+offset)
        bulb(b,x,y,v,1.397)
        if(i%2)loop(b,x,y,v-.739*plan.forward,plan.forward)
      }
      if(k%2===0&&wall>4.28)rgbLamp(b,at(3.92),4.239,mid)
      if(!crossing&&Math.abs(k)%3===1){
        const a=at(wall-1.11)
        b.box(a,h-.018,mid+1,.81,.047,.74,0x7f888b,S.steel)
        for(let j=-4;j<=4;j++)b.box(a,h-.052,mid+1+j*.077,.75,.029,.024,0x444c4f,S.rubber)
      }
    }
  }
}

export function bayRig(b,side,z,end){
  for(let d=-46;d<51;d+=7){
    const y=4.368,v=z(d)
    let start=side.wall+.56
    for(const a of side.flights){
      const t=(d-a.d)*a.rise
      if(t<-1.2||t>a.run+1.2)continue
      const w=Array.from(a.lanes,c=>c==='e'?1.38:2.49).reduce((a,c)=>a+c,0)
      start=Math.max(start,a.inside+w+.248)
    }
    for(const off of [-1.03,0,1.03]){
      anchor(b,side,end,v+off)
      for(const row of [0,1]){
        const h=y+row*.539,k=5.1+row*.179
        b.box(side.at((start+11.91)*.5),h,v+off,11.91-start,.014,.014,cable,S.steel)
        b.bar([side.at(11.91),h,v+off],[side.at(12.54),k,v+off],.0078,cable,S.steel,4)
        b.box(side.at((12.54+16.25)*.5),k,v+off,16.25-12.54,.014,.014,cable,S.steel)
        b.bar([side.at(16.25),k,v+off],[side.at(end-.1),h,v+off],.008,cable,S.steel,4)
      }
      if(off)insulated(b,side.at(11.84),y,v+off)
      else b.box(side.at(11.91),4.985,v,.014,1.25,.014,cable,S.steel)
    }
    const count=Math.max(1,Math.min(7,Math.floor((11.91-start)/.443)))
    for(let i=0;i<count;i++){
      const x=side.at(start+.28+i*(11.35-start)/Math.max(1,count-1))
      const h=y+.05+(i%3===0?.539:0),p=v+(i%2?.53:-.53)
      bulb(b,x,h,p,1.403)
      if(i%3===0)loop(b,x,h,p+.74,-1)
    }
  }
}
