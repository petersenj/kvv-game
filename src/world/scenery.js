import * as T from 'three'
import { Batch, S, place, random, tint } from '../rendering/geometry.js'
import { Details, shops } from './scenery-atlas.js'

const glazing=21, foliage=22, center=-1.875, halfWidth=9.675
const plaster=[0xead6b9,0xe5ddd0,0xdead88,0xd8cfba,0xb7c1bf,0xefe2c4,0xc3c6b5,0xd6b5a8,0xe6c386]
const stone=[0xe9deca,0xd6bea1,0xd3cabc,0xc2a489,0xb8927c]
const roofs=[0xb36045,0x843d2d,0x656467,0xa2543e,0x625e61,0x8c5142]
const vehicle=[0xb03632,0xcfcfca,0xe8e5de,0x46525e,0x253849,0x848786,0x325679,0x272b2e,0x857867,0x52726e]
const greens=[0xb7cf70,0x8eb365,0xb5c772,0x99b765,0xb4c77c,0x7c9f61]
const pick=(r,items)=>items[Math.floor(r()*items.length)]
const footprints=new WeakMap()

// u measures metres outwards from the platform reservation. z decreases in
// the direction of travel. Both sides use the same local construction rules.
function roadside(b,d,side,start,ranges) {
  const x=u=>center+side*(halfWidth+u)
  const p=(u,y,z)=>[x(u),y,z]
  const box=(u,y,z,w,h,l,c,m)=>b.box(x(u),y,z,w,h,l,c,m)
  const face=(u,y,z,w,h)=>{
    const l=z-side*w*.5,k=z+side*w*.5
    return [p(u,y-h*.5,l),p(u,y-h*.5,k),p(u,y+h*.5,k),p(u,y+h*.5,l)]
  }
  const flat=(a,b,y,z1,z2)=>[p(a,y,z1),p(b,y,z1),p(b,y,z2),p(a,y,z2)]
  const ground=(a,k,y,z1,z2,c,m)=>{
    for(let i=z1;i<z2;i+=6)b.quad(...flat(a,k,y,i,Math.min(z2,i+6)),c,m)
  }
  // Save the vertex interval of each facade so an optional later bend can
  // keep it planar. The glass, ornaments and structural shell move together.
  const block=(z,w,build)=>{
    const first=[b.p.length,d.p.length]
    build()
    ranges.push({left:z-w/2,right:z+w/2,first,last:[b.p.length,d.p.length]})
  }
  const i=Math.floor(start/48)
  const seed=(Math.imul(i*2+(side>0?1:0)+17012,1979341)>>>0)%2147483646+1
  const r=random(seed)
  return {b,d,side,x,p,box,face,flat,ground,block,r,i,start}
}

function patch(c,tile,u,y,z,w,h,angle,lean,color,m=foliage) {
  const {p,d,r}=c
  const a=Math.sin(angle)*w*.5, b=Math.cos(angle)*w*.5
  const dx=Math.cos(angle)*lean, dz=-Math.sin(angle)*lean
  const radius=Math.abs(b)+Math.abs(dz)
  z=Math.max(-24+radius,Math.min(24-radius,z))
  d.stamp(tile,p(u-a,y,z-b),p(u+a,y,z+b),p(u+a+dx,y+h,z+b+dz),p(u-a+dx,y+h,z-b+dz),color,m,r()<.5)
}
function tree(c,u,z,h,base=0,distant=false,pine=false) {
  const {b,p,r}=c, bark=pick(r,[0x685846,0x514839,0x695a4d,0x5b5146])
  const phase=r()*Math.PI, lean=(r()-.5)*h*.05
  if(pine){
    const color=tint(0x8db577,.72+r()*.547)
    if(!distant)b.bar(p(u,base,z),p(u+lean,base+h*.6,z),h*.014,bark,0,5,h*.005)
    for(let i=0;i<(distant?2:3);i++){
      patch(c,'fir',u,base,z,h*(.35+.14*r()),h*(.94+.08*r()),phase+i*1.14,lean,color)
    }
    return
  }
  const green=pick(r,greens),tile=r()<.5?'leaves':'oak'
  if(distant){
    b.bar(p(u,base,z),p(u+lean,base+h*.36,z),h*.021,bark,0,4,h*.013)
    for(let j=0;j<3;j++){
      patch(c,tile,u+lean,base+h*.21,z,h*.824,h*.867,j*1.1+phase,h*.07,tint(green,.767+r()*.473))
    }
    return
  }
  // Split the trunk below the crown. Each bough has a pair of overlapping
  // sprays and a smaller outlying spray, so the silhouette changes in motion.
  const n=6+Math.floor(r()*4),spread=.78+r()*.53
  const joint=p(u+lean,base+h*.243,z)
  b.bar(p(u,base,z),joint,h*.023,bark,0,7,h*.016)
  b.bar(joint,p(u+lean*.49,base+h*.5,z),h*.016,bark,0,6,h*.006)
  for(let j=0;j<n;j++){
    const a=phase+j*2.4, k=j/(n-1), dist=h*(1-k*.87)*(.194+.089*r())*spread
    const x=u+Math.cos(a)*dist+lean, v=z+Math.sin(a)*dist
    const y=base+h*(.319+.34*k+.067*r())
    const fork=p(x,y+h*.089,v)
    const elbow=p(x*.35+(u+lean)*.65,y-h*.008,z*.55+v*.45)
    b.bar(p(u+lean*.9,base+h*(.241+k*.14),z),elbow,h*.012,bark,0,5,h*.007)
    b.bar(elbow,fork,h*.008,bark,0,4,h*.004)
    b.bar(fork,p(x+Math.cos(a+.6)*h*.096,y+h*.15,v+Math.sin(a+.6)*h*.096),h*.0056,bark,0,4,h*.002)
    const color=tint(green,.887+k*.567+r()*.3)
    for(let l=0;l<2;l++){
      patch(c,tile,x,y-h*.068,v,h*(.391+r()*.133),h*(.418+r()*.12),a+1.54*l,(r()-.5)*h*.22,color)
    }
    patch(c,'oak',x+h*.038,y,v+h*.072,h*.268,h*.27,a+.58,h*.041,tint(green,1.23))
  }
}

