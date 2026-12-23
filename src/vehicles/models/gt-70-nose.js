import * as T from 'three'
import { Batch, S, glow } from '../../rendering/geometry.js'
import { driverFootwell } from '../train-driver.js'
import { makeLettering } from '../train-branding.js'
import { fairing } from './gt-70-body.js'
import { gt70Seat,lowFloor,rise } from './gt-70-salon.js'

const yellow=0xffbd05, red=0xc21b24, rubber=0x10171c

// The windscreen is steep above the bumper and leans back progressively
// towards the roof. It also curves gently across its width. Shape taken from
// the side elevations and from photos of cars 230, 235, 238 and 320.
const depth=y=>.25+.15*Math.max(0,y-1.17)**2
export const surfaceDepth=(x,y)=>depth(y)+.065*x*x
const point=(x,y,out=0)=>[x,y,surfaceDepth(x,y)-out]

// Both ends taper in plan. Half the body width at a distance behind the tip.
const seam=1.048,tapered=z=>1.309-.2*Math.max(0,(seam-z)/seam)**1.5
// Corner between the windscreen and the side wall at a given height.
function corner(y){
  let x=1.2
  for(let i=0;i<4;i++)x=tapered(surfaceDepth(x,y))
  return [x,surfaceDepth(x,y)]
}

// The bumper is a separate moulding with bevelled ends that wraps around
// the corners of the body.
const bevel=1,bumperEnd=1.13,bumperBack=.62
const bumperDepth=(x,y)=>.075+(1.17-y)*.06+.065*x*x+Math.max(0,Math.abs(x)-bevel)*1.2
const bumperPoint=(x,y,out=0)=>[x,y,bumperDepth(x,y)-out]
const across=(x0,x1,n)=>[...new Set([...Array.from({length:n+1},(_,i)=>x0+(x1-x0)*i/n),
  ...[-bevel,bevel].filter(x=>x>x0&&x<x1)])].sort((a,b)=>a-b)

function label(parent,texture,x,y,width,height,out=.018,project=point){
  const geometry=new T.PlaneGeometry(width,height,24,2)
  const positions=geometry.attributes.position
  for(let i=0;i<positions.count;i++){
    const u=x-positions.getX(i),v=y+positions.getY(i)
    positions.setXYZ(i,...project(u,v,out))
  }
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,transparent:true,side:T.DoubleSide,depthWrite:false}))
  mesh.renderOrder=2
  parent.add(mesh)
  return mesh
}

function wiper(b,angle){
  const pivot=[.76,1.235]
  const tip=[pivot[0]-.98*Math.cos(angle),pivot[1]+.98*Math.sin(angle)]
  const blade=[tip[0]-.42*Math.cos(angle),tip[1]+.42*Math.sin(angle)]
  const curvedBar=(a,c,r,color,out)=>{
    for(let i=0;i<8;i++){
      const at=t=>point(a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,out)
      b.bar(at(i/8),at((i+1)/8),r,color,S.rubber,6)
    }
  }
  curvedBar(pivot,tip,.013,rubber,.045)
  curvedBar(tip,blade,.018,0x151d22,.047)
  b.bar(point(...pivot,.015),point(...pivot,.06),.033,0x30383c,S.steel,10)
}

export function gt70Wiper(car,mat){
  const b=new Batch()
  wiper(b,.10)
  const geometry=b.mesh(mat.main,car).geometry
  const position=geometry.attributes.position,rest=position.array.slice()
  position.setUsage(T.DynamicDrawUsage)
  return sweep=>{
    const angle=sweep*1.1,c=Math.cos(angle),s=Math.sin(angle)
    for(let i=0;i<rest.length;i+=3){
      const x=rest[i]-.76,y=rest[i+1]-1.235
      const u=.76+x*c+y*s,v=1.235-x*s+y*c
      position.setXYZ(i/3,u,v,rest[i+2]+surfaceDepth(u,v)-surfaceDepth(rest[i],rest[i+1]))
    }
    position.needsUpdate=true
  }
}

function cabin(b){
  b.box(0,.633,1.061,2.094,.15,1.324,0x272e35,S.cab)
  b.box(0,2.646,1.099,2.301,.049,1.254,0x252f35,S.cab)
  b.box(0,1.715,1.711,2.431,2.047,.062,0x252f35,S.cab)
  b.panel(0,1.997,1.673,.654,1.084,.034,0x0b161b,S.glass)
  driverFootwell(b,0x46525b)
  b.box(0,1.465,.68,2.043,.038,.685,0x667480,S.cab)
  b.box(0,1.498,.77,1.772,.05,.403,0x232e36,S.cab)
  b.loft([1.511,1.705].map((y,i)=>[[-.618+i*.067,y,.374+i*.11],[.553-i*.067,y,.374+i*.11]]),0x6a777d,S.cab,false)
  b.box(0,1.279,1.279,.494,.125,.432,0x132129,S.cab)
  b.panel(0,1.657,1.473,.539,.835,.115,0x161b23,S.cab)
  b.sphere(0,1.977,1.451,.199,.225,.079,0x1b262f,S.cab)
}

