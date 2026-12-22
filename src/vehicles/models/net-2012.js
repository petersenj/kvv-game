import * as T from 'three'
import { Batch,S,canvas,decal,glow,mix } from '../../rendering/geometry.js'
import { smooth } from '../../shared/math.js'
import { driverFootwell } from '../train-driver.js'
import { makeLettering } from '../train-branding.js'
import { seat,handRail,indicators } from './salon-shared.js'

export const key='local'
export const model='NET 2012'
export const lengths=[12.9,10.66,12.9]
export const pitch=.37
export const length=37.2
export const doors=[6.73,10.85,18.6,26.35,30.47]

const yellow=0xffbd05,red=0xc21b24,black=0x080e15,rubber=0x0d1116,rim=0x707c85
const side=1.285
const rail=0xf4bc2d,dark=0x323941,aluminium=0x84949b,light=0xf7eed9,trim=0xbbbdbb

// Every contour runs continuously from the side of the cab to its centre.
// Columns are elevation, centre depth, front half-width, outer drop and corner radius.
const citylinkProfile=[
  [.135,.256,.894,.004,1.201],
  [.185,.16,.917,.007,1.225],
  [.222,.107,.956,.006,1.241],
  [.27,.066,.991,.006,1.254],
  [.32,.047,1.011,.005,1.262],
  [.45,.017,1.019,.008,1.276],
  [.64,.009,1.032,.043,1.281],
  [.69,.009,1.041,.083,1.285],
  [.757,.009,1.051,.109,1.285],
  [.834,.01,1.052,.096,1.285],
  [.93,.012,1.061,.065,1.285],
  [1.052,.016,1.061,.011,1.285],
  [1.202,.024,1.064,0,1.285],
  [1.275,.033,1.065,0,1.285],
  [1.307,.036,1.066,0,1.285],
  [1.364,.042,1.067,0,1.285],
  [1.616,.075,1.068,0,1.285],
  [2.414,.202,1.069,0,1.285],
  [2.578,.231,1.069,0,1.285],
  [2.639,.243,1.069,0,1.285],
  [2.706,.257,1.069,0,1.285],
  [2.943,.311,1.073,0,1.285],
  [3.106,.36,1.071,-.004,1.285],
  [3.174,.397,1.059,-.025,1.283],
  [3.241,.45,1.014,-.041,1.276],
  [3.296,.521,.99,-.052,1.242],
  [3.345,.612,.951,-.054,1.182],
  [3.377,.744,.871,-.038,1.102],
  [3.391,.927,.745,-.019,1.031]
]
const profile=citylinkProfile,bulge=.128
const arc=(row,x)=>[x,row[0]+row[3]*(x/row[2])**4,row[1]+bulge*(x/row[2])**2]
function facePoint(x,y,offset=0) {
  let i=1
  while(i<profile.length-1 && profile[i][0]<y)i++
  const a=profile[i-1],b=profile[i]
  const p=arc(mix(a,b,(y-a[0])/(b[0]-a[0])),x)
  p[2]-=offset
  return p
}
function noseLabel(parent,tex,y,w,h,depth) {
  const geo=new T.PlaneGeometry(w,h,24,4)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++) pos.setXYZ(i,...facePoint(-pos.getX(i),y+pos.getY(i),depth))
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,transparent:true,side:T.DoubleSide,depthWrite:false}))
  mesh.renderOrder=2
  parent.add(mesh)
}
function wiperParts(b,d){
  const blade=(x,y,dz=.028)=>facePoint(x*d,y,dz)
  b.bar(blade(.393,1.235),blade(.812,1.804),.016,0x0b121a,S.rubber)
  b.bar(blade(.434,1.236),blade(.847,1.814),.009,0x272d31,S.rubber)
  const joint=b.p.length
  b.bar(blade(.743,1.421),blade(.926,2.322),.016,0x0a1018,S.rubber)
  b.bar(blade(.742,1.419,.043),blade(.925,2.32,.043),.004,0x3e4850,S.steel,6)
  b.bar(blade(.828,1.822,.041),blade(.828,1.822,.02),.023,0x25313b,S.steel,10)
  return joint
}
export function exteriorWipers(car,mat) {
  const b=new Batch()
  const pieces=[-1,1].map(d=>{
    const start=b.p.length,joint=wiperParts(b,d)
    return {start,joint,end:b.p.length,d}
  })
  const geo=b.mesh(mat.main,car).geometry
  const p=geo.attributes.position,rest=p.array.slice()
  p.setUsage(T.DynamicDrawUsage)
  const angle0=Math.atan2(.569,.419),radius=Math.hypot(.569,.419)
  return sweep=>{
    const angle=angle0+(1.914-angle0)*sweep
    const dx=radius*Math.cos(angle)-.419,dy=radius*Math.sin(angle)-.569
    for(const {start,joint,end,d} of pieces){
      for(let i=start;i<end;i+=3){
        const x=rest[i],y=rest[i+1],z=rest[i+2]
        const f=i<joint?Math.max(0,Math.min(1,(y-1.235)/.569)):1
        const u=x+d*dx*f,v=y+dy*f
        // The blade travels along the curvature of the windscreen.
        p.setXYZ(i/3,u,v,z+(v-y)*.152+(u*u-x*x)*.112)
      }
    }
    p.needsUpdate=true
  }
}

