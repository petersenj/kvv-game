import * as T from 'three'
import { Batch, S, glow } from '../../rendering/geometry.js'
import { driverFootwell } from '../train-driver.js'
import { makeLettering } from '../train-branding.js'
import { fairing,yellow,red } from './gt-70-body.js'
import { gt70Seat,lowFloor,rise } from './gt-70-salon.js'

const rubber=0x10171c,gloss=0x0c1115,seal=0x05080a
// The screen reflects the sky; the sign is lit brighter to show through it.
const signGain=1.55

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

// The bumper is a separate moulding with wide facets that wrap around the
// corners of the body.
const bevel=.95,bumperEnd=1.13,bumperBack=.62
const bumperDepth=(x,y)=>.075+(1.17-y)*.06+.065*x*x+Math.max(0,Math.abs(x)-bevel)*.95
const bumperPoint=(x,y,out=0)=>[x,y,bumperDepth(x,y)-out]
const sideLamp={x:1.324,y:[2.227,2.313],size:[.026,.042,.028]}
// The third brake light is a bar behind the rear window.
export const lamps={point:bumperPoint,out:.036,turn:[[.542,.622,.922,1.053]],brake:[[.632,.716,.922,1.053]],
  centre:[0,1.46,.293,.26,.025],side:{end:[{...sideLamp,z:2.08}],short:[{...sideLamp,z:2.75}]}}
const steps=(a,c,n)=>Array.from({length:n+1},(_,i)=>a+(c-a)*i/n)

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
  const well=b.p.length
  driverFootwell(b,0x46525b)
  // Leave room for the dashboard between the footwell and the windscreen.
  for(let i=well+2;i<b.p.length;i+=3)if(b.p[i]<.3)b.p[i]=.62
  // Grey dashboard with demister vents and the curved instrument cowl.
  const dash=0x8d9594,xs=steps(-1.02,1.02,10)
  b.loft([[1.25,.36],[1.33,.42],[1.44,.5],[1.455,.62],[1.455,.9]].map(([y,z])=>xs.map(x=>[x,y,z+.06*x*x])),dash,S.cab,false)
  for(let i=0;i<6;i++){
    const x=-.875+i*.35,z=.4+.06*x*x
    b.box(x,1.318,z,.17,.022,.02,0x1d2427,S.rubber)
    for(let k=0;k<5;k++)b.box(x-.06+k*.03,1.318,z-.011,.006,.02,.006,dash,S.cab)
  }
  const cowl=Array.from({length:8},(_,i)=>{
    const a=i/7*Math.PI/2
    return [1.44+.29*Math.sin(a),.72-.23*Math.cos(a)]
  })
  b.loft(cowl.map(([y,z])=>steps(-.64,.5,8).map(x=>[x,y,z+.03*x*x])),0x9ca4a3,S.cab,false)
  for(const x of [-.64,.5])b.fan([[x,1.44,.73],...cowl.map(([y,z])=>[x,y,z+.03*x*x])],0x818988,S.cab)
  b.box(-.07,1.47,.487,.24,.03,.02,0x767e7d,S.cab)
  // Sun blind below the display, and a mirror for each door.
  b.loft([2.44,2.56].map(y=>steps(-.98,.98,6).map(x=>point(x,y,-.13))),0x3c5c5a,S.cab,false)
  b.bar(point(-.99,2.435,-.13),point(.99,2.435,-.13),.011,0xb9bfbd,S.steel,6)
  for(const d of [-1,1]){
    b.bar([d*.98,2.42,.68],[d*.93,2.18,.64],.009,0x3b4347,S.steel,6)
    b.box(d*.9,2.13,.63,.17,.11,.02,0x2a3135,S.rubber)
  }
  b.box(0,1.279,1.279,.494,.125,.432,0x132129,S.cab)
  b.panel(0,1.657,1.473,.539,.835,.115,0x161b23,S.cab)
  b.sphere(0,1.977,1.451,.199,.225,.079,0x1b262f,S.cab)
}

