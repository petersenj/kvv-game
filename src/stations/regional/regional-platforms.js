import { clamp } from '../../shared/math.js'
import * as T from 'three'
import { Batch,S } from '../../rendering/geometry.js'
import { complete } from '../../shared/steps.js'
import { crowdSteps,plannedDoorPositions } from '../../passengers/passengers.js'
import { doorCentersFor,getDoorOffsets } from '../../vehicles/train.js'
import { entrance,unitDoorCentersFor } from '../../vehicles/vehicle-layout.js'
import { alignedSurvey,boardingEdge,sections,doorRelease } from './regional-platforms-data.js'
import { boardCodes,planSide,stationLayout,stationName } from './regional-platforms-layout.js'
import { Passages } from './regional-passages.js'
import { bridgeFlight,footbridge } from './regional-footbridges.js'
import { makeFixtures } from './regional-platforms-fixtures.js'
import { brettenFrontage,platformSlab,staircase,lift,canopy,trainHall,span } from './regional-platforms-structures.js'
import { profileHeight } from './platform-profile.js'
import { slabHeight } from './regional-platform-grade.js'
import { fitRegionalGrades } from './regional-platforms-height.js'
import { estimatedBoardOffset,stopBoardLead,stopBoardOffset,stopBoardSources,stopTarget } from '../../simulation/boarding.js'

export { hasRegionalPlatforms,platformSide,platformLevel,suppressRegionalPlatformBuilding } from './regional-platforms-data.js'


function blocked(platform,x,z,pillars){
  for(const [u,v,r] of pillars)if((x-u)**2+(z-v)**2<(r+.36)**2)return true
  for(const [a,b,c,d,w] of platform.stairs||[]){
    const line=span([a,b],[c,d])
    const s=line.along([x,z])
    if(s>-.45&&s<line.length+.37&&Math.abs(line.across([x,z]))<w/2+.42)return true
  }
  for(const [u,v,w,d] of platform.lifts||[])if(Math.hypot(u-x,v-z)<Math.max(w,d)*.58+.33)return true
  const c=Math.cos(platform.yaw),s=Math.sin(platform.yaw)
  for(const [kind,u,v,opt] of platform.fixtures||[]){
    if(opt?.ceiling)continue
    const a=Math.abs((x-u)*c-(z-v)*s),l=Math.abs((z-v)*c+(x-u)*s)
    const w=kind==='shelter'?opt.width*.5:kind==='bench'||kind==='ticket'?.36:.14
    const depth=kind==='shelter'?opt.length*.5:kind==='bench'?(opt?.seats||3)*.33+.19:kind==='name'?1.9:kind==='timetable'?.84:.35
    if(a<w+.37&&l<depth+.34)return true
  }
  return false
}

// Retain the normal outside view when possible. Check the path from the
// lens to the cab so a column or a windbreak cannot fill the foreground.
function outsideView(track,stop,station,pillars){
  const [ox,oz]=station.origin
  const target=stopTarget(track,stop)
  const start=track.frame(target+5.28),end=track.frame(target-2.65)
  for(const offset of [4.37,3.98,3.62,3.3,3.02,2.77,2.49]){
    const a=start.x-ox+offset*start.c,b=start.z-oz+offset*start.b
    const dx=end.x-ox+.23*end.c-a,dz=end.z-oz+.23*end.b-b
    let clear=true
    for(let i=0;i<10&&clear;i++){
      const x=a+dx*i/14,z=b+dz*i/14
      clear=!station.platforms.some(p=>blocked(p,x,z,pillars))
    }
    if(clear)return offset
  }
  return 2.49
}