export function front(b,glass,parent,mat,sign,number,tail,traffic,trafficCab) {
  const rows=(from,to,project)=>profile.slice(from,to+1).map((r,i)=>project(r,i+from))
  const strip=(from,to,c,m=S.paint)=>{
    const surface=rows(from,to,r=>Array.from({length:33},(_,i)=>arc(r,(i/16-1)*r[2])))
    b.loft(surface,c,m,false)
  }
  strip(0,2,rubber,S.rubber)
  strip(2,7,yellow)
  strip(7,8,0x10161b)
  strip(8,13,black)
  strip(19,24,0x0c131a)
  strip(24,28,0x19212a)
  // The roof closes behind the curved cab face.
  const top=Array.from({length:33},(_,i)=>arc(profile.at(-1),(i/16-1)*.745))
  b.loft([top,top.map(([x])=>[x,3.349,1.175])],0x293037,S.paint,false)
  // Fit the glazing inside the rubber surround. There is no opaque backing.
  const taper=[.921,.976,.998,1.005,1.01,1.003,.974]
  const windshield=rows(13,19,(r,i)=>Array.from({length:33},(_,j)=>arc(r,(j/16-1)*taper[i-13])))
  glass.loft(windshield,0x142229,S.window,false)
  for(const d of [-1,1]) {
    const at=(x,y,z)=>[d*x,y,z]
    const pane=(i,x)=>arc(profile[i],d*x)
    b.loft(rows(13,19,(r,i)=>[pane(i,taper[i-13]),pane(i,r[2])]),0x09111a,S.paint,false)
    const corner=rows(0,28,(r,i)=>{
      const [x,y,z]=pane(i,r[2])
      const pts=[]
      for(let j=0;j<=13;j++){
        const a=j*Math.PI/26
        pts.push([x+d*(r[4]-r[2])*Math.sin(a),y,z+(.993-z)*(1-Math.cos(a))])
      }
      pts.push([d*r[4],y,1.05])
      return pts
    })
    function cover(start,end,k0,k1,c,m=S.paint,buf=b){
      buf.loft(corner.slice(start,end+1).map(row=>row.slice(k0,k1+1)),c,m,false)
    }
    cover(0,2,0,14,rubber,S.rubber)
    cover(2,7,0,5,yellow)
    // Split the painted skin on the curve, so the red skirt tapers into
    // the yellow nose rather than projecting through it at grazing angles.
    const transition=(col,level)=>{
      const lo=Math.floor(level)
      return mix(corner[lo][col],corner[lo+1][col],level-lo)
    }
    const band=(lower,c)=>b.loft(Array.from({length:6},(_,i)=>
      Array.from({length:10},(_,j)=>{
        const seam=2+3.31*smooth(j/9)
        const from=lower?2:seam,to=lower?seam:7
        return transition(j+5,from+(to-from)*i/5)
      })),c,S.paint,false)
    band(true,red);band(false,yellow)
    cover(7,13,0,6,black)
    cover(7,13,6,14,yellow)
    cover(13,19,0,5,0x09111a)
    cover(13,19,5,6,yellow)
    cover(13,19,6,8,black)
    cover(13,19,8,14,0x233440,S.glass,glass)
    cover(19,23,0,5,black)
    cover(19,23,5,14,yellow)
    cover(23,28,0,9,0x141c24)
    cover(23,28,9,14,yellow)
    b.loft([corner.at(-1),corner.at(-1).map(([x])=>[x,3.349,1.175])],0x293037,S.paint,false)
    // Adjustable mirrors, rubber mounting boots and pivot bolts.
    b.box(d*1.287,2.597,1.029,.056,.158,.17,0x101417,S.rubber)
    b.bar(at(1.283,2.638,1.049),at(1.517,2.638,.851),.034,0x10141b,S.rubber)
    b.bar(at(1.517,2.638,.851),at(1.517,2.419,.852),.029,0x242a2e,S.steel)
    b.bar(at(1.481,2.638,.85),at(1.553,2.638,.85),.044,rim,S.steel,10)
    b.sphere(d*1.507,2.294,.871,.124,.227,.098,0x151b21,S.paint,14)
    b.panel(d*1.507,2.302,.932,.192,.299,.061,0x314655,S.glass)
    b.bar(at(1.47,2.241,.774),at(1.555,2.241,.775),.008,0xbfbeb2,S.steel,6)
    // Projector housings follow the nose radius.
    const pad=(x,y,w,h,r,depth,c,m=S.paint)=>{
      const shape=[]
      for(let j=0;j<4;j++)for(let k=0;k<=5;k++){
        const a=(j+k/5)*Math.PI/2
        const u=(j===0||j===3?1:-1)*(w/2-r)+r*Math.cos(a)
        const v=(j<2?1:-1)*(h/2-r)+r*Math.sin(a)
        shape.push(facePoint((x+u)*d,y+v,depth))
      }
      b.fan(shape,c,m)
    }
    pad(.83,1.057,.592,.228,.095,.012,0x4e5e6a,S.steel)
    pad(.83,1.057,.581,.217,.092,.019,0x090c11,S.rubber)
    pad(.787,.946,.418,.016,.006,.02,0xc0caca,S.light)
    pad(.798,.917,.475,.009,.003,.021,0x4f5659,S.steel)
    for(const [j,x] of [.658,.82,.993].entries()){
      const atDepth=(h)=>facePoint(x*d,1.063,h)
      const r=[.054,.08,.048][j],on=tail?j===2:j!==2
      const color=tail?0xff3f27:0xf3fcff
      b.bar(atDepth(.012),atDepth(.038),r+.004,0x383c46,S.steel,20)
      b.bar(atDepth(.038),atDepth(.043),r,0x84949e,S.steel,20)
      b.bar(atDepth(.043),atDepth(.048),r*.87,0x162632,S.rubber,20)
      b.bar(atDepth(.048),atDepth(.052),r*.78,on?color:0x5e181b,S.light,20)
      b.bar(atDepth(.052),atDepth(.056),r*.67,on?0xfffef1:0x8c1f1d,S.light,20)
      if(on && (j===1||tail)){
        glow(parent,mat.flare,atDepth(.082),1.22,1.06,tail?0xff301e:0xd9eeff,.93)
        if(!traffic)glow(parent,mat.flare,atDepth(.09),1.86,.107,tail?0xff361b:0xadd7ff,.72)
      }
    }
    for(const x of [.892,1.036]) {
      b.bar(facePoint(x*d,.466,.009),facePoint(x*d,.466,.014),.012,0x7d5417,S.steel,8)
    }
    // Both wiper arms and narrow rubber blades rest on the curved glass.
    const blade=(x,y,dz=.028)=>facePoint(x*d,y,dz)
    if(tail||traffic)wiperParts(b,d)
    b.bar(blade(.393,1.235,.008),blade(.393,1.235,.058),.034,0x252c35,S.steel,12)
    b.bar(blade(.393,1.235,.058),blade(.393,1.235,.061),.018,0x0c1218,S.rubber,6)
  }
  // Joint seam, glare shield and a curved destination display.
  for(const [y,width,depth] of [[.782,.01,.004],[.909,.011,.007],[1.24,.012,.008],[2.655,.012,.009],[3.133,.016,.014]]) {
    b.loft([y,y+width].map(yy=>Array.from({length:33},(_,j)=>facePoint((j/16-1)*1.055,yy,depth))),rubber,S.rubber,false)
  }
  b.loft([2.684,3.102].map(y=>Array.from({length:33},(_,j)=>facePoint((j/16-1)*1.03,y,.012))),0x090908,S.rubber,false)
  noseLabel(parent,sign,2.897,1.918,.328,.021)
  b.bar([0,3.211,.468],[0,3.211,.376],.088,0x080d14,S.rubber,20)
  b.bar([0,3.211,.376],[0,3.211,.365],.055,0x495061,S.steel,20)
  b.bar([0,3.211,.365],[0,3.211,.354],.038,tail?0x552323:0xfff9e3,S.light,20)
  if(!tail&&!traffic)glow(parent,mat.flare,[0,3.21,.34],.64,.52,0xfffcf0,.64)
  noseLabel(parent,makeLettering(),1.065,.391,.17,.009)
  noseLabel(parent,makeLettering(number),.839,.27,.112,.01)
  // Removable cover over the coupler, with countersunk catches at each end.
  const lower=Array.from({length:17},(_,j)=>facePoint((j/8-1)*.427,.33,.003))
  b.loft([lower,lower.map(([x,y,z])=>[x,y+.006,z])],0xb38112,S.body,false)
  for(const d of [-1,1]){
    const points=[.331,.378,.42,.465,.503,.529,.533].map((y,i)=>facePoint(d*(i<5?.427:i===5?.413:.387),y,.004))
    b.loft([points,points.map(([x,y,z])=>[x+d*.006,y,z])],0xae7e16,S.body,false)
    b.bar(facePoint(.381*d,.48,.003),facePoint(.381*d,.48,.009),.013,0xb8851d,S.steel,8)
    b.bar(facePoint(.381*d,.48,.009),facePoint(.381*d,.48,.011),.005,0x584618,S.rubber,6)
  }
  b.loft([.53,.536].map(y=>Array.from({length:17},(_,j)=>facePoint((j/8-1)*.39,y,.004))),0xb38112,S.body,false)
  b.box(0,.154,.318,.57,.126,.305,0x1f282d,S.steel)
  b.bar([0,.148,.22],[0,.148,.043],.087,0x30363c,S.steel,8)
  b.bar([0,.148,.043],[0,.148,.035],.064,0x101419,S.rubber,8)
  for(const d of [-1,1]){
    b.box(.431*d,.14,.278,.219,.119,.1,0x2a343a,S.rubber)
    b.bar([.42*d,.138,.26],[.42*d,.138,.203],.043,rim,S.steel,10)
  }
  if(traffic)trafficCab(b,tail)
  else cabin(b,tail)
}

