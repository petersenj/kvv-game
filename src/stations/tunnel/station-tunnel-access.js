import { S } from '../../rendering/geometry.js'
import { StationBatch } from '../station-geometry.js'
import { liftPhase } from './station-tunnel-motion.js'
import { floor,ceilingAt,stone,wallStone,acoustic,skylight } from './station-tunnel-plan.js'

const stainless=0xb3b6b7,handrail=0x303337,lining=0xe3e3df
const light=0xfffaf0,graphite=0x43484d
const tread=0xd5d1c8
const escalatorWidth=1.38,stairsWidth=2.49

function landingBatch(batch,offset){
  return new StationBatch({bend:vertices=>batch.frame.bend(vertices,()=>offset)})
}

export function tactileBranch(b,side,position,to,from=2.132){
  const {at}=side
  const mid=(at(from)+at(to))*.5
  const length=Math.abs(to-from)
  b.box(mid,.381,position,length,.007,.302,0x44484a,stone)
  for(let i=-3;i<=3;i++)b.box(mid,.389,position+i*.043,length,.009,.019,0x353942)
  const x=at(from+Math.sign(to-from)*.237)
  b.box(x,.385,position,.752,.009,.596,0x44484a,stone)
  for(let i=-5;i<=5;i++)for(let j=-4;j<=4;j++){
    const a=x+i*.064,d=position+j*.062
    b.quad([a-.018,.395,d],[a,.395,d+.018],[a+.018,.395,d],[a,.395,d-.018],0x242729)
  }
}

// A fixed stair has intermediate landings and a second continuous handrail.
// Moving stair lanes have stainless skirts and the characteristic return loop.
function fixedStairs(b,pt,start,width,run,height){
  const count=Math.ceil(height/.167)
  const landings=Math.floor((count-1)/15)
  const step=(run-landings*1.12)/count,rise=height/count
  const h=i=>floor+i*rise
  let q=0
  for(let i=0;i<count;i++){
    const t=q+step+(i%15===14&&i<count-1?1.12:0)
    const a=pt(start,h(i+1),q),c=pt(start+width,h(i+1),q)
    b.quad(pt(start,h(i),q),pt(start+width,h(i),q),c,a,0xb1aaa1)
    b.quad(a,c,pt(start+width,h(i+1),t),pt(start,h(i+1),t),tread)
    const color=i===0||i===count-1?0xf5f2ea:0xe8e5db
    b.quad(a,c,pt(start+width,h(i+1)+.003,q+.04),pt(start,h(i+1)+.003,q+.04),color)
    q=t
  }
}

function lane(b,glass,pt,start,width,run,height,moving,up,motion,baseOffset){
  if(moving){
    motion.stairs(pt,start,width,run,height,up,baseOffset)
    const plate=(a,c,y,color)=>b.quad(pt(start,y,a),pt(start+width,y,a),
      pt(start+width,y,c),pt(start,y,c),color,S.steel)
    plate(-.44,0,floor+.015,0x9ca5a8)
    plate(-.078,0,floor+.019,0xfabf20)
    plate(run-.069,run,floor+height+.019,0xfabf20)
  }else fixedStairs(b,pt,start,width,run,height)
  for(const s of [-1,1]){
    const r=start+(s===-1?0:width)
    const link=(y,radius,color,material)=>b.bar(pt(r,floor+y,-.05),pt(r,floor+y+height,run),radius,color,material,6)
    if(!moving){
      link(.944,.035,stainless,S.steel)
      link(.919,.013,light,S.light)
      link(.694,.018,stainless,S.steel)
      for(let j=0;j<=4;j++){
        const d=run*j*.25,y=floor+height*j*.25
        b.bar(pt(r,y,d),pt(r,y+.935,d),.023,stainless,S.steel,5)
      }
      continue
    }
    const panel=(batch,low,high,color,material)=>{
      batch.quad(pt(r,floor+low,0),pt(r,floor+high,0),
        pt(r,floor+height+high,run),pt(r,floor+height+low,run),color,material)
    }
    panel(b,-.12,.28,stainless,S.steel)
    panel(glass,.257,.967,0x8097a0,S.window)
    link(.274,.047,stainless,S.steel)
    link(.304,.016,light,S.light)
    link(.973,.042,handrail,S.rubber)
    for(let i=0;i<7;i++){
      const point=k=>pt(r,floor+.705+.258*Math.cos(k*Math.PI/7),-.06-.276*Math.sin(k*Math.PI/7))
      b.bar(point(i),point(i+1),.043,handrail,S.rubber,6)
    }
    const [x,,z]=pt(r,floor,0)
    b.box(x,.752,z,.161,.738,.32,stainless,S.steel)
    b.box(x,1.05,z,.157,.211,.326,graphite,S.rubber)
    b.bar(pt(r,1.05,-.161),pt(r,1.05,-.18),.039,up?0x45ff96:0xff2e32,S.light,10)
  }
}

