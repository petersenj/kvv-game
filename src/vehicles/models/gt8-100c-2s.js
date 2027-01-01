import * as T from 'three'
import { Batch,S,decal,glow } from '../../rendering/geometry.js'
import { seat } from './salon-shared.js'
import { lampBulb } from './lamp-bulb.js'

export const key='dual'
export const model='GT8-100C/2S'

// Main dimensions, doors, windows and seats follow the manufacturer's drawing
// (side elevation and plan) at https://www.transportfever.net/wsc/attachment/62602-0501-jpg/
// 36.57 m body, 0.52 m couplers, bogie centres 10.1 / 9.77 / 10.1 m, 1.0 m floor.
export const lengths=[13.77,9.47,13.77]
export const pitch=.3
export const length=37.61
export const doors=[6.605,11.745,25.865,31.005]
export const cabEnd=2.36
export const interiorFloor=1
export const entranceStep=.63
// Top of the step that slides out below the closed doors.
export const slidingStep=.4
// Lower edge of the body, shared by the rubber in the joints.
export const skirtBottom=.52
// Centre of each closed door leaf, measured from the middle of the doorway.
export const leafOffset=.385
const endWindows=[[2.44,3.95],[4.11,5.63],[7.6,9.11],[9.27,10.79],[12.72,13.11]]
export const windows=[endWindows,[[.685,2.19],[2.34,3.85],[3.98,5.49],[5.62,7.13],[7.28,8.785]],
  endWindows.map(([a,b])=>[lengths[2]-b,lengths[2]-a]).reverse()]

const yellow=0xffb60a,red=0xc41b22,grey=0x514e4a,rubber=0x0d1217,roofGrey=0x575b5e,roofDark=0x34393d
const chrome=0x929b9f,cream=0xd8cfb4,slate=0x5c6166
const deck=interiorFloor,bogieInset=3.82,wheel=.385
// Elevation and half-width of the side wall. The colours change at these rows.
const wall=[[skirtBottom,1.28],[.73,1.303],[.87,1.307],[.96,1.309],[1.66,1.31],[2.86,1.31],[3.1,1.295],
  [3.17,1.283],[3.26,1.24],[3.33,1.17],[3.38,1.07],[3.41,.93]]
const nose=[[.9,.52],[1.25,.53],[1.7,.56],[3.25,.715],[3.38,.78],[3.41,.86]]
const bands=[[skirtBottom,.73,red],[.73,.87,yellow],[.87,.96,red],[.96,1.66,yellow]]
const at=(rows,y)=>{
  let i=1
  while(i<rows.length-1&&rows[i][0]<y)i++
  const [a,u]=rows[i-1],[b,v]=rows[i]
  return u+(v-u)*(y-a)/(b-a)
}
// The cab narrows in plan towards an almost flat, slightly raked front.
const taper=z=>z<1.39?.09+.24*(1.39-z)/.77:z<2.3?.09*(2.3-z)/.91:0
const sideX=(y,z)=>at(wall,y)-taper(z)
export const face=(x,y,out=0)=>[x,y,at(nose,y)+.1*x*x-out]
// The outer pair at the rear are tail lights that brighten for braking. There are
// no indicators on the noses, only four along each side.
export const lamps={point:face,out:.05,brake:[[.845,1.034,.029],[.845,1.12,.029]],
  side:{end:[2.39,13.3].map(z=>({x:1.329,y:[2.125,2.215],size:[.026,.044,.03],z}))}}
const halfWidth=y=>y>3.3?.96-(y-3.3)*1.5:.96

function rounded(lo,hi,bottom,top,r,point){
  const ring=[]
  for(let i=0;i<4;i++)for(let j=0;j<=4;j++){
    const a=(i+j/4)*Math.PI/2
    ring.push(point((i===0||i===3?hi-r:lo+r)+r*Math.cos(a),(i<2?top-r:bottom+r)+r*Math.sin(a)))
  }
  return ring
}
function label(parent,texture,y,w,h,out){
  const geometry=new T.PlaneGeometry(w,h,18,3),pos=geometry.attributes.position
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,...face(-pos.getX(i),y+pos.getY(i),out))
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,transparent:true,side:T.DoubleSide,depthWrite:false}))
  mesh.renderOrder=2
  parent.add(mesh)
  return mesh
}

const pivotX=.4,pivotY=1.66
function wiperParts(b,d){
  const p=(x,y,out)=>face(d*x,y,out)
  b.bar(p(pivotX,pivotY,.045),p(.69,2.14,.055),.014,rubber,S.rubber,6)
  b.bar(p(pivotX+.05,pivotY,.045),p(.72,2.1,.055),.009,0x272d31,S.rubber,6)
  for(let i=0;i<4;i++)
    b.bar(p(.62+i*.052,1.82+i*.175,.028),p(.62+(i+1)*.052,1.82+(i+1)*.175,.028),.016,rubber,S.rubber,6)
}
export function dualWiper(car,mat){
  const b=new Batch(),ranges=[-1,1].map(d=>{
    const from=b.p.length
    wiperParts(b,d)
    return [d,from,b.p.length]
  })
  const position=b.mesh(mat.main,car).geometry.attributes.position,rest=position.array.slice()
  position.setUsage(T.DynamicDrawUsage)
  return sweep=>{
    const c=Math.cos(sweep*1.02),s=Math.sin(sweep*1.02)
    for(const [d,from,to] of ranges)for(let i=from;i<to;i+=3){
      const u=d*rest[i]-pivotX,v=rest[i+1]-pivotY
      const x=d*(pivotX+u*c-v*s),y=pivotY+u*s+v*c
      position.setXYZ(i/3,x,y,rest[i+2]+face(x,y)[2]-face(rest[i],rest[i+1])[2])
    }
    position.needsUpdate=true
  }
}