export function cabin(b,tail) {
  const panel=0x46525b,trim=0x252f35,dash=0x6a777d
  b.box(0,.633,1.061,2.094,.15,1.324,0x272e35)
  b.box(0,2.646,1.099,2.301,.049,1.254,trim)
  b.box(0,1.715,1.711,2.431,2.047,.062,trim)
  b.panel(0,1.997,1.673,.654,1.084,.034,0x0b161b,S.glass)
  b.box(0,2.483,.578,2.055,.179,.048,0x3e464e)
  b.box(0,2.401,.556,2.061,.022,.03,black,S.rubber)
  for(const d of [-1,1]){
    b.box(d*.706,2.601,1.008,.056,.024,1.006,0xd4e7eb,S.light)
    b.box(d*.746,1.805,1.664,.557,1.618,.034,0x323d46)
    b.box(d*.904,1.793,1.627,.024,.725,.033,0x7d8e97,S.steel)
    b.box(d*1.194,1.037,1.19,.079,.394,1.073,panel)
    b.box(d*1.133,1.348,1.274,.189,.119,.82,trim)
    b.box(d*.923,2.216,.747,.239,.366,.111,0x0a0c11,S.rubber)
    b.box(d*.918,2.215,.687,.204,.322,.028,0x34454e,S.window)
    for(let i=0;i<5;i++)b.box(d*.817,2.172-i*.033,.669,.015,.016,.014,i===4?0x65b554:trim,S.light)
    b.bar([d*.907,2.521,.765],[d*.907,2.347,.765],.019,trim,S.steel,6)
  }
  if(tail){
    b.box(0,1.242,.607,1.995,.417,.774,panel)
    b.box(0,1.426,.63,2.018,.102,.794,0x3b474f)
  }else driverFootwell(b,panel)
  b.box(0,1.465,.68,2.043,.038,.685,0x667480,S.cab)
  b.box(0,1.464,.7,1.895,.012,.691,0x171d24,S.cab)
  b.box(0,1.34,.383,2.021,.067,.31,0x19232b)
  b.box(0,1.379,.306,1.934,.012,.166,rim,S.steel)
  b.box(0,1.498,.77,1.772,.05,.403,0x232e36)
  b.loft([1.511,1.705].map((y,i)=>[[-.618+i*.067,y,.374+i*.11],[.553-i*.067,y,.374+i*.11]]),dash,S.cab,false)
  b.loft([.484,.528].map(z=>[[-.55,1.705,z],[.487,1.705,z]]),0x2e3740,S.cab,false)
  for(let i=0;i<11;i++)b.box(-.25+i*.045,1.6,.416,.024,.09,.014,0x222e37)
  b.box(.68,1.566,.55,.219,.124,.173,trim)
  b.bar([.683,1.566,.55],[.683,1.681,.55],.046,0x8e3030)
  b.bar([-.636,1.53,.809],[-.636,1.668,.739],.016,trim,S.steel)
  b.bar([-.689,1.684,.739],[-.583,1.684,.739],.031,0x202429,S.rubber)
  b.box(0,1.279,1.279,.494,.125,.432,0x132129)
  b.panel(0,1.657,1.473,.539,.835,.115,0x161b23)
  b.sphere(0,1.977,1.451,.199,.225,.079,0x1b262f,S.cab)
}
export function bodySide(b,glass,group,car,d,start,end,openings,sign,logos,windows,displayOpenings,sidePane,windowWallSpans,sideDisplay,gt70=false){
  const x=d*side,z0=start,z1=end,mid=(z0+z1)/2,len=z1-z0
  const sideRings=[
    [2.611,1.293],[2.637,1.31],[2.712,1.313],[3.046,1.302],
    [3.179,1.287],[3.238,1.269],[3.29,1.227],[3.324,1.133],[3.349,1.048],[3.36,.988]
  ]
  b.loft([start,end].map(z=>sideRings.map(([y,w])=>[d*w,y,z])),yellow,S.paint,false)
  b.box(d*1.262,2.597,mid,.089,.092,len,0x0b1115,S.rubber)
  b.box(d*1.292,2.625,mid,.035,.022,len,0x879193,S.steel)
  b.box(d*1.308,2.601,mid,.014,.013,len,0x333e47,S.steel)
  b.box(d*1.274,3.151,mid,.047,.015,len,0xad7e09,S.body)
  for(const z of openings) {
    if(gt70)b.box(d*1.262,.29,z,.03,.18,1.382,0x6a7579,S.steel)
    b.box(x-(gt70?d*.1:0),.38,z,.142,.077,1.501,0x808689,S.steel)
    b.box(x*1.01-(gt70?d*.1:0),.421,z,.061,.014,1.488,0xfab53a,S.light)
    b.box(x,2.628,z,.12,.064,1.48,black,S.rubber)
    b.box(x*1.044,2.59,z,.022,.028,1.313,0xe0e8d0,S.light)
    b.box(x*1.024,2.743,z,.029,.081,.271,0x875b1f,S.steel)
    b.box(x*1.033,2.743,z,.029,.053,.224,0x243233,S.rubber)
    b.box(x*1.044,2.743,z,.023,.021,.146,0xffcb43,S.light)
    for(const sgn of [-1,1]){
      if(gt70)b.loft([z+sgn*.691,z+sgn*.776].map(at=>
        [[d*1.301,.20,at],[d*1.301,.422,at]]),red,S.paint,false)
      b.box(x,1.504,z+sgn*.744,.076,2.173,.085,black,S.rubber)
      b.box(x-d*.071,1.527,z+sgn*.761,.063,2.161,.114,0x787c78,S.cab)
      b.box(x+d*.028,2.923,z+sgn*.743,.012,.417,.007,0x916509,S.matte)
      b.box(x+d*.029,2.961,z+sgn*.664,.011,.028,.041,0xc3b489,S.steel)
    }
  }
  const spans=[z0,...openings.flatMap(z=>[z-.776,z+.776]),z1]
  for(let k=0;k<spans.length;k+=2){
    const a=spans[k],end=spans[k+1]
    const size=end-a,cz=(a+end)/2
    if(gt70)b.loft([a,end].map(z=>[[d*1.301,.20,z],[d*1.301,.65,z]]),red,S.paint,false)
    const stripe=gt70?[
      [.65,1.301],[.823,1.307],[1.113,1.309],[1.168,1.306]
    ]:[
      [.167,1.202],[.195,1.221],[.248,1.262],[.31,1.292],[.495,1.296],[.512,1.297],
      [.546,1.302],[.823,1.307],[1.113,1.309],[1.168,1.306]
    ]
    const valance=[a,end].map(z=>stripe.map(([y,s])=>[s*d,y,z]))
    if(gt70)b.loft(valance,yellow,S.paint,false)
    else {
      b.loft(valance.map(v=>v.slice(0,2)),0x252b30,S.rubber,false)
      b.loft(valance.map(v=>v.slice(1,6)),red,S.paint,false)
      b.loft(valance.map(v=>v.slice(5)),yellow,S.paint,false)
    }
    b.box(x-d*.071,.779,cz,.124,.789,size,0x93989b,S.cab)
    b.box(x,1.176,cz,.07,.07,size,0x15191c,S.rubber)
    b.box(x-d*.031,1.18,cz,.086,.02,size,0x9b9f9e,S.steel)
    if(!gt70){
      b.box(d*1.31,.681,cz,.014,.047,size,0xc32322,S.paint)
      b.box(d*1.312,.56,cz,.014,.012,size,0x9b720c,S.body)
    }
    b.box(d*1.312,1.093,cz,.014,.009,size,0x9c6e0e,S.body)
    const count=Math.max(1,Math.round(size/1.98))
    const panes=windows?windows.filter(([lo,hi])=>lo>=a-.001&&hi<=end+.001):
      Array.from({length:count},(_,j)=>[a+j*size/count,a+(j+1)*size/count,
        (car===0&&a===start&&j===0)||(car===2&&end===z1&&j===count-1)])
    if(windows)for(const [lo,hi] of windowWallSpans(a,end,panes))
      b.box(x-d*.071,1.887,(lo+hi)/2,.1,1.36,hi-lo,black,S.rubber)
    for(let j=0;j<panes.length;j++){
      const [lo,hi,cabPiece]=panes[j],w=hi-lo,zc=(lo+hi)/2
      sidePane(b,glass,d*1.309,1.877,zc,w,1.364,d,.063,cabPiece?S.window:S.glass)
      if(!cabPiece) {
        b.box(d*1.32,2.31,zc,.026,.031,w-.065,0x0d1318,S.rubber)
        b.box(d*1.325,2.329,zc,.023,.007,w-.086,0x777e81,S.steel)
        b.box(d*1.324,2.451,zc,.015,.017,.19,0x252d34,S.rubber)
      }else{
        b.box(d*1.307,1.853,zc,.031,1.369,.044,0x111921,S.rubber)
        b.box(d*1.329,1.285,zc,.016,.034,w-.04,0x263344,S.steel)
        b.box(d*1.307,.946,zc,.026,.067,.196,0x29343b,S.steel)
        b.box(d*1.323,.945,zc,.022,.029,.139,0x171b1f,S.rubber)
      }
      b.box(d*1.245,1.867,zc-w*.5,.087,1.374,.087,0x848786,S.cab)
      if(j>0) {
        b.box(d*1.31,.79,zc-w*.5,.011,.564,.009,0x866514,S.body)
        b.box(d*1.298,.354,zc-w*.5,.019,.31,.011,0x4d1818,S.body)
        b.box(d*1.307,2.917,zc-w*.5,.009,.456,.007,0x8e6e11,S.body)
      }
      if(w>1.3)for(const edge of [-1,1]){
        b.box(d*1.312,.621,zc+w*edge*.407,.012,.017,.021,0x9d8b63,S.steel)
        b.box(d*1.312,1.041,zc+w*edge*.405,.012,.018,.021,0xa18b53,S.steel)
      }
    }
  }
  for(const z of [z0+.241,z1-.241]){
    b.box(x*1.02,.58,z,.033,.059,.148,0x272d33,S.rubber)
    b.box(x*1.032,.58,z,.02,.034,.126,0xff9200,S.light)
  }
  for(const c of [-1,1]){
    const z=mid+c*1.42
    if(z-.929/2<z0||z+.929/2>z1)continue
    b.box(d*1.309,2.976,z,.014,.149,.929,0x8e6716,S.body)
    for(let j=0;j<5;j++)b.box(d*1.321,2.917+j*.029,z,.013,.018,.914,0xf8b92e,S.paint)
  }
  const display=sideDisplay(car,start,end,displayOpenings)
  if(display!==null){
    b.box(d*1.328,2.399,display,.04,.312,1.528,0x0c1116,S.rubber)
    decal(group,sign,[d*1.356,2.398,display],1.427,.244,d*Math.PI/2,0,false)
    if(!gt70)decal(group,logos.wordmark,[d*1.328,.918,display],.543,.244,d*Math.PI/2)
  }
  if(displayOpenings.length)decal(group,logos.serial,[d*1.328,.94,displayOpenings[0]+1.039],.241,.108,d*Math.PI/2)
}