function rearSalon(b){
  const floor=lowFloor+rise
  b.box(0,floor-.067,.86,2.3,.134,.95,0x43484b,S.cab)
  b.box(0,floor+.002,.86,.66,.004,.95,0x383d40,S.cab)
  b.box(0,.95,.4,2.2,.52,.03,0xddd2ae,S.cab)
  for(const side of [-1,1])for(const z of [.78,1.25]){
    const start=b.p.length,x=side*.87
    b.box(side*.98,floor+.155,z,.4,.31,.4,0x4a565d,S.cab)
    const own=b.p.length
    gt70Seat(b,0,0,1,floor)
    for(let i=own;i<b.p.length;i+=3){
      const u=b.p[i],v=b.p[i+2]
      b.p[i]=x-side*v
      b.p[i+2]=z+side*u
    }
  }
}

// Interior lining between the last ceiling panel and the rear window. The
// passenger camera sits right next to it.
function rearLining(b){
  const cream=0xddd2ae
  const row=(z,ys)=>[-1.24,-.69,.69,1.24].map((x,i)=>{
    const w=Math.sign(x)*Math.min(Math.abs(x),tapered(z??surfaceDepth(x,ys[i]))-.02)
    return [w,ys[i],z??surfaceDepth(w,ys[i])+.1]
  })
  b.loft([row(1.09,[2.42,2.7,2.7,2.42]),row(null,[2.6,2.64,2.64,2.6]),row(null,[2.56,2.56,2.56,2.56])],cream,S.cab,false)
  // Sill between the seat platform and the covered part of the window.
  const xs=Array.from({length:9},(_,i)=>(i/4-1)*1.16)
  b.loft([xs.map(x=>[x,1.27,surfaceDepth(x,1.27)+.045]),xs.map(x=>[x,1.245,.44])],cream,S.cab,false)
  for(const d of [-1,1])b.loft([[.7,.7],[1.13,1.225]].map(([a,c])=>
    [.36,.6,.84,1.09].map((z,i)=>[d*(tapered(z)-.03),a+(c-a)*i/3,z])),cream,S.cab,false)
  b.box(0,1.46,.335,.32,.055,.05,0x14191c,S.cab)
}

function rearCoupler(b){
  b.bar([0,.60,.48],[0,.60,-.27],.083,0x353c44,S.steel,10)
  b.box(0,.60,-.28,.56,.27,.25,0x252c31,S.steel)
  b.box(0,.60,-.414,.50,.23,.025,0x40484c,S.steel)
  b.bar([0,.60,-.43],[0,.60,-.46],.11,0x252c31,S.steel,12)
  for(const d of [-1,1]){
    b.bar([d*.20,.52,.30],[d*.20,.43,-.20],.028,rubber,S.rubber,8)
    b.bar([d*.20,.43,-.20],[d*.20,.46,-.36],.028,rubber,S.rubber,8)
  }
}

// Dark hood in front of the roof equipment. It starts well behind the
// windscreen, so the yellow brow is visible from above.
export const hoodEnd=1.95
function hood(b){
  const row=(half,y,z)=>across(-half,half,8).map(x=>[x,y,z+.065*x*x])
  b.loft([row(.98,3.065,1.08),row(.95,3.28,1.36),row(.9,3.432,hoodEnd-.053)],fairing,S.paint,false)
  for(const d of [-1,1]){
    const low=[d*.98,3.065,1.142],mid=[d*.95,3.28,1.419],top=[d*.9,3.432,hoodEnd]
    const back=[d*1.285,3.062,1.52],side=[d*1.185,3.25,1.72],end=[d*1.1,3.42,hoodEnd]
    b.loft([[low,back],[mid,side],[top,end]],fairing,S.paint,false)
    b.fan([back,[d*1.285,3.062,hoodEnd],end,side],fairing,S.paint)
  }
  // Yellow roof edge below the hood.
  b.quad([-1.283,3.059,1.05],[-1.283,3.059,hoodEnd],[1.283,3.059,hoodEnd],[1.283,3.059,1.05],yellow,S.paint)
}