// Automatic coupler with its cone and cup, the contact boxes on both sides and
// the wooden step plate on top.
function coupler(b,traffic){
  const y=.65,iron=0x4a5257,bright=0x737d82
  b.bar([0,y,1.3],[0,y,.4],.085,0x2a3035,S.steel,12)
  const ring=(w,h,z,r=.04)=>{
    const pts=[]
    for(let i=0;i<4;i++)for(let j=0;j<=2;j++){
      const a=(i+j/2)*Math.PI/2
      pts.push([(i===0||i===3?1:-1)*(w-r)+r*Math.cos(a),y+(i<2?1:-1)*(h-r)+r*Math.sin(a),z])
    }
    return pts
  }
  b.loft([ring(.13,.09,.62),ring(.2,.12,.42),ring(.235,.135,.36),ring(.235,.135,.07)],0x30373c,S.steel)
  b.loft([ring(.235,.135,.07),ring(.25,.15,.055),ring(.25,.15,.03),ring(.24,.14,.022)],iron,S.steel)
  b.fan(ring(.24,.14,.022),iron,S.steel)
  b.bar([-.11,y,.024],[-.11,y,-.035],.09,bright,S.steel,18,.06)
  b.bar([-.11,y,-.035],[-.11,y,-.052],.055,0x8b959a,S.steel,14,.02)
  b.bar([.115,y,.024],[.115,y,.012],.1,bright,S.steel,20)
  b.bar([.115,y,.012],[.115,y,.009],.08,0x0b0e10,S.rubber,20)
  // Step plate, worn wood in a steel frame.
  b.box(0,y+.165,.24,.62,.025,.42,0x3b4247,S.steel)
  for(let i=0;i<5;i++)b.box(0,y+.184,.075+i*.082,.6,.016,.074,i%2?0x5f4a3f:0x6a5346,S.matte)
  for(const d of [-1,1]){
    b.box(d*.33,y+.005,.19,.12,.24,.26,0x23292d,S.steel)
    b.box(d*.33,y+.005,.055,.1,.2,.02,0x353c41,S.steel)
    b.box(d*.33,y+.115,.19,.13,.015,.28,iron,S.steel)
    if(traffic)continue
    // Warning triangles, bolts, uncoupling handle and hoses.
    b.fan([[d*.36,y-.03,.043],[d*.3,y-.03,.043],[d*.33,y+.03,.043]],0xe8b21c,S.paint)
    b.bar([d*.33,y-.017,.041],[d*.33,y+.01,.041],.004,0x14181a,S.rubber,4)
    for(const k of [-1,1])b.bar([d*.2,y+k*.105,.024],[d*.2,y+k*.105,.012],.014,0x8d979c,S.steel,6)
    let last=[d*.36,y-.1,.25]
    for(let i=1;i<=7;i++){
      const t=i/7,next=[d*(.36+.24*t),y-.1-.17*Math.sin(Math.PI*t)+.16*t,.25+.85*t]
      b.bar(last,next,.021,rubber,S.rubber,6);last=next
    }
  }
}

