import * as T from 'three'
import { Batch, S, canvas, decal, glow, mix } from '../rendering/geometry.js'
import { smooth } from '../shared/math.js'
import { driverFootwell, fitDriver } from './train-driver.js'
import { addRegionalSalon, addSalon, passengerDisplay } from './train-salon.js'
import { doorOffsets, slidingSteps, trainFollower } from './train-running.js'
import { TrafficBatch, trafficBody, trafficCab, windowWallSpans, closedDoorWindows } from './train-traffic.js'
import { regionalDoors, regionalLengths, regionalPitch, avgMark, regionalFront, regionalGear, regionalSide, regionalWiper } from './train-regional.js'
import fleet from '../data/vehicle-types.json' with {type:'json'}

const yellow=0xffbd05, red=0xc21b24, black=0x080e15, rubber=0x0d1116, rim=0x707c85
const side=1.285
import { doorCenters, localLengths, localPitch, vehicleType, shortLengths, shortPitch, shortLength, shortDoors, longLengths, longPitch, longLength, longDoors, gt6Windows, gt8Windows, coupledVehicle, couplerGap, sideDisplay, doorCentersFor, sprintDoors } from './vehicle-layout.js'
export { doorCenters,doorCentersFor } from './vehicle-layout.js'
// Both types share end sections and the short single-window section.
const longBanks=[[[3,2],[4.8,2],[8.83,2]],[[1.45,2]],[[1.1,2],[4.8,2]],[[1.45,2]],[[3.963,2],[7.993,2],[9.793,2]]]
const shortBanks=[longBanks[0],longBanks[1],longBanks[4]]
const unitLayouts={
  local:{regional:false,model:fleet.types.local.model,lengths:localLengths,pitch:localPitch,length:37.2,centers:doorCenters},
  short:{regional:false,rightOnly:true,model:fleet.types.short.model,banks:shortBanks,windows:gt6Windows,lengths:shortLengths,pitch:shortPitch,length:shortLength,centers:shortDoors},
  long:{regional:false,rightOnly:true,model:fleet.types.long.model,banks:longBanks,windows:gt8Windows,lengths:longLengths,pitch:longPitch,length:longLength,centers:longDoors},
  regional:{regional:true,model:fleet.types.regional.model,lengths:regionalLengths,pitch:regionalPitch,length:37,centers:regionalDoors}
}
// A coupled consist repeats the unit. `pitch` is the
// articulation gap inside a unit, `gaps` also holds the coupler gap.
function consist(unit,units,centers){
  const lengths=[],gaps=[],starts=[]
  let at=0
  for(let u=0;u<units;u++)unit.lengths.forEach((len,i)=>{
    const gap=i<unit.lengths.length-1?unit.pitch:couplerGap
    starts.push(at);lengths.push(len);gaps.push(gap)
    at+=len+gap
  })
  gaps.pop()
  return {...unit,lengths,gaps,starts,units,sections:unit.lengths.length,centers,length:units*unit.length+(units-1)*couplerGap}
}
const sprintLayout={model:'Sprint 320',lengths:[20],pitch:0,gaps:[],starts:[0],length:20,units:1,centers:sprintDoors}
const layouts=new Map()
function layoutFor(service){
  if(service.sprint)return sprintLayout
  const kind=vehicleType(service)
  const units=coupledVehicle(service)?2:1,key=kind+units
  if(!layouts.has(key))layouts.set(key,consist(unitLayouts[kind],units,doorCentersFor(service)))
  return layouts.get(key)
}
export const getDoorOffsets=(track,s,side=1)=>doorOffsets(track,s,side,layoutFor(track.route))