function* passengers(root,mat,track,stop,station,active,benches,pillars){
  const [ox,oz]=station.origin,{side}=active
  const centers=doorCentersFor(track.route),target=stopTarget(track,stop)
  const fixed=stopBoardOffset(track,stop)!==null
  const doorPositions=fixed?plannedDoorPositions(track,stop,
    (line,s)=>getDoorOffsets(line,s,side)):centers
  const primary=[],others=[]
  const start=fixed?Math.floor(Math.min(-49,...doorPositions)-4):-49
  const end=fixed?Math.ceil(Math.max(76,...doorPositions)+4):76
  for(let z=start;z<=end;z++){
    const f=track.frame(stop.pos-z)
    for(const q of sections(f,station)){
      const {edge,outer,platform}=q
      const main=q.side===side&&edge>=1.1&&edge<3.96
      if(!main && (edge<1.1||edge>37))continue
      // Search from the waiting line into the platform. This keeps passengers
      // out of stairwells even where the centre of an island is entirely open.
      for(const depth of [1.32,.96,1.76,.61,2.1]){
        const at=clamp(edge+depth,Math.max(1.73,edge+.31),outer-.32)
        const x=f.x-ox+q.side*at*f.c,u=f.z-oz+q.side*at*f.b
        if(blocked(platform,x,u,pillars)||profileHeight(platform,x,u)<.1)continue
        const target=main?primary:others
        target.push({...q,z,at,x,u,angle:f.a})
        break
      }
    }
  }
  if(!primary.length&&!others.length)return ()=>{}
  const home=primary.length?primary:others
  const alt=others.length?others:home
  const nearest=(lane,z)=>{
    let best=lane[0],distance=Infinity
    for(const q of lane){
      const cost=Math.abs(z-q.z)+Math.max(0,q.edge-2)*.034
      if(cost<distance){best=q;distance=cost}
    }
    return best
  }
  const mask=doorRelease(track,stop,target,centers,side)
  const indices=centers.map((_,i)=>i).filter(i=>(mask&(1<<i))&&primary.length&&
    Math.abs(nearest(primary,doorPositions[i]).z-doorPositions[i])<1.5)
  const seats=benches.filter(q=>Math.hypot(q.x,q.z)<48).slice(0,8)
  const benchSpots=seats.map((q,i)=>({x:1000+i,z:0,dir:-1}))
  // The generic crowd includes waiting groups on both sides. A one-sided
  // halt can be less than a carriage long, so reserve each spot only once.
  const waiting=new Map(),used=[]
  const islands=[...new Set(others.map(q=>q.platform))]
  let starting=true
  function reserve(x,z,secondary){
    const lane=secondary?alt:home
    let best=null,score=Infinity
    const prefer=secondary&&islands.length?islands[used.length%islands.length]:null
    for(const q of lane){
      if(q.z>-8&&q.z<3&&q.at<5&&q.side>0)continue
      if(q.side===side&&q.edge<3.96&&doorPositions.some(s=>Math.abs(s-q.z)<2.1))continue
      const cost=Math.abs(z-q.z)+(prefer&&q.platform!==prefer?6:0)
      if(cost>=score||used.some(p=>(p.x-q.x)**2+(p.u-q.u)**2<1.4))continue
      best=q;score=cost
    }
    if(best)used.push(best)
    waiting.set(x,best)
  }
  function project(x,z,yaw=0){
    if(x>=1000){
      const q=seats[x-1000],offset=q.seats===1?0:Math.sign(z)*((q.seats||3)%2?.66:.33)
      return {x:q.x+Math.sin(q.yaw)*offset,z:q.z+Math.cos(q.yaw)*offset,
        y:q.y-.375,yaw:q.yaw+(q.face===-1?0:Math.PI)}
    }
    const secondary=x<-1
    const turn=yaw-(secondary?Math.PI:0)
    if(starting&&!waiting.has(x)&&(secondary||x>2.6&&!doorPositions.some(s=>Math.abs(z-s-1.04)<.001))){
      reserve(x,z,secondary)
    }
    if(waiting.has(x)){
      const q=waiting.get(x)
      if(!q)return {x:0,z:0,y:-4,yaw:0}
      return {x:q.x,z:q.u,y:.07+slabHeight(q.platform,q.x,q.u)-.375,platform:q.platform,
        yaw:(q.side<0?Math.PI-turn:turn)-q.angle}
    }
    const q=nearest(home,z)
    const moving=x<2.64
    const distance=moving&&x<1.5?z:q.z+clamp(z-q.z,-.5,.5)
    const f=track.frame(stop.pos-distance)
    const shift=clamp((Math.abs(x)-3.08)*.42,-.19,.18)
    const target=Math.min(q.outer-.26,q.at+shift)
    const amount=moving?x+(target-2.64)*clamp((x-1.38)/1.26,0,1):target
    const a=q.side*amount,px=f.x-ox+a*f.c,pz=f.z-oz+a*f.b
    return {x:px,z:pz,y:.07+slabHeight(q.platform,px,pz)-.375,rise:f.y-root.position.y,platform:q.platform,
      yaw:(q.side<0?Math.PI-turn:turn)-f.a}
  }
  const layout={
    project,filteredDoors:true,at:(x,d)=>x*d, ...entrance(track.route),
    shadowRise:({platform,x,z},dx,dz)=>slabHeight(platform,x+dx*.5,z+dz*.5)-slabHeight(platform,x-dx*.5,z-dz*.5),
    minZ:fixed?home[0].z:Math.max(-36,home[0].z),
    maxZ:fixed?home.at(-1).z:Math.min(76,home.at(-1).z),
    doorOffsets:(line,s)=>{
      const doors=getDoorOffsets(line,s,side)
      const available=doorRelease(line,stop,s,centers,side)
      return indices.map(i=>({x:doors[i].x*side,z:doors[i].z,blocked:!(available&(1<<i))}))
    }
  }
  if(fixed){
    layout.doorPositions=indices.map(i=>doorPositions[i])
    layout.doorIndices=indices
    layout.unitDoors=unitDoorCentersFor(track.route).length
  }
  const people=new T.Group()
  root.add(people)
  yield
  const update=yield* crowdSteps(people,mat,stop,indices.map(i=>centers[i]),benchSpots,layout)
  starting=false
  for(const child of people.children)if(!child.isInstancedMesh){
    child.geometry.computeBoundingSphere()
    child.geometry.boundingSphere.radius+=9
  }
  return update
}