export function dualFront(b,glass,parent,mat,sign,logos,tail,fitCab,traffic){
  const strip=(rows,c,m=S.paint,out=0,buf=b)=>buf.loft(rows.map(([y,lo,hi])=>
    Array.from({length:21},(_,i)=>face(lo+(hi-lo)*i/20,y,out))),c,m,false)
  const band=(a,c,color,m=S.paint)=>strip([a,c].map(y=>[y,-halfWidth(y),halfWidth(y)]),color,m)
  // The windscreen reaches from the belt to the roof, including the display.
  const bottom=1.7,top=3.31,r=.135,gw=.905,screen=[]
  for(let i=0;i<=5;i++){
    const a=i/5*Math.PI/2
    screen.push([bottom+r*(1-Math.cos(a)),gw-r*(1-Math.sin(a))])
  }
  for(let i=1;i<6;i++)screen.push([bottom+r+(top-bottom-2*r)*i/6,gw])
  for(let i=0;i<=5;i++){
    const a=i/5*Math.PI/2
    screen.push([top-r+r*Math.sin(a),gw-r*(1-Math.cos(a))])
  }
  band(.9,1.25,red);band(1.25,1.66,yellow);band(1.66,bottom,grey)
  band(top,3.34,grey);band(3.34,3.38,yellow);band(3.38,3.41,yellow)
  glass.loft(screen.map(([y,w])=>Array.from({length:25},(_,i)=>face((i/12-1)*w,y))),0x152531,S.window,false)

  // Side sections follow the front corner, then the tapering cab wall.
  const contour=(d,y)=>{
    const w=halfWidth(y),p=face(w,y),z1=p[2]+.12
    const x1=sideX(y,z1),cx=sideX(y,p[2])
    const line=Array.from({length:7},(_,i)=>{
      const t=i/6,u=1-t
      return [d*(u*u*w+2*u*t*cx+t*t*x1),y,u*u*p[2]+2*u*t*(p[2]+.01)+t*t*z1]
    })
    return line
  }
  for(const d of [-1,1]){
    const point=(z,y,out=0)=>[d*(sideX(y,z)+out),y,z]
    const corner=(a,c,color)=>b.loft([a,c].map(y=>contour(d,y)),color,S.paint,false)
    const side=(a,c,color,from,to=cabEnd)=>b.loft([a,c].map(y=>
      Array.from({length:9},(_,i)=>{
        const lo=from===undefined?contour(d,y).at(-1)[2]:from,hi=typeof to==='function'?to(y):to
        return point(lo+(hi-lo)*i/8,y)
      })),color,S.paint,false)
    for(const [a,c] of screen.slice(1).map((v,i)=>[screen[i],v]))
      b.loft([a,c].map(([y,w])=>[face(d*w,y),face(d*halfWidth(y),y)]),grey,S.paint,false)
    b.loft(screen.map(([y,w])=>[face(d*w,y,.012),face(d*(w+.028),y,.012)]),rubber,S.rubber,false)

    for(const [a,c,color] of [[.9,1.25,red],[1.25,1.66,yellow],[1.66,2.86,grey],[2.86,3.1,yellow],
      [3.1,3.17,red],[3.17,3.26,yellow],[3.26,3.33,yellow],[3.33,3.38,yellow],[3.38,3.41,yellow]])corner(a,c,color)
    // The skirt is cut back diagonally underneath the bumper.
    const skirt=y=>.78+(.9-y)*.24
    for(const [a,c,color] of bands.slice(0,3))b.loft([a,Math.min(c,.9)].map(y=>
      Array.from({length:7},(_,i)=>point(skirt(y)+(cabEnd-skirt(y))*i/6,y))),color,S.paint,false)
    side(.9,.96,red);side(.96,1.66,yellow);side(1.66,1.72,grey)
    side(2.82,2.86,grey);side(2.86,3.1,yellow);side(3.1,3.17,red)
    for(const [a,c] of [[3.17,3.26],[3.26,3.33],[3.33,3.38],[3.38,3.41]])side(a,c,yellow)
    // Driver's door on the right, one large side window on the left.
    const panes=d>0?[[.86,1.32],[1.55,1.91]]:[[.86,2.11]]
    let from
    for(const [lo,hi] of [...panes,[cabEnd,cabEnd]]){
      // The foremost edge leans back with the windscreen.
      const slope=lo<1?.1:0,lean=(z,y)=>z+(y-1.72)*slope*(hi-z)/(hi-lo)
      side(1.72,2.82,grey,from,y=>lo+(y-1.72)*slope)
      if(lo===hi)break
      from=hi
      const ring=(inset,rad,out)=>rounded(lo+inset,hi-inset,1.72+inset,2.82-inset,rad,(z,y)=>point(lean(z,y),y,out))
      const pane=ring(.045,.07,.006)
      b.loft([ring(0,.001,0),ring(.024,.075,.012),pane],rubber,S.rubber)
      b.loft([ring(.045,.07,-.05),pane],0x353b3e,S.cab)
      glass.fan(pane,0x1b2b31,S.window)
    }
    if(d>0){
      for(const z of [1.4,2.08])b.bar(point(z,1.02,.035),point(z,1.82,.035),.017,rubber,S.rubber,8)
      for(const z of [1.45,2.02])b.loft([.6,1.7].map(y=>[point(z,y,.003),point(z+.009,y,.003)]),0x8a6410,S.body,false)
      b.bar(point(1.8,1.43,.03),point(1.94,1.43,.03),.012,chrome,S.steel,6)
      b.bar(point(1.9,1.32,0),point(1.9,1.32,.014),.019,chrome,S.steel,8)
      b.box(1.21,.63,1.74,.13,.07,.38,rubber,S.rubber)
      b.bar([1.18,.42,1.58],[1.18,.42,1.9],.015,0x2c3337,S.steel,6)
    }
    // Lamps sit in rectangular housings within the red panel.
    const housing=(lo,hi,y0,y1,out,c,m)=>b.fan(rounded(lo,hi,y0,y1,.025,(x,y)=>face(d*x,y,out)),c,m)
    housing(.5,.9,.955,1.2,.004,rubber,S.rubber)
    housing(.512,.888,.967,1.188,.009,0xb9bcb8,S.steel)
    for(const x of [.592,.737]){
      const on=!tail
      lampBulb(b,out=>face(d*x,1.077,out-.012),.063,on?0xf7fbff:0x9aa4a6,on?0xfffdf1:0xb9c0c0)
    }
    for(const y of [1.034,1.12])
      lampBulb(b,out=>face(d*.845,y,out-.014),.029,tail?0x9c1812:0x7a1f1e,tail?0xc4382a:0x8c2a26)
    const lamp=tail?.845:.737
    glow(parent,mat.flare,face(d*lamp,1.077,.085),tail?.75:1.04,tail?.7:1.02,tail?0xff3d1c:0xfff1d8,tail?.35:.92)
    if(!tail&&!traffic)glow(parent,mat.flare,face(d*lamp,1.077,.09),1.6,.1,0xffeccb,.55)
    b.loft([.9,1.25].map(y=>[face(d*.455,y,.003),face(d*.467,y,.003)]),0x5c1014,S.body,false)
    // White mirror shell on a curved yellow bracket.
    b.box(d*1.17,3.05,.98,.07,.2,.09,yellow,S.paint)
    const arm=[[1.19,3.1,.98],[1.27,3.115,.96],[1.335,3.08,.94],[1.365,3.0,.925],[1.36,2.8,.92],[1.35,2.6,.92]]
    for(let i=1;i<arm.length;i++){
      const [p,q]=[arm[i-1],arm[i]].map(([x,y,z])=>[d*x,y,z])
      b.bar(p,q,.013,yellow,S.paint,8)
    }
    b.bar([d*1.19,2.98,.98],[d*1.35,3.02,.925],.009,yellow,S.paint,6)
    const shell=(w,h,z)=>rounded(d*1.35-w,d*1.35+w,2.4-h,2.4+h,Math.min(.05,w*.8),(x,y)=>[x,y,z])
    b.loft([shell(.045,.13,.86),shell(.075,.17,.885),shell(.088,.185,.93),shell(.088,.185,.955)],0xe5e8e6,S.paint)
    b.fan(shell(.045,.13,.86),0xe5e8e6,S.paint)
    b.fan(shell(.088,.185,.955),rubber,S.rubber)
    b.fan(shell(.076,.172,.958),0x425968,S.glass)
    if(tail||traffic)wiperParts(b,d)
    b.bar(face(d*pivotX,pivotY,.002),face(d*pivotX,pivotY,.055),.027,0x272e33,S.steel,10)
  }
  // Curved roof front and the enclosed underside behind the coupler.
  const crown=Array.from({length:21},(_,i)=>face((i/10-1)*halfWidth(3.41),3.41))
  b.loft([crown,crown.map(([x])=>[x,3.44,1.25]),crown.map(([x])=>[x,3.44,cabEnd])],yellow,S.paint,false)
  for(const d of [-1,1])b.loft([contour(d,3.41),contour(d,3.41).map(([,,z])=>[d*halfWidth(3.41),3.44,z+.2])],yellow,S.paint,false)
  for(const d of [-1,1])b.loft([[d*sideX(3.41,.95),3.41,.95],[d*sideX(3.41,1.39),3.41,1.39],[d*.93,3.41,cabEnd]].map(([x,y,z])=>[[x,y,z],[d*halfWidth(3.41)*.8,3.44,z]]),yellow,S.paint,false)
  b.bar(face(0,3.36,0),face(0,3.36,.02),.03,0x3b4145,S.steel,12)
  b.bar(face(0,3.36,.02),face(0,3.36,.028),.024,tail?0x70797c:0xfffdf0,S.light,12)
  if(!tail&&!traffic)glow(parent,mat.flare,face(0,3.36,.05),.5,.45,0xfffbef,.55)
  b.bar([.3,3.42,1.3],[.3,3.68,1.3],.06,0x8b8d88,S.steel,10)
  // The destination display hangs behind the upper windscreen. It is opaque,
  // so the pane and its reflections are drawn over it.
  strip([[2.99,-.93,.93],[3.26,-.93,.93],[3.33,-.89,.89]],0x0b0e10,S.rubber,-.07)
  const display=label(parent,sign,3.135,1.53,.268,-.06)
  display.name='Zielanzeige'
  display.renderOrder=0
  display.material.transparent=false
  display.material.depthWrite=true
  // Bright enough to read through the reflections on the screen.
  display.material.color.setScalar(1.55)
  label(parent,logos.dualNumber,1.077,.36,.162,.012)
  b.box(0,.72,1.6,1.62,.34,1.5,0x161b1f,S.rubber)
  coupler(b,traffic)
  // Fit the shared driver's desk behind this narrower windscreen and the display.
  const start=b.p.length
  fitCab(b,tail)
  for(let i=start;i<b.p.length;i+=3){
    const y=b.p[i+1]+.328,z=.235+dualCabShift+b.p[i+2]*1.136
    const limit=sideX(Math.max(.52,Math.min(3.3,y)),z)-.075
    const x=Math.max(-limit,Math.min(limit,b.p[i]*.972))
    b.p[i]=x;b.p[i+1]=y;b.p[i+2]=Math.max(z,face(x,Math.max(.9,Math.min(3.3,y)))[2]+(y>2.9?.1:.05))
  }
}
// The driver and desk sit this much farther back than in the ET 2010.
export const dualCabShift=.12