function hedge(c,u,z,length,height,base=0) {
  const {b,d,p,r,flat}=c, start=z-length/2
  const color=pick(r,[0x78a54e,0x819f55,0x60884e])
  const n=Math.ceil(length/2.6)
  for(let j=0;j<n;j++){
    const z1=start+length*j/n,z2=start+length*(j+1)/n
    const h=base+height
    d.stamp('hedge',p(u,base,z1),p(u,base,z2),p(u,h,z2),p(u,h,z1),color,foliage)
    d.stamp('hedge',...flat(u-.05,u+.66,h-height*.26,z1,z2),color,foliage)
  }
  for(const a of [-1,1]){
    const v=z+a*length/2
    b.quad(p(u,base,v),p(u+.62,base,v),p(u+.62,base+height*.76,v),p(u,base+height*.76,v),tint(color,.88),foliage)
  }
}

function streetLight(c,u,z) {
  const {b,p,box}=c, color=0x465157
  b.bar(p(u,.09,z),p(u,7.56,z),.084,color,S.steel,7,.051)
  b.bar(p(u,.1,z),p(u,.82,z),.126,0x41494c,S.steel,7,.11)
  b.bar(p(u,7.54,z),p(u+.48,7.88,z),.058,color,S.steel,5,.05)
  b.bar(p(u+.48,7.88,z),p(u+2.25,8.05,z),.053,color,S.steel,6,.044)
  box(u+2.38,8.04,z,.83,.117,.376,color,S.steel)
  box(u+2.4,7.976,z,.698,.031,.311,0xffefcd,S.light)
}

// Contact under the floor pan remains visible in overcast weather too.
function carShadow(c,u,z,w,l) {
  const {b,p}=c
  const n=b.p.length/3, road=0x64666a
  for(const [size,k] of [[.7,.28],[.95,.49],[1.16,1]]){
    for(let i=0;i<16;i++){
      const t=i*Math.PI/8
      const axis=v=>Math.sign(v)*Math.sqrt(Math.abs(v))
      b.vertex(p(u+axis(Math.cos(t))*size*w,.011,z+axis(Math.sin(t))*size*l),tint(road,k),S.asphalt)
    }
  }
  for(let i=0;i<16;i++){
    const a=n+i,k=n+(i+1)%16
    for(const j of [0,16])b.idx.push(a+j,k+j,a+j+16,k+j,k+j+16,a+j+16)
    if(i>0&&i<15)b.idx.push(n,a,k)
  }
}

// Taper the nose, cabin and tail along the car's longitudinal axis.
function car(c,u,z) {
  const {b,d,p,r,side}=c, body=pick(r,vehicle)
  const type=r(),estate=type<.32,hatch=type>.71
  const l=estate?2.33:hatch?1.974:2.207+r()*.09,w=.85+r()*.06
  const top=(estate?1.546:hatch?1.455:1.374)+r()*.092
  carShadow(c,u,z,w,l)
  const q=(x,y,v)=>p(u+x,y+.01,z+side*v*l)
  const belt=.864+r()*.055
  const stations=[[-1,.74,-.191],[-.976,.88,-.158],[-.916,.96,-.105],[-.74,.994,-.056],
    [-.56,1,-.016],[.26,1,.008],[.68,1,.047],[.911,.96,.061],[.984,.905,.037],[1,.763,-.02]]
  const shell=stations.map(([v,f,dy])=>{
    const a=w*f,base=.178+Math.abs(v)**4*.093
    return [q(-a+.09,base,v),q(-a,.35,v),q(-a,belt+dy-.135,v),q(-a+.025,belt+dy-.048,v),
      q(-a+.094,belt+dy,v),q(a-.094,belt+dy,v),q(a-.025,belt+dy-.048,v),
      q(a,belt+dy-.135,v),q(a,.35,v),q(a-.09,base,v)]
  })
  b.loft(shell,body,S.paint)
  b.fan(shell[0],body,S.paint);b.fan(shell.at(-1),body,S.paint)
  const end=estate?.903:hatch?.87:.726, rear=estate?.712:hatch?.617:.405
  const cabin=(inset,y,front,back)=>[q(-w+inset,y,front),q(-w+inset,y+.041,back),
    q(w-inset,y+.041,back),q(w-inset,y,front)]
  const glass=cabin(.055,belt-.039,-.594,end)
  const roof=cabin(.193,top-.105,-.207,rear)
  const lip=cabin(.228,top-.048,-.174,rear-.025)
  const cap=cabin(.311,top-.014,-.101,rear-.072)
  b.loft([glass,roof],0x193142,S.window)
  b.loft([roof,lip,cap],body,S.paint);b.fan(cap,body,S.paint)
  for(const a of [-1,1]){
    const x=w*a
    for(const [v,t,width] of [[-.581,-.194,.024],[.096,.091,.033],[end-.029,rear-.03,.055]]){
      const x0=x-a*.047,x1=x-a*.185
      const rise=v>0?.041:0
      b.quad(q(x0,belt-.039+rise,v-width),q(x0,belt-.039+rise,v+width),
        q(x1,top-.084+rise,t+width),q(x1,top-.084+rise,t-width),v===.096?0x1d2123:body,S.paint)
    }
    b.quad(q(x,.241,-.58),q(x,.241,.59),q(x,.299,.59),q(x,.299,-.58),0x212429,S.rubber)
    b.quad(q(x-a*.016,belt-.092,-.54),q(x-a*.016,belt-.04,.687),
      q(x-a*.014,belt-.023,.687),q(x-a*.014,belt-.077,-.54),0xb3b6b3,S.steel)
    if(estate)b.bar(q(x-a*.279,top+.011,-.11),q(x-a*.279,top+.055,rear-.087),.029,0x64696a,S.steel,4)
    if(a<0){
      b.box(...q(x-.034,belt+.096,-.393),.18,.085,.168,body,S.paint)
      for(const v of [-.043,.514]){
        b.quad(q(x-.01,belt-.184,v-.034),q(x-.01,belt-.184,v+.034),
          q(x-.01,belt-.151,v+.034),q(x-.01,belt-.151,v-.034),0xd6d2cc,S.steel)
      }
    }
    for(const dir of [-1,1]){
      const y=dir===1?.651:.499,co=dir===1?0xd81d18:0xcad4d7
      b.quad(q(x*.383,y,dir*1.004),q(x*.83,y+.035,dir*.997),q(x*.817,y+.166,dir*.997),
        q(x*.372,y+.119,dir*1.004),co,S.paint)
      b.quad(q(x*.83,y+.035,dir*.997),q(x*.988,y+.06,dir*.89),q(x*.965,y+.198,dir*.873),
        q(x*.817,y+.166,dir*.997),co,S.paint)
    }
    const v=a*1.005
    d.stamp('plate',q(-.258*a,.323,v),q(.258*a,.323,v),q(.258*a,.451,v),q(-.258*a,.451,v))
    for(const axle of [-.604,.638]){
      const zz=z+side*axle*l, radius=.338
      b.bar(p(u+x*.73,radius,zz),p(u+x*1.032,radius,zz),radius,0x161b1f,S.rubber,12)
      if(a<0){
        d.stamp('wheel',...c.face(u-w*1.046,radius,zz,.682,.682),0xffffff,S.rubber)
      }
    }
  }
  d.stamp('grille',q(-.321,.486,-1.005),q(.321,.486,-1.005),q(.321,.664,-1.005),q(-.321,.664,-1.005))
}