function rearSalon(b){
  const floor=lowFloor+rise
  b.box(0,floor-.067,.86,2.3,.134,.95,0x43484b,S.cab)
  b.box(0,floor+.002,.86,.66,.004,.95,0x383d40,S.cab)
  b.box(0,.97,.4,2.2,.48,.03,0xddd2ae,S.cab)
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
  for(const d of [-1,1])b.loft([[.73,.73],[1.13,1.225]].map(([a,c])=>
    [.36,.6,.84,1.09].map((z,i)=>[d*(tapered(z)-.03),a+(c-a)*i/3,z])),cream,S.cab,false)
  b.box(0,1.46,.335,.32,.055,.05,0x14191c,S.cab)
}

function rearCoupler(b){
  const grey=0x3f484d,iron=0x596267,first=b.p.length
  b.bar([0,.55,.8],[0,.55,.1],.085,0x2b3237,S.steel,12)
  // Head with bevelled edges, buffing plate, cone and cup.
  const ring=(w,h,z)=>[[-w,.55-h,z],[-w,.55+h,z],[w,.55+h,z],[w,.55-h,z]]
  b.loft([ring(.24,.1,.12),ring(.31,.15,.04),ring(.31,.15,-.13),ring(.285,.13,-.155)],grey,S.steel)
  b.fan(ring(.285,.13,-.155),iron,S.steel)
  b.bar([-.13,.55,-.15],[-.13,.55,-.215],.092,iron,S.steel,16,.062)
  b.bar([-.13,.55,-.215],[-.13,.55,-.235],.055,0x7b868c,S.steel,14,.02)
  b.bar([.13,.55,-.15],[.13,.55,-.163],.1,0x6b757b,S.steel,18)
  b.bar([.13,.55,-.163],[.13,.55,-.166],.082,0x0c1012,S.rubber,18)
  for(const d of [-1,1]){
    b.box(d*.335,.56,-.04,.05,.2,.2,0x2c3338,S.steel)
    b.box(d*.363,.58,-.04,.006,.06,.08,0xd9a51c,S.paint)
    for(const y of [.45,.65])b.bar([d*.25,y,-.15],[d*.25,y,-.166],.016,0x79838a,S.steel,6)
    b.bar([d*.2,.68,-.05],[d*.2,.735,-.05],.022,0x2b3237,S.steel,8)
    // Air and control hoses hang between the head and the frame.
    let last=[d*.36,.5,.02]
    for(let i=1;i<=6;i++){
      const t=i/6,next=[d*(.36+.18*t),.5-.2*Math.sin(Math.PI*t)+.14*t,.02+.42*t]
      b.bar(last,next,.02,rubber,S.rubber,6);last=next
    }
  }
  b.box(0,.72,-.05,.56,.02,.2,0x59453a,S.steel)
  // The head reaches well beyond the bumper, ready to be coupled.
  for(let i=first+2;i<b.p.length;i+=3)b.p[i]-=.25
}

// Dark hood in front of the roof equipment. It starts well behind the
// windscreen, so the yellow brow is visible from above.
export const hoodEnd=1.95
const hoodFront=[[.93,3.075,1.05],[.93,3.15,1.062],[.925,3.24,1.095],[.915,3.32,1.155],[.9,3.38,1.245],[.88,3.42,1.37]]
function hood(b,traffic){
  // Domed shield with a facet at each corner that meets the side fairings.
  const side=hoodFront.map(([,y],i)=>[1.216-.186*(y-3.075)/.345-(i===5?.03:0),y,1.4+.3*(y-3.075)/.345])
  b.loft(hoodFront.map(([w,y,z])=>steps(-w,w,8).map(x=>[x,y,z+.065*x*x])),fairing,S.paint,false)
  for(const d of [-1,1]){
    const edge=hoodFront.map(([w,y,z])=>[d*w,y,z+.065*w*w])
    b.loft(edge.map((v,i)=>[v,[d*side[i][0],side[i][1],side[i][2]]]),fairing,S.paint,false)
    b.loft(side.map(([x,y,z])=>[[d*x,y,z],[d*x,y,hoodEnd]]),fairing,S.paint,false)
    b.loft(edge.map((v,i)=>{
      const q=side[i],n=[v[0]*.997,v[1],v[2]-.003]
      return [n,[n[0]+(d*q[0]-v[0])*.02,n[1],n[2]+(q[2]-v[2])*.02]]
    }),0x20272b,S.rubber,false)
    b.fan([edge[5],[d*side[5][0],3.42,side[5][2]],[d*side[5][0],3.42,hoodEnd],[edge[5][0],3.42,hoodEnd]],0x3a4349,S.steel)
    if(!traffic){
      b.box(d*.62,3.065,1.055,.07,.03,.05,0x8d979c,S.steel)
      b.bar([d*.5,3.42,1.6],[d*.5,3.455,1.6],.035,0x252d32,S.steel,10)
    }
  }
  const [w,y,z]=hoodFront[5],top=steps(-w,w,8)
  b.loft([top.map(x=>[x,y,z+.065*x*x]),top.map(x=>[x,y,hoodEnd])],0x3a4349,S.steel,false)
  // Aerial behind the shield.
  if(!traffic){
    b.bar([.28,3.42,1.72],[.28,3.56,1.72],.055,0x2a3237,S.steel,14,.045)
    b.sphere(.28,3.56,1.72,.045,.03,.045,0x2a3237,S.steel,14)
  }
  // Yellow roof edge around the foot of the hood.
  b.quad([-1.23,3.058,1.05],[-1.23,3.058,hoodEnd],[1.23,3.058,hoodEnd],[1.23,3.058,1.05],yellow,S.paint)
}