export function bogies(b,len,car,short,suspended=false) {
  // The GT6 has one bogie under each section. Approximate the end pivots
  // ahead of the first door and behind the last, clear of the low floor.
  const inset=short?2.75:4.08
  const pivots=suspended?[]:car===1?(short?[len/2]:[2.36,len-2.36]):[car===0?inset:len-inset]
  for(const z of pivots) {
    for(const d of [-1,1]) {
      b.box(d*.807,.538,z,.407,.238,2.68,0x535960,S.cab)
      b.box(d*.807,.661,z,.433,.016,2.71,0x676f77,S.cab)
    }
    b.box(0,.278,z,1.325,.303,2.397,0x111518,S.rubber)
    for(const d of [-1,1])for(const k of [-.95,.95]){
      b.bar([d*.676,.41,z+k],[d*.835,.41,z+k],.34,0x414951,S.steel,22)
      b.bar([d*.835,.41,z+k],[d*.862,.41,z+k],.265,0x202126,S.rubber,18)
      b.bar([d*.862,.41,z+k],[d*.893,.41,z+k],.113,0x41444a,S.steel)
      b.box(d*1.088,.218,z+k,.13,.166,.233,0x1d2126,S.rubber)
    }
  }
  b.box(0,.278,len*.5,2.207,.196,len-2.106,0x0d141b,S.rubber)
}