function bicycle(c,u,z) {
  const {p,b,box,r}=c,paint=pick(r,[0xb55638,0x34615d,0x3c4652,0xd4a23b])
  const point=(v,y,dx=0)=>p(u+dx,y+.128,z+v)
  const tube=(a,k,color=paint,radius=.022)=>b.bar(point(...a),point(...k),radius,color,0,4)
  for(const a of [-.541,.541]){
    const ring=(angle,r)=>point(a+Math.cos(angle)*r,.342+Math.sin(angle)*r)
    for(let i=0;i<16;i++){
      const start=i*Math.PI/8,end=start+Math.PI/8
      b.quad(ring(start,.342),ring(end,.342),ring(end,.302),ring(start,.302),0x212429,S.rubber)
      b.quad(ring(start,.302),ring(end,.302),ring(end,.289),ring(start,.289),0xb9bec1,S.steel)
      if(i%2===0)b.fan([ring(start,.29),ring(start+.023,.29),point(a,.342)],0x767f86)
    }
  }
  const bottom=[-.086,.317],seat=[-.218,.795],head=[.381,.744]
  tube([-.541,.342],bottom);tube(bottom,head);tube(head,seat);tube(seat,bottom)
  tube(seat,[-.541,.342]);tube([.541,.342],head);tube(head,[.346,.981],0x384248)
  tube([.346,.981,-.213],[.346,.981,.213],0x384248)
  box(u,1.001,z-.225,.135,.078,.243,0x302b2a,S.rubber)
  // An inverted-U rack just behind the bicycle.
  for(const v of [-.32,.32])tube([v,0,.115],[v,.783,.115],0x899397,.033)
  tube([-.32,.783,.115],[.32,.783,.115],0x899397,.034)
}

function terrace(c,u,z) {
  const {b,box,p}=c
  const metal=0x384048,wood=0xb87e52
  b.bar(p(u,.128,z),p(u,.852,z),.061,metal,0,5)
  b.bar(p(u,.848,z),p(u,.905,z),.371,wood,0,10)
  for(const a of [-1,1]){
    const v=z+a*.67
    box(u,.557,v,.424,.068,.407,wood)
    box(u,.917,v+.174*a,.424,.154,.067,wood)
    for(const k of [-1,1]){
      box(u+.166*k,.518,v+.169*a,.042,.82,.039,metal)
      box(u+.166*k,.33,v-.145*a,.042,.412,.039,metal)
    }
  }
}

function windowBay(c,u,y,z,w,h,modern,trim,shutters=false) {
  const {b,d,face,p,r}=c
  const shade=pick(r,[0x344453,0x293d4d,0x445462,0x4e5756,0x2e4149])
  b.quad(...face(u-.043,y,z,w*.84,h*.873),shade,glazing)
  d.stamp('frame'+(Math.floor(r()*4)+(modern?4:0)),...face(u-.067,y,z,w,h))
  const bottom=y-h*.5
  const length=w*1.04, tip=bottom+.086
  const a=z-length*.5,k=z+length*.5
  b.quad(...face(u-.236,bottom+.033,z,length,.106),trim)
  b.quad(p(u,tip,a),p(u-.236,tip,a),p(u-.236,tip,k),p(u,tip,k),trim)
  b.quad(...face(u-.025,bottom-.085,z,length*.94,.134),tint(trim,.67))
  if(shutters)for(const dir of [-1,1]){
    d.stamp('shutters',...face(u-.089,y,z+dir*(w*.5+.235),.461,h*.95),0x526962)
  }
}
function balcony(c,u,y,z,width,trim) {
  const {d,box,face,p,r}=c
  const top=y+1.018
  box(u-.55,y,z,1.18,.178,width+.13,trim,S.concrete)
  d.stamp('rail',...face(u-1.11,y+.55,z,width,1))
  for(const a of [-1,1]){
    const v=z+a*width*.5
    d.stamp('rail',p(u,y,v),p(u-1.108,y,v),p(u-1.108,top,v),p(u,top,v))
  }
  if(r()<.65){
    box(u-1.196,y+.75,z,.223,.207,width*.68,0x974f39)
    d.stamp('wild',...face(u-1.236,y+1.013,z,width*.68,.397))
  }
}