// Rows of the bumper as elevation, projection and colour. The light panel is
// set back above a ledge that rises towards the corners.
const ledge=.875,ledgeRise=x=>Math.max(0,Math.abs(x)-.9)*.62
const frontRows=[[.20,.085],[.215,.115],[.25,.137],[.42,.146],[.80,.15],[.845,.143],[.868,.122],[ledge,.092],[ledge+.003,.066]]
const rearRows=[[.70,.05],[.712,.078],[.74,.092],[.82,.096],[.85,.089],[.868,.076],[ledge+.003,.066]]
const redTop=.42
// The lower part is slightly more curved across its width than the light panel.
const lowerOut=(x,y,out)=>out-.025*x*x*Math.max(0,Math.min(1,(ledge-y)/.05))
function bumperMoulding(b,tail,traffic){
  const lo=.905,hi=1.07,top=1.15,panel=.066
  const at=(x,y,out)=>bumperPoint(x,y+(y>.79?ledgeRise(x)*Math.max(0,1-Math.abs(y-ledge)/.09):0),tail?out:lowerOut(x,y,out))
  // Flat front, the two facets and the returns along the body are separate
  // surfaces, so their edges stay crisp.
  const stations=[steps(-bevel,bevel,12),[-bumperEnd,-1.04,-bevel],[bevel,1.04,bumperEnd]]
  const sheet=(rows,color,back=true)=>{
    for(const xs of stations)b.loft(rows.map(([y,out])=>xs.map(x=>at(x,y,out))),color,S.paint,false)
    if(back)for(const d of [-1,1])b.loft(rows.map(([y,out])=>{
      const from=at(d*bumperEnd,y,out),reach=Math.max(0,out-panel)*.12
      return [from,[d*(tapered(.42)+.013+reach),from[1],.42],[d*(tapered(bumperBack)+.012),from[1],bumperBack]]
    }),color,S.paint,false)
  }
  const strip=(x0,x1,y0,y1,color,material=S.paint,out=panel,n=6)=>
    b.loft([y0,y1].map(y=>steps(x0,x1,n).map(x=>bumperPoint(x,y,out))),color,material,false)
  const rows=tail?rearRows:frontRows
  if(tail)sheet(rows,yellow)
  else{
    sheet(rows.filter(([y])=>y<=redTop),red)
    sheet(rows.filter(([y])=>y>=redTop),yellow)
  }
  // Panel between the ledge and the windscreen, open around the lights.
  strip(-bevel,bevel,ledge,lo,yellow)
  sheet([[hi,panel],[1.125,panel],[1.143,panel-.008],[top,panel-.024]],yellow)
  for(const d of [-1,1]){
    const f=[bevel,1.04,bumperEnd].map(x=>d*x)
    b.loft([f.map(x=>at(x,ledge+.003,panel)),f.map(x=>bumperPoint(x,hi,panel))],yellow,S.paint,false)
    const from=at(d*bumperEnd,ledge+.003,panel)
    b.loft([from[1],hi].map(y=>[bumperPoint(d*bumperEnd,y,panel),[d*(tapered(.42)+.013),y,.42],[d*(tapered(bumperBack)+.012),y,bumperBack]]),yellow,S.paint,false)
  }
  strip(-.36,.36,lo,hi,yellow)
  // Shelf between the bumper and the lower edge of the windscreen.
  const xs=[...new Set([...steps(-bevel,bevel,12),-bumperEnd,bumperEnd])].sort((a,c)=>a-c)
  b.loft([xs.map(x=>bumperPoint(x,top,panel-.024)),xs.map(x=>[x*1.02,1.185,Math.max(surfaceDepth(x,1.17),bumperDepth(x,1.17))+.01])],yellow,S.paint,false)
  for(const d of [-1,1])
    b.fan([bumperPoint(d*bumperEnd,top,panel-.024),[d*(tapered(.42)+.013),top,.42],[d*(tapered(bumperBack)+.012),top,bumperBack],
      [d*tapered(bumperBack),1.165,bumperBack],[d*bumperEnd*1.02,1.185,.35]],yellow,S.paint)
  if(tail)b.loft([xs.map(x=>at(x,.70,.05)),xs.map(x=>[x,.70,.42])],yellow,S.paint,false)

  for(const d of [-1,1]){
    // A yellow ramp leads from the centre into the recess of each cluster.
    const inner=.52,outer=.945,deep=.018
    const spot=(x,y,out)=>bumperPoint(d*x,y,out)
    b.loft([lo,hi].map(y=>[spot(.36,y,panel),spot(.44,y,(panel+deep)/2),spot(inner,y,deep)]),yellow,S.paint,false)
    for(const y of [lo,hi])b.fan([spot(.36,y,panel),spot(outer,y,panel),spot(outer,y,deep),spot(inner,y,deep)],yellow,S.paint)
    b.quad(spot(outer,lo,panel),spot(outer,hi,panel),spot(outer,hi,deep),spot(outer,lo,deep),yellow,S.paint)
    // Black housing with a halogen headlamp and a double lamp beside it.
    b.quad(spot(inner,lo,deep),spot(outer,lo,deep),spot(outer,hi,deep),spot(inner,hi,deep),0x0d1012,S.rubber)
    const rim=(x0,x1,y0,y1,r,out,n=4)=>{
      const ring=[]
      for(let i=0;i<4;i++)for(let j=0;j<=n;j++){
        const a=(i+j/n)*Math.PI/2
        ring.push(spot((i===0||i===3?x1-r:x0+r)+r*Math.cos(a),(i<2?y1-r:y0+r)+r*Math.sin(a),out))
      }
      return ring
    }
    const x0=.735,x1=.93,y0=.922,y1=1.053,cx=(x0+x1)/2,cy=(y0+y1)/2
    if(traffic){
      b.fan(rim(x0,x1,y0,y1,.02,.032,1),tail?0xaeb5b4:0xfff4d6,tail?S.steel:S.light)
    }else{
      // Bezel, then a reflector that deepens towards the bulb.
      b.loft([rim(x0-.012,x1+.012,y0-.012,y1+.012,.025,.02),rim(x0-.008,x1+.008,y0-.008,y1+.008,.023,.04),rim(x0,x1,y0,y1,.02,.04)],0x15191b,S.rubber)
      b.loft([rim(x0,x1,y0,y1,.02,.037),rim(cx-.06,cx+.06,cy-.05,cy+.05,.045,.029),rim(cx-.034,cx+.034,cy-.034,cy+.034,.033,.021)],tail?0x9aa3a4:0xd9dedb,S.steel)
      if(!tail){
        b.fan(rim(cx-.062,cx+.062,cy-.05,cy+.05,.046,.031),0xffe9b8,S.light)
        b.fan(rim(cx-.038,cx+.038,cy-.036,cy+.036,.035,.034),0xfffdf2,S.light)
      }else b.fan(rim(cx-.03,cx+.03,cy-.03,cy+.03,.029,.024),0xdfe5e4,S.steel)
      for(let i=1;i<9;i++){
        const x=x0+(x1-x0)*i/9
        b.quad(spot(x-.0012,y0+.006,.0385),spot(x+.0012,y0+.006,.0385),spot(x+.0012,y1-.006,.0385),spot(x-.0012,y1-.006,.0385),0x9fa7a6,S.steel)
      }
    }
    const lens=(a,c,color,on)=>{
      b.fan(rim(a,c,y0,y1,.012,.032,traffic?1:3),color,on?S.light:S.paint)
      if(on)b.fan(rim(a+.018,c-.018,y0+.026,y1-.026,.02,.034,3),0xc4382a,S.light)
      else if(!traffic)for(let i=1;i<6;i++){
        const y=y0+(y1-y0)*i/6
        b.quad(spot(a+.006,y-.0015,.0335),spot(c-.006,y-.0015,.0335),spot(c-.006,y+.0015,.0335),spot(a+.006,y+.0015,.0335),0x000000,S.rubber)
      }
    }
    lens(.632,.716,tail?0x9c1812:0x7d1512,tail)
    lens(.542,.622,0xd77a12,false)
    if(!traffic)for(const [x,y] of [[.21,1.11],[.89,1.11]])b.bar(spot(x,y,panel),spot(x,y,panel+.003),.009,0x4e4a34,S.steel,8)
  }
  if(!tail){
    // Reversing lamp in the lower edge and the flap for the towing eye.
    b.loft([.275,.325].map(y=>[-.075,.075].map(x=>bumperPoint(x,y,.15))),0xcfd5d3,S.steel,false)
    if(!traffic)for(const [y,h] of [[.268,.006],[.332,.006]])b.box(0,y,bumperDepth(0,y)-.149,.165,h,.012,0x1a1e20,S.rubber)
  }
}