// One half of a powered door. It has the livery of the body around it and
// slides outside the wall. Returns the vertex range of the button light.
export function dualLeaf(b,glass,dir,sgn,x,z,pane){
  const outer=x+dir*.022
  const panel=(a,c,color,m=S.paint,w=.765,dz=0)=>b.box(x+dir*.004,(a+c)/2,z+dz,.036,c-a,w,color,m)
  for(const [a,c,color] of bands)panel(a,c,color)
  panel(1.66,1.74,grey);panel(2.8,2.86,grey);panel(2.86,2.97,yellow)
  for(const s of [-1,1])panel(1.74,2.8,grey,S.paint,.14,s*.313)
  pane(b,glass,outer,2.27,z,.51,1.06,dir,.07,S.window)
  b.box(outer+dir*.004,1.75,z-sgn*.373,.024,2.43,.02,rubber,S.rubber)
  b.box(outer+dir*.002,1.75,z+sgn*.377,.014,2.43,.01,rubber,S.rubber)
  for(const [y,h] of [[1.14,1.2],[2.89,.18]])b.box(x-dir*.02,y,z,.014,h,.74,cream,S.cab)
  for(const s of [-1,1])b.box(x-dir*.02,2.27,z+s*.313,.014,1.06,.115,cream,S.cab)
  b.bar([x-dir*.05,1.1,z-sgn*.29],[x-dir*.05,2.05,z-sgn*.29],.016,0xe4e4dc,S.steel,6)
  const button=(p,r,c,m=S.steel)=>b.bar([outer+dir*p,1.5,z-sgn*.3],[outer+dir*(p+.013),1.5,z-sgn*.3],r,c,m,12)
  button(-.008,.05,rubber,S.rubber)
  button(.003,.042,0xc7a032)
  const start=b.attr.length
  button(.014,.03,0x274343,S.light)
  return {start,end:b.attr.length}
}