function stopBoard(track,stop,mat,station,side,offset=0,reviewed=false){
  const group=new T.Group(),b=new Batch(),pos=stop.pos+offset+stopBoardLead,f=track.frame(pos)
  const q=(reviewed?[0,-1,-2,-3,-5,-10]:[0]).flatMap(d=>sections(track.frame(pos+d),station))
    .find(q=>q.side===side&&q.edge<=3.4)
  if(!q||q.edge>3.4)return group
  const a=side*(q.edge+.29)
  const x=f.x-station.origin[0]+a*f.c,z=f.z-station.origin[1]+a*f.b
  group.position.set(x,.07+slabHeight(q.platform,x,z),z)
  group.rotation.y=-f.a
  // The driver sees the H, the platform visitor sees the galvanized
  // back of the sign, the two clamps and the foot of the post.
  b.box(0,.014,0,.151,.028,.161,0x576469,S.steel)
  b.bar([0,.016,0],[0,2.265,0],.033,0x8d999e,S.steel,10)
  b.bar([0,.024,0],[0,.089,0],.046,0x596568,S.steel)
  b.box(0,2.068,.054,.455,.481,.012,0x939fa1,S.steel)
  b.panel(0,2.068,.061,.455,.481,.012,0x151d27)
  b.panel(0,2.068,.063,.403,.428,.007,0xf2f2ef,S.bright)
  b.box(0,2.068,.065,.224,.056,.002,0x161b22)
  for(const d of [-1,1]){
    b.box(d*.106,2.068,.065,.049,.297,.002,0x161b22)
    const h=2.068+d*.153
    b.box(0,h,.038,.404,.027,.02,0x566268,S.steel)
    b.bar([0,h-.016,0],[0,h+.016,0],.039,0x69787c,S.steel)
    for(const k of [-1,1]){
      b.box(k*.044,h,.013,.024,.021,.036,0x758186,S.steel)
      b.bar([k*.044,h,-.005],[k*.044,h,-.015],.007,0x454c4d,S.steel,6)
    }
  }
  b.mesh(mat.main,group)
  return group
}