function storefront(c,u,z,width,index) {
  const {b,d,p,face,box,r,side}=c
  const color=shops[index][1],w=width-3.63,v=z+.976*side
  b.quad(...face(u-.042,1.568,v,w*.321,2.42),0x243546,glazing)
  d.stamp('shop'+index,...face(u-.076,1.85,v,w,3.41),[1.32,1.29,1.22])
  d.stamp('door',...face(u-.079,1.61,z+side*(-width*.5+1.556),1.955,2.935))
  for(const a of [-1,1])box(u-.106,1.858,v+a*w/2,.196,3.443,.168,color)
  box(u-.16,3.58,v,.33,.111,w+.35,0x635e58,S.steel)
  b.quad(...face(u-.287,3.501,v,w-.22,.026),0xffedc4,S.light)
  for(const k of [-1,1]){
    box(u-.106,1.461,v+k*w*.167,.108,2.18,.094,color)
    box(u-.199,.51,v+k*w*.331,.342,.115,w*.329,0x625448)
  }
  if(index===3)terrace(c,u-1.228,v+w*.31)
  if(index===4)for(const k of [-1,1]){
    const pot=v+k*w*.263
    b.bar(p(u-.614,.118,pot),p(u-.614,.687,pot),.225,0xb96843,0,7,.305)
    d.stamp('wild',...face(u-.63,.965,pot,.861,.63),[1.51,1.41,1.24])
  }
  if(index===2){
    const signZ=v-w*.478
    box(u-.697,3.257,signZ,1.32,.061,.061,0x464e4e,S.steel)
    for(const dir of [-1,1]){
      box(u-.905,2.733,signZ,dir>0?.97:.275,dir>0?.275:.97,.142,0x329e71,S.light)
    }
  }else if(index===0||index===3||index===6||r()<.17) {
    // Retractable canvas shade and a folded front valance.
    const a=v-w*.48,k=v+w*.48,h=2.849
    const slope=[p(u-1.55,h-.458,a),p(u-1.55,h-.458,k),p(u-.136,h,k),p(u-.136,h,a)]
    const valance=face(u-1.55,h-.535,v,k-a,.171)
    if(index===0 || index===6){
      d.stamp('awning',...slope)
      d.stamp('awning',...valance)
    }else{
      b.quad(...slope,color)
      b.quad(...valance,color)
    }
    for(const t of [a,k])b.bar(p(u-.15,h-.71,t),p(u-1.55,h-.452,t),.024,0x353c3e,S.steel,4)
  }
}

function pitchedRoof(c,u,z,w,depth,h,tile,trim,wall,dormers) {
  const {b,d,box,p,r}=c
  const ridge=u+depth*.5,rise=depth*(.29+r()*.117)
  const a=z-w*.5,k=z+w*.5
  const high=h+rise
  d.stamp('roof',p(u-.36,h,a),p(u-.36,h,k),p(ridge,high,k),p(ridge,high,a),tile)
  b.quad(p(u+depth+.3,h,a),p(u+depth+.3,h,k),p(ridge,high,k),p(ridge,high,a),tint(tile,.8))
  for(const t of [a,k])b.fan([p(u,h,t),p(ridge,high,t),p(u+depth,h,t)],wall)
  box(ridge,high,z,.19,.149,w,tile)
  box(u-.3,h-.026,z,.223,.185,w,0x675e55,S.steel)
  box(u-.142,h-.217,z,.326,.187,w,trim)
  const chimney=ridge+1.117
  box(chimney,high-.027,z+w*.233,.75,2.16,.872,wall)
  box(chimney,high+1.055,z+w*.233,.86,.166,.997,0x5c514b)
  if(dormers){
    const number=Math.floor(w/4.7)
    for(let i=0;i<number;i++){
      const v=z-w*.5+w*(i+.5)/number
      box(u+1.231,h+1.046,v,2.223,2.017,1.791,tint(wall,.89))
      box(u+1.214,h+2.113,v,2.584,.175,2.073,tile)
      windowBay(c,u+.117,h+1.077,v,1.286,1.575,true,trim)
    }
  }
}

// On narrower plots the ridge often runs back into the garden. The projecting
// bargeboards and a pair of small loft windows distinguish the gable end.
function gableRoof(c,u,z,w,depth,h,tile,trim,wall) {
  const {b,d,p,box}=c
  const rise=Math.min(4.67,w*.35),top=h+rise,front=u-.417,back=u+depth+.319
  for(const x of [u,u+depth]){
    b.fan([p(x,h,z-w*.5),p(x,h,z+w*.5),p(x,top,z)],wall)
  }
  for(const dir of [-1,1]){
    const edge=z+dir*w*.5
    d.stamp('roof',p(front,h,edge),p(back,h,edge),p(back,top,z),p(front,top,z),tile)
    b.quad(p(front,h,edge),p(front,h-.217,edge),p(front,top-.217,z),p(front,top,z),trim)
    b.quad(p(front,h-.217,edge),p(u,h-.217,edge),p(u,top-.217,z),p(front,top-.217,z),tint(trim,.68))
    box(u+depth*.5,h-.085,edge,depth+.874,.17,.137,0x645d56,S.steel)
  }
  box(front+.174,h-.029,z,.521,.183,w,trim)
  for(const a of w>10.7?[-1,1]:[0]){
    windowBay(c,u,h+1.175,z+1.114*a,1.494,1.72,false,trim)
  }
}

