import * as T from 'three'
import { Parts,outline,mount,ink,seal,trim,alloy,steel,rubber,enamel,powder,lit } from './cab-parts.js'

// The side windows continue from the windscreen all the way to the rear
// bulkhead. The glass opening, gasket, reveals and wall form one closed loft.
function windowFrame(b,point,cx,cy,w,h,r,outer) {
  function ring(offset,z) {
    return outline(cx,cy,w+offset*2,h+offset*2,r+offset,10).map(([x,y])=>point(x,y,z))
  }
  b.loft([ring(.004,-.025),ring(0,-.013),ring(0,.01),ring(.005,.017),ring(.014,.019)],seal,rubber)
  b.loft([ring(.014,.019),ring(.017,.018),ring(.018,.022),ring(.022,.022)],0x59666c,enamel)
  b.loft([ring(.022,.022),ring(.035,.025),ring(.043,.023),ring(.046,.016)],ink,rubber)
  b.loft([ring(.046,.016),ring(.058,.045),ring(.07,.058),ring(.079,.060),
    outline(...outer,10).map(([x,y])=>point(x,y,.06))],0x9ca8af,powder)
}

function sidePanel(b,d) {
  const x=d*1.36
  const p=(u,v,z)=>[x-d*z,v,u]
  windowFrame(b,p,-.19,.079,2.32,1.31,.123,[-.10,.076,3.54,1.75,.004])
  // Sliding half-window with a felt channel and an interior latch.
  for(const z of [-.013,.018]){
    b.box(d*1.346,.068,z,.036,1.424,.022,ink,rubber)
  }
  b.box(d*1.341,.069,.002,.048,1.442,.024,0x69767b,steel)
  b.box(d*1.31,-.23,-.025,.075,.126,.05,ink,powder)
  b.box(d*1.282,-.23,-.021,.025,.048,.095,0x677276,powder)
  b.bar(p(-.061,-.225,.083),p(-.061,-.018,.083),.015,ink,rubber,16)
  b.box(d*1.322,-.584,-.189,.071,.036,2.294,0x758087,steel)
  // Wide side sill, padded arm rest, lower panels and service hatch.
  b.box(d*1.322,-1.205,-.11,.139,1.19,3.292,trim,powder)
  b.box(d*1.254,-.661,-.117,.164,.083,2.89,0x243139,powder)
  b.box(d*1.249,-.617,-.117,.18,.012,2.87,0x738288,steel)
  b.box(d*1.241,-.627,-.117,.174,.008,2.895,seal,rubber)
  b.box(d*1.205,-.782,.276,.229,.064,.651,ink,rubber)
  b.box(d*1.212,-.817,.276,.2,.023,.621,0x5d6b74,powder)
  for(const z of [.077,.495])b.box(d*1.23,-.86,z,.098,.091,.054,ink,powder)
  b.box(d*1.244,-1.25,-.237,.033,.524,1.82,ink,rubber)
  b.box(d*1.235,-1.25,-.237,.027,.51,1.804,0x505c63,powder)
  for(let i=0;i<13;i++)b.box(d*1.216,-1.094-i*.026,-.197,.013,.012,.97,ink,rubber)
  // The handhold returns into sockets in the solid part of the window jamb.
  for(const z of [-1.416,1.121]){
    const a=-.425, c=.502
    const rails=[]
    for(const y of [a,c]){
      const k=y===a?1:-1
      b.bar(p(z,y,.046),p(z,y,.092),.044,ink,rubber,18)
      b.bar(p(z,y,.092),p(z,y,.098),.025,alloy,steel,18)
      b.bar(p(z,y,.096),p(z,y,.115),.018,0xe4b140,enamel,18)
      // Sweep a circular section around each bend and across the straight.
      for(let j=0;j<=8;j++){
        const t=(k>0?j:8-j)*Math.PI/16
        rails.push(Array.from({length:18},(_,i)=>{
          const r=.038+.018*Math.sin(i*Math.PI/9)
          return p(z+.018*Math.cos(i*Math.PI/9),y+k*(.038-r*Math.cos(t)),.115+r*Math.sin(t))
        }))
      }
    }
    b.loft(rails,0xe4b140,enamel)
  }
}

