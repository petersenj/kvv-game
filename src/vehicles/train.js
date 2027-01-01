import * as T from 'three'
import { Batch, S, canvas } from '../rendering/geometry.js'
import { smooth } from '../shared/math.js'
import { seatedRider } from '../passengers/passengers.js'
import { fitDriver } from './train-driver.js'
import { signalLamps, sideHousing, sidePositions } from './train-lamps.js'
import { passengerDisplay } from './train-salon.js'
import { doorOffsets, slidingSteps, trainFollower } from './train-running.js'
import { TrafficBatch, trafficBody, trafficCab, windowWallSpans, closedDoorWindows } from './train-traffic.js'
import { regionalDoors, regionalLengths, regionalPitch, regionalFront, regionalGear, regionalSide, regionalWiper, regionalCabin, addRegionalSalon, lamps as regionalLamps } from './models/et-2010.js'
import * as dual from './models/gt8-100c-2s.js'
import { avgMark, makeLettering } from './train-branding.js'
import { front, exteriorWipers, bodySide, bogies, roof, addSalon, carriageMap, lamps as localLamps } from './models/net-2012.js'
import { gt70Front, gt70Wiper, lamps as gt70Lamps } from './models/gt-70-nose.js'
import { gt70Side, gt70Roof, signMesh, yellow as gt70Yellow, red as gt70Red } from './models/gt-70-body.js'
import { addGt70Salon, gt70PassengerDisplay } from './models/gt-70-salon.js'
import fleet from '../data/vehicle-types.js'

