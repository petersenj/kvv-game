import * as T from 'three'
import { Batch, S, decal, glow } from '../../rendering/geometry.js'
import { sprintDoors } from '../vehicle-layout.js'
import { length, flank, end, samples, sides, pearl, scarlet, trim, steel, frost, seal, pane } from './sprint-parts.js'

// Horizontal half-ellipses. Height, leading point, half width, tangent
// distance. The tip rolls under and the shoulders blend into a full-width
// window belt. The same skin functions carry the lights, paint and glass.
const lines=[
  [.187,.673,1.079,2.38],[.228,.511,1.144,2.33],[.269,.403,1.193,2.28],
  [.304,.322,1.223,2.22],[.327,.271,1.241,2.21],[.349,.224,1.253,2.21],
  [.397,.161,1.271,2.17],[.464,.093,1.279,2.13],[.551,.037,flank,2.07],
  [.619,.012,flank,2.06],[.69,.001,flank,2.04],[.729,0,flank,2.04],
  [.81,.009,flank,2.06],[.88,.037,flank,2.09],[.938,.073,flank,2.13],
  [1,.124,flank,2.17],[1.09,.221,flank,2.25],[1.19,.349,flank,2.34],
  [1.29,.486,flank,2.46],[1.33,.54,flank,2.5],[1.381,.612,flank,2.56],
  [1.421,.668,flank,2.6],[1.438,.692,flank,2.625],[1.486,.757,flank,2.68],
  [1.562,.862,flank,2.76],[1.82,1.213,flank,3.012],[2.12,1.615,flank,3.28],
  [2.41,2.002,flank,3.499],[2.511,2.135,flank,3.567],[2.56,2.201,flank,3.61],
  [2.593,2.244,flank,3.64],[2.614,2.273,flank,3.652],[2.659,2.331,flank,3.689],
  [2.715,2.407,1.281,3.741],[2.823,2.554,1.272,3.824],[2.93,2.705,1.259,3.896],
  [2.961,2.754,1.252,3.919],[2.99,2.798,1.244,3.942],[3.04,2.89,1.223,3.973],
  [3.101,3.008,1.184,4.02],[3.154,3.128,1.124,4.058],[3.19,3.243,1.063,4.104],
  [3.22,3.412,.984,4.156],[3.239,3.614,.911,4.184],[3.25,3.858,.802,4.204]
]
const quarter=Math.PI/2,edge=quarter+1
function refined(path,n){
  const points=[]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],z=path[i]
    for(let j=0;j<n;j++)points.push(a.map((x,k)=>x+(z[k]-x)*j/n))
  }
  points.push(path.at(-1))
  return points
}
function line(y) {
  let i=1
  while(i<lines.length-1&&lines[i][0]<y)i++
  const a=lines[i-1],b=lines[i],q=(y-a[0])/(b[0]-a[0])
  return [a[1]+q*(b[1]-a[1]),a[2]+q*(b[2]-a[2]),a[3]+q*(b[3]-a[3])]
}
function skin(y,t,depth=0){
  const [front,w,shoulder]=line(y),angle=Math.min(Math.abs(t),quarter),c=Math.cos(angle)
  return [Math.sign(t)*(w+depth)*Math.sin(angle),y,
    shoulder-(shoulder-front+depth)*c+Math.max(0,Math.abs(t)-quarter)*(end-shoulder)]
}
const face=(x,y,q=0)=>skin(y,Math.asin(x/line(y)[1]),q)
function label(parent,tex,y,w,h,depth) {
  const shape=new T.PlaneGeometry(w,h,26,6)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++)p.setXYZ(i,...face(-p.getX(i),y+p.getY(i),depth))
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({map:tex,transparent:true,side:T.DoubleSide,depthWrite:false}))
  mesh.renderOrder=2
  parent.add(mesh)
}
function nose(b,g){
  function band(y0,y1,c,material=S.paint){
    b.loft(lines.filter(([y])=>y>=y0&&y<=y1).map(([y])=>[
      skin(y,-edge),...samples(44,t=>skin(y,(t-.5)*Math.PI)),skin(y,edge)
    ]),c,material,false)
  }
  band(.187,.304,0x263344,S.body)
  band(.304,.327,0x788591,S.steel)
  band(.327,.349,seal,S.rubber)
  band(.349,1.29,pearl)
  band(1.29,1.438,seal,S.body)
  // Narrow front pillars widen toward the roof and the side cameras.
  const windowLines=lines.filter(([y])=>y>=1.438&&y<=2.614)
  const cut=[.63,.756,.85,.928,1.006,1.053,1.042,1.019,.972,.86]
  const shoulder=[1.282,1.141,1.102,1.108,1.145,1.18,1.192,1.242,1.334,1.446]
  const post=[.633,.822,.918,.933,.936,.934,.93,.888,.774,.434]
  g.loft(windowLines.map(([y],j)=>samples(28,t=>skin(y,(2*t-1)*cut[j]))),0x112433,S.glass,false)
  for(const d of sides){
    const fill=(buf,a,f,c,m,n)=>buf.loft(windowLines.map(([y],j)=>
      samples(n,t=>skin(y,d*(a[j]*(1-t)+f[j]*t)))),c,m,false)
    const rubber=cut.map(k=>k+.032)
    fill(b,cut,rubber,seal,S.rubber,1)
    fill(b,rubber,shoulder,0x141d2a,S.body,5)
    fill(g,shoulder,cut.map(()=>quarter),0x142a37,S.glass,8)
    const rear=post.map(k=>quarter+k)
    fill(g,cut.map(()=>quarter),rear,0x142a37,S.glass,1)
    fill(b,rear,post.map(()=>edge),seal,S.body,1)
  }
  band(2.614,2.659,seal,S.body)
  // The roof brows blend a central dark visor into the white shoulders.
  const brow=[[2.659,1.49],[2.715,1.363],[2.823,1.135],[2.93,.978],[2.961,.901],[2.99,.767]]
  b.loft(brow.map(([y,w])=>samples(28,t=>skin(y,(2*t-1)*w))),seal,S.body,false)
  for(const d of sides)b.loft(brow.map(([y,w])=>[
    ...samples(16,t=>skin(y,d*(w+(quarter-w)*t))),skin(y,d*edge)
  ]),pearl,S.paint,false)
  band(2.99,3.25,pearl)
  for(const y of [.187,3.25]){
    b.fan([skin(y,-edge),...samples(44,t=>skin(y,(t-.5)*Math.PI)),skin(y,edge)],
      y>3?0xd4dce1:seal,y>3?S.paint:S.rubber)
  }
}
function livery(b,d){
  // The twin ribbons run continuously from the lip to the entry leaves.
  const sweep=(a,c,color,depth)=>{
    b.loft(samples(43,t=>{
      const fraction=t*t*(3-2*t),y=.409+.539*fraction
      return [a,c].map(q=>skin(y+q*(.41+.59*fraction),d*quarter*t,depth))
    }),color,S.paint,false)
    b.loft([a,c].map(q=>[skin(.948+q,d*quarter,depth),skin(.948+q,d*edge,depth)]),color,S.paint,false)
  }
  sweep(0,.122,scarlet,.009)
  sweep(.15,.168,scarlet,.008)
  // Service hatch over the hidden coupling and an inset air intake.
  const seam=[[.481,.22],[.508,.278],[.59,.316],[.719,.321],[.85,.288],[.935,.216],[.956,0]]
  b.loft(refined(seam,5).map(([y,t])=>[skin(y,t*d,.007),skin(y+.006,(t+.005)*d,.007)]),0x83939f,S.rubber,false)
  const vent=(height,t,width,shade)=>b.loft(samples(16,s=>{
    const angle=t+s*width,q=Math.sin(Math.PI*s)**.43
    return [skin(height-.032*q+.084*s,d*angle,.011),skin(height+.025*q+.084*s,d*angle,.011)]
  }),shade,S.rubber,false)
  vent(.37,.45,.572,0x141d27)
  for(let i=0;i<5;i++){
    const a=1.285+i*.041
    b.loft(samples(6,t=>[skin(.601+.172*t,d*a,.007),skin(.601+.172*t,d*(a+.022),.007)]),
      0x46525b,S.rubber,false)
  }
}
function lighting(b,parent,mat,tail,d){
  const color=tail?0xff172c:frost
  const projector=(t,y,q)=>skin(y,t*d,q)
  // Long faceted graphite sockets with an opaque eyebrow and two stacked
  // strips. The inner projector sits behind a separate metal retaining rim.
  const path=refined([
    [.327,.916,.015],[.352,.932,.054],[.398,.95,.083],[.484,.989,.108],
    [.635,1.055,.122],[.835,1.16,.121],[1.054,1.24,.099],[1.27,1.314,.054],[1.454,1.368,.008]
  ],4)
  function strip(a,c,q,shade,m){
    b.loft(path.map(([t,y,w])=>samples(c-a>1?6:1,f=>projector(t,y+(a+f*(c-a))*w,q))),shade,m,false)
  }
  strip(-1.04,1.04,.012,0x667380,S.steel)
  strip(-.963,.965,.017,seal,S.rubber)
  strip(.521,.792,.029,color,S.light)
  strip(-.467,-.315,.028,tail?0xff1927:0x9cbde2,S.light)
  for(const [t,y,r] of [[.50,.986,.056],[.591,1.036,.054],[.693,1.092,.042]]){
    const row=(depth,hue,scale,m)=>b.bar(projector(t,y,depth),projector(t,y,depth+.009),r*scale,hue,m,16)
    row(.025,0x687686,1,S.steel)
    row(.035,0x101c27,.856,S.rubber)
    row(.045,tail?0x962634:0xafceef,.69,S.light)
    row(.055,tail?0xfa2436:0xffffff,.485,S.light)
  }
  const lamp=projector(.565,1.032,.084)
  glow(parent,mat.flare,lamp,.939,.686,color,tail?.66:.8)
  glow(parent,mat.flare,lamp,1.442,.092,color,tail?.5:.48)
  if(d<0&&!tail){
    b.loft([2.962,2.989].map(y=>samples(12,t=>face((t-.5)*.242,y,.014))),frost,S.light,false)
    glow(parent,mat.flare,face(0,2.979,.045),.536,.284,0xe5f0ff,.56)
  }
}
// Here x is the angle around the nose rather than a width.
export const lamps={point:(t,y,out)=>skin(y,t,out),out:.034,turn:[[1.02,1.228,.05]],brake:[[.84,1.16,.056]]}
function cameras(b,d){
  const point=(x,y,z)=>[x*d,y,z]
  b.bar(point(1.237,2.748,3.77),point(1.37,2.715,3.684),.038,0x333e48,S.steel,8)
  b.sphere(d*1.381,2.714,3.695,.069,.069,.171,trim,S.body,12)
  b.bar(point(1.384,2.716,3.827),point(1.385,2.716,3.861),.044,seal,S.rubber,12)
  b.bar(point(1.385,2.716,3.862),point(1.385,2.716,3.871),.031,0x244367,S.glass,12)
  b.box(d*1.443,2.72,3.719,.012,.014,.1,scarlet,S.paint)
}
function wiper(parent,mat){
  const b=new Batch()
  const at=(x,y,q=.045)=>face(x,y,q)
  const pivot=at(-.218,1.374)
  b.bar(at(-.218,1.374,.012),pivot,.044,trim,S.steel,12)
  const start=b.p.length
  for(const offset of [0,.046]){
    const arm=samples(8,t=>at(-.218+offset+.846*t,1.374+.597*t,.061))
    for(let i=1;i<arm.length;i++)b.bar(arm[i-1],arm[i],.012,seal,S.rubber,6)
  }
  const hinge=b.p.length
  const blade=[1.496,1.635,1.82,1.97,2.12,2.29,2.452]
  const x=y=>.663+.13*(y-1.971)
  b.loft(blade.map(y=>[at(x(y)-.016,y,.028),at(x(y)+.016,y,.028)]),seal,S.rubber,false)
  for(let i=1;i<blade.length;i++){
    const a=blade[i-1],c=blade[i]
    b.bar(at(x(a),a,.043),at(x(c),c,.043),.009,0x2d3a43,S.steel,6)
  }
  b.bar(at(.62,1.97),at(.687,1.97),.023,seal,S.rubber,8)
  const mesh=b.mesh(mat.main,parent)
  const positions=mesh.geometry.attributes.position,rest=positions.array.slice()
  positions.setUsage(T.DynamicDrawUsage)
  return t=>{
    const dx=-1.333*t,dy=.116*Math.sin(t*Math.PI)
    for(let i=start;i<rest.length;i+=3){
      const x=rest[i],y=rest[i+1]
      const f=i>=hinge?1:T.MathUtils.clamp((y-1.374)/.597,0,1)
      const u=x+f*dx,v=y+f*dy
      positions.setXYZ(i/3,u,v,rest[i+2]+face(u,v)[2]-face(x,y)[2])
    }
    positions.needsUpdate=true
  }
}
function flankPanels(parent,b,g,d,sign,logo){
  const a=sprintDoors[0]-.75,c=sprintDoors[1]+.75
  const block=(x,y,start,stop,w,h,color,material=S.paint)=>
    b.box(d*x,y,(start+stop)/2,w,h,stop-start,color,material)
  const skinRows=(lo,hi,left,right,color,m)=>b.loft([left,right].map(z=>
    lines.filter(([y])=>y>=lo&&y<=hi).map(([y,,w])=>[d*w,y,z])),color,m,false)
  skinRows(2.659,3.25,end,length-end,pearl,S.paint)
  block(1.256,2.636,end,length-end,.058,.046,seal,S.rubber)
  block(1.241,2.973,end,length-end,.026,.016,0x7d8c95,S.steel)
  const from=sprintDoors[0]+.75,to=sprintDoors[1]-.75
  for(const [left,right] of [[end,a],[from,to],[c,length-end]]){
    skinRows(.187,.304,left,right,trim,S.body)
    skinRows(.304,.327,left,right,steel,S.steel)
    skinRows(.327,.349,left,right,seal,S.rubber)
    skinRows(.349,1.29,left,right,pearl,S.paint)
    block(1.289,1.009,left,right,.009,.122,scarlet)
    block(1.289,1.107,left,right,.009,.018,scarlet)
    block(1.249,1.335,left,right,.072,.09,seal,S.body)
    block(1.248,2.572,left,right,.072,.086,seal,S.body)
    if(left===from)continue
    block(1.249,1.955,left,right,.072,1.15,seal,S.body)
  }
  // Four deep windows serve eight opposed seating rows in the central bay.
  for(let i=0;i<4;i++){
    const span=(to-from)/4,mid=from+(i+.5)*span
    pane(b,g,d,d*flank,1.955,mid,span-.139,1.15,.127,.064)
    for(const z of [mid-span*.5+.03475,mid+span*.5-.03475]){
      b.box(d*1.247,1.955,z,.076,1.151,.0695,seal,S.body)
      b.box(d*1.198,1.956,z,.024,1.164,.071,0xadb9bd,S.cab)
    }
    if(i>0){
      const z=mid-span/2
      b.box(d*1.289,.609,z,.007,.465,.009,0x9aa8ad,S.steel)
      b.box(d*1.277,2.778,z,.012,.174,.009,0x9aa8ad,S.steel)
    }
  }
  block(1.232,.877,from,to,.079,.886,0xd1dadf,S.cab)
  block(1.228,2.578,from,to,.079,.108,0xc0c9cd,S.cab)
  decal(parent,logo,[d*1.291,.71,10],1.921,.33,d*Math.PI/2)
  for(const f of sides){
    const z=10+f*2.627
    b.panel(d*1.288,2.46,z,1.362,.25,.036,seal,S.rubber,true)
    decal(parent,sign,[d*1.295,2.46,z],1.304,.216,d*Math.PI/2,0,false)
    for(let j=0;j<7;j++){
      const dz=z+f*.328-.37+j*.102
      b.box(d*1.287,.584,dz,.008,.163,.068,0x65727a,S.steel)
      b.box(d*1.292,.584,dz,.006,.141,.047,trim,S.rubber)
    }
  }
}

