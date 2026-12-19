import { S } from '../../rendering/geometry.js'
import { lateral } from '../../track/street-junctions.js'
import { originFrame } from './station-street-links.js'

const iron=0x46525b,steel=0x858f96,wire=0x504840

// Heilbronn Hbf / Willy-Brandt-Platz. The two rows of inclined columns
// carry pipes at different heights. The suspended central glass field sags
// between them. The 39.8 by 27.3 m rectangle follows OSM way 426185264.
function willyBrandtRoof(b,glass,local){
  const at=(u,v,h)=>local(59186.48+u*.90846+v*.41995,h,-15332.73-u*.41842+v*.90747)
  const length=39.79,near=1.69,far=21.94
  const height=v=>{
    const f=(v-near)/(far-near)
    return 8.19-.49*f-(f<0||f>1?0:4.39*f*(1-f))
  }
  const span=[0,near]
  for(let i=1;i<=13;i++)span.push(near+i*(far-near)/13)
  span.push(23.71,25.48,27.26)
  // Fine glass seams with the anchor plates visible from the platforms.
  for(let i=0;i<span.length-1;i++){
    const a=span[i],d=span[i+1]
    for(let j=0;j<20;j++){
      const u=length*j/20,v=length*(j+1)/20
      glass.quad(at(u,a,height(a)),at(u,d,height(d)),at(v,d,height(d)),at(v,a,height(a)),
        j%3===0?0x87b7c8:0x9ac4ca,S.window)
      b.bar(at(u,a,height(a)+.012),at(u,d,height(d)+.012),.019,iron,S.steel,4)
      if(j===19)b.bar(at(v,a,height(a)),at(v,d,height(d)),.032,iron,S.steel,5)
      if(i&&i<14)b.bar(at(u,a,height(a)-.047),at(u,a,height(a)+.028),.081,steel,S.steel,6)
    }
  }
  for(const v of span){
    const y=height(v)
    b.bar(at(0,v,y),at(length,v,y),v===0||v===27.26?.048:.024,iron,S.steel,5)
  }
  for(const v of [near,far]){
    const north=v===near,h=height(v)-.159
    b.bar(at(-.072,v,h),at(length+.072,v,h),.188,steel,S.steel,12)
    b.bar(at(-.089,v,h),at(length+.089,v,h),.131,iron,S.steel,10)
    for(let i=0;i<=20;i++){
      const u=length*i/20,end=north?0:27.26
      b.bar(at(u,v,h-.118),at(u,end,height(end)-.032),.051,iron,S.steel,6)
    }
    for(const u of [4,14.58,25.19,35.79]){
      const foot=v+(north?-.96:1.04)
      const floor=north?.58:-.18
      b.bar(at(u,foot,floor),at(u,v,h),.173,iron,S.steel,12,.132)
      b.bar(at(u,foot,floor-.085),at(u,foot,floor+.29),.234,0x69757c,S.steel,12)
      b.bar(at(u,v,h-.106),at(u,v,h+.052),.201,steel,S.steel,10)
      for(const d of [-1,1]){
        b.bar(at(u,v,h-.611),at(u+d*.54,v,h-.073),.038,steel,S.steel,6)
        b.bar(at(u+d*.33,v,h-.189),at(u+d*3.79,v,h-.189),.061,0xfff9df,S.light,6)
      }
    }
  }
  // The cantilever over the paved taxi and bus side has a second rail.
  for(const v of [22.9,25.36])b.bar(at(0,v,height(v)-.043),at(length,v,height(v)-.043),.039,steel,S.steel,6)
}

function span(b,p,lo,hi,axes){
  const h=5.52
  for(const v of [lo,hi]){
    b.bar(p(v,-.2),p(v,h+.46),.107,iron,S.steel,9,.087)
    b.bar(p(v,-.19),p(v,.142),.183,0x778387,S.concrete,9)
    b.bar(p(v,h+.39),p(v+(v===lo?1:-1)*1.78,h+.045),.024,steel,S.steel,6)
  }
  b.bar(p(lo,h),p(hi,h),.027,iron,S.steel,5)
  for(const v of axes){
    b.bar(p(v-.35,h),p(v,5.083),.022,steel,S.steel,5)
    b.bar(p(v-.623,h+.002),p(v-.34,h+.002),.059,0x373f44,S.steel,7)
    b.bar(p(v,4.76),p(v,5.093),.012,wire,S.steel,5)
  }
}