// Bonded windscreen with rounded corners. Everything is measured inwards
// from the corner posts.
const screen={bottom:1.215,top:2.885,inset:.062,r:.075}
const screenHalf=(y,inset)=>corner(y)[0]-inset
function screenRing(grow,out){
  const {bottom,top,inset,r}=screen,y0=bottom-grow,y1=top+grow,ring=[]
  const radius=Math.max(.004,r+grow*.4),side=y=>screenHalf(y,inset-grow)
  const push=(x,y)=>ring.push(point(x,y,out))
  const turn=(sx,sy,from)=>{
    const cy=sy>0?y1-radius:y0+radius
    for(let j=0;j<=4;j++){
      const a=(from+j/4)*Math.PI/2,y=cy+radius*Math.sin(a)
      push(sx*(side(y)-radius)+radius*Math.cos(a),y)
    }
  }
  const along=(a,c,n)=>steps(a,c,n).slice(1,-1)
  turn(1,1,0);for(const t of along(1,-1,8))push(t*(side(y1)-radius),y1)
  turn(-1,1,1);for(const y of along(y1-radius,y0+radius,6))push(-side(y),y)
  turn(-1,-1,2);for(const t of along(-1,1,8))push(t*(side(y0)-radius),y0)
  turn(1,-1,3);for(const y of along(y0+radius,y1-radius,6))push(side(y),y)
  return ring
}
// Rows of the pane [elevation, half-width]. The rows close up in the corners.
function screenRows(){
  const {bottom,top,inset,r}=screen,arc=steps(0,1,5).map(t=>t*Math.PI/2)
  return [...arc.map(a=>[bottom+r*(1-Math.cos(a)),r*(1-Math.sin(a))]),
    ...steps(bottom+r,top-r,6).slice(1,-1).map(y=>[y,0]),
    ...arc.map(a=>[top-r+r*Math.sin(a),r*(1-Math.cos(a))])].map(([y,cut])=>[y,screenHalf(y,inset)-cut])
}