export function staircase(b,glass,plan,side,a,shadow,motion){
  const {z,daylight}=plan,{at}=side
  const {d,rise,lanes,inside,run,drift}=a
  const widths=Array.from(lanes,c=>c==='e'?escalatorWidth:stairsWidth)
  const width=widths.reduce((x,y)=>x+y,0)+.16
  const baseOffset=side.bay&&inside>side.wall?0:side.profile.height(z(d))-floor
  const upperHeight=daylight?6.74:6.19
  const height=upperHeight-baseOffset
  const pt=(r,y,q)=>[at(inside+r+drift*Math.max(0,q)/run),y,z(d+rise*q)]
  const outer=Math.max(inside+width+.13,side.wall+.18)
  const rear=-3.44
  const start=z(d+rise*rear),end=z(d+rise*run)
  const column=ceilingAt(plan,d)
  // Tile the entrance recess outside the main hall. Leave the first metres
  // next to the vehicle continuous, including at the diagonal entrances.
  if(!side.bay){
    b.quad([at(side.wall),floor,start],[at(outer),floor,start],
      [at(outer),floor,end],[at(side.wall),floor,end],0xe8e6e2,stone)
    const l=outer-side.wall
    b.box(at(side.wall+l*.5),2.29,start,l,3.83,.15,0xd3cfc6,wallStone)
    b.box(at(outer),2.29,(start+z(d))*.5,.18,3.83,Math.abs(rear),0xaba7a0,S.concrete)
    b.box(at(side.wall+l*.5),4.132,(start+z(d))*.5,l,.144,-rear,0x9e9a93,S.concrete)
    // Narrow flights can stop short of the exterior wall. Close the return
    // alongside the steps without continuing a wall across the entrance.
    const gap=outer-inside-width
    b.box(at(outer-gap*.5),2.238,z(d),gap+.016,3.79,.15,0xd5d4ce,wallStone)
  }
  if(inside>side.wall){
    const span=inside-side.wall
    b.box(at(side.wall+span*.5),2.297,z(d),span,3.82,.15,0xd7d5d0,wallStone)
  }
  // Returns at the jambs, a deep shadow under the lintel and the ceiling
  // of the staircase itself are distinct surfaces.
  const liningHeight=4.092
  const top=side.bay?5.61:Math.max(column,liningHeight+.48)
  const startWidth=outer-inside
  b.box(at(inside+startWidth*.5),(top+liningHeight)*.5,z(d),startWidth,top-liningHeight,.208,lining,acoustic)
  b.box(at(inside+width*.5),4.056,z(d+rise*.154),width,.073,.48,graphite,S.steel)
  b.box(at(inside+width*.5),4.012,z(d+rise*.146),width-.08,.018,.041,light,S.light)
  const topNear=upperHeight+3.06
  b.quad(pt(0,liningHeight,.052),pt(width,liningHeight,.052),
    pt(width,topNear,run),pt(0,topNear,run),0x777677,S.concrete)
  for(const r of [0,width]){
    b.quad(pt(r,.352,0),pt(r,liningHeight,0),pt(r,topNear,run),pt(r,.352,run),
      0xbeb9b0,S.concrete)
    if(r===0&&inside<side.wall){
      // A solid stone cheek faces the platform. Keep it outside the moving
      // treads so the transfer room is visible from the approaching train.
      const length=drift>0?Math.min((side.wall-inside+.082)*run/drift,run):run
      b.quad(pt(-.082,.355,0),pt(-.082,liningHeight,0),pt(-.082,liningHeight,length),pt(-.082,.355,length),lining,wallStone)
      b.quad(pt(-.082,liningHeight,0),pt(-.082,column,0),pt(-.082,column,length),pt(-.082,liningHeight,length),lining,acoustic)
      if(length<run){
        const w=run-length
        b.box(at(side.wall+.054),2.184,z(d+rise*(run-w*.5)),.108,3.804,w+.021,lining,wallStone)
      }
      b.box(at(inside-.041),2.229,z(d),.089,3.83,.15,0xd4d3d1,S.wall)
      if(!drift)b.box(at((inside+side.wall)*.5),2.233,end,Math.max(.09,side.wall-inside),3.83,.14,lining,wallStone)
    }
  }
  if(side.bay){
    // Both sides of an island stair face public space. Wrap its outer
    // cheek in the same stone as the side facing the through platform.
    const r=inside+width+.044,mid=z(d+rise*run*.5)
    b.box(at(r),2.223,mid,.088,3.737,run,lining,wallStone)
    b.box(at(r),.644,mid,.105,.043,run,0x929996,S.steel)
    b.box(at(r),(4.08+top)*.5,mid,.088,top-4.08,run,lining,acoustic)
    b.box(at(r),2.232,z(d),.095,3.821,.137,lining,wallStone)
    if(r>side.wall)b.box(at((side.wall+r)*.5),2.227,end,r-side.wall,3.74,.139,lining,wallStone)
  }
  b.quad(pt(0,.35,run),pt(width,.35,run),pt(width,topNear,run),pt(0,topNear,run),
    daylight?0xf0f6ff:0x9a9790,daylight?skylight:S.concrete)
  if(daylight){
    const y=column-.016
    b.quad(pt(0,y,run*.36),pt(width,y,run*.36),pt(width,y,run),pt(0,y,run),0xf0f5ff,skylight)
  }
  for(let i=1;i<=3;i++){
    const q=i*.239*run,y=liningHeight+(topNear-liningHeight)*q/run-.033
    const [x,,v]=pt(width*.5,y,q)
    b.bar([x,y,v],[x,y-.048,v],.156,light,S.light,8)
  }
  let x=.08
  const steps=landingBatch(b,baseOffset),stepGlass=landingBatch(glass,baseOffset)
  widths.forEach((value,i)=>{
    lane(steps,stepGlass,pt,x+.085,value-.17,run,height,lanes[i]==='e',i===lanes.indexOf('e'),motion,baseOffset)
    x+=value
  })
  steps.appendTo(b)
  stepGlass.appendTo(glass)
  const foot=inside+Math.min(width*.5,1.7)
  const zz=z(d-rise*1.45)
  tactileBranch(b,side,zz,foot,side.bay&&inside>side.wall?side.bayEdge-.75:2.132)
  b.box(at(foot),.383,(zz+z(d))*.5,.308,.011,1.45,0x45484b,stone)
  shadow(at(inside+width*.5),z(d),width+1.29,1.79)
}