function harbourPlatform(b,local){
  // The short fourth boarding area is on the outside of loop track 3.
  // Keep the walk and both tapered ends clear of the two depot rails.
  const path=[[-3717.59,-1440.06],[-3716.74,-1440.91],[-3713.68,-1443.09],
    [-3710.23,-1444.97],[-3706.39,-1446.31],[-3702.51,-1447.05],[-3698.2,-1446.97],[-3695.3,-1446.56]]
  const points=path.map(([x,z],i)=>{
    const a=path[i-1]||path[i],c=path[i+1]||path[i]
    const du=c[0]-a[0],dv=c[1]-a[1],n=Math.hypot(du,dv)
    const y=!i||i===path.length-1?-.118:.139
    return (w,h)=>local(x+w*dv/n,h+y,z-w*du/n)
  })
  for(let j=1;j<points.length;j++){
    const a=points[j-1],c=points[j]
    b.quad(a(1.54,0),c(1.54,0),c(3.21,0),a(3.21,0),0xa2a39f,S.pavers)
    for(const v of [1.54,3.21]){
      b.quad(a(v,-.377),a(v,0),c(v,0),c(v,-.377),0x777e81,S.concrete)
      b.quad(a(v-.071,.005),c(v-.071,.005),c(v+.071,.005),a(v+.071,.005),0xbfc4bf,S.concrete)
    }
  }
  const p=points[3]
  b.bar(p(2.84,.002),p(2.84,3.04),.058,iron,S.steel,8)
  const [x,y,z]=p(2.84,2.77)
  b.box(x,y,z,.082,.689,.582,0x254557,S.steel)
  for(const d of [-1,1]){
    for(const h of [-.21,0,.21])b.box(x+d*.046,y+h,z,.012,.049,.289,0xf5f3e8,S.light)
    b.box(x+d*.046,y,z+d*.124,.012,.459,.048,0xf5f3e8,S.light)
  }
}

export function stationBikes(b,local,x0,z0,count=8,angle=0){
  const c=Math.cos(angle),s=Math.sin(angle)
  const p=(x,z,h)=>local(x0+x*c-z*s,h,z0+x*s+z*c)
  const half=(count-1)*.4105+.82
  b.quad(p(-1.78,-half,-.114),p(-1.78,half,-.114),p(1.78,half,-.114),p(1.78,-half,-.114),0x878984,S.pavers)
  for(let i=0;i<count;i++){
    const v=(i-(count-1)*.5)*.821
    const arm=(x,y)=>p(x,v,y)
    for(const x of [-.84,.11])b.bar(arm(x,-.139),arm(x,.693),.023,steel,S.steel,6)
    b.bar(arm(-.84,.693),arm(.11,.693),.023,steel,S.steel,6)
    if(i===2||i===6)continue
    const axis=i%2?-1:1,body=[0x33697f,0x852d2c,iron,0xa9a89a][i%4]
    const q=(x,y,z=0)=>p(x*axis,v+.154+z,y)
    for(const x of [-.573,.573]){
      const wheel=t=>q(x+.337*Math.cos(t),.237+.337*Math.sin(t))
      for(let j=0;j<14;j++){
        const a=wheel(Math.PI*j/7),c=wheel(Math.PI*(j+1)/7)
        b.bar(a,c,.027,0x303030,S.rubber,4)
        if(j%2===0)b.bar(a,q(x,.237),.007,steel,S.steel,3)
      }
    }
    for(const [a,c] of [[[-.573,.237],[-.166,.703]],[[-.573,.237],[0,.195]],[[0,.195],[-.166,.703]],
      [[-.166,.703],[.349,.711]],[[.349,.711],[0,.195]],[[.573,.237],[.359,.9]]])b.bar(q(...a),q(...c),.023,body,S.steel,6)
    b.bar(q(-.17,.71),q(-.191,.85),.022,steel,S.steel,5)
    b.bar(q(-.28,.846),q(-.08,.846),.05,0x282728,S.rubber,6)
    b.bar(q(.359,.91,-.26),q(.359,.91,.26),.018,iron,S.steel,6)
  }
}

export function streetDetails(batch,glazing,site){
  const {base,plan,pair,stop}=site
  const b=batch.rigid(),local=originFrame(base,batch.frame),p=plan.paths
  const cross=u=>(v,h)=>{
    const [x,z]=plan.world(u,v)
    return local(x,h,z)
  }
  if(stop.id==='08121:1114'){
    willyBrandtRoof(b,glazing.rigid(),local)
    for(const u of [-31,27]){
      span(b,cross(u),lateral(p[1],u)-7.12,lateral(p[3],u)+5.63,[1,2,3].map(i=>lateral(p[i],u)))
    }
    if(pair.outer)for(const u of [-92,-60,57,84]){
      const a=lateral(p[1],u),d=lateral(p[2],u)
      span(b,cross(u),a-3.54,d+5.38,[a,d])
    }
  }else if(stop.id==='k605'){
    for(const u of [-48,-15,18,47]){
      const rails=[1,3,2].map(i=>lateral(p[i],u))
      span(b,cross(u),rails[0]-5.183,rails[2]+6.992,rails)
    }
  }else if(stop.id==='k58'){
    for(const u of [-86,-52,-23,14,53,81]){
      const rails=[3,1,2].map(i=>lateral(p[i],u))
      span(b,cross(u),rails[0]-4.17,rails[2]+4.42,rails)
    }
  }else{
    harbourPlatform(b,local)
    // The survey already includes the roof of cycle stand 290228827.
    stationBikes(b,local,-3732.56,-1382.24)
    for(const u of [-47,-19,12,37]){
      const lanes=u===-47?[1,2]:[1,4,2]
      const rails=lanes.map(i=>lateral(p[i],u))
      span(b,cross(u),u===37?-12.4:rails[0]-4.43,rails.at(-1)+4.78,rails)
    }
  }
}