// Square mirror on the triangular arm above the driver's door.
function mirror(b){
  const plate=[[1.2,2.86,.86],[1.2,2.7,.86],[1.36,2.72,.72],[1.52,2.71,.6],[1.53,2.745,.59],[1.38,2.82,.7]]
  for(const k of [-1,1])b.fan(plate.map(([x,y,z])=>[x+k*.012,y,z+k*.014]),rubber,S.rubber)
  b.loft([-1,1].map(k=>plate.map(([x,y,z])=>[x+k*.012,y,z+k*.014])),rubber,S.rubber)
  for(const y of [2.71,2.86])b.box(1.235,y,.875,.07,.05,.07,yellow,S.paint)
  b.bar([1.515,2.73,.6],[1.515,2.6,.6],.014,0x20272b,S.steel,8)
  const ring=(w,h,z)=>{
    const pts=[]
    for(let i=0;i<4;i++)for(let j=0;j<=3;j++){
      const a=(i+j/3)*Math.PI/2,r=.035
      pts.push([1.515+(i===0||i===3?1:-1)*(w-r)+r*Math.cos(a),2.44+(i<2?1:-1)*(h-r)+r*Math.sin(a),z])
    }
    return pts
  }
  b.loft([ring(.06,.15,.53),ring(.085,.19,.56),ring(.092,.2,.61),ring(.092,.2,.635),ring(.082,.19,.638)],0x171e22,S.rubber)
  b.fan(ring(.06,.15,.53),0x171e22,S.rubber)
  b.fan(ring(.082,.19,.638),0x5d727c,S.glass)
}