export function dualSide(b,glass,group,car,d,start,end,openings,sign,logos,pane,spansOf){
  const row=y=>at(wall,y)
  const skin=(a,c,color,lo,hi)=>b.loft([lo,hi].map(z=>[[d*row(a),a,z],[d*row(c),c,z]]),color,S.paint,false)
  const box=(w,y,z,s,h,l,c,m=S.paint)=>b.box(d*w,y,z,s,h,l,c,m)
  const mid=(start+end)/2,len=end-start
  const belt=[car===0?start:windows[car][0][0]-.07,car===2?end:windows[car].at(-1)[1]+.07]
  skin(2.97,3.1,yellow,start,end);skin(3.1,3.17,red,start,end)
  for(const [a,c] of [[3.17,3.26],[3.26,3.33],[3.33,3.38],[3.38,3.41]])skin(a,c,yellow,start,end)
  b.loft([start,end].map(z=>[[d*.93,3.41,z],[d*.83,3.44,z],[0,3.45,z]]),roofGrey,S.steel,false)
  // Leave the lining out at the joints, where the panels slide in.
  const lined=[car===0?start:start+.4,car===2?end:end-.4]
  box(1.24,3.06,(lined[0]+lined[1])/2,.06,.2,lined[1]-lined[0],cream,S.cab)
  for(const z of openings){
    box(1.255,2.965,z,.06,.05,1.52,rubber,S.rubber)
    box(1.312,3.0,z,.012,.012,1.54,0x8d6510,S.body)
    for(const s of [-1,1])box(1.245,1.8,z+s*.768,.09,2.36,.03,rubber,S.rubber)
  }
  const cuts=[start,...openings.flatMap(z=>[z-.78,z+.78]),end]
  for(let i=0;i<cuts.length;i+=2){
    const lo=cuts[i],hi=cuts[i+1],size=hi-lo,z=(lo+hi)/2
    for(const [a,c,color] of bands)skin(a,c,color,lo,hi)
    // The window band stops short of the joints.
    const from=Math.max(lo,belt[0]),to=Math.min(hi,belt[1])
    for(const [a,c] of [[lo,from],[to,hi]])if(c>a)skin(1.66,2.86,yellow,a,c)
    skin(1.66,1.72,grey,from,to);skin(2.82,2.86,grey,from,to);skin(2.86,2.97,yellow,lo,hi)
    const inner=Math.max(lo,lined[0]),outer=Math.min(hi,lined[1])
    for(const [y,h] of [[1.36,.74],[2.88,.13]])box(1.235,y,(inner+outer)/2,.06,h,outer-inner,cream,S.cab)
    const panes=windows[car].filter(([a,c])=>a>=lo-.001&&c<=hi+.001)
    for(const [a,c] of spansOf(lo,hi,panes)){
      if(Math.min(c,to)>Math.max(a,from))skin(1.72,2.82,grey,Math.max(a,from),Math.min(c,to))
      const near=Math.max(a,lined[0]),far=Math.min(c,lined[1])
      if(far>near)box(1.235,2.27,(near+far)/2,.06,1.12,far-near,cream,S.cab)
    }
    for(const [a,c] of panes){
      pane(b,glass,d*1.308,2.27,(a+c)/2,c-a,1.1,d,.06,S.glass)
      // Upper hopper windows, as fitted to all but the narrow panes.
      if(c-a>1)box(1.316,2.55,(a+c)/2,.018,.028,c-a-.09,rubber,S.rubber)
    }
    for(const joint of panes.slice(1))box(1.31,1.28,joint[0]-.07,.005,.7,.007,0xb07d10,S.body)
  }
  // Dark end frame around the gangway, visible where a bend opens the joint.
  for(const z of [car===0?null:start-.002,car===2?null:end+.002])if(z!==null){
    box(1.215,1.86,z,.09,2.6,.03,rubber,S.rubber)
    box(.5,3.23,z,1.0,.24,.024,rubber,S.rubber)
    box(.62,3.07,z,1.24,.13,.024,rubber,S.rubber)
    box(.29,3.49,z,.58,.3,.024,rubber,S.rubber)
  }
  if(car===1)return
  // Side display above the windows between the two doors.
  const near=v=>car===0?v:lengths[2]-v,u=near(8.22)
  box(1.302,3.085,u,.034,.21,1.2,rubber,S.rubber)
  decal(group,sign,[d*1.322,3.085,u],1.05,.184,d*Math.PI/2,0,false)
  for(const z of [2.39,13.3]){
    // Side repeaters with a ribbed amber lens.
    box(1.316,2.17,near(z),.02,.2,.075,rubber,S.rubber)
    for(const k of [-1,1])b.sphere(d*1.324,2.17+k*.045,near(z),.024,.042,.028,0xa3551c,S.paint,10)
  }
  decal(group,logos.serial,[d*1.309,.63,near(3.1)],.2,.09,d*Math.PI/2)
  if(logos.wordmark)decal(group,logos.wordmark,[d*1.316,1.32,near(4.45)],.5,.245,d*Math.PI/2)
  for(let i=0;i<9;i++)box(1.308,.78,near(3.47+i*.08),.01,.2,.025,0x8d3a12,S.body)
}