export const buildRegionalPlatforms=(...args)=>complete(regionalPlatformSteps(...args))

export function* regionalPlatformSteps(track,stop,mat){
  const source=alignedSurvey(track,stop)
  if(!source)return null
  const station=stationLayout(source)
  const root=new T.Group(),b=new Batch(),glass=new Batch()
  const passages=new Passages()
  const edge=boardingEdge(track,stop),fixtures=makeFixtures(mat,station),benches=[],pillars=[]
  const active={...edge,platform:station.platforms[source.platforms.indexOf(edge.platform)]}
  fitRegionalGrades(station,track,stop,active.platform)
  const name=stationName(stop)
  const codes=boardCodes(station,stop,active)
  const deckRanges=[]
  yield
  root.name=name
  root.position.set(station.origin[0],track.height(stop.pos),station.origin[1])
  if(stop.id==='08215:1551')brettenFrontage(b,root,station.origin)
  for(const p of station.platforms){
    const ref=codes.ref(p)
    const range=platformSlab(b,p,stop.id==='08215:1551')
    deckRanges.push(range)
    yield
    for(const [j,stair] of (p.stairs||[]).entries()){
      const detail=p.flights?.[j]
      const y=.07+slabHeight(p,stair[0],stair[1])
      if(detail?.bridge)bridgeFlight(b,y,stair,detail,fixtures,pillars,glass,p)
      else staircase(b,glass,y,stair,passages,detail,p)
      yield
    }
    for(const shaft of p.lifts||[]){
      const [x,z,width,length,upper]=shaft
      const y=.07+slabHeight(p,x,z)
      lift(b,glass,y,p.yaw,shaft)
      fixtures.add('lift',x,y,z,p.yaw,{width,length})
      if(upper)fixtures.add('lift',x,upper,z,p.yaw,{width,length})
    }
    for(const [kind,x,z,opt] of p.fixtures||[]){
      const y=.07+slabHeight(p,x,z)
      const options={name,...opt}
      if(kind==='timetable'){
        options.stop=stop
        if(!p.refs.length&&ref)options.location=ref
        options.planSide=planSide(p,x,z)
      }
      if(kind==='display'){
        options.ref||=ref
        options.route=track.route
        options.stop=stop
        options.inactive=codes.inactive(p,options.ref)
      }
      fixtures.add(kind,x,y,z,p.yaw,options,p)
      if(kind==='bench')benches.push({x,y,z,yaw:p.yaw,face:opt?.face,seats:opt?.seats})
      yield
    }
  }
  if(station.bridge)footbridge(b,glass,station.bridge,fixtures,pillars,active.platform.grade)
  for(const roof of station.roofs||[]){
    if(roof.hall)trainHall(b,glass,roof,pillars)
    else canopy(b,glass,roof,station,pillars)
    yield
  }
  const main=yield* b.meshSteps(mat.main,root)
  yield
  main.userData.deckRanges=deckRanges
  yield* glass.meshSteps(mat.glazing,root)
  yield
  yield* fixtures.finish(root)
  yield
  passages.finish(root,mat)
  yield
  const offset=stopBoardOffset(track,stop),sources=stopBoardSources(track,stop)
  const showMarker=offset===null||!sources||!sources.single||!sources.coupled
  const marker=showMarker?stopBoard(track,stop,mat,station,active.side,
    offset===null?0:estimatedBoardOffset(track,stop),offset!==null):new T.Group()
  root.add(marker)
  root.userData.marker=marker
  root.userData.fixedStopBoard=offset!==null
  root.userData.cameraX=outsideView(track,stop,station,pillars)
  yield
  const animate=yield* passengers(root,mat,track,stop,station,active,benches,pillars)
  root.userData.update=sim=>{
    animate(sim)
    if(Math.abs(sim.s-stop.pos)<130)fixtures.update(sim)
  }
  return root
}