export function vehicleNumber(service,traffic=false){
  const route=String(service.id).split('').reduce((n,c)=>n+c.charCodeAt(0),traffic?17:0)
  const type=vehicleType(service),[min,max]=fleet.types[type].numberRange
  const [reservedMin,reservedMax]=fleet.types.long.numberRange
  if(service.number!=null&&type!=='long'&&service.number>=reservedMin&&service.number<=reservedMax)
    throw Error('Vehicle number '+service.number+' is reserved for '+fleet.types.long.model)
  if(service.number!=null&&type==='long'&&(service.number<min||service.number>max))
    throw Error('Vehicle number '+service.number+' is outside the range for '+fleet.types.long.model)
  return String(service.number??min+route%(max-min+1))
}

function drawSign(g,code,dest) {
  const {width:w,height:h}=g.canvas
  const digits=String(code),split=168+Math.max(0,digits.length-1)*65
  g.save()
  g.fillStyle='#0c100f';g.fillRect(0,0,w,h)
  g.fillStyle='#ffc04a';g.shadowBlur=14;g.shadowColor='#ff8400'
  g.textBaseline='middle'
  g.font='600 180px "Barlow", sans-serif'
  g.textAlign='center'
  g.fillText(digits,split/2,104,split-14)
  g.font='600 169px "Barlow", sans-serif'
  g.fillText(dest,(w+split-6)/2,101,w-split-22)
  g.shadowBlur=0
  g.fillStyle='rgba(12,10,6,.49)'
  for(let i=0;i<w;i+=8)g.fillRect(i,0,1.35,h)
  for(let i=0;i<h;i+=8)g.fillRect(0,i,w,1.35)
  g.restore()
}
function makeLettering(id,white=true) {
  return canvas(512,230,(g,w,h)=>{
    g.fillStyle=white?'#f8f8f6':'#202b34'
    if (id) {
      g.textBaseline='middle';g.textAlign='center';g.font='720 201px "Inter", sans-serif'
      g.fillText(id,w/2,h/2,w)
      return
    }
    g.transform(1,0,-.25,1,76,0)
    g.beginPath();g.moveTo(-20,67);g.lineTo(120,12);g.lineTo(380,12);g.lineTo(275,34);g.lineTo(124,34);g.fill()
    g.font='900 179px "Inter", sans-serif'
    g.fillText('VBK',49,193,428)
  })
}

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
// The GT6-70D/N has a rounded yellow bump below a steeper windscreen; this sits between a flat face and the Citylink nose.
const flatProfile=citylinkProfile.map(([y,z,w,drop,r],i)=>[y,(z+Math.max(z,Math.min(.09,.03+Math.max(0,1.5-y)*.03)))/2,w,drop*.6,r])
let profile=citylinkProfile,bulge=.128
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
function exteriorWipers(car,mat) {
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

function front(b,glass,parent,mat,sign,number,tail,traffic,gt) {
  profile=gt?flatProfile:citylinkProfile;bulge=gt?.095:.128
  const rows=(from,to,project)=>profile.slice(from,to+1).map((r,i)=>project(r,i+from))
  const strip=(from,to,c,m=S.paint)=>{
    const surface=rows(from,to,r=>Array.from({length:33},(_,i)=>arc(r,(i/16-1)*r[2])))
    b.loft(surface,c,m,false)
  }
  strip(0,2,rubber,S.rubber)
  strip(2,7,yellow)
  strip(7,8,gt?yellow:0x10161b)
  strip(8,13,gt?yellow:black)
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
    band(true,gt?0x4b5156:red);band(false,yellow)
    // The GT6-70D/N has a painted yellow face below the windscreen.
    cover(7,13,0,6,gt?yellow:black)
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

function cabin(b,tail) {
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
// A soft-edged glass pane sits inside a black bonded gasket and a thinner seal.
function sidePane(b,glass,x,y,z,w,h,d,r=.054,style=S.glass){
  const ring=(inset,radius,ext)=>{
    const pts=[]
    for(let i=0;i<4;i++)for(let j=0;j<=4;j++){
      const a=(i+j/4)*Math.PI/2
      pts.push([x+d*ext,y+(i<2?1:-1)*(h/2-inset-radius)+Math.sin(a)*radius,
        z+(i===0||i===3?1:-1)*(w/2-inset-radius)+Math.cos(a)*radius])
    }
    return pts
  }
  const pane=ring(.046,r,.006)
  b.loft([ring(0,.001,0),ring(.027,r*.72,.012),pane],black,S.rubber)
  b.loft([ring(0,.001,-.059),ring(0,.001,0)],0x27323b,S.cab)
  b.loft([ring(.044,r,-.057),pane],0x415059,S.cab)
  glass.fan(pane,0x1b2b31,style)
}

function leafGeometry(b,glass,dir,sgn,x=0,z=0,regional=false){
  const body=b.p.length,pane=glass.p.length
  const plane=x+dir*.024
  b.box(x,.639,z,.059,.433,.701,0x0b1216,S.rubber)
  b.box(x,2.526,z,.062,.105,.701,0x0e171c,S.rubber)
  b.box(x+dir*.034,regional?.881:.703,z,.011,regional?.758:.327,.676,regional?0xffaf02:yellow,S.paint)
  b.box(x+dir*.035,regional?.502:.485,z,.013,regional?.173:.096,.676,regional?0xc41121:red,S.paint)
  b.box(x-dir*.036,.717,z,.015,.278,.681,0x656c71,S.cab)
  if(regional) {
    b.box(x,1.039,z,.064,.441,.701,0xbdb9ae,S.cab)
    sidePane(b,glass,plane,1.876,z,.705,1.254,dir,.05,S.window)
  }else sidePane(b,glass,plane,1.671,z,.705,1.671,dir,.044,S.window)
  b.box(plane+dir*.018,1.508,z-sgn*.327,.029,2.141,.036,0x1c252b,S.rubber)
  b.box(plane+dir*.009,1.232,z,.015,.028,.644,0xd1c288,S.steel)
  b.box(plane-dir*.089,1.236,z,.026,.021,.681,aluminium,S.steel)
  const button=(a,r,c,k=S.steel)=>b.bar([plane+dir*a,1.363,z-sgn*.188],[plane+dir*(a+.013),1.363,z-sgn*.188],r,c,k,14)
  button(-.011,.078,0x253136,S.rubber)
  button(.003,.067,0x9ea5a4)
  const start=b.attr.length
  button(.016,.052,0x274343,S.light)
  const end=b.attr.length
  button(.03,.036,0x133231,S.rubber)
  for(const d of [-1,1]){
    for(const k of [-1,1]){
      b.bar([plane+dir*.045,1.364,z-sgn*.188+d*.023],[plane+dir*.045,1.364+k*.012,z-sgn*.188+d*.009],.003,0xe4f6e5,S.light,4)
    }
  }
  for(const s of [-1,1]) {
    const zz=z+s*.32
    b.bar([x-dir*.063,.873,zz],[x-dir*.063,2.492,zz],.014,0x505c60,S.steel,5)
  }
  b.box(plane+dir*.014,.974,z,.013,.091,.178,0x19232a,S.rubber)
  b.box(plane+dir*.026,.987,z,.009,.019,.123,0xd2c7af,S.cab)
  b.box(plane+dir*.026,.955,z,.009,.008,.088,0xd2c7af,S.cab)
  if(regional){
    for(let i=body+1;i<b.p.length;i+=3)b.p[i]+=.2
    for(let i=pane+1;i<glass.p.length;i+=3)glass.p[i]+=.2
  }
  return {start,end}
}
const aluminium=0x9ca5a6
function doorLeaf(mat,sgn,regional){
  const b=new Batch(),glass=new Batch(),group=new T.Group()
  const {start,end}=leafGeometry(b,glass,1,sgn,0,0,regional)
  const tone=b.mesh(mat.main,group).geometry.attributes.tone
  glass.mesh(mat.glazing,group)
  let previous
  function indicate(state) {
    if(state===previous)return
    previous=state
    const rgb=state===1?[.29,.94,.46]:state===2?[1,.19,.09]:[.16,.27,.25]
    for(let i=start;i<end;i+=4)tone.setXYZ(i/4,...rgb)
    tone.needsUpdate=true
  }
  return {group,indicate}
}

function bodySide(b,glass,group,car,d,start,end,openings,sign,logos,windows,displayOpenings=openings){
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
    b.box(x,.38,z,.142,.077,1.501,0x808689,S.steel)
    b.box(x*1.01,.421,z,.061,.014,1.488,0xfab53a,S.light)
    b.box(x,2.628,z,.12,.064,1.48,black,S.rubber)
    b.box(x*1.044,2.59,z,.022,.028,1.313,0xe0e8d0,S.light)
    b.box(x*1.024,2.743,z,.029,.081,.271,0x875b1f,S.steel)
    b.box(x*1.033,2.743,z,.029,.053,.224,0x243233,S.rubber)
    b.box(x*1.044,2.743,z,.023,.021,.146,0xffcb43,S.light)
    for(const sgn of [-1,1]){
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
    const stripe=[
      [.167,1.202],[.195,1.221],[.248,1.262],[.31,1.292],[.495,1.296],[.512,1.297],
      [.546,1.302],[.823,1.307],[1.113,1.309],[1.168,1.306]
    ]
    const valance=[a,end].map(z=>stripe.map(([y,s])=>[s*d,y,z]))
    b.loft(valance.map(v=>v.slice(0,2)),0x252b30,S.rubber,false)
    b.loft(valance.map(v=>v.slice(1,6)),red,S.paint,false)
    b.loft(valance.map(v=>v.slice(5)),yellow,S.paint,false)
    b.box(x-d*.071,.779,cz,.124,.789,size,0x93989b,S.cab)
    b.box(x,1.176,cz,.07,.07,size,0x15191c,S.rubber)
    b.box(x-d*.031,1.18,cz,.086,.02,size,0x9b9f9e,S.steel)
    b.box(d*1.31,.681,cz,.014,.047,size,0xc32322,S.paint)
    b.box(d*1.312,.56,cz,.014,.012,size,0x9b720c,S.body)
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
    decal(group,logos.wordmark,[d*1.328,.918,display],.543,.244,d*Math.PI/2)
  }
  if(displayOpenings.length)decal(group,logos.serial,[d*1.328,.94,displayOpenings[0]+1.039],.241,.108,d*Math.PI/2)
}

function bogies(b,len,car,short,suspended=false) {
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

function roof(b,start,end,car) {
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

function carriage(mat,index,sign,logos,mechanisms,info,leaves,layout){
  const {doors,steps,opposite}=mechanisms
  const Body=info?Batch:TrafficBatch
  const group=new T.Group(),b=new Body(),glass=new Batch()
  const {lengths,starts,centers,regional}=layout
  const section=index%layout.sections
  const car=section===0?0:section===layout.sections-1?2:1
  const len=lengths[index],cabEnd=regional?2.206:1.048
  const z0=car===0?cabEnd:0,z1=car===2?len-cabEnd:len
  const offset=starts[index]
  const openings=centers.filter(z=>z>offset&&z<offset+len).map(d=>d-offset)
  const windows=layout.windows?.[section]
  if(!info)trafficBody(group,b,glass,car,z0,z1,openings,regional,sign,windows,layout.rightOnly)
  else {
    if(regional)regionalGear(b,car,z0,z1,len)
    else {
      bogies(b,len,car,layout.model===fleet.types.short.model||layout.model===fleet.types.long.model,
        layout.sections===5&&section===2)
      roof(b,z0,z1,car)
    }
    const salon=regional?addRegionalSalon:addSalon
    salon(group,b,info.panel,car,z0,z1,openings,layout.banks?.[section],layout.rightOnly)
    for(const d of [-1,1]){
      if(regional)regionalSide(b,glass,group,car,d,z0,z1,openings,sign,logos,sidePane)
      else {
        const noDoors=layout.rightOnly&&d<0
        bodySide(b,glass,group,car,d,z0,z1,noDoors?[]:openings,sign,logos,
          noDoors?closedDoorWindows(windows,openings):windows,openings)
      }
    }
    // Only the opening side needs individual moving leaves. Bake the other
    // side into two meshes, then reflect both sets at a left-hand platform.
    const fixed=new Batch(),fixedGlass=new Batch()
    for(const z of openings){
      if(regional){
        const t=new Batch()
        t.box(0,.599,0,.409,.037,1.346,0x6a7579,S.steel)
        t.box(.186,.618,0,.035,.01,1.338,0xffd64b,S.cab)
        for(let n=0;n<6;n++)t.box(n*.045-.128,.62,0,.011,.009,1.292,0x383e42,S.rubber)
        const step=t.mesh(mat.main,group)
        step.position.z=z
        steps.push(step)
      }
      for(const sgn of [-1,1]){
        if(!layout.rightOnly)leafGeometry(fixed,fixedGlass,-1,sgn,-side,z+sgn*.353,regional)
        const leaf=leaves[sgn].group.clone()
        group.add(leaf);doors.push({leaf,z,sgn})
      }
    }
    if(openings.length&&!layout.rightOnly){
      opposite.push(fixed.mesh(mat.main,group),fixedGlass.mesh(mat.glazing,group))
    }
  }
  function cab(body,windows,parent,tail){
    if(regional)regionalFront(body,windows,parent,mat,sign,logos,tail,info?cabin:trafficCab,!info)
    else front(body,windows,parent,mat,sign,logos.id,tail,!info,layout.model===fleet.types.short.model||layout.model===fleet.types.long.model)
  }
  if(car===0){
    cab(b,glass,group,false)
    if(info&&index===0)mechanisms.driver=fitDriver(b,group,mat,regional?'regional':'tram')
  }
  if(car===2){
    const rear=new T.Group(),rb=new Body(),rg=new Batch()
    rear.rotation.y=Math.PI;rear.position.z=len
    cab(rb,rg,rear,true)
    rb.mesh(mat.main,rear);rg.mesh(mat.glazing,rear)
    group.add(rear)
  }
  b.mesh(mat.main,group);glass.mesh(mat.glazing,group)
  return group
}

// Deform only the rubber gaiter between rigid car sections. Its two attachment
// planes follow the neighbouring cars, keeping the gangway open on tight bends.
function bellows(mat,car,next,len,pitch,regional) {
  const dy=regional?.2:0
  const b=new Batch()
  const z0=len-.047,z1=len+pitch+.047
  const span=z1-z0
  for(let i=0;i<16;i++){
    const folds=[i,i+1].map(k=>{
      const w=k%2?1.228:1.152,h=(k%2?3.233:3.162)+dy,z=z0+span*k/16
      return [[-w,.274,z],[-w,h-.157,z],[-w+.15,h,z],[w-.15,h,z],[w,h-.157,z],[w,.274,z]]
    })
    b.loft(folds,i%2?0x242c32:0x454c53,S.rubber,false)
    for(const d of [-1,1]){
      const wall=[i,i+1].map(k=>{
        const w=d*(k%2?.695:.738),z=z0+span*k/16
        return [[w,.421+dy,z],[w,2.411+dy,z]]
      })
      b.loft(wall,i%2?0x585f63:0x81868a,S.cab,false)
    }
  }
  b.box(0,.418+dy,(z0+z1)/2,1.375,.027,span,0x69757a,S.steel)
  b.box(0,2.486+dy,(z0+z1)/2,1.356,.167,span,0x515960,S.cab)
  const geo=b.mesh(mat.main,car).geometry
  const pos=geo.attributes.position
  pos.setUsage(T.DynamicDrawUsage)
  const rel=new T.Matrix4(),previous=new T.Matrix4(),v=new T.Vector3(),base=pos.array.slice()
  return ()=>{
    rel.copy(car.matrix).invert().multiply(next.matrix)
    if(rel.elements.every((x,j)=>Math.abs(x-previous.elements[j])<.00001))return
    previous.copy(rel)
    for(let i=0;i<base.length;i+=3){
      const x=base[i],y=base[i+1],f=(base[i+2]-z0)/span
      v.set(x,y,.047).applyMatrix4(rel)
      pos.setXYZ(i/3,x+(v.x-x)*f,y+(v.y-y)*f,z0+(v.z-z0)*f)
    }
    pos.needsUpdate=true
  }
}
// Both noses move independently on curves and grades. Model the shaft
// in unit coordinates and stretch it between the two mounting points.
function coupling(mat,group,rear,length,front){
  const b=new Batch()
  b.bar([0,0,0],[0,0,1],.079,0x353c44,S.steel,10)
  for(const dir of [-1,1]){
    b.box(0,0,.5+dir*.083,.35,.245,.155,0x242a31,S.steel)
    b.box(0,0,.5+dir*.021,.39,.273,.023,0x656963,S.steel)
    b.bar([dir*.115,-.06,0],[dir*.115,-.16,.5],.024,rubber,S.rubber)
    b.bar([dir*.115,-.16,.5],[dir*.115,-.06,1],.024,rubber,S.rubber)
  }
  const link=b.mesh(mat.main,group)
  link.name='Kupplung'
  const axis=new T.Vector3(0,0,1),delta=new T.Vector3()
  return ()=>{
    link.position.set(0,.63,length).applyMatrix4(rear.matrix)
    delta.set(0,.63,0).applyMatrix4(front.matrix).sub(link.position)
    link.scale.z=delta.length()
    link.quaternion.setFromUnitVectors(axis,delta.normalize())
  }
}

function buildVehicle(mat,service,traffic) {
  const group=new T.Group(),doors=[],steps=[],opposite=[]
  const mechanisms={doors,steps,opposite}
  const layout=layoutFor(service)
  const {lengths,pitch,regional}=layout
  const sign=canvas(1280,224,g=>drawSign(g,service.id,service.destination))
  let currentCode=service.id,currentDest=service.destination
  const setDestination=(code,dest)=>{
    if(code===currentCode && dest===currentDest)return
    currentCode=code;currentDest=dest
    drawSign(sign.image.getContext('2d'),code,dest)
    sign.needsUpdate=true
  }
  const id=vehicleNumber(service,traffic)
  const logos={id}
  if(regional){
    logos.front=avgMark()
    logos.whiteNumber=makeLettering(id)
  }
  if(!traffic){
    logos.wordmark=regional?avgMark(true):makeLettering(null,false)
    logos.serial=makeLettering(id,regional)
  }
  const info=traffic?null:passengerDisplay(service,regional)
  // Reuse two leaf meshes for every opening, including the button lights.
  const leaves=traffic?null:{'-1':doorLeaf(mat,-1,regional),1:doorLeaf(mat,1,regional)}
  const cars=lengths.map((_,i)=>carriage(mat,i,sign,logos,mechanisms,info,leaves,layout))
  const wipe=traffic?null:regional?regionalWiper(cars[0],mat):exteriorWipers(cars[0],mat)
  const cycle=1.83
  let elapsed=0,previousTime=0,lean=0,pitchMotion=0,bounce=0
  function updateDisplays(sim) {
    if(traffic)return
    mechanisms.driver(sim)
    const stopped=sim.doorMode!=='closed'
    info.update(stopped?sim.here:sim.next,currentCode,stopped,currentDest,sim.platformSide)
    const warning=sim.doorMode==='closing'
    const state=warning?(sim.time%0.5<.27?2:0):stopped?1:0
    leaves[-1].indicate(state);leaves[1].indicate(state)
    const dt=Math.max(0,sim.time-previousTime)
    previousTime=sim.time
    // A small head movement follows lateral acceleration through a bend.
    // The damped response settles at a stop and preserves the user's pan.
    const v=sim.v||0,response=1-Math.exp(-dt*5.2)
    const curvature=Math.sin(cars[0].rotation.y-cars[1].rotation.y)/lengths[0]
    lean+=(Math.tanh(curvature*v*v*.34)-lean)*response
    pitchMotion+=(Math.tanh((sim.acc||0)*.67)-pitchMotion)*response
    bounce=Math.sin(sim.time*7.4)*.005*Math.min(1,v/8)
    if(!sim.rain&&!elapsed)return
    elapsed=sim.rain?(elapsed+dt)%cycle:Math.max(0,Math.min(elapsed,cycle-elapsed)-dt)
    wipe(.5-.5*Math.cos(Math.PI*2*elapsed/cycle))
  }
  const links=lengths.flatMap((len,i)=>i%layout.sections===layout.sections-1?[]:[bellows(mat,cars[i],cars[i+1],len,pitch,regional)])
  if(layout.units===2)links.push(coupling(mat,group,cars[layout.sections-1],lengths[layout.sections-1],cars[layout.sections]))
  group.add(...cars)
  const place=trainFollower(cars,lengths,layout.gaps)
  const extend=steps.length?slidingSteps(steps):null
  function move(track,pos,openness=0,x=0,reverse=false,platformSide=1,mask=-1){
    place(track,pos,x,reverse)
    for(const update of links)update()
    const d=layout.rightOnly?1:platformSide===-1?-1:1
    const allowed=!layout.rightOnly||platformSide!==-1
    for(const fixed of opposite)fixed.scale.x=d
    extend?.(track,pos,d,smooth(openness*3),mask)
    for(let i=0;i<doors.length;i++){
      const {leaf,z,sgn}=doors[i]
      const enabled=allowed&&!!(mask&(1<<(i>>1)))
      const open=enabled?openness:0
      doors[i].locked=!enabled
      const width=.353+smooth((open-.13)/.87)*.719
      leaf.scale.x=d
      leaf.position.set(d*(side+smooth(open*5)*.117),0,z+sgn*width)
    }
    if(!traffic)mat.doorLight?.(doors,d,openness)
  }
  const eye=new T.Vector3(),look=new T.Vector3()
  function rideCamera(cam) {
    const car=cars[0]
    car.updateWorldMatrix(true,false)
    if(regional){
      eye.set(.022,2.167,5.344)
      look.set(.061,1.903,12.722)
    }else{
      eye.set(.109,1.946,2.827)
      look.set(.247,1.63,9.52)
    }
    eye.x+=lean*.052
    eye.y+=bounce
    eye.z+=pitchMotion*.038
    look.y+=pitchMotion*.053
    cam.position.copy(eye.applyMatrix4(car.matrixWorld))
    cam.lookAt(look.applyMatrix4(car.matrixWorld))
    cam.rotateZ(.014*lean)
    cam.fov=cam.aspect<.82?83:71
  }
  return {group,cars,move,setDestination,rideCamera,updateDisplays,layout}
}

// The train stays the same when the driver takes another line's branch.
// Only its destination and passenger information change en route.
export function makeTrain(mat,service,traffic=false) {
  const group=new T.Group()
  const train=buildVehicle(mat,service,traffic)
  group.add(train.group)
  return {
    group,
    get cars(){return train.cars},
    get model(){return train.layout.model},
    get length(){return train.layout.length},
    get doorCenters(){return train.layout.centers},
    move(track,pos,openness,x,reverse,platformSide,mask){train.move(track,pos,openness,x,reverse,platformSide,mask)},
    updateDisplays(sim){train.updateDisplays(sim)},
    rideCamera(cam){train.rideCamera(cam)},
    setDestination:train.setDestination
  }
}