export function dualGear(b,car,start,end,len,traffic=false){
  const mid=(start+end)/2
  // Jakobs bogies carry the middle section and both adjoining ends.
  const trucks=car===1?[-pitch/2,len+pitch/2]:[car===0?bogieInset:len-bogieInset]
  for(const z of trucks){
    b.box(0,.42,z,1.5,.3,2.5,0x14191d,S.rubber)
    for(const d of [-1,1]){
      b.box(d*1.0,.42,z,.13,.2,2.75,0x363d42,S.steel)
      b.box(d*1.03,.24,z,.09,.11,.95,0x23292d,S.steel)
      for(const k of [-1.05,1.05]){
        const x=d*.717,zz=z+k
        b.bar([x-d*.07,wheel,zz],[x+d*.07,wheel,zz],wheel,0x636c72,S.steel,18)
        b.bar([x+d*.07,wheel,zz],[x+d*.1,wheel,zz],.3,0x1f262b,S.rubber,16)
        b.bar([x+d*.1,wheel,zz],[x+d*.35,wheel,zz],.12,0x47535d,S.steel,10)
      }
    }
  }
  const boxes=car===1?[[1.7,4.4],[4.7,7.77]]:[[5.45,5.75],[7.5,10.9]].map(([a,c])=>car===0?[a,c]:[len-c,len-a])
  for(const [a,c] of boxes)b.box(0,.62,(a+c)/2,2.05,.5,c-a,0x20272c,S.rubber)

  // Faceted grey covers run along the roof. They start behind the cab with a
  // sloping front and leave room there for the horn and aerials.
  const hood=(from,to,h,slopeFrom=0,slopeTo=0)=>{
    // Each row is a half-width and a height; the ends can slope inwards.
    const rows=[[1.0,0],[.86,.75],[.62,1]].map(([x,k])=>[x,3.4+(k===1?.01:0)+h*k,k])
    const at=(i,d,end)=>{
      const [x,y,k]=rows[i]
      return [d*x,y,end?to-slopeTo*k:from+slopeFrom*k]
    }
    for(const d of [-1,1]){
      for(let i=0;i<2;i++)b.loft([0,1].map(e=>[at(i,d,e),at(i+1,d,e)]),i?0x62676a:roofGrey,S.steel,false)
      if(traffic)continue
      // Panel joints and latches.
      const n=Math.max(1,Math.round((to-from)/1.75))
      for(let i=1;i<n;i++){
        const z=from+(to-from)*i/n
        if(z<from+slopeFrom+.05||z>to-slopeTo-.05)continue
        b.loft([-.007,.007].map(k=>rows.map(([x,y])=>[d*(x+.003),y+.003,z+k])),0x25292c,S.rubber,false)
      }
      for(let z=from+slopeFrom*.5+.45;z<to-slopeTo;z+=.875)b.box(d*.972,3.455,z,.02,.03,.06,0x2b3033,S.steel)
    }
    b.quad(at(2,-1,0),at(2,1,0),at(2,1,1),at(2,-1,1),0x4d5255,S.steel)
    for(const e of [0,1])
      b.fan([at(0,-1,e),at(1,-1,e),at(2,-1,e),at(2,1,e),at(1,1,e),at(0,1,e)],(e?slopeTo:slopeFrom)?roofGrey:roofDark,S.steel)
  }
  const fan=(z,y)=>{
    b.bar([0,y,z],[0,y+.03,z],.31,0x2a2f33,S.rubber,20)
    b.bar([0,y+.03,z],[0,y+.034,z],.08,0x6b7579,S.steel,12)
    for(let i=0;i<4;i++){
      const t=i*Math.PI/4,u=.3*Math.cos(t),v=.3*Math.sin(t)
      b.bar([-u,y+.033,z-v],[u,y+.033,z+v],.006,0x7c868a,S.steel,4)
    }
  }
  if(car!==1){
    const flip=z=>car===0?z:len-z,front=2.05
    if(car===0)hood(front,len-.02,.29,.75)
    else hood(.02,len-front,.29,0,.75)
    if(!traffic){
      for(const d of [-1,1]){
        for(const at of [4.4,6.35,9.6])for(let i=0;i<9;i++)
          b.box(d*.945,3.52,flip(at+i*.075),.07,.15,.032,0x24292c,S.steel)
      }
      for(const z of [4.75,5.65,9.95])fan(flip(z),3.70)
      // Aerials, fuse box and conduits on the cab roof.
      b.box(-.32,3.49,flip(1.55),.34,.1,.42,0x3d4347,S.steel)
      b.box(-.32,3.545,flip(1.55),.3,.012,.38,0x565c60,S.steel)
      b.bar([.02,3.43,flip(1.75)],[.02,3.6,flip(1.75)],.035,0x2b3034,S.steel,12,.022)
      b.box(.55,3.47,flip(1.7),.2,.06,.3,0x4a5054,S.steel)
      for(const x of [-.62,-.55,.3])b.bar([x,3.455,flip(1.35)],[x,3.455,flip(2.6)],.012,0x1f2427,S.rubber,6)
    }
    return
  }
  hood(.02,5.4,.29,0,.22)
  hood(8.98,len-.02,.29,.12,0)
  if(!traffic)for(const z of [1.5,3.3])fan(z,3.70)
  b.box(0,3.46,7.2,1.9,.05,3.6,0x4a5054,S.steel)
  if(!traffic){
    // Main switch, surge arrester and bus bars beside the pantograph.
    b.box(-.55,3.56,6.05,.5,.16,.6,0x3b4145,S.steel)
    b.bar([.55,3.48,6.0],[.55,3.74,6.0],.05,0x6d3b30,S.steel,10)
    for(let i=0;i<4;i++)b.bar([.55,3.53+i*.055,6.0],[.55,3.55+i*.055,6.0],.085,0x4f2c26,S.rubber,12)
    b.bar([.55,3.76,6.0],[.52,3.74,7.2],.014,0x8a5a3a,S.steel,6)
    for(const d of [-1,1])b.bar([d*.88,3.5,5.4],[d*.88,3.5,9],.016,0x1f2427,S.rubber,6)
  }
  // Single-arm pantograph, shown at the same wire height as the other fleets.
  const z=8.05,steel=0x3a4247
  for(const d of [-1,1]){
    for(const k of [-.75,.75]){
      b.bar([d*.52,3.48,z+k],[d*.52,3.68,z+k],.065,0x59342b,S.steel,8)
      if(!traffic)for(let i=0;i<3;i++)b.bar([d*.52,3.51+i*.055,z+k],[d*.52,3.53+i*.055,z+k],.095,0x452a25,S.rubber,10)
    }
    b.box(d*.52,3.71,z,.07,.06,1.7,steel,S.steel)
    b.bar([d*.13,4.2,z-1.0],[d*.42,4.66,z+.05],.022,steel,S.steel,6)
    for(const k of [-.17,.17]){
      b.bar([d*.72,4.734,z+.05+k],[d*.95,4.57,z+.05+k],.02,steel,S.steel,6)
    }
  }
  b.box(0,3.71,z-.72,1.04,.06,.08,steel,S.steel)
  b.box(0,3.71,z+.72,1.04,.06,.08,steel,S.steel)
  b.bar([0,3.74,z+.7],[0,4.2,z-1.0],.05,steel,S.steel,8)
  b.bar([.12,3.72,z+.45],[.09,4.13,z-1.03],.018,steel,S.steel,6)
  b.bar([-.13,4.2,z-1.0],[.13,4.2,z-1.0],.045,steel,S.steel,8)
  b.bar([-.45,4.66,z+.05],[.45,4.66,z+.05],.022,steel,S.steel,6)
  for(const k of [-.17,.17])b.box(0,4.734,z+.05+k,1.46,.035,.05,0x23292d,S.steel)
  for(const d of [-1,1])b.bar([d*.42,4.66,z-.12],[d*.42,4.72,z+.22],.018,steel,S.steel,6)
}