function building(c,u,z,w,city,shop,openEnd=0) {
  const {b,d,box,p,face,r,side}=c
  const style=r(),modern=city?style<.25:style<.19
  const classic=!modern && style>.51
  const wall=pick(r,plaster),trim=pick(r,stone),roof=pick(r,roofs)
  const depth=city?11+r()*2:9.2+r()*2
  const floors=(city?3:2)+Math.floor(r()*(city?3:2))
  const step=modern?3.14:3.37, ground=city?4.07:3.37,h=ground+step*(floors-1)
  const bays=Math.max(3,Math.floor(w/(modern?3.22:2.86))),gap=w/bays
  const xRoom=modern?gap*.774:gap*.603, height=modern?2.151:2.335
  const brick=city && !modern && r()<.17
  const balconies=r()<(city?.58:.46)
  const baseColor=tint(trim,.9)
  box(u+depth*.5,h*.5,z,depth,h,w,wall)
  if(brick)for(let f=1;f<floors;f++)d.stamp('brick',...face(u-.008,ground+(f-.5)*step,z,w,step),0xcd8466)
  box(u+.386,ground*.5,z,.819,ground,w,city?baseColor:wall)
  box(u-.001,.284,z,.214,.493,w,tint(trim,.63),S.concrete)
  if(city){
    box(u-.108,ground-.058,z,.36,.226,w,trim)
    b.quad(...face(u-.039,ground-.253,z,w,.16),tint(trim,.57))
  }
  if(shop!==null){
    storefront(c,u-.028,z,w,shop)
  }else{
    d.stamp('door',...face(u-.091,1.548,z-w*.5+gap*.5,1.81,2.876))
    box(u-.445,.146,z-w*.5+gap*.5,.92,.251,2.31,trim,S.concrete)
    for(let j=1;j<bays;j++){
      windowBay(c,u-.03,city?2.069:1.817,z-w*.5+gap*(j+.5),xRoom,height,modern,trim,!city&&classic)
    }
  }
  for(const dir of [-1,1]){
    const end=z+dir*(w*.5-.216)
    if(classic){
      box(u-.042,h*.5,end,.167,h,.374,trim)
      for(let j=0;j<floors;j++)box(u-.104,ground+j*step-.39,end,.233,.267,.53,trim)
    }
  }
  b.bar(p(u-.196,.105,z+w*.5-.395),p(u-.196,h,z+w*.5-.395),.067,0x65655f,S.steel,6)
  const projecting=classic && city && bays>=5 && !balconies
  const middle=Math.floor(bays/2)
  if(projecting){
    const v=z-w*.5+gap*(middle+.5)
    box(u-.361,(h+ground)*.5,v,.793,h-ground,gap-.059,wall)
    box(u-.468,ground+.093,v,1.057,.267,gap+.153,trim)
    box(u-.466,h-.074,v,1.031,.252,gap+.192,trim)
    const peak=p(u-.884,h+1.043,v)
    const corners=[p(u-.884,h,v-gap*.5),p(u-.884,h,v+gap*.5)]
    b.fan([...corners,peak],wall)
    for(const a of corners){
      b.bar(a,peak,.112,trim,0,4)
      b.fan([a,peak,p(u+1.7,h+1.043,v)],roof)
    }
  }
  for(let f=1;f<floors;f++){
    const floor=ground+(f-1)*step
    if(modern)box(u-.108,floor+.116,z,.291,.275,w,trim)
    else if(classic && f===2)box(u-.083,floor,z,.215,.149,w,trim)
    for(let j=0;j<bays;j++){
      const v=z-w*.5+gap*(j+.5),bay=u-(projecting&&j===middle?.762:0)
      const terrace=balconies&&j===(side>0?1:bays-2)
      const wy=floor+(terrace?1.479:1.821)
      windowBay(c,bay,wy,v,xRoom,terrace?2.568:height,modern,trim,!city&&classic)
      if(terrace)balcony(c,bay,floor+.17,v,gap-.074,trim)
      if(classic && !terrace && f===1){
        box(bay-.124,wy+height*.5+.033,v,.263,.15,xRoom+.256,trim)
        d.stamp('spandrel',...face(bay-.046,floor+.322,v,xRoom*.93,.435),trim)
      }
    }
  }
  // Side streets expose the full gable wall. In the narrower gaps between
  // detached houses, the stairwell usually gets a smaller, offset window.
  for(const dir of [-1,1]){
    const corner=dir===openEnd
    if(city && !corner)continue
    const wallZ=z+dir*(w*.5+.039)
    const openings=corner?[.211,.5,.787]:dir===side?[.295,.715]:[.412]
    const stair=openings.length===1
    for(let f=0;f<floors;f++)for(const fraction of openings){
      const v=(f===0?1.869:ground+step*(f-1)+1.8)+(stair?.42:0)
      const x=u+depth*fraction, hw=stair?.522:.862, hh=stair?.761:1.05
      const panel=t=>[p(x-hw,v-hh,t),p(x+hw,v-hh,t),p(x+hw,v+hh,t),p(x-hw,v+hh,t)]
      b.quad(...panel(wallZ),0x394857,glazing)
      const frame=(modern?4:0)+((Math.floor(style*41+fraction*7)+f)%4)
      d.stamp('frame'+frame,...panel(wallZ+dir*.026))
    }
  }
  if(modern){
    box(u+depth*.5,h+.114,z,depth+.46,.41,w,trim)
    box(u+depth*.58,h+1.014,z,depth*.7,1.713,w*.734,0x939698)
    box(u+depth*.58,h+1.889,z,depth*.7+.18,.115,w*.734+.23,0x555a61)
  }else if(!city && style<.537){
    gableRoof(c,u,z,w,depth,h,roof,trim,wall)
  }else{
    pitchedRoof(c,u,z,w,depth,h,roof,trim,wall,city||classic)
  }
}