function bumperMoulding(b,tail){
  const strip=(x0,x1,y0,y1,color,material=S.paint,out=0,n=8)=>
    b.loft([y0,y1].map(y=>across(x0,x1,n).map(x=>bumperPoint(x,y,out))),color,material,false)
  const face=.065,lo=.89,hi=1.07,top=1.15,bottom=tail?.70:.80
  const wrap=(rows,color)=>{
    for(const d of [-1,1])b.loft(rows.map(([y,out])=>[
      bumperPoint(d*bumperEnd,y,out),[d*(tapered(.42)+.012),y,.42],[d*(tapered(bumperBack)+.012),y,bumperBack]
    ]),color,S.paint,false)
  }
  if(!tail){
    // The coupler cover projects below the lights, above a red lower edge.
    const rows=[[.20,.115],[.25,.15],[.40,.15],[.71,.15],[.77,.09],[.80,face]]
    for(const [part,color] of [[rows.slice(0,3),red],[rows.slice(2),yellow]]){
      b.loft(part.map(([y,out])=>across(-bumperEnd,bumperEnd,16).map(x=>
        bumperPoint(x,y,out-(y<.8?lowerCurve*x*x:0)))),color,S.paint,false)
      wrap(part.map(([y,out])=>[y,out-(y<.8?lowerCurve*bumperEnd**2:0)]),color)
    }
  }
  for(const [a,c] of [[bottom,lo],[hi,top]])strip(-bumperEnd,bumperEnd,a,c,yellow,S.paint,face,16)
  for(const [a,c] of [[-bumperEnd,-.99],[-.53,.53],[.99,bumperEnd]])strip(a,c,lo,hi,yellow,S.paint,face)
  wrap([[bottom,face],[top,face]],yellow)
  // Shelf between the bumper and the lower edge of the windscreen.
  const xs=across(-bumperEnd,bumperEnd,16)
  b.loft([xs.map(x=>bumperPoint(x,top,face)),xs.map(x=>[x*1.02,1.185,Math.max(surfaceDepth(x,1.17),bumperDepth(x,1.17))+.01])],yellow,S.paint,false)
  for(const d of [-1,1])
    b.fan([bumperPoint(d*bumperEnd,top,face),[d*(tapered(.42)+.012),top,.42],[d*(tapered(bumperBack)+.012),top,bumperBack],
      [d*tapered(bumperBack),1.165,bumperBack],[d*bumperEnd*1.02,1.185,.35]],yellow,S.paint)
  if(tail)b.loft([xs.map(x=>bumperPoint(x,bottom,face)),xs.map(x=>[x,bottom,.42])],yellow,S.paint,false)

  for(const d of [-1,1]){
    // Recessed rectangular clusters with separate outer and inner lenses.
    const left=d<0?-.99:.53,right=d<0?-.53:.99
    strip(left,right,lo,hi,0x181b1b,S.rubber,.022)
    for(const y of [lo,hi])
      b.loft([face,.022].map(out=>across(left,right,4).map(x=>bumperPoint(x,y,out))),yellow,S.paint,false)
    for(const x of [left,right])
      b.loft([face,.022].map(out=>[bumperPoint(x,lo,out),bumperPoint(x,hi,out)]),yellow,S.paint,false)
    const lens=(a,c,color)=>strip(Math.min(d*a,d*c),Math.max(d*a,d*c),.915,1.045,color,S.light,.027,2)
    lens(.77,.96,tail?0xb9bfbd:0xfff1cb)
    lens(.57,.65,tail?0xef3021:0xc8741c)
    lens(.66,.74,tail?0xef3021:0x7a201c)
  }
}
const lowerOut=.15,lowerCurve=.025