export function roof(b,start,end,car) {
  const mid=(start+end)/2,len=end-start
  b.box(0,3.078,mid,2.467,.492,len,0x656a69,S.steel)
  b.box(0,3.305,mid,2.11,.107,len,0x535f67,S.steel)
  b.box(0,3.459,mid,1.88,.225,len*.456,0x626e76,S.steel)
  const vents=Math.min(9,Math.floor((len/2-.05)/.18))
  for(let i=-vents;i<=vents;i++) b.box(0,3.581,mid+.18*i,1.713,.034,.091,0x22292c,S.rubber)
  for(const d of [-1,1]){
    b.bar([d*.963,3.402,start+.315],[d*.963,3.402,end-.27],.034,0x191f26,S.rubber)
    for(let k=0;k<4;k++){
      const z=mid+d*(2.821+.413*k)
      if(Math.abs(z-mid)+.16>len/2)break
      b.box(0,3.413,z,1.42,.143,.319,0x434a4e,S.steel)
      b.box(d*.612,3.511,z,.084,.093,.076,0x808988,S.steel)
    }
  }
  if(car!==0)return
  for(const d of [-1,1]){
    for(const z of [5.1,6.11]){
      b.bar([d*.48,3.577,z],[d*.48,3.708,z],.086,0x523e36,S.steel,8)
      for(let j=0;j<3;j++)b.bar([d*.48,3.597+j*.043,z],[d*.48,3.616+j*.043,z],.107,0x3e3530,S.rubber)
    }
    b.box(d*.48,3.715,5.691,.12,.094,1.387,0x30363c,S.steel)
    b.bar([d*.39,3.736,6],[d*.31,4.104,4.54],.041,0x282e37,S.steel)
    b.bar([d*.31,4.104,4.54],[d*.31,4.736,6.14],.029,0x282e37,S.steel)
    b.bar([d*.31,4.104,4.54],[d*.39,4.61,6.14],.013,0x282e37,S.steel,6)
    b.bar([d*.35,4.104,4.54],[d*.27,4.104,4.54],.066,0x545e68,S.steel)
    b.bar([d*.792,4.736,6.14],[d*.942,4.616,6.14],.017,0x282e37,S.steel)
  }
  b.bar([-.8,4.736,6.14],[.8,4.736,6.14],.026,0x262b30,S.steel)
  b.bar([-.41,3.733,6],[.41,3.733,6],.054,0x353b42,S.steel)
}