function tower(c,u,z,scale) {
  const {b,d,p,box,face}=c
  const w=5.75*scale,h=25.3*scale,stone=0xc58a6a,copper=0x51736d
  box(u,h*.5,z,w,h,w,stone)
  for(const a of [-1,1])for(const k of [-1,1]){
    box(u+a*w*.49,h*.5,z+k*w*.49,.61*scale,h+.56,.61*scale,0xdfb287)
  }
  for(const y of [.65,.8,.972])box(u,y*h,z,w*1.16,.5*scale,w*1.16,0xe3c7a2)
  d.stamp('clock',...face(u-w*.502,h*.725,z,3.126*scale,3.126*scale))
  for(const a of [-1,1]) {
    const v=z+a*w*.16
    b.quad(...face(u-w*.505,h*.89,v,1.19*scale,h*.123),0x343936)
  }
  const rings=[[0,.82],[1,.57],[2.5,.5],[12,.055],[13.07,.01]].map(([dy,radius])=>
    Array.from({length:8},(_,j)=>{
      const a=j*Math.PI/4+Math.PI/8
      return p(u+Math.cos(a)*w*radius,h+dy*scale,z+Math.sin(a)*w*radius)
    }))
  b.loft(rings,copper,S.steel)
  b.bar(p(u,h+12.9*scale,z),p(u,h+14.25*scale,z),.052,0xb98d43,S.steel,4)
}

function townBeyond(c,city) {
  const {r,box,b,d,p,face,i,side}=c
  for(let j=0;j<4;j++){
    const u=27+r()*9,z=(j-1.5)*12
    const h=(city?12:5.1)+r()*(city?12:5)
    c.block(z,12,()=>{
      box(u+5,h*.5,z,10,h,11.86,pick(r,plaster))
      const color=pick(r,roofs)
      b.quad(p(u-.3,h,z-6),p(u-.3,h,z+6),p(u+5,h+3.46,z+6),p(u+5,h+3.46,z-6),color)
      b.quad(p(u+10.3,h,z-6),p(u+10.3,h,z+6),p(u+5,h+3.46,z+6),p(u+5,h+3.46,z-6),tint(color,.8))
      for(const dir of [-1,1]){
        const v=z+6*dir
        b.fan([p(u,h,v),p(u+5,h+3.46,v),p(u+10,h,v)],0xc3b2a1)
      }
      for(let y=2;y<h-1;y+=3.21)for(let k=-1;k<=1;k++){
        b.quad(...face(u-.057,y,z+3.14*k,1.79,1.92),0x394751,glazing)
        d.stamp('frame'+((j+k+8)%6),...face(u-.092,y,z+3.14*k,2.164,2.22))
      }
    })
  }
  if((i+side*7)%17===0)c.block(0,7,()=>tower(c,44,0,city?1.13:.76))
}

function pavement(c,z1,z2,city) {
  const {d,box,flat,ground}=c
  const depth=city?12.4:10.46
  ground(7.46,depth,.113,z1,z2,0xa9a69e,S.concrete)
  for(let v=z1;v<z2;v+=4.5){
    const t=Math.min(z2,v+4.5)
    d.stamp('paving',...flat(7.52,depth,.12,v,t),0xe2ddd1,S.asphalt)
    box(7.444,.043,(v+t)/2,.198,.16,t-v-.014,0xc3bfb2,S.concrete)
  }
}