export function gt70Front(b,glass,parent,mat,sign,number,tail,traffic,trafficCab){
  const heights=(y0,y1,n)=>Array.from({length:n+1},(_,i)=>y0+(y1-y0)*i/n)
  // Bands across the windscreen, inset from the tapering corners.
  const face=(y0,y1,inset,color,material,{n=1,out=0,buf=b}={})=>
    buf.loft(heights(y0,y1,n).map(y=>{
      const w=corner(y)[0]-inset
      return Array.from({length:17},(_,i)=>point((i/8-1)*w,y,out))
    }),color,material,false)
  bumperMoulding(b,tail)
  hood(b)
  if(tail){
    b.box(0,.45,.72,2.1,.5,.03,0x1c2429,S.rubber)
    rearCoupler(b)
  }
  face(1.16,1.23,0,rubber,S.rubber)
  face(2.88,2.93,0,rubber,S.rubber)
  face(1.23,2.88,.1,0x233640,S.window,{n:6,buf:glass})
  // Yellow brow, swept back to the roof.
  const brow=[[2.93,depth(2.93)],[2.99,.79],[3.035,.92],[3.06,1.1]]
  b.loft(brow.map(([y,z])=>{
    let w=1.28
    for(let i=0;i<3;i++)w=Math.min(1.286,tapered(z+.065*w*w))
    return Array.from({length:17},(_,i)=>{const x=(i/8-1)*w;return [x,y,z+.065*x*x]})
  }),yellow,S.paint,false)

  for(const d of [-1,1]){
    // Columns run from a front edge to the seam with the straight body side.
    const wall=(rows,color,material,buf=b,offset=0)=>buf.loft(rows.map(([yf,zf,yb])=>
      Array.from({length:5},(_,i)=>{
        const f=i/4,z=zf+(seam-zf)*f
        return [d*(tapered(z)+offset),yf+(yb-yf)*f,z]
      })),color,material,false)
    const post=y=>corner(y)[1]
    // Black windscreen surround and the narrow post beside it.
    const ys=heights(1.16,2.93,6)
    b.loft(ys.map(y=>{
      const [w,z]=corner(y)
      return [point(d*(w-.1),y),[d*w,y,z],[d*tapered(z+.055),y,z+.055]]
    }),rubber,S.rubber,false)
    // The red skirt keeps its height up to the bumper. The window line drops
    // towards the windscreen.
    const front=tail?.5:.45
    wall([[.20,front,.20],[.62,front,.65]],red,S.paint)
    wall([[.62,front,.65],[1.0,front,1.0],[1.09,.44,1.17]],yellow,S.paint)
    wall([[1.09,.44,1.17],[1.13,.42,1.225]],rubber,S.rubber,b,.004)
    const pane=[0,1,2,3,4,5].map(k=>{
      const y=1.13+k*.292
      return [y,post(y)+.05,1.225+k*.273]
    })
    wall(pane,0x233640,S.window,glass)
    wall([[2.59,post(2.59)+.05,2.59],[2.64,post(2.64)+.05,2.64]],rubber,S.rubber,b,.004)
    wall([2.64,2.79,2.93].map(y=>[y,post(y)+.05,y]),yellow,S.paint)
    wall([[2.93,post(2.93),2.93],[2.99,.895,2.99],[3.06,seam-.002,3.06]],yellow,S.paint)
    // Single-ended car: one mirror on the door side, none at the rear.
    if(!tail&&d>0){
      b.bar([1.25,2.75,.76],[1.5,2.72,.62],.026,rubber,S.rubber,6)
      b.box(1.5,2.47,.62,.17,.46,.12,0x171e22,S.rubber)
      b.box(1.5,2.47,.684,.14,.42,.008,0x5d727c,S.glass)
    }
    if(!traffic)glow(parent,mat.flare,bumperPoint(d*(tail?.655:.865),.97,.08),.7,.45,tail?0xff3020:0xfff3d9,.55)
  }
  // The destination display hangs behind the upper windscreen. It is opaque,
  // so the pane and its reflections are drawn over it.
  face(2.57,2.89,0,0x101512,S.rubber,{n:2,out:-.07})
  const display=label(parent,sign,0,2.72,1.91,.25,-.06)
  display.name='Zielanzeige'
  display.renderOrder=0
  display.material.transparent=false
  display.material.depthWrite=true
  label(parent,makeLettering(null,false),0,1.0,.30,.13,.083,bumperPoint)
  if(tail)label(parent,makeLettering(number,false),-.88,.79,.20,.095,.083,bumperPoint)
  else label(parent,makeLettering(number),-.86,.30,.24,.10,.018,
    (x,y,out)=>bumperPoint(x,y,lowerOut-lowerCurve*x*x+out))
  if(tail||traffic)wiper(b,.10)
  // Marker lamp at the foot of the roof hood.
  b.box(0,3.135,1.17,.2,.07,.07,0x14191c,S.rubber)
  b.box(0,3.137,1.131,.15,.04,.01,tail?0x8f9896:0xfff6de,S.light)
  if(tail){
    // The lower part of the rear window is covered. The third brake light
    // sits behind the glass, just above the cover.
    face(1.23,1.42,.1,0x11181c,S.rubber,{out:-.03})
    b.box(0,1.46,.3,.26,.025,.01,0xe03325,S.light)
    rearSalon(b)
    if(!traffic)rearLining(b)
    return
  }
  b.box(0,.19,.31,.52,.15,.35,0x252b30,S.steel)
  const start=b.p.length
  if(traffic)trafficCab(b,false)
  else cabin(b)
  // Keep the shared cab fittings behind the leaning windscreen and the display.
  for(let i=start;i<b.p.length;i+=3)
    b.p[i+2]=Math.max(b.p[i+2],surfaceDepth(b.p[i],b.p[i+1])+(b.p[i+1]>2.5?.1:.03))
}