// Four glazed faces expose the rails and lift car. A translucent frost band
// and brushed steel door surrounds read even at an oblique angle.
export function lift(b,glass,plan,side,position,shadow,motion){
  const [d,r,face,osm]=position,{at}=side
  const x=at(r),z=plan.z(d),sgn=plan.forward*face
  const baseOffset=side.bay&&r>side.wall?0:side.profile.height(z)-floor
  const platform=b,platformGlass=glass,roof=ceilingAt(plan,d)
  b=landingBatch(platform,baseOffset)
  glass=landingBatch(platformGlass,baseOffset)
  const width=2.08,depth=2.35,h=roof-baseOffset
  const z1=z+sgn*depth*.5,z2=z-sgn*depth*.5
  const front=zz=>z1+sgn*zz
  const stile=0xa7b0b1,pane=0x729da8
  const phase=osm?liftPhase(osm):Math.abs(d*.0513+side.location*.157)%1
  motion.lift(x,z,sgn,roof,phase,undefined,baseOffset)
  b.box(x,.439,z,width,.103,depth,0x6a7375,S.steel)
  b.box(x,h-.087,z,width,.172,depth,stile,S.steel)
  b.box(x,1.678,z2,.974,2.447,.066,0x1f292f,S.rubber)
  for(const k of [-1,1]){
    const q=x+k*width*.5
    b.box(q,(h+floor)*.5,z1,.069,h-floor,.085,stile,S.steel)
    b.box(q,(h+floor)*.5,z2,.069,h-floor,.085,stile,S.steel)
    b.box(x+k*.73,(h+floor)*.5,z2+sgn*.19,.067,h-floor,.146,graphite,S.steel)
    b.box(x+k*.54,(h+floor)*.5,z2+sgn*.19,.016,h-floor,.016,0x31383e,S.steel)
    glass.quad([q,.455,z2],[q,.455,z1],[q,h,z1],[q,h,z2],pane,S.window)
    b.box(x+k*.795,1.551,front(0),.467,2.29,.156,0xd5d5d1,S.wall)
    b.box(x+k*.602,1.534,front(.084),.106,2.29,.094,stile,S.steel)
    b.box(x+k*.276,1.547,front(.009),.539,2.18,.076,0x677076,S.steel)
    b.box(x+k*.272,1.593,front(.051),.452,1.83,.013,0x233440,S.glass)
    b.box(x+k*.272,1.521,front(.059),.451,.025,.014,0x7d939a,S.steel)
    b.box(x+k*.272,1.938,front(.059),.451,.016,.014,0x7d939a,S.steel)
    b.box(q-k*.075,(h+floor)*.5,z,.057,h-floor,.087,0x737b80,S.steel)
    b.box(q-k*.106,(h+floor)*.5,z,.017,h-floor,.049,stainless,S.steel)
    glass.quad([q-.004*k,1.316,z2],[q-.004*k,1.316,z1],
      [q-.004*k,1.392,z1],[q-.004*k,1.392,z2],0xbacad0,S.window)
  }
  for(let y=2.833;y<h;y+=1.314){
    for(const k of [-1,1]){
      b.box(x,y,z+k*depth*.5,width+.016,.052,.054,stile,S.steel)
      b.box(x+k*width*.5,y,z,.054,.052,depth+.019,stile,S.steel)
    }
  }
  glass.quad([x-1,.45,z2],[x+1,.45,z2],[x+1,h,z2],[x-1,h,z2],pane,S.window)
  glass.quad([x-1,2.83,z1],[x+1,2.83,z1],[x+1,h,z1],[x-1,h,z1],pane,S.window)
  b.box(x,2.692,front(-.133),width-.283,.097,.173,light,S.light)
  b.box(x,2.733,z1,width,.205,.28,0xe1e0db,S.wall)
  b.box(x,2.723,front(.155),.284,.116,.02,graphite,S.rubber)
  b.box(x,2.728,front(.173),.055,.058,.013,0xff6339,S.light)
  b.box(x+.806,1.58,front(.096),.135,.338,.046,graphite,S.steel)
  for(const s of [-1,1])b.bar([x+.806,1.58+s*.055,front(.124)],[x+.806,1.58+s*.055,front(.14)],.026,s===1?0x7fe3ff:stile,s===1?S.light:S.steel,8)
  b.appendTo(platform)
  glass.appendTo(platformGlass)
  shadow(x,z,width+1.01,depth+1.01)
  tactileBranch(platform,side,front(1.165),r)
  platform.box(x,.382,front(.539),.309,.011,1.11,0x444649,stone)
}