// Graduated ceramic dots run around the bonded edge of the windscreen.
// Only the narrow border is drawn, so the outside scene stays clear.
function frit(pane,uLinear) {
  const b=new Parts()
  const ring=d=>outline(0,.163,2.45-2*d,1.25-2*d,.148-d,10).map(([x,y])=>[x,y,0])
  b.loft([ring(0),ring(.048)],ink)
  b.mesh(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    uniforms:{uLinear},
    vertexShader:`
      varying vec2 vP;
      void main(){
        vP=position.xy-vec2(0.,.163);
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
      }`,
    fragmentShader:`
      varying vec2 vP;
      uniform float uLinear;
      void main(){
        vec2 delta=max(abs(vP)-vec2(1.077,.477),vec2(0.));
        float edge=smoothstep(.102,.147,length(delta));
        vec2 p=vP*118.;
        float d=length(fract(p)-.5);
        float r=.39*edge;
        float alpha=(1.-smoothstep(r-.12,r+.12,d))*edge;
        gl_FragColor=vec4(.04,.06,.073,alpha*.85);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      }`
  }),pane)
}

function ceiling(b) {
  b.box(0,.98,-.024,2.84,.193,3.33,0x46525b,powder)
  b.box(0,0,1.432,2.78,3.72,.132,0x39464d,powder)
  b.box(0,-1.79,-.08,2.78,.154,3.348,0x171d24,rubber)
  // Seams, recessed strips, a pair of luminaires and the ventilation grilles.
  for(const d of [-1,1]){
    b.box(d*1.226,.832,-.03,.236,.153,2.98,trim,powder)
    b.box(d*1.125,.763,-.032,.04,.034,2.95,ink,rubber)
    b.box(d*1.09,.868,-.047,.032,.053,2.94,seal,rubber)
    b.box(d*.912,.882,-.021,.008,.012,2.88,ink,rubber)
    b.box(d*.79,.867,.056,.117,.052,1.685,ink,rubber)
    b.box(d*.79,.84,.056,.092,.012,1.643,alloy,steel)
    b.box(d*.79,.833,.056,.076,.008,1.626,0xd5e1e2,lit)
    for(let i=0;i<3;i++)b.box(d*.79,.832,.056+(i-1)*.52,.092,.013,.015,ink,rubber)
    b.box(d*.495,.871,-.765,.287,.041,.508,ink,rubber)
    for(let i=0;i<17;i++)b.box(d*.495,.847,-.999+.029*i,.257,.012,.015,trim,powder)
    b.box(d*.616,.043,1.322,.062,1.98,.082,ink,rubber)
    b.box(d*.92,.038,1.325,.484,1.283,.048,trim,powder)
  }
  b.box(0,.862,-1.279,2.327,.091,.18,0x334049,powder)
  // The roller and the hem of the pull-down blind attach to the header.
  b.bezel(0,.814,-1.401,2.303,.135,.117,.026,0x2b353d,powder,.018)
  b.bezel(0,.755,-1.376,2.13,.052,.054,.013,seal,rubber)
  b.box(0,.718,-1.354,2.074,.042,.014,0x37434d,powder)
  b.bar([-1.052,.697,-1.345],[1.052,.697,-1.345],.013,ink,rubber,16)
  for(const d of [-1,1]){
    b.bezel(d*1.10,.769,-1.367,.073,.139,.103,.015,ink,powder)
    b.stud(d*1.10,.761,-1.264,.008)
    b.box(d*.098,.691,-1.344,.017,.041,.021,ink,rubber)
  }
  b.bar([-.106,.67,-1.34],[.106,.67,-1.34],.008,trim,powder,12)
}