function boulevard(c,city) {
  const {b,d,i,r,side,p,box,flat,ground}=c
  const cross=(i*side+5)%4===0
  ground(0,city?53:10.4,-.043,-24,24,0x978e7e,S.asphalt)
  if(!city)ground(10.4,53,0,-24,24,0x9aae68,S.lawn)
  ground(.51,7.53,0,-24,24,0x64666a,S.asphalt)
  ground(0,.52,.085,-24,24,0xb7b6af,S.concrete)
  ground(.6,1.98,.006,-24,24,city?0x965b4d:0x77615c,S.asphalt)
  ground(.51,.694,.013,-24,24,0x514f4c,S.asphalt)
  ground(2.07,2.184,.011,-24,24,0xdacfb9,S.asphalt)
  ground(7.12,7.41,.006,-24,24,0x4d4f50,S.asphalt)
  for(let v=-24;v<24;v+=6){
    box(.49,.036,v+3,.14,.164,5.984,0xccc6b9,S.concrete)
    if(!cross || Math.abs(v)>4.8){
      ground(5.15,5.243,.012,v,v+1.51,0xe1dfd5,S.asphalt)
      if(!cross||Math.abs(v)>6)ground(5.15,5.74,.013,v,v+.101,0xd9d8c8,S.asphalt)
    }else{
      ground(7.51,8.107,.018,v,v+.257,0xe1dfd5,S.asphalt)
    }
  }
  const zSign=side*15.25
  const icon=flat(.88,1.814,.021,zSign-.81,zSign+.81)
  d.stamp('cycle',...(side>0?icon:[icon[2],icon[3],icon[0],icon[1]]),0xf5ebca)
  for(const z of [-19.94,4.06])streetLight(c,.27,z+side*1.32)
  if(cross){
    pavement(c,-24,-4.32,city);pavement(c,4.32,24,city)
    ground(7.16,41,.015,-4.32,4.32,0x65686c,S.asphalt)
    for(let x=8.54;x<11.15;x+=.78)ground(x,x+.377,.021,-3.98,3.98,0xeadfc9,S.asphalt)
  }else pavement(c,-24,24,city)
  const plots=[]
  if(cross){
    plots.push([-24,-4.52,1],[4.52,24,-1])
  }else{
    const a=-8+r()*4-2,k=8+r()*4-2
    plots.push([-24,a,0],[a,k,0],[k,24,0])
  }
  for(const [j,[a,k,open]] of plots.entries()){
    const u=city?11.31+r()*.71:14.25+r()*3.04,z=(a+k)*.5
    // Alternate shop types even at a parcel boundary or across a side street.
    const shop=city && r()<.81?(((i*3+j)*5+side*2+1)&7):null
    c.block(z,k-a,()=>building(c,u,z,k-a-(city?.098:3.58),city,shop,open))
    if(!city){
      hedge(c,10.64,z+1.154,k-a-3.72,.914+r()*.78)
      ground(10.31,u+.146,.026,a+.381,a+2.617,0xc0b5a3,S.concrete)
      tree(c,12.29,z+2,5.94+r()*1.97)
    }
  }
  for(const z of [-16,0,16]){
    if(cross&&z===0)continue
    const v=z+(r()-.5)*3.29
    box(8.557,.111,v,1.571,.054,2.29,0x5c513c,S.lawn)
    tree(c,8.56,v,7.41+r()*2.38,.13)
    patch(c,'grass',8.235,.137,v,2.16,.33,.06,.021,0xbecb93,S.matte)
  }
  const parking=side*10.51
  b.bar(p(7.81,.117,parking),p(7.81,2.829,parking),.04,0x696e70,S.steel,5)
  box(7.81,2.607,parking,.57,.629,.047,0xa4a3a0,S.steel)
  const sign=(x,y)=>p(x,y,parking+side*.033)
  d.stamp('parking',sign(7.529,2.31),sign(8.091,2.31),sign(8.091,2.906),sign(7.529,2.906))
  const positions=[-21,-15,-9,9,15,21]
  if(!cross)positions.push(-3,3)
  const count=city?2+Math.floor(r()*2):1+Math.floor(r()*2)
  for(let j=0;j<count;j++){
    const z=positions.splice(Math.floor(r()*positions.length),1)[0]+(r()-.5)*.551
    c.block(z,4.8,()=>car(c,6.273+r()*.126,z))
  }
  if(city||r()<.68){
    const rack=side*(6.732+r()*1.25)
    bicycle(c,8.106,rack)
    if(city && r()<.41)bicycle(c,8.712,rack+.22)
  }
  townBeyond(c,city)
}

// A continuous ridgeline follows the railway through the wooded foothills.
// Sampling along the route, rather than from each chunk's seed, joins the ends.
function hills(c,forest) {
  const {p,b,start,r}=c
  const ridge=z=>{
    const s=start+24-z
    return 6.7+Math.sin(s*.024)*2.7+Math.sin(s*.051)*1.8+Math.cos(s*.117)*.65
      +Math.sin(s*.513)*.37+Math.cos(s*.276)*.43
  }
  for(let z=-24;z<24;z+=3){
    b.quad(p(31,-.23,z),p(31,-.23,z+3),p(51,ridge(z+3),z+3),p(51,ridge(z),z),0x6a804f,S.lawn)
  }
  // Overlapping sprouts at different heights break up the far treeline.
  for(let i=0;i<43;i++){
    const z=(r()-.5)*43.12,u=36.5+r()*13
    const h=(forest?4.1:2.64)+r()*(forest?4.3:3.58)
    const base=ridge(z)*(u-31)*.05-.88
    const pine=r()<(forest?.81:.37),color=tint(pine?0x759565:0x9ca965,.81+r()*.306)
    patch(c,pine?'fir':'oak',u,base,z,pine?h*.47:h*.971,h,r()*1.04-.52,.11,color)
    if(!pine)b.quad(...c.face(u,base+.06,z,.134,h*.739),0x554838)
  }
}