// Seat rows from the plan: position, facing direction and, for the two rows
// next to the driver's door, the side that has only a single window seat.
const endRows=[[2.72,1,1],[3.72,-1],[4.38,1],[5.48,-1,1],[7.73,1],[8.85,-1],[9.51,1],[10.62,-1]]
const middleRows=[1.565,2.43,3.29,4.15].map(z=>[z,1])
export const seatRows=[endRows,
  [...middleRows,...middleRows.map(([z])=>[lengths[1]-z,-1]).reverse()],
  endRows.map(([z,dir,single])=>[lengths[2]-z,-dir,single&&-single])]
// Single seats with their backs to the wall beside each joint.
export const wallSeats=[[12.84],[.92,lengths[1]-.92],[lengths[2]-12.84]]
const seatsAt=(single,d)=>single===d?[.985]:[.545,.985]

// Raised floor with a stairwell at every doorway.
export function dualFloor(b,start,end,openings){
  const mid=(start+end)/2,len=end-start
  b.box(0,deck-.05,mid,1.7,.1,len,slate,S.cab)
  const cuts=[start,...openings.flatMap(z=>[z-.77,z+.77]),end]
  for(const d of [-1,1]){
    for(let i=0;i<cuts.length;i+=2)
      b.box(d*1.05,deck-.23,(cuts[i]+cuts[i+1])/2,.4,.46,cuts[i+1]-cuts[i],slate,S.cab)
    for(const z of openings){
      const middle=(entranceStep+deck)/2
      b.box(d*1.175,entranceStep-.05,z,.23,.1,1.54,0x6f7776,S.cab)
      b.box(d*.957,middle-.1,z,.215,.2,1.54,0x6f7776,S.cab)
      b.box(d*.853,deck-.19,z,.02,.38,1.54,0x4d5356,S.cab)
      for(const [x,y] of [[1.27,entranceStep],[1.05,middle],[.835,deck]])
        b.box(d*x,y+.004,z,.04,.01,1.52,0xf5c62a,S.cab)
    }
  }
}

export function addDualSalon(group,b,sign,car,start,end,openings,seatedRider){
  const mid=(start+end)/2,len=end-start,rail=0xb9bfbe
  dualFloor(b,start,end,openings)
  b.box(0,3.08,mid,2.46,.1,len,0xe5dfcf,S.cab)
  for(const d of [-1,1]){
    b.box(d*.62,3.02,mid,.2,.03,len-.2,0xf7eed9,S.light)
    b.box(d*.62,3.032,mid,.29,.02,len,0x9aa0a0,S.cab)
    b.bar([d*.5,2.86,start+.05],[d*.5,2.86,end-.05],.018,rail,S.steel)
    for(let z=start+.6;z<end;z+=1.6)b.bar([d*.5,2.86,z],[d*.5,3.04,z],.014,rail,S.steel,6)
    // Glazed screens and rails on both sides of each stairwell.
    for(const z of openings)for(const s of [-1,1]){
      const v=z+s*.795
      if(v<start+.02||v>end-.02)continue
      b.box(d*1.03,deck+.39,v,.4,.78,.03,cream,S.cab)
      b.bar([d*.82,deck,v],[d*.82,3.03,v],.02,rail,S.steel)
      b.bar([d*.82,deck+.8,v],[d*1.2,deck+.8,v],.017,rail,S.steel,6)
      b.bar([d*1.18,entranceStep+.75,z+s*.74],[d*.84,deck+.8,z+s*.74],.016,rail,S.steel,6)
      b.box(d*.8,2.3,v,.05,.12,.08,0xe6b528,S.cab)
    }
  }
  // The older fleet has muted green-grey upholstery on a raised floor.
  const retone=(first,tone)=>{
    for(let k=tone;k<b.attr.length;k+=4)if(b.attr[k]>b.attr[k+1]*2.2&&b.attr[k]>b.attr[k+2]*2.2){
      const shade=b.attr[k]>.6?1:.58
      b.attr[k]=.29*shade;b.attr[k+1]=.43*shade;b.attr[k+2]=.41*shade
    }
    for(let k=first+1;k<b.p.length;k+=3)b.p[k]+=deck-.43
  }
  for(const z of wallSeats[car])for(const d of [-1,1]){
    const first=b.p.length,tone=b.attr.length
    seat(b,0,0,1)
    for(let k=first;k<b.p.length;k+=3){
      const u=b.p[k],v=b.p[k+2]
      b.p[k]=d*(.92-v);b.p[k+2]=z+d*u
    }
    retone(first,tone)
  }
  for(const [i,[z,dir,single]] of seatRows[car].entries())for(const d of [-1,1]){
    const first=b.p.length,tone=b.attr.length
    for(const x of seatsAt(single,d))seat(b,d*x,z,dir)
    retone(first,tone)
    if((i*3+car+d+5)%5===0){
      const from=b.p.length,rider=b.attr.length
      seatedRider(b,d*.985,z-dir*.073,dir*Math.PI/2,(car*5+i)%12)
      for(let n=rider+3;n<b.attr.length;n+=4)if(b.attr[n]===S.matte)b.attr[n]=S.cab
      for(let k=from+1;k<b.p.length;k+=3)b.p[k]+=deck-.43
    }
  }
  for(const z of [start,end]){
    const facing=z===start?1:-1
    if((car===0&&facing===1)||(car===2&&facing===-1)){
      // Partition and door behind the driver's cab.
      b.box(0,2.02,z-facing*.01,2.4,2.04,.04,cream,S.cab)
      b.box(0,1.98,z+facing*.02,.72,1.92,.03,0x6d777e,S.cab)
      b.panel(0,2.4,z+facing*.036,.56,.86,.05,0x24353d,S.glass)
      b.box(.27,1.9,z+facing*.05,.13,.03,.04,rail,S.steel)
      continue
    }
    for(const d of [-1,1]){
      // Deep portals either side of the round gangway floor.
      b.box(d*1.05,2.01,z+facing*.3,.4,2.02,.6,cream,S.cab)
      b.box(d*.845,2.01,z+facing*.53,.03,2.02,.14,0x3a3f43,S.rubber)
      // Dark back of the slot that takes the joint panel.
      b.box(d*1.257,1.85,z+facing*.3,.01,2.6,.6,rubber,S.rubber)
    }
  }
  const u=openings.length?(openings[0]+openings[1])/2:mid
  b.box(0,2.88,u,.9,.27,.12,0x232b30,S.cab)
  for(const d of [-1,1])decal(group,sign,[0,2.88,u+d*.063],.84,.236,d===1?0:Math.PI,0,false)
}