export function gt70Front(b,glass,parent,mat,sign,number,tail,traffic,trafficCab){
  // Bands across the windscreen, inset from the tapering corners.
  const face=(y0,y1,inset,color,material,{n=1,out=0}={})=>
    b.loft(steps(y0,y1,n).map(y=>{
      const w=corner(y)[0]-inset
      return steps(-w,w,16).map(x=>point(x,y,out))
    }),color,material,false)
  bumperMoulding(b,tail,traffic)
  hood(b,traffic)
  if(tail){
    b.box(0,.45,.72,2.1,.5,.03,0x1c2429,S.rubber)
    b.box(0,.955,.376,2.22,.51,.01,0x1c2429,S.rubber)
    for(const d of [-1,1])b.box(d*.72,.42,.6,.34,.34,.2,0x262e33,S.rubber)
    rearCoupler(b)
  }
  // Glossy black border, bonding seam and the pane itself.
  b.loft([screenRing(.058,0),screenRing(.05,.009),screenRing(.012,.011)],gloss,S.paint)
  b.loft([screenRing(.012,.011),screenRing(.006,.002),screenRing(0,0)],seal,S.rubber)
  glass.loft(screenRows().map(([y,w])=>steps(-1,1,16).map(t=>point(t*w,y))),0x152531,S.window,false)
  // Yellow brow, swept back to the roof, with soft corners into the cantrail.
  const brow=[[2.93,depth(2.93)],[2.952,.735],[2.985,.795],[3.018,.875],[3.043,.97],[3.058,1.08]]
  const soft=.055
  const browEdge=brow.map(([y,z])=>{
    let w=1.28
    for(let i=0;i<4;i++)w=Math.min(1.286-Math.max(0,y-3)*1.05,tapered(z+.065*w*w))
    return [w,y,z+.065*w*w]
  })
  b.loft(brow.map(([y,z],i)=>{const w=browEdge[i][0]-soft;return steps(-w,w,14).map(x=>[x,y,z+.065*x*x])}),yellow,S.paint,false)

  for(const d of [-1,1]){
    // Columns run from a front edge to the seam with the straight body side.
    const wall=(rows,color,material,buf=b,offset=0)=>buf.loft(rows.map(([yf,zf,yb,cut=0])=>
      Array.from({length:7},(_,i)=>{
        const f=i/6,z=zf+(seam-zf)*f
        return [d*(tapered(z)+offset-cut),yf+(yb-yf)*f,z]
      })),color,material,false)
    const post=y=>corner(y)[1]
    // Bulged black corner post beside the windscreen.
    b.loft(steps(1.16,2.93,8).map(y=>{
      const [w,z]=corner(y),back=z+.075
      return [point(d*(w-.006),y),[d*(w+.006),y,z-.002],[d*(tapered(z+.03)+.012),y,z+.03],[d*(tapered(z+.055)+.011),y,z+.055],[d*tapered(back),y,back]]
    }),gloss,S.paint,false)
    // The red skirt drops towards the bumper. So does the window line.
    const front=tail?.5:.45
    wall([[.20,front,.20,.05],[.225,front,.225,.021],[.27,front,.27,.006],[.35,front,.35],[.54,front,.65]],red,S.paint)
    wall([[.54,front,.65],[.95,front,1.0],[1.07,.44,1.172]],yellow,S.paint)
    wall([[1.07,.44,1.172],[1.078,.44,1.18,-.007],[1.112,.42,1.212,-.007],[1.118,.42,1.22]],gloss,S.paint)
    const pane=[0,1,2,3,4,5].map(k=>{
      const y=1.115+k*.294
      return [y,post(y)+.07,1.218+k*.27]
    })
    wall(pane,0x152531,S.window,glass)
    wall([[2.578,post(2.578)+.05,2.562],[2.586,post(2.586)+.05,2.57,-.007],[2.625,post(2.625)+.05,2.625,-.007],[2.632,post(2.632)+.05,2.632]],gloss,S.paint)
    wall([2.63,2.71,2.82,2.93].map(y=>[y,post(y)+.05,y]),yellow,S.paint)
    // Continue the cantrail profile of the body up to the brow.
    const upper=[[2.94,1.306],[3.0,1.297],[3.036,1.279],[3.056,1.25],[3.062,1.222]]
    b.loft([[2.93,1.307],...upper].map(([y,w])=>{
      const z0=browEdge.reduce((z,p)=>p[1]<=y?p[2]:z,browEdge[0][2])+soft
      return steps(0,1,5).map(f=>{const z=z0+(seam-z0)*f;return [d*(tapered(z)-(1.309-w)),y,z]})
    }),yellow,S.paint,false)
    b.loft(browEdge.map(([w,y,z])=>[0,.5,1].map(t=>{
      const a=[w-soft,z-.13*w*soft],c=[Math.min(1.309,tapered(z+soft))-Math.max(0,y-2.93)*(y>3.03?.5:.15),z+soft],u=1-t
      return [d*(u*u*a[0]+2*u*t*w+t*t*c[0]),y,u*u*a[1]+2*u*t*z+t*t*c[1]]
    })),yellow,S.paint,false)
    if(!traffic){
      // Service flap below the cab window.
      for(const [y,h,z,l] of [[.86,.006,.78,.2],[.66,.006,.78,.2],[.76,.2,.68,.006],[.76,.2,.88,.006]])
        b.box(d*(tapered(z)+.001),y,z,.006,h,l,0x8a5f0b,S.body)
      b.box(d*(tapered(seam)+.0005),.62,seam,.004,.84,.007,0x4a1a0d,S.body)
    }
    // Single-ended car: one mirror on the door side, none at the rear.
    if(!tail&&d>0)mirror(b)
    if(!traffic)glow(parent,mat.flare,bumperPoint(d*(tail?.674:.832),.985,.125),tail?.6:.7,tail?.4:.46,tail?0xff3020:0xfff3d9,.6)
  }
  // The destination display hangs behind the upper windscreen. It is opaque,
  // so the pane and its reflections are drawn over it.
  face(2.57,2.89,.05,0x0b0f10,S.rubber,{n:2,out:-.07})
  const display=label(parent,sign,0,2.72,1.91,.25,-.06)
  display.name='Zielanzeige'
  display.renderOrder=0
  display.material.transparent=false
  display.material.depthWrite=true
  display.material.color.setScalar(signGain)
  label(parent,makeLettering(null,false),0,.985,.38,.17,.074,bumperPoint)
  if(tail)label(parent,makeLettering(number,false),-.82,.79,.22,.1,.105,bumperPoint)
  else label(parent,makeLettering(number),-.82,.315,.22,.1,.158,(x,y,out)=>bumperPoint(x,y,lowerOut(x,y,out)))
  if(tail||traffic)wiper(b,.10)
  // Marker lamp at the foot of the roof hood.
  b.box(0,3.12,1.035,.19,.075,.06,0x14191c,S.rubber)
  b.box(0,3.122,1.003,.14,.045,.01,tail?0x8f9896:0xfff6de,tail?S.steel:S.light)
  if(tail){
    // The lower part of the rear window is covered. The third brake light
    // sits behind the glass, just above the cover.
    face(1.215,1.42,.06,0x0b0f12,S.rubber,{out:-.02})
    b.box(0,1.46,.3,.26,.025,.01,0x4f1512,S.paint)
    rearSalon(b)
    if(!traffic)rearLining(b)
    return
  }
  // Printed black edge behind the lower windscreen.
  face(1.215,1.262,.06,0x0b0f12,S.rubber,{out:-.008})
  b.box(0,.19,.31,.52,.15,.35,0x252b30,S.steel)
  const start=b.p.length
  if(traffic)trafficCab(b,false)
  else cabin(b)
  // Keep the shared cab fittings behind the leaning windscreen and the display.
  for(let i=start;i<b.p.length;i+=3)
    b.p[i+2]=Math.max(b.p[i+2],surfaceDepth(b.p[i],b.p[i+1])+(b.p[i+1]>2.5?.1:.03))
}