function country(c,forest) {
  const {r,p,b,d,flat,ground,box,i,side}=c
  ground(0,51,0,-24,24,forest?0x798351:0x9ca85e,S.lawn)
  ground(1.02,3.126,.012,-24,24,forest?0x9f8968:0xc2af83,S.asphalt)
  for(const u of [1.32,2.52])ground(u,u+.265,.016,-24,24,forest?0x8c785a:0xb29c72,S.lawn)
  for(let j=0;j<84;j++){
    const u=j%2===0?.572+r()*.248:3.34+r()*.43
    const z=(r()-.5)*45.12
    patch(c,j%3===0?'wild':'grass',u,-.031,z,1.21+r()*1.34,.28+r()*.46,r()*.31-.15,(r()-.5)*.117,[1.34,1.35,1.08],S.matte)
  }
  if(forest){
    for(let j=0;j<13;j++){
      const u=4.46+r()*2.2, z=20.23-j*3.47+r()
      patch(c,'oak',u,-.35,z,3.8+r()*.84,1.67+r()*1.97,r()-.5,.47,tint(pick(r,greens),1.21))
      patch(c,'grass',u-.86,-.03,z,3.9,.684+r()*.58,r()-.5,.16,0xcdde97,S.matte)
    }
    for(let j=0;j<29;j++){
      const distant=j>7,pine=j%4!==2
      const u=distant?13.1+r()*18.55:7.457+r()*4.6
      const h=pine?10+r()*11:8+r()*5.13
      const z=distant?(r()-.5)*35.24:(j-3.5)*4.829+(r()-.5)*1.54
      tree(c,u,z,h,0,distant,pine)
    }
    if(i%3===0){
      for(let j=0;j<3;j++)for(let k=0;k<3-j;k++){
        const u=4.05+k*.528+j*.264,y=.253+j*.424
        b.bar(p(u,y,-3),p(u,y,2.71+r()*.32),.253,0x6e513a,0,9)
        b.bar(p(u,y,-3.015),p(u,y,-3.02),.208,0xd1a971,0,9)
      }
    }
  }else{
    const wheat=pick(r,[0xc9a756,0xb7b454,0xd0b060,0xb5b155])
    for(let z=-24;z<24;z+=6){
      d.stamp('field',...flat(5,28,.02,z,z+6),wheat,S.lawn)
      for(let k=0;k<3;k++){
        patch(c,'grass',5.51+r(),-.024,z+1+2*k,1.97,.52+r()*.27,.02,.22,[2.8,2.1,1.64],S.matte)
      }
    }
    const farm=(i+side*2)%5===0
    if(farm){
      ground(12,31,.052,-11,11,0xafa06d,S.lawn)
      c.block(0,14.31,()=>building(c,17.26,0,14.31,false,null,side))
      hedge(c,13.4,1.36,13,.997)
      if(i%2===0)c.block(15,4,()=>tower(c,30,15,.695))
    }else if((i-side)%3===0){
      for(let j=0;j<4;j++){
        const x=10+r()*12,z=-15+j*9+r()*4
        b.bar(p(x,.697,z),p(x+1.53,.697,z),.714,0xd4ae5e,S.lawn,12)
        b.bar(p(x-.006,.697,z),p(x-.021,.697,z),.584,0xc09542,S.lawn,12)
      }
    }
    for(let z=-24;z<24;z+=6){
      box(4.44,.535,z+.095,.123,1.072,.128,0x785d44)
      for(const y of [.44,.845])box(4.434,y,z+3,.075,.122,6,0x8a6c4a)
    }
    for(let j=0;j<4;j++){
      const z=(j-1.5)*11.8+(r()-.5)*2.7
      if(r()<.22)continue
      tree(c,7.88+r()*1.615,z,5.64+r()*3.05)
    }
    for(let j=0;j<11;j++){
      const z=(j-5)*3.619+(r()-.5)*2.21
      tree(c,28.5+r()*4,z,4.76+r()*6.65,0,true,r()<.26)
    }
  }
  hills(c,forest)
}

export function buildScenery(track,start,mat,biome='city') {
  const mid=start+24, y=11.5-track.height(mid)
  const root=place(new T.Group(),track,mid)
  // Follow the track heading but keep the street level over tunnel ramps.
  root.rotation.x=0
  const b=new Batch(),d=new Details(),ranges=[]
  for(const side of [-1,1]){
    const c=roadside(b,d,side,start,ranges)
    if(biome==='city'||biome==='suburb')boulevard(c,biome==='city')
    else country(c,biome==='forest')
    for(let z=-24;z<24;z+=6){
      b.quad(...c.face(0,-.196,z+3,6,.392),biome==='city'?0x99978c:0x797951,S.concrete)
    }
    // Extra ground behind the last row of buildings or trees on a bend.
    c.ground(50,56,-.153,-24,24,0x777e61,S.lawn)
  }
  for(const batch of [b,d])for(let i=1;i<batch.p.length;i+=3)batch.p[i]+=y
  b.mesh(mat.main,root)
  d.finish(mat,root)
  footprints.set(root,ranges)
  return root
}

// Optional for procedurally generated streets. Project metre samples into the
// existing group frame so the two ends of a road meet the adjacent sections.
// Inside a building footprint interpolate between the two end planes instead.
export function bendScenery(root,track,start) {
  const ranges=footprints.get(root)
  if(!ranges)return root
  footprints.delete(root)
  const mid=start+24,base=track.frame(mid)
  const frame=z=>{
    const f=track.frame(mid-z),x=f.x-base.x,d=f.z-base.z
    return {
      x:x*base.c+d*base.b,z:d*base.c-x*base.b,
      c:f.c*base.c+f.b*base.b,b:f.b*base.c-f.c*base.b
    }
  }
  const samples=Array.from({length:49},(_,i)=>frame(i-24))
  if(samples.every(f=>Math.abs(f.b)<1e-6&&Math.abs(f.x)<.001))return root
  for(const range of ranges){
    range.a=frame(range.left)
    range.b=frame(range.right)
  }
  root.children.forEach(({geometry:g},mesh)=>{
    const position=g.attributes.position,p=position.array
    let k=0
    for(let i=0;i<p.length;i+=3){
      while(k<ranges.length && i>=ranges[k].last[mesh])k++
      const x=p[i],z=p[i+2],range=ranges[k]
      let a,b,t
      if(range && i>=range.first[mesh]){
        a=range.a;b=range.b;t=(z-range.left)/(range.right-range.left)
      }else{
        const n=Math.min(23,Math.floor(z))
        a=samples[24+n];b=samples[25+n];t=z-n
      }
      p[i]=(a.x+a.c*x)*(1-t)+(b.x+b.c*x)*t
      p[i+2]=(a.z+a.b*x)*(1-t)+(b.z+b.b*x)*t
    }
    position.needsUpdate=true
    g.computeVertexNormals()
    g.boundingBox=null;g.boundingSphere=null
  })
  return root
}