const yellow=0xffbd05, red=0xc21b24, black=0x080e15, rubber=0x0d1116
const side=1.285
import { doorCenters, localLengths, localPitch, vehicleType, shortLengths, shortPitch, shortLength, shortDoors, longLengths, longPitch, longLength, longDoors, gt6Windows, gt8Windows, coupledVehicle, couplerGap, sideDisplay, doorCentersFor, sprintDoors } from './vehicle-layout.js'
export { doorCenters,doorCentersFor } from './vehicle-layout.js'
const unitLayouts={
  local:{regional:false,model:fleet.types.local.model,lengths:localLengths,pitch:localPitch,length:37.2,centers:doorCenters},
  short:{regional:false,rightOnly:true,model:fleet.types.short.model,windows:gt6Windows,lengths:shortLengths,pitch:shortPitch,length:shortLength,centers:shortDoors},
  long:{regional:false,rightOnly:true,model:fleet.types.long.model,windows:gt8Windows,lengths:longLengths,pitch:longPitch,length:longLength,centers:longDoors},
  regional:{regional:true,model:fleet.types.regional.model,lengths:regionalLengths,pitch:regionalPitch,length:37,centers:regionalDoors},
  dual:{regional:true,dual:true,model:fleet.types.dual.model,lengths:dual.lengths,pitch:dual.pitch,length:dual.length,centers:dual.doors}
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

function leafGeometry(b,glass,dir,sgn,x=0,z=0,regional=false,gt70=false){
  const body=b.p.length,pane=glass.p.length
  const plane=x+dir*.024
  b.box(x,gt70?.8085:.639,z,.059,gt70?.773:.433,.701,0x0b1216,S.rubber)
  b.box(x,2.526,z,.062,.105,.701,0x0e171c,S.rubber)
  b.box(x+dir*.034,regional?.881:gt70?.9225:.703,z,.011,regional?.758:gt70?.545:.327,.676,regional?0xffaf02:gt70?gt70Yellow:yellow,S.paint)
  if(gt70)b.box(x+dir*.035,.536,z,.013,.228,.676,gt70Red,S.paint)
  else b.box(x+dir*.035,regional?.502:.485,z,.013,regional?.173:.096,.676,regional?0xc41121:red,S.paint)
  b.box(x-dir*.036,.717,z,.015,.278,.681,0x656c71,S.cab)
  if(regional) {
    b.box(x,1.039,z,.064,.441,.701,0xbdb9ae,S.cab)
    sidePane(b,glass,plane,1.876,z,.705,1.254,dir,.05,S.window)
  }else sidePane(b,glass,plane,gt70?1.877:1.671,z,.705,gt70?1.364:1.671,dir,.044,S.window)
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
  if(!gt70){
    b.box(plane+dir*.014,.974,z,.013,.091,.178,0x19232a,S.rubber)
    b.box(plane+dir*.026,.987,z,.009,.019,.123,0xd2c7af,S.cab)
    b.box(plane+dir*.026,.955,z,.009,.008,.088,0xd2c7af,S.cab)
  }
  if(regional){
    for(let i=body+1;i<b.p.length;i+=3)b.p[i]+=.2
    for(let i=pane+1;i<glass.p.length;i+=3)glass.p[i]+=.2
  }
  return {start,end}
}
const aluminium=0x9ca5a6
function doorLeaf(mat,sgn,{regional,rightOnly:gt70,dual:high}){
  const b=new Batch(),glass=new Batch(),group=new T.Group()
  const {start,end}=high?dual.dualLeaf(b,glass,1,sgn,0,0,sidePane):leafGeometry(b,glass,1,sgn,0,0,regional,gt70)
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

function carriage(mat,index,sign,logos,mechanisms,info,leaves,layout){
  const {doors,steps,opposite,signals}=mechanisms
  const Body=info?Batch:TrafficBatch
  const group=new T.Group(),b=new Body(),glass=new Batch()
  const {lengths,starts,centers,regional}=layout
  const gt70=layout.rightOnly
  const section=index%layout.sections
  const car=section===0?0:section===layout.sections-1?2:1
  const len=lengths[index],cabEnd=layout.dual?dual.cabEnd:regional?2.206:1.048
  const z0=car===0?cabEnd:0,z1=car===2?len-cabEnd:len
  const offset=starts[index]
  const openings=centers.filter(z=>z>offset&&z<offset+len).map(d=>d-offset)
  const windows=layout.windows?.[section]
  if(layout.dual){
    dual.dualGear(b,car,z0,z1,len,!info)
    if(info)dual.addDualSalon(group,b,info.panel,car,z0,z1,openings,seatedRider)
    else dual.dualTrafficSalon(b,car,z0,z1,openings)
    for(const d of [-1,1]){
      dual.dualSide(b,glass,group,car,d,z0,z1,openings,sign,logos,sidePane,windowWallSpans)
      if(!info)for(const z of openings)for(const sgn of [-1,1])dual.dualLeaf(b,glass,d,sgn,d*side,z+sgn*dual.leafOffset,sidePane)
    }
  }else if(!info)trafficBody(group,b,glass,car,z0,z1,openings,regional,sign,windows,gt70&&{len,pantograph:section===1},mechanisms.parked)
  else {
    if(regional)regionalGear(b,car,z0,z1,len)
    else {
      bogies(b,len,car,gt70,layout.sections===5&&section===2)
      if(gt70)gt70Roof(b,car,z0,z1,len,section===1)
      else roof(b,z0,z1,car)
    }
    if(regional)addRegionalSalon(group,b,info.panel,car,z0,z1,openings,seatedRider)
    else if(gt70)addGt70Salon(group,b,glass,info.panel,section,layout.sections,z0,z1,len,openings,seatedRider,car===0&&carriageMap())
    else addSalon(group,b,info.panel,car,z0,z1,openings,seatedRider)
    const signs={numbers:[],displays:[]}
    for(const d of [-1,1]){
      if(regional)regionalSide(b,glass,group,car,d,z0,z1,openings,sign,logos,sidePane)
      else if(gt70)gt70Side(b,glass,signs,car,d,z0,z1,len,d<0?[]:openings,
        d<0?closedDoorWindows(windows,openings):windows,sidePane,windowWallSpans,openings)
      else bodySide(b,glass,group,car,d,z0,z1,openings,sign,logos,windows,openings,sidePane,windowWallSpans,sideDisplay)
    }
    signMesh(group,sign,signs.displays)
    signMesh(group,logos.skirt,signs.numbers,true)
  }
  if(info){
    // Only the opening side needs individual moving leaves. Bake the other
    // side into two meshes, then reflect both sets at a left-hand platform.
    const fixed=new Batch(),fixedGlass=new Batch()
    for(const z of openings){
      if(regional||gt70){
        const t=new Batch()
        t.box(0,.599,0,.409,.037,1.346,0x6a7579,S.steel)
        t.box(.186,.618,0,.035,.01,1.338,0xffd64b,S.cab)
        for(let n=0;n<6;n++)t.box(n*.045-.128,.62,0,.011,.009,1.292,0x383e42,S.rubber)
        const step=t.mesh(mat.main,group)
        step.position.set(0,gt70?-.2:layout.dual?dual.slidingStep-.62:0,z)
        if(gt70||layout.dual)step.name='Schiebetritt'
        steps.push(step)
      }
      for(const sgn of [-1,1]){
        if(layout.dual)dual.dualLeaf(fixed,fixedGlass,-1,sgn,-side,z+sgn*dual.leafOffset,sidePane)
        else if(!layout.rightOnly)leafGeometry(fixed,fixedGlass,-1,sgn,-side,z+sgn*.353,regional)
        const leaf=leaves[sgn].group.clone()
        group.add(leaf);doors.push({leaf,z,sgn})
      }
    }
    if(openings.length&&!layout.rightOnly){
      opposite.push(fixed.mesh(mat.main,group),fixedGlass.mesh(mat.glazing,group))
    }
  }
  function cab(body,windows,parent,tail){
    if(layout.dual)dual.dualFront(body,windows,parent,mat,sign,logos,tail,info?regionalCabin:trafficCab,!info)
    else if(regional)regionalFront(body,windows,parent,mat,sign,logos,tail,info?regionalCabin:trafficCab,!info)
    else if(gt70)gt70Front(body,windows,parent,mat,sign,logos.id,tail,!info,trafficCab)
    else front(body,windows,parent,mat,sign,logos.id,tail,!info,mechanisms.parked?b=>trafficCab(b,true):trafficCab)
  }
  const lamps=layout.dual?dual.lamps:regional?regionalLamps:gt70?gt70Lamps:localLamps
  for(const at of sidePositions(lamps.side,car,len,!openings.length)){
    signals.repeater(group,at)
    if(at.housing)for(const d of [-1,1])sideHousing(b,d,at.z,at)
  }
  if(car===0){
    cab(b,glass,group,false)
    if(index===0)signals.nose(group,lamps,false)
    if(info&&index===0)mechanisms.driver=fitDriver(b,group,mat,regional?'regional':'tram',layout.dual?dual.dualCabShift:0)
  }
  if(car===2){
    const rear=new T.Group(),rb=new Body(),rg=new Batch()
    rear.rotation.y=Math.PI;rear.position.z=len
    cab(rb,rg,rear,true)
    if(index===lengths.length-1)signals.nose(rear,lamps,true)
    rb.mesh(mat.main,rear);rg.mesh(mat.glazing,rear)
    group.add(rear)
  }
  b.mesh(mat.main,group);glass.mesh(mat.glazing,group)
  return group
}

// Deform only the rubber gaiter between rigid car sections. Its two attachment
// planes follow the neighbouring cars, keeping the gangway open on tight bends.
function bellows(mat,car,next,len,pitch,{regional,dual:high}) {
  const dy=high?dual.interiorFloor-.43:regional?.2:0,crown=high?.07:dy
  const inset=high?.07:0,bottom=high?dual.skirtBottom:.274
  const b=new Batch()
  const z0=len-.047,z1=len+pitch+.047
  const span=z1-z0
  for(let i=0;i<16;i++){
    const folds=[i,i+1].map(k=>{
      const w=(k%2?1.228:1.152)-inset,h=(k%2?3.233:3.162)+crown,z=z0+span*k/16
      return [[-w,bottom,z],[-w,h-.157,z],[-w+.15,h,z],[w-.15,h,z],[w,h-.157,z],[w,bottom,z]]
    })
    b.loft(folds,i%2?0x242c32:0x454c53,S.rubber,false)
    for(const d of [-1,1]){
      const wall=[i,i+1].map(k=>{
        const w=d*((k%2?.695:.738)+(high?.1:0)),z=z0+span*k/16
        return [[w,.421+dy,z],[w,2.411+dy,z]]
      })
      b.loft(wall,i%2?0x585f63:0x81868a,S.cab,false)
    }
  }
  b.box(0,.418+dy,(z0+z1)/2,high?1.6:1.375,.027,span,0x69757a,S.steel)
  b.box(0,2.486+dy,(z0+z1)/2,high?1.6:1.356,.167,span,0x515960,S.cab)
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
  const signals=signalLamps(mat)
  const mechanisms={doors,steps,opposite,signals,parked:service.parked}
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
  if(layout.dual)logos.serial=logos.dualNumber=makeLettering(id,'#ffc31f')
  if(!traffic){
    if(layout.rightOnly)logos.skirt=makeLettering(id,'#ffc21f')
    else {
      logos.wordmark=regional?avgMark(true):makeLettering(null,false)
      logos.serial??=makeLettering(id,regional)
    }
  }
  const info=traffic?null:layout.rightOnly?gt70PassengerDisplay(service):passengerDisplay(service,regional)
  // Reuse two leaf meshes for every opening, including the button lights.
  const leaves=traffic?null:{'-1':doorLeaf(mat,-1,layout),1:doorLeaf(mat,1,layout)}
  const cars=lengths.map((_,i)=>carriage(mat,i,sign,logos,mechanisms,info,leaves,layout))
  const wipe=traffic?null:layout.dual?dual.dualWiper(cars[0],mat):regional?regionalWiper(cars[0],mat):layout.rightOnly?gt70Wiper(cars[0],mat):exteriorWipers(cars[0],mat)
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
  const links=lengths.flatMap((len,i)=>i%layout.sections===layout.sections-1?[]:[bellows(mat,cars[i],cars[i+1],len,pitch,layout)])
  if(layout.dual)lengths.forEach((len,i)=>{
    if(i%layout.sections<layout.sections-1)links.push(dual.jointCovers(mat,group,cars[i],cars[i+1],len))
  })
  if(layout.units===2)links.push(coupling(mat,group,cars[layout.sections-1],lengths[layout.sections-1],cars[layout.sections]))
  group.add(...cars)
  const place=trainFollower(cars,lengths,layout.gaps)
  // The GT step stops short of the 1.382 m underground platform edge.
  const extend=steps.length?slidingSteps(steps,layout.rightOnly?1.35:undefined):null
  function move(track,pos,openness=0,x=0,reverse=false,platformSide=1,mask=-1){
    place(track,pos,x,reverse)
    for(const update of links)update()
    const d=layout.rightOnly?1:platformSide===-1?-1:1
    const allowed=!layout.rightOnly||platformSide!==-1
    for(const fixed of opposite)fixed.scale.x=d
    extend?.(track,pos,d,smooth(openness*3),allowed?mask:0)
    for(let i=0;i<doors.length;i++){
      const {leaf,z,sgn}=doors[i]
      const enabled=allowed&&!!(mask&(1<<(i>>1)))
      const open=enabled?openness:0
      doors[i].locked=!enabled
      const width=(layout.dual?dual.leafOffset:.353)+smooth((open-.13)/.87)*.719
      leaf.scale.x=d
      leaf.position.set(d*(side+smooth(open*5)*.117),0,z+sgn*width)
    }
    if(!traffic)mat.doorLight?.(doors,d,openness)
  }
  const eye=new T.Vector3(),look=new T.Vector3()
  // On the GT the camera sits sideways in the rear section, with its back to
  // the left wall (GT6) or the door side (GT8), initially turned to the front.
  // Panning continues to the front end on one side and the rear on the other.
  const turn=.87,across=layout.sections===3?1:-1
  const ahead=new T.Vector3(across*Math.cos(turn),0,-Math.sin(turn)).multiplyScalar(6)
  const panRange=!layout.rightOnly?[-1.45,1.45]:across>0?[-1.5-turn,1.5-turn]:[turn-1.5,turn+1.5]
  function rideCamera(cam) {
    const car=cars[layout.rightOnly?layout.sections-1:0]
    car.updateWorldMatrix(true,false)
    // Side mirrors and the rain boundary follow the camera's section.
    mat.passengerCar=car
    if(layout.dual){
      eye.set(.02,2.53,4.6)
      look.set(.05,2.28,12.6)
    }else if(regional){
      eye.set(.022,2.167,5.344)
      look.set(.061,1.903,12.722)
    }else if(layout.rightOnly){
      // GT6: the side-facing seat on the raised platform at the rear window.
      // GT8: the window seat directly in front of the last door.
      // The level view keeps the horizon straight across the whole pan range.
      if(layout.sections===3)eye.set(-.74,1.88,11.54)
      else eye.set(.74,1.63,4.75)
      look.copy(eye).add(ahead)
    }else{
      eye.set(.109,1.946,2.827)
      look.set(.247,1.63,9.52)
    }
    eye.x+=lean*.052
    eye.y+=bounce
    eye.z+=pitchMotion*.038
    if(!layout.rightOnly)look.y+=pitchMotion*.053
    cam.position.copy(eye.applyMatrix4(car.matrixWorld))
    cam.lookAt(look.applyMatrix4(car.matrixWorld))
    cam.rotateZ(.014*lean)
    cam.fov=cam.aspect<.82?83:71
  }
  return {group,cars,move,setDestination,rideCamera,panRange,updateDisplays,layout,signal:signals.signal}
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
    signal:train.signal,
    get panRange(){return train.panRange},
    setDestination:train.setDestination
  }
}