function carriageMap() {
  return canvas(1024,180,(g,w,h)=>{
    g.fillStyle='#eeeae2';g.fillRect(0,0,w,h)
    g.textBaseline='middle'
    g.fillStyle='#152332';g.font='bold 34px Inter'
    g.fillText('Karlsruhe    ·    Innenstadt',24,33)
    const stops=['Mühlburger Tor','Europaplatz','Marktplatz','Kronenplatz','Durlacher Tor','Gottesauer Platz']
    g.fillStyle='#c42821';g.fillRect(88,78,843,9)
    g.textAlign='center'
    for(let i=0;i<stops.length;i++){
      const x=88+i*168
      g.fillStyle='#16222b';g.beginPath();g.arc(x,82,12,0,Math.PI*2);g.fill()
      g.fillStyle='#fff';g.beginPath();g.arc(x,82,7,0,Math.PI*2);g.fill()
      g.fillStyle='#16222b';g.font='600 25px Barlow';g.fillText(stops[i],x,129,160)
    }
  })
}
export function addSalon(group,b,sign,car,start,end,openings,bays,rightOnly,seatedRider) {
  // Keep the five entrances, including the middle car's single central
  // doorway, free of seats and vertical handrails. The front and rear
  // seating bays sit above their respective bogies.
  const banks=bays||(car===0?[[4.08,4],[8.79,2]]:car===2?[[4.11,2],[8.82,4]]:
    [[2.36,4],[end-2.36,4]])
  const mid=(start+end)/2,len=end-start
  const chart=car===0?carriageMap():null
  b.box(0,.363,mid,2.534,.134,len,0x595c5e,S.cab)
  b.box(0,.43,mid,.765,.006,len,0x4c5256,S.cab)
  b.box(0,2.776,mid,2.531,.155,len,0xd1cdc3,S.cab)
  for(let i=0;i<Math.floor(len/1.1);i++){
    const z=start+.62+i*1.1
    b.box(0,2.688,z,.845,.017,.962,0xacaead,S.cab)
    for(const d of [-1,1]) {
      b.box(.392*d,2.675,z,.012,.008,.913,0x808689,S.cab)
      b.box(.311*d,2.676,z-.37,.015,.009,.041,dark,S.cab)
    }
    b.box(0,.436,z,.743,.006,.007,0x31373b,S.cab)
  }
  for(const d of [-1,1]){
    const sideOpenings=rightOnly&&d<0?[]:openings
    b.box(d*.422,.437,mid,.022,.005,len,0x96a1a1,S.cab)
    b.box(d*.756,2.681,mid,.469,.036,len,aluminium,S.cab)
    b.box(d*.764,2.656,mid,.213,.026,len-.15,light,S.light)
    b.box(d*.556,2.65,mid,.037,.023,len-.048,0x454a52,S.cab)
    b.box(d*.985,2.613,mid,.109,.127,len,trim,S.cab)
    b.quad([d*.925,2.654,start],[d*.925,2.654,end],[d*1.218,2.397,end],[d*1.218,2.397,start],0xd0d0cb,S.cab)
    b.box(d*1.177,2.416,mid,.055,.039,len,aluminium,S.steel)
    if(chart) decal(group,chart,[d*1.065,2.519,mid],1.72,.276,-d*Math.PI/2,.686,false)
    const a=car===0?1.744:start+.1,c=car===2?end-.79:end-.085
    b.bar([d*.631,2.351,a],[d*.631,2.351,c],.019,rail,S.cab)
    for(const z of sideOpenings) {
      // The centre of each doorway remains clear for boarding.
      b.box(d*.836,.436,z,.84,.008,1.434,0x72787a,S.cab)
      b.box(d*1.171,.443,z,.106,.014,1.425,rail,S.cab)
      for(const s of [-1,1]) {
        const zz=z+s*.703
        b.bar([d*.631,2.345,zz],[d*.631,2.662,zz],.018,aluminium,S.steel)
        b.bar([d*1.138,.444,zz],[d*1.138,2.562,zz],.023,rail,S.cab)
        b.bar([d*.632,2.351,zz],[d*1.138,2.351,zz],.017,aluminium,S.steel)
        b.bar([d*1.137,1.084,zz],[d*.721,1.084,zz],.017,rail,S.cab)
        b.bar([d*.721,1.084,zz],[d*.721,.451,zz],.017,aluminium,S.steel)
        b.box(d*.791,.443,zz,.206,.024,.094,0x373d42,S.cab)
      }
    }
    for(const [center,rows] of banks)for(const z of [center-rows*.39,center,center+rows*.39]){
      if(sideOpenings.some(entry=>Math.abs(entry-z)<1.07))continue
      if(z!==center){
        handRail(b,d===-1?-.294:.709,z)
        b.bar([d===-1?-.294:.61,2.35,z],[d*1.188,2.35,z],.018,rail,S.cab,8)
      }else{
        b.bar([d*.631,2.351,z],[d*.631,2.67,z],.017,aluminium,S.steel,8)
      }
      for(const s of [-1,1]){
        const zz=z+.39*s
        b.box(d*.633,2.285,zz,.032,.138,.047,dark,S.cab)
        const grip=[[-.012,2.222],[-.078,2.134],[-.064,2.111],[.064,2.111],[.078,2.134],[.012,2.222]]
        for(let i=1;i<grip.length;i++){
          const [u,y]=grip[i-1],[v,t]=grip[i]
          b.bar([d*.631,y,zz+u],[d*.631,t,zz+v],.012,rail,S.cab,6)
        }
      }
    }
  }

  for(const d of [-1,1]){
    for(const [center,rows] of banks)for(let i=0;i<rows;i++){
      const z=center+(i-(rows-1)/2)*.892
      const dir=i<rows/2?1:-1
      seat(b,d*.982,z,dir)
      if(d<0)seat(b,-.531,z,dir)
      if(rows===4&&((d===1 && i===1)||(d===-1 && i===2))){
        const first=b.attr.length
        seatedRider(b,d*.982,z-dir*.073,dir*Math.PI/2,car*3+(d===1?2:1))
        // The saloon's own lights keep passengers visible after a tunnel entry.
        for(let j=first+3;j<b.attr.length;j+=4)if(b.attr[j]===S.matte)b.attr[j]=S.cab
      }
    }
  }
  indicators(group,b,sign,banks[0][0]+.239,true)
  for(const z of [start,end]){
    const facing=z===start?1:-1
    if((car===0&&facing===1)||(car===2&&facing===-1))continue
    for(const d of [-1,1]){
      b.box(d*.958,1.505,z,.59,2.177,.097,0x484f56,S.cab)
      b.box(d*.681,1.506,z+.05*facing,.079,2.159,.088,0x9ca5a7,S.steel)
      b.bar([d*.733,.442,z+.196*facing],[d*.733,2.438,z+.196*facing],.025,rail,S.cab)
    }
    b.box(0,2.533,z,1.47,.278,.163,dark,S.cab)
  }
  if(car===0){
    // Door to the enclosed driving compartment, viewed from the saloon.
    b.box(0,1.532,1.771,.814,2.198,.038,0x636b71,S.cab)
    b.panel(0,1.899,1.796,.65,1.113,.048,0x101924,S.glass)
    b.box(.286,1.245,1.831,.154,.034,.041,aluminium,S.steel)
    indicators(group,b,sign,1.803,false)
  }
}