export function sprintShell(car,b,g,mat,sign,logo,traffic,signals){
  let wipe
  for(const tail of [false,true]){
    const parent=new T.Group()
    if(tail){parent.position.z=length;parent.rotation.y=Math.PI}
    car.add(parent)
    signals.nose(parent,lamps,tail)
    const solid=b.p.length,transparent=g.p.length
    nose(b,g)
    for(const d of sides){
      livery(b,d)
      lighting(b,parent,mat,tail,d)
      cameras(b,d)
    }
    label(parent,logo,.774,.558,.096,.014)
    label(parent,sign,2.801,1.737,.252,.023)
    if(!tail&&!traffic)wipe=wiper(parent,mat)
    else {
      const blade=samples(8,t=>face(-.759-.052*t,1.532+.884*t,.038))
      for(let i=1;i<blade.length;i++)b.bar(blade[i-1],blade[i],.016,seal,S.rubber)
    }
    // Keep both shells and the entire centre section in two shared meshes.
    if(tail)for(const [buf,start] of [[b,solid],[g,transparent]]){
      for(let i=start;i<buf.p.length;i+=3){
        buf.p[i]*=-1
        buf.p[i+2]=length-buf.p[i+2]
      }
    }
  }
  for(const d of sides)flankPanels(car,b,g,d,sign,logo)
  b.box(0,3.224,10,1.604,.052,length-2*end,0xc3ced6,S.paint)
  return wipe
}
