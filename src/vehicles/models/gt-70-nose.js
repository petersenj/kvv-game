import * as T from 'three'
import { Batch, S, glow } from '../../rendering/geometry.js'
import { driverFootwell } from '../train-driver.js'
import { makeLettering } from '../train-branding.js'

const yellow=0xffbd05, rubber=0x10171c, dark=0x30383e

// The mostly flat front leans back towards the roof. Depth increases into the car.
function depth(y){
  if(y<1.17)return .075+(1.17-y)*.06
  return .075+(y-1.17)*.23
}
const point=(x,y,out=0)=>[x,y,depth(y)-out]

function label(parent,texture,y,width,height){
  const geometry=new T.PlaneGeometry(width,height)
  const positions=geometry.attributes.position
  for(let i=0;i<positions.count;i++){
    const x=-positions.getX(i),v=y+positions.getY(i)
    positions.setXYZ(i,...point(x,v,.018))
  }
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,transparent:true,side:T.DoubleSide,depthWrite:false}))
  mesh.renderOrder=2
  parent.add(mesh)
}

function wiper(b,angle){
  const pivot=[.76,1.235]
  const tip=[pivot[0]-.98*Math.cos(angle),pivot[1]+.98*Math.sin(angle)]
  const blade=[tip[0]-.42*Math.cos(angle),tip[1]+.42*Math.sin(angle)]
  b.bar(point(...pivot,.045),point(...tip,.045),.013,rubber,S.rubber,6)
  b.bar(point(...tip,.047),point(...blade,.047),.018,0x151d22,S.rubber,6)
  b.bar(point(...pivot,.015),point(...pivot,.06),.033,0x30383c,S.steel,10)
}

export function gtWiper(car,mat){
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
      position.setXYZ(i/3,u,v,rest[i+2]+depth(v)-depth(rest[i+1]))
    }
    position.needsUpdate=true
  }
}

function cabin(b,tail){
  b.box(0,.633,1.061,2.094,.15,1.324,0x272e35,S.cab)
  b.box(0,2.646,1.099,2.301,.049,1.254,0x252f35,S.cab)
  b.box(0,1.715,1.711,2.431,2.047,.062,0x252f35,S.cab)
  b.panel(0,1.997,1.673,.654,1.084,.034,0x0b161b,S.glass)
  if(tail)b.box(0,1.242,.607,1.995,.417,.774,0x46525b,S.cab)
  else driverFootwell(b,0x46525b)
  b.box(0,1.465,.68,2.043,.038,.685,0x667480,S.cab)
  b.box(0,1.498,.77,1.772,.05,.403,0x232e36,S.cab)
  b.loft([1.511,1.705].map((y,i)=>[[-.618+i*.067,y,.374+i*.11],[.553-i*.067,y,.374+i*.11]]),0x6a777d,S.cab,false)
  b.box(0,1.279,1.279,.494,.125,.432,0x132129,S.cab)
  b.panel(0,1.657,1.473,.539,.835,.115,0x161b23,S.cab)
  b.sphere(0,1.977,1.451,.199,.225,.079,0x1b262f,S.cab)
}

export function gtFront(b,glass,parent,mat,sign,number,tail,traffic,trafficCab){
  const face=(y0,y1,w0,w1,color,material=S.paint,buf=b)=>{
    buf.loft([[point(-w0,y0),point(w0,y0)],[point(-w1,y1),point(w1,y1)]],color,material,false)
  }
  face(.20,.40,1.14,1.19,0x42494d,S.rubber)
  face(.40,1.17,1.19,1.17,yellow)
  face(1.17,1.23,1.17,1.17,rubber,S.rubber)
  face(2.98,3.04,1.15,1.15,rubber,S.rubber)
  for(const d of [-1,1]){
    b.loft([[point(d*1.04,1.23),point(d*1.17,1.23)],
      [point(d*1.05,2.98),point(d*1.15,2.98)]],rubber,S.rubber,false)
  }
  face(1.23,2.98,1.04,1.05,0x233640,S.window,glass)
  face(3.04,3.17,1.15,1.11,yellow)
  face(3.17,3.34,1.11,1.02,0x4b5357,S.paint)
  b.loft([[point(-1.02,3.34),point(1.02,3.34)],[[-1.02,3.35,1.048],[1.02,3.35,1.048]]],0x4b5357,S.paint,false)

  for(const d of [-1,1]){
    const p=(x,y,z)=>[d*x,y,z]
    // Narrow angled corner panels connect the flat windscreen to the side windows.
    for(const [a,c,color,material] of [[.20,.40,0x42494d,S.rubber],[.40,1.17,yellow,S.paint],
      [1.17,1.24,rubber,S.rubber],[2.59,3.04,rubber,S.rubber],
      [3.04,3.17,yellow,S.paint],[3.17,3.34,0x4b5357,S.paint]]){
      const w=y=>y<.40?1.14:y<1.17?1.19:y<3.04?1.17:y<3.17?1.15:1.11
      b.loft([[p(w(a),a,depth(a)),p(1.285,a,1.048)],
        [p(w(c),c,depth(c)),p(1.285,c,1.048)]],color,material,false)
    }
    glass.loft([[p(1.18,1.24,depth(1.24)+.05),p(1.287,1.24,1.045)],
      [p(1.16,2.59,depth(2.59)+.05),p(1.287,2.59,1.045)]],0x233640,S.window,false)
    b.bar(p(1.19,2.66,.47),p(1.47,2.66,.65),.027,rubber,S.rubber)
    b.bar(p(1.47,2.66,.65),p(1.47,2.42,.65),.025,rubber,S.rubber)
    b.box(d*1.47,2.34,.65,.16,.29,.12,0x171e22,S.rubber)

    // Rectangular lamp clusters, with separate white and red lenses.
    const x=d*.84,z=depth(.96)
    b.box(x,.96,z-.018,.49,.19,.035,0x181b1b,S.rubber)
    b.box(d*.93,.96,z-.039,.18,.115,.012,tail?0x672022:0xfff1cb,S.light)
    b.box(d*.76,.96,z-.039,.10,.115,.012,tail?0xef3021:0x5f2020,S.light)
    if(!traffic)glow(parent,mat.flare,[d*.93,.96,z-.065],.7,.45,tail?0xff3020:0xfff3d9,.55)
  }
  // The destination display is part of the upper windscreen.
  face(2.66,2.96,1.02,1.02,0x101512,S.rubber)
  label(parent,sign,2.81,1.91,.25)
  label(parent,makeLettering(number,false),1.01,.35,.15)
  b.bar(point(-1.03,1.20,.018),point(1.03,1.20,.018),.018,rubber,S.rubber)
  if(tail||traffic)wiper(b,.10)
  b.box(0,.19,.31,.52,.15,.35,0x252b30,S.steel)
  if(traffic)trafficCab(b,tail)
  else cabin(b,tail)
}