// Passing trains share the exterior but only have a plain interior.
export function dualTrafficSalon(b,car,start,end,openings){
  const mid=(start+end)/2,len=end-start
  b.box(0,deck-.06,mid,2.5,.12,len,slate,S.cab)
  b.box(0,3.08,mid,2.46,.1,len,0xe5dfcf,S.cab)
  for(const d of [-1,1]){
    b.box(d*.62,3.02,mid,.2,.03,len-.2,0xf7eed9,S.light)
    for(const [z,dir,single] of seatRows[car]){
      const [x,w]=single===d?[.985,.43]:[.765,.87]
      b.box(d*x,deck+.37,z,w,.1,.42,0x4a6e69,S.cab)
      b.box(d*x,deck+.7,z-dir*.24,w,.66,.08,0x4a6e69,S.cab)
    }
    for(const z of openings)b.bar([d*.82,deck,z+.795],[d*.82,3.03,z+.795],.02,0xb9bfbe,S.steel)
  }
}

// Rigid panels in each joint, painted like the body. They sit between the rubber
// and the shell, stay halfway between the two sections and slide in under the
// ends of the walls and the roof cover on a bend.
export const coverHalf=.5
export const coverInset=.028
export function jointCovers(mat,group,car,next,len){
  const joint=new T.Group(),sides=[-1,1].map(d=>{
    const b=new Batch(),inset=coverInset
    const rows=(points,color,m=S.paint)=>b.loft([-coverHalf,coverHalf].map(z=>points.map(([y,x])=>[d*x,y,z])),color,m,false)
    const skin=(a,c,color)=>rows([[a,at(wall,a)-inset],[c,at(wall,c)-inset]],color)
    for(const [a,c,color] of [...bands.slice(0,3),[.96,3.1,yellow],[3.1,3.17,red]])skin(a,c,color)
    rows([3.17,3.26,3.33,3.38].map(y=>[y-inset*(y-3.17)*4,at(wall,y)-inset]),yellow)
    rows([[3.356,1.042],[3.39,.965],[3.59,.835],[3.672,.6],[3.672,-.1]],roofGrey,S.steel)
    // Dark seam where the two halves of the panel meet.
    b.loft([-.022,.022].map(z=>[...wall.slice(0,10),[3.39,.965],[3.59,.835],[3.672,.6]].map(([y,x],i)=>
      [d*(x-(i<10?inset+Math.max(0,y-3.17)*inset*4:0)+.004),y+(i<10?0:.004),z])),rubber,S.rubber,false)
    const mesh=b.mesh(mat.main,joint)
    mesh.name='Gelenkverkleidung'
    return {d,mesh}
  })
  // Round gangway floor on the shared bogie.
  const floor=new Batch(),ring=Array.from({length:32},(_,i)=>{
    const a=i*Math.PI/16
    return [Math.max(-.83,Math.min(.83,Math.cos(a))),deck+.004,Math.sin(a)]
  })
  floor.fan(ring.reverse(),0x4f565a,S.cab)
  floor.mesh(mat.main,joint)
  group.add(joint)
  const a=new T.Vector3(),c=new T.Vector3(),inverse=new T.Matrix4()
  // How far a wall moves in from its straight position above a panel. A wall is
  // straight, so its end and the point over the panel's edge are the extremes.
  function squeeze(section,d,end,inner){
    a.set(d*1.31,1.3,end).applyMatrix4(section.matrix).applyMatrix4(inverse)
    c.set(d*1.31,1.3,inner).applyMatrix4(section.matrix).applyMatrix4(inverse)
    const t=(Math.sign(c.z)*coverHalf-a.z)/(c.z-a.z)
    return t<0||t>1?0:Math.min(d*a.x,d*(a.x+(c.x-a.x)*t))-1.31
  }
  return ()=>{
    a.set(0,0,len).applyMatrix4(car.matrix);c.set(0,0,0).applyMatrix4(next.matrix)
    joint.position.copy(a).add(c).multiplyScalar(.5)
    joint.quaternion.copy(car.quaternion).slerp(next.quaternion,.5)
    joint.updateMatrix()
    inverse.copy(joint.matrix).invert()
    for(const {d,mesh} of sides)
      mesh.position.x=d*Math.min(0,squeeze(car,d,len,len-1),squeeze(next,d,0,1))
  }
}
