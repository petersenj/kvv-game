import * as T from 'three'
import { Batch, S, glow } from '../../rendering/geometry.js'
import { driverFootwell } from '../train-driver.js'
import { makeLettering } from '../train-branding.js'
import { seat } from './salon-shared.js'

const yellow=0xffbd05, red=0xc21b24, rubber=0x10171c

// The front leans back towards the roof and curves gently across its width.
function depth(y){
  if(y<1.17)return .075+(1.17-y)*.06
  return .075+(y-1.17)*.23
}
const surfaceDepth=(x,y)=>depth(y)+.065*x*x
const point=(x,y,out=0)=>[x,y,surfaceDepth(x,y)-out]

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
  b.box(0,.363,1.02,2.35,.134,1.05,0x595c5e,S.cab)
  b.box(0,.43,1.02,.765,.006,1.05,0x4c5256,S.cab)
  for(const side of [-1,1])for(const z of [.78,1.25]){
    const start=b.p.length,x=side*.87
    seat(b,0,0,1)
    for(let i=start;i<b.p.length;i+=3){
      const u=b.p[i],v=b.p[i+2]
      b.p[i]=x-side*v
      b.p[i+2]=z+side*u
    }
  }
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

export function gt70Front(b,glass,parent,mat,sign,number,tail,traffic,trafficCab){
  const strip=(x0,x1,y0,y1,color,material=S.paint,out=0,buf=b)=>{
    buf.loft([y0,y1].map(y=>Array.from({length:17},(_,i)=>point(x0+(x1-x0)*i/16,y,out))),
      color,material,false)
  }
  const face=(y0,y1,w0,w1,color,material=S.paint,buf=b)=>{
    buf.loft([[y0,w0],[y1,w1]].map(([y,w])=>
      Array.from({length:33},(_,i)=>point((i/16-1)*w,y))),color,material,false)
  }
  const lowerOut=.15,lowerCurve=.025
  if(tail){
    strip(-1.08,1.08,.20,.70,0x1c2429,S.rubber,-.25)
    for(const [x0,x1] of [[-1.19,-1.08],[1.08,1.19]]){
      strip(x0,x1,.20,.40,red)
      strip(x0,x1,.40,.70,yellow)
    }
    rearCoupler(b)
  }else{
    const lowerRows=[
      [.20,1.18,.115,lowerCurve],[.25,1.21,lowerOut,lowerCurve],
      [.40,1.22,lowerOut,lowerCurve],[.47,1.22,lowerOut,lowerCurve],
      [.71,1.22,lowerOut,lowerCurve],[.77,1.20,.09,.01],[.80,1.18,.065,0]
    ]
    const lowerPoint=(row,x)=>point(x,row[0],row[2]-row[3]*x*x)
    for(const [rows,color] of [[lowerRows.slice(0,3),red],[lowerRows.slice(2),yellow]]){
      b.loft(rows.map(row=>Array.from({length:33},(_,i)=>
        lowerPoint(row,(i/16-1)*row[1]))),color,S.paint,false)
      for(const d of [-1,1])
        b.loft(rows.map(row=>[lowerPoint(row,d*row[1]),point(d*1.19,row[0])]),color,S.paint,false)
    }
  }
  // The shallow projecting bumper has openings, not lamps mounted on its face.
  const bumper=.065,lo=.89,hi=1.07,bottom=tail?.70:.80
  for(const [a,c] of [[bottom,lo],[hi,1.17]])strip(-1.18,1.18,a,c,yellow,S.paint,bumper)
  for(const [a,c] of [[-1.18,-1.08],[-.60,.60],[1.08,1.18]])
    strip(a,c,lo,hi,yellow,S.paint,bumper)
  for(const y of [bottom,1.17]){
    b.loft([0,bumper].map(out=>Array.from({length:33},(_,i)=>point((i/16-1)*1.18,y,out))),
      yellow,S.paint,false)
  }
  for(const x of [-1.18,1.18])
    b.loft([0,bumper].map(out=>[point(x,bottom,out),point(x,1.17,out)]),yellow,S.paint,false)
  face(1.17,1.23,1.17,1.17,rubber,S.rubber)
  face(2.98,3.04,1.15,1.15,rubber,S.rubber)
  for(const d of [-1,1]){
    b.loft([[point(d*1.04,1.23),point(d*1.17,1.23)],
      [point(d*1.05,2.98),point(d*1.15,2.98)]],rubber,S.rubber,false)
  }
  face(1.23,2.98,1.04,1.05,0x233640,S.window,glass)
  face(3.04,3.17,1.15,1.11,yellow)
  face(3.17,3.34,1.11,1.02,0x4b5357,S.paint)
  b.loft([Array.from({length:33},(_,i)=>point((i/16-1)*1.02,3.34)),
    Array.from({length:33},(_,i)=>[(i/16-1)*1.02,3.35,1.048])],0x4b5357,S.paint,false)

  for(const d of [-1,1]){
    const p=(x,y,z)=>[d*x,y,z]
    // Narrow corner panels connect the curved windscreen to the side windows.
    for(const [a,c,color,material] of [[.20,.40,red,S.paint],
      [1.17,1.24,rubber,S.rubber],[2.59,3.04,rubber,S.rubber],
      [3.04,3.17,yellow,S.paint],[3.17,3.34,0x4b5357,S.paint]]){
      const w=y=>y<.40?1.14:y<1.17?1.19:y<3.04?1.17:y<3.17?1.15:1.11
      b.loft([[p(w(a),a,surfaceDepth(w(a),a)),p(1.285,a,1.048)],
        [p(w(c),c,surfaceDepth(w(c),c)),p(1.285,c,1.048)]],color,material,false)
    }
    const front=(y)=>p(1.19,y,surfaceDepth(1.19,y))
    b.loft([[front(.40),p(1.285,.40,1.048)],[front(.40),p(1.285,.65,1.048)]],red,S.paint,false)
    b.loft([[front(.40),p(1.285,.65,1.048)],
      [p(1.17,1.17,surfaceDepth(1.17,1.17)),p(1.285,1.17,1.048)]],yellow,S.paint,false)
    glass.loft([[p(1.18,1.24,surfaceDepth(1.18,1.24)+.05),p(1.287,1.24,1.045)],
      [p(1.16,2.59,surfaceDepth(1.16,2.59)+.05),p(1.287,2.59,1.045)]],0x233640,S.window,false)
    b.bar(p(1.19,2.66,.47),p(1.47,2.66,.65),.027,rubber,S.rubber)
    b.bar(p(1.47,2.66,.65),p(1.47,2.42,.65),.025,rubber,S.rubber)
    b.box(d*1.47,2.34,.65,.16,.29,.12,0x171e22,S.rubber)

    // Recessed rectangular clusters with separate white and red lenses.
    const left=d<0?-1.08:.60,right=d<0?-.60:1.08
    strip(left,right,lo,hi,0x181b1b,S.rubber,.022)
    for(const y of [lo,hi])
      b.loft([bumper,.022].map(out=>Array.from({length:9},(_,i)=>point(left+(right-left)*i/8,y,out))),
        yellow,S.paint,false)
    for(const x of [left,right])
      b.loft([[point(x,lo,bumper),point(x,hi,bumper)],[point(x,lo,.022),point(x,hi,.022)]],yellow,S.paint,false)
    strip(Math.min(d*.84,d*1.02),Math.max(d*.84,d*1.02),.925,1.035,
      tail?0x672022:0xfff1cb,S.light,.027)
    strip(Math.min(d*.68,d*.78),Math.max(d*.68,d*.78),.925,1.035,
      tail?0xef3021:0x5f2020,S.light,.027)
    if(!traffic)glow(parent,mat.flare,point(d*(tail?.73:.93),.96,.08),.7,.45,tail?0xff3020:0xfff3d9,.55)
  }
  // The destination display is part of the upper windscreen.
  face(2.66,2.96,1.02,1.02,0x101512,S.rubber)
  label(parent,sign,0,2.81,1.91,.25)
  label(parent,makeLettering(null,false),0,1.01,.30,.13,bumper+.018)
  if(tail)label(parent,makeLettering(number,false),-.93,.775,.20,.095,bumper+.018)
  else label(parent,makeLettering(number),-.88,.30,.24,.10,.018,
    (x,y,out)=>point(x,y,lowerOut-lowerCurve*x*x+out))
  b.loft([1.19,1.21].map(y=>Array.from({length:33},(_,i)=>point((i/16-1)*1.03,y,.018))),
    rubber,S.rubber,false)
  if(tail||traffic)wiper(b,.10)
  if(tail)rearSalon(b)
  else {
    b.box(0,.19,.31,.52,.15,.35,0x252b30,S.steel)
    if(traffic)trafficCab(b,false)
    else cabin(b)
  }
}