// Four-bar parallelogram. The axle spacing and the moving yoke spacing are
// identical, keeping the blade parallel to its parked position through a sweep.
function makeWiper(pane,material,d){
  const px=.397,py=-.443,length=.769,gap=.047
  const arms=[]
  const bases=new Parts(),head=new Parts()
  for(let i=0;i<2;i++){
    const x=d*(px+i*gap)
    bases.turn(x,py,-.075,[[0,.03],[.018,.03],[.022,.026],[.073,.022]],ink,rubber,16)
    const arm=mount(pane,x,py,-.053+i*.011)
    const part=new Parts()
    part.turn(0,0,-.006,[[0,.024],[.015,.022],[.024,.018]],0x262d30,enamel,16)
    part.turn(0,0,.017,[[0,.011],[.006,.009]],alloy,steel,6)
    const r=i===0?.011:.006
    part.bar([0,0,0],[d*length,0,0],r,ink,rubber,10,r*.77)
    if(i===0) {
      part.bar([d*.014,0,.002],[d*.238,0,.002],.016,0x29343b,enamel,12,.011)
      part.bar([d*.238,0,.002],[d*.335,0,.002],.012,seal,rubber,12,.011)
    }
    part.mesh(material,arm)
    arms.push(arm)
  }
  bases.mesh(material,pane)
  const blade=mount(pane,0,0,-.031)
  head.bar([0,0,-.005],[d*gap,0,-.005],.014,trim,enamel,14)
  for(const x of [0,d*gap]){
    head.turn(x,0,-.034,[[0,.016],[.036,.016],[.04,.013]],ink,enamel,16)
    head.turn(x,0,.006,[[0,.008],[.002,.007]],alloy,steel,6)
  }
  const point=(y,z)=>[d*(.023+.205*y),y,z]
  // Connected bow, contact claws and the thin rubber wiping edge.
  for(const k of [-1,1]){
    head.bar(point(0,-.001),point(k*.21,.01),.009,ink,rubber,8,.007)
    for(const s of [-1,1]){
      const y=k*.21+s*.111
      head.bar(point(k*.21,.01),point(y,.018),.005,trim,enamel)
      head.bar(point(y,.014),point(y,.024),.008,ink,rubber)
    }
  }
  head.bar(point(-.377,.022),point(.377,.022),.008,ink,rubber,10)
  head.bar(point(-.379,.028),point(.379,.028),.004,seal,rubber)
  head.mesh(material,blade)
  return angle=>{
    for(const arm of arms)arm.rotation.z=d*angle
    blade.position.x=d*(px+length*Math.cos(angle))
    blade.position.y=py+length*Math.sin(angle)
  }
}

export function buildShell(group,material){
  const shell=new Parts()
  const pane=mount(group,0,0,-1.62,Math.atan(.13))
  const frame=new Parts()
  windowFrame(frame,(x,y,z)=>[x,y,z],0,.163,2.45,1.25,.148,[0,.15,2.76,1.74,.005])
  frame.mesh(material,pane)
  frit(pane,material.uniforms.uLinear)
  ceiling(shell)
  for(const d of [-1,1])sidePanel(shell,d)
  shell.mesh(material,group)
  const wipers=[makeWiper(pane,material,-1),makeWiper(pane,material,1)]
  const cycle=1.83
  let lastTime,elapsed=0,wet=false
  return sim=>{
    const dt=Math.max(0,sim.time-(lastTime??sim.time))
    lastTime=sim.time
    const on=sim.wiper?sim.wiper>0:sim.rain
    if(on)elapsed=(elapsed+(wet?dt:0))%cycle
    else elapsed=Math.max(0,Math.min(elapsed,cycle-elapsed)-dt)
    wet=!!on
    const sweep=.5-.5*Math.cos(2*Math.PI*elapsed/cycle)
    for(const setAngle of wipers)setAngle(.542+1.368*sweep)
    group.userData.wiperPhase=elapsed/cycle
    return !!on||elapsed>0
  }
}
