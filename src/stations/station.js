import * as T from 'three'
import { complete } from '../shared/steps.js'
import { crowdSteps,plannedDoorPositions } from '../passengers/passengers.js'
import { doorCentersFor, getDoorOffsets } from '../vehicles/train.js'
import { regionalVehicle,entrance } from '../vehicles/vehicle-layout.js'
import { stationProfiles } from './tram/station-profile.js'
import { kussmaulMarkings } from './tram/station-kussmaul.js'
import { surfacePlatform,lawn } from './tram/station-surface.js'
import { polePlate } from './station-pole.js'
import { tunnelSteps } from './tunnel/station-tunnel.js'
export { hallStart,hallEnd } from './tunnel/station-tunnel.js'
import { S,canvas,decal,glow,place } from '../rendering/geometry.js'
import { StationBatch,stationFrame,platformRecess } from './station-geometry.js'
import { stationBoard,stationClock,trackNumber,departureBoard,poster,lineMap,kiosk,makeSigns } from '../rendering/signage.js'
import { hasDeparted,timetableTime } from '../simulation/timetable.js'
import { estimatedBoardOffset,platformSignalZ,stopBoardLead,stopBoardOffset,stopBoardSources } from '../simulation/boarding.js'
import { exitOnly } from '../network/terminal-rails.js'
import { tramGroundBoard,tramMainSignal } from '../data/tram-stop-boards.js'

const steel=0x9ca8af, graphite=0x273342
export const platformHeight=.375

export function trackStopMarkers(root,frame,markings){
  for(const {source,text,x,yaw,point} of markings){
    const map=canvas(512,128,g=>{
      g.fillStyle='#eeeeea';g.fillRect(0,0,512,128)
      g.fillStyle='#151b20';g.textAlign='center';g.textBaseline='middle'
      g.font='bold 92px Arial';g.fillText(text,256,68)
    })
    const p=point||frame.project(x,-source.offset,yaw)
    const marker=decal(root,map,[p.x,p.y+.025+.055*Math.SQRT1_2,p.z],.52,.11,p.yaw,
      -Math.PI/4+(yaw?-p.pitch:p.pitch),false)
    marker.material.side=T.FrontSide
    marker.add(new T.Mesh(marker.geometry,new T.MeshBasicMaterial({color:0x000000,side:T.BackSide})))
    marker.name=text
    marker.userData.sourceId=source.id
  }
}

// Painted on the surface between the rails, without the tunnel plates' tilt.
// Above paved track at .041 m, but below the rail heads at .063 m.
export function flatStopMarkers(root,track,stop,marks,lift=.05){
  if(!marks?.length)return
  const frame=stationFrame(track,stop)
  for(const {id,text,offset,lateral,yaw} of marks){
    const map=canvas(512,256,g=>{
      g.fillStyle='#eeeeea';g.fillRect(0,0,512,256)
      g.fillStyle='#151b20';g.textAlign='center';g.textBaseline='middle'
      g.font='bold 190px Arial';g.fillText(text,256,136)
    })
    const p=frame.project(lateral,-offset,yaw)
    const marker=decal(root,map,[p.x,p.y+lift,p.z],1,.5,p.yaw,-Math.PI/2+(yaw?-p.pitch:p.pitch),false)
    marker.material.side=T.FrontSide
    marker.name=text
    marker.userData.sourceId=id
  }
}

export const buildStation=(...args)=>complete(stationSteps(...args))

export function* stationSteps(track,stop,mat,trainTrack=track) {
  const root=place(new T.Group(),track,stop.pos)
  root.rotation.x=0
  const doors=doorCentersFor(track.route)
  const profiles=stationProfiles(track,stop,regionalVehicle(track.route))
  const {active,side,single,separation}=profiles
  root.userData.single=single
  root.userData.underground=!stop.surface
  root.userData.platformY=active.base
  root.userData.kerbside=active.signOnly&&!active.kerb
  let setback=active.island?active.edge+.827:Math.min(4.37,active.outer-.415)
  for(const roof of active.roofs)if(Math.abs(roof.z+5.28)<roof.length/2+1.6){
    setback=Math.min(setback,Math.max(active.edge+.72,roof.back-roof.depth-.28))
  }
  const cameraX=side*setback
  root.userData.cameraX=active.fit?.(cameraX,-5.28)??cameraX
  // Door and passenger motion use positive distances toward the open doors.
  const doorOffsets=side===1?getDoorOffsets:(track,s)=>getDoorOffsets(track,s,-1).map(d=>({...d,x:-d.x}))
  const relief=stop.bay?null:platformRecess(track,stop,active.edge,doorOffsets)
  const recess=relief&&((x,z)=>side*relief(side*x,z))
  const frame=stationFrame(track,stop,profiles.height,recess,stop.surface?separation:0,profiles.fit)
  yield
  const b=new StationBatch(frame), glass=new StationBatch(frame), surface=stop.surface, benchSpots=[]
  const signs=makeSigns(root,frame.project), shadows=[]
  const shadow=(x,z,w,d)=>shadows.push({x,z,w,d})
  const name=surface?stationBoard(stop):null
  let route=track.route
  const directionSigns=[]
  const prints=[poster(stop,1),poster(stop,2)]
  const clock=surface?stationClock():null
  const machine=surface||stop.id==='ko'?kiosk():null
  const tunnel=surface?null:yield* tunnelSteps(track,stop,profiles,b,glass,signs,benchSpots,shadow)
  const bay=tunnel?.bay
  if(bay)root.userData.platformY=active.base-bay.y
  if(tunnel)root.userData.cameraX=tunnel.cameraX(0)
  else if(profiles.grass)lawn(b,profiles)
  yield
  for(const profile of profiles.platforms) {
    const other=stop.counterpart||!profile.active
    const hasDisplay=!surface||profile.displays.length||profile.flags&32||!profile.surveyed
    const screen=hasDisplay?departureBoard(route,other,null,stop,profile.ref):null
    const map=lineMap(route,stop,other),pole=surface?polePlate(route,stop,other,profile.ref):null
    const extraRef=profile.extra?.ref
    const extraScreen=extraRef&&extraRef!==profile.ref&&profile.extra.displays.length?
      departureBoard(route,other,null,stop,extraRef):null
    const farRef=profile.farRef
    const farScreen=profile.island&&profile.hall&&farRef?departureBoard(route,!other,null,stop,farRef):null
    yield
    directionSigns.push({screen,map,pole,other,ref:profile.ref,extraScreen,extraRef,farScreen,farRef})
    if(surface){
      const art={name,screen,extraScreen,farScreen,map,pole,print:prints[other?1:0],clock,machine,color:stop.color}
      if(extraRef&&extraRef!==profile.ref)art.section=trackNumber(extraRef)
      surfacePlatform(b,glass,signs,profile,art,benchSpots,shadow)
      yield
      continue
    }
    tunnel.add(profile,{screen,map,prints,machine})
    yield
  }
  yield
  if(stop.id==='k521')kussmaulMarkings(root,track,stop,mat.main)
  // Stop marker and signal next to the departure end of the platform.
  root.userData.marker = new T.Group()
  root.add(root.userData.marker)
  const h=new StationBatch(frame)
  const offset=stopBoardOffset(trainTrack,stop,active)
  const sources=stopBoardSources(trainTrack,stop)
  const positionSources=!surface&&sources?.single?.kind==='position'&&sources?.coupled?.kind==='position'
  const fallback=sources&&(sources.single&&sources.coupled||bay&&offset!==null)?null:
    offset!==null?estimatedBoardOffset(track,stop,active):null
  const signalX=bay?.signalX??side*1.963
  const signalZ=bay?.signalZ??active.signalZ??(surface?active.minZ+1.18:-32)
  const attached=fallback!==null&&!bay?.arrival&&platformSignalZ(active)!==null
  root.userData.fixedStopBoard=offset!==null
  const markerX=attached?signalX:bay?.markerX??side*1.71
  const markerZ=attached?signalZ:fallback!==null?-stopBoardLead-fallback:bay?.markerZ??active.markerZ??-stopBoardLead
  const markerY=attached?2.245:2.515
  if(positionSources)trackStopMarkers(root.userData.marker,frame,[
    {source:sources.single,text:'NF',x:0,yaw:0},
    {source:sources.coupled,text:'2S',x:0,yaw:0},
    {source:sources.opposite.single,text:'NF',x:-separation,yaw:Math.PI},
    {source:sources.opposite.coupled,text:'2S',x:-separation,yaw:Math.PI}
  ])
  if(surface&&sources){
    const markings=[]
    for(const [items,x,yaw] of [[sources.sites,0,0],[sources.oppositeGround||[],-separation,Math.PI]]){
      for(const source of new Map(items.filter(site=>site.flags&tramGroundBoard).map(site=>[site.id,site])).values()){
        markings.push({source,text:source.ref||'H',x,yaw,
          point:frame.project(x,-source.offset-stopBoardLead,yaw)})
      }
    }
    trackStopMarkers(root.userData.marker,frame,markings)
    flatStopMarkers(root.userData.marker,track,stop,sources.ground)
  }
  if(bay&&sources?.coupled?.kind==='position'){
    const source=sources.coupled,base=track.frame(stop.pos),at=stop.pos+source.offset
    const f=trainTrack.frame(at),dx=f.x-base.x,dz=f.z-base.z
    const point={x:dx*base.c+dz*base.b,z:dz*base.c-dx*base.b,y:f.y-base.y,
      pitch:Math.atan(trainTrack.grade(at)),yaw:base.a-f.a+(stop.index===0?Math.PI:0)}
    trackStopMarkers(root.userData.marker,frame,[{source,text:'2S',x:0,yaw:stop.index===0?Math.PI:0,point}])
  }
  if(!sources||fallback!==null||bay&&offset===null){
    if(!attached)h.box(markerX,1.575,markerZ,.064,2.4,.064,0x636e74,S.steel)
    h.box(markerX,markerY,markerZ,.463,.476,.084,0x1a232f)
    h.box(markerX,markerY,markerZ+.058,.388,.396,.019,0xf4f4ee,S.light)
    h.box(markerX,markerY,markerZ+.076,.236,.064,.016,graphite)
    for(const k of [-1,1])h.box(markerX+k*.099,markerY,markerZ+.076,.054,.283,.019,graphite)
    if(fallback!==null&&sources&&!sources.byVehicle&&!sources.single&&sources.coupled&&
      Math.abs(fallback-sources.coupled.offset)>.5){
      h.box(markerX,markerY-.39,markerZ+.058,.2,.2,.019,0xf4f4ee,S.light)
      h.box(markerX,markerY-.39,markerZ+.076,.035,.15,.016,graphite)
    }
    if(!active.signOnly||offset!==null)h.mesh(mat.main,root.userData.marker)
  }
  // This light is scenery. Leave it out where it would stand in front of a
  // mapped H board and hide it from the driver.
  const hidesBoard=['go','k7','k7n'].includes(stop.id)&&sources?.sites.some(site=>
    Math.abs(signalZ+site.offset+stopBoardLead-3)<5)
  if(!bay?.arrival&&!active.signOnly&&!hidesBoard&&!(sources?.single?.flags&tramMainSignal)){
    // Down to the rails: the post may stand on or beyond a platform ramp.
    b.box(signalX,1.47,signalZ,.115,2.95,.115,steel,S.steel)
    b.box(signalX,2.91,signalZ,.433,.72,.272,0x141b1f)
    b.bar([signalX,2.768,signalZ+.15],[signalX,2.768,signalZ+.17],.121,0x50ffab,S.light,16)
    b.bar([signalX,3.033,signalZ+.15],[signalX,3.033,signalZ+.17],.121,0x361921,S.rubber,16)
    const flare=frame.project(signalX,signalZ+.19)
    glow(root,mat.flare,[flare.x,2.768+flare.y,flare.z],1.28,1.28,0x23ffa1,.47)
  }
  signs.finish()
  yield
  const spots=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:mat.shadow,transparent:true,opacity:.54,depthWrite:false}),shadows.length)
  const tx=new T.Object3D()
  shadows.forEach(({x,z,w,d},i)=>{
    const p=frame.project(x,z)
    tx.position.set(p.x,.382+p.y,p.z);tx.rotation.set(-Math.PI/2+p.pitch,p.yaw,0,'YXZ')
    tx.scale.set(w,d,1);tx.updateMatrix()
    spots.setMatrixAt(i,tx.matrix)
  })
  root.add(spots)
  if(tunnel&&mat.tunnel){
    // Retain the grid before bending geometry around the station alignment.
    // 1/400 m steps cover the hall plus its 7 m tunnel sleeves.
    const raw=Int16Array.from(b.p.concat(b.fixed?.p||[]),x=>Math.round(x*400))
    yield
    const shell=yield* b.meshSteps(mat.tunnel,root)
    shell.geometry.setAttribute('room',new T.BufferAttribute(raw,3))
  }else{
    const pavement=yield* b.meshSteps(mat.main,root)
    if(b.deckRanges)pavement.userData.deckRanges=b.deckRanges
  }
  yield
  tunnel?.finish(mat,root)
  yield
  yield* glass.meshSteps(mat.glazing,root)
  yield
  const layout={project:frame.project,...entrance(track.route),doorOffsets,single}
  if(offset!==null)layout.doorPositions=plannedDoorPositions(track,stop,doorOffsets)
  if(tunnel)layout.bounds=tunnel.bounds
  layout.exitOnly=exitOnly(stop)
  if(surface){
    layout.at=(x,dir)=>side*profiles.at(x,side*dir)
    layout.bounds=dir=>dir===1?active:profiles.left
    if(side===-1){
      layout.project=(x,z,yaw=0)=>frame.project(-x,z,Math.PI-yaw)
      for(const bench of benchSpots){bench.x*=-1;bench.dir*=-1}
    }
  }
  const passengers=yield* crowdSteps(root,mat,stop,bay?[]:doors,benchSpots,layout)
  // The main tracks still have waiting passengers. Board only the doors
  // opening towards the other face of the Pyramide island on a bay trip.
  const bayDoorOffsets=bay&&(bay.side===1?
    getDoorOffsets:(track,s)=>getDoorOffsets(track,s,-1).map(d=>({...d,x:-d.x})))
  const bayLayout=bay&&bay.layout(frame,bayDoorOffsets)
  if(bayLayout&&offset!==null)bayLayout.doorPositions=plannedDoorPositions(trainTrack,stop,bayDoorOffsets)
  const boarding=bay&&(yield* crowdSteps(root,mat,stop,doors,[],bayLayout))
  let second=0,minute=-1,departed=false,lineId,destination
  root.userData.update=sim=>{
    passengers(sim)
    boarding?.(sim)
    if(tunnel)root.userData.cameraX=tunnel.cameraX(stop.pos-sim.s)
    if(tunnel?.cameraReach)root.userData.cameraReach=tunnel.cameraReach(stop.pos-sim.s)
    const tick=Math.floor(timetableTime(sim))
    if(clock&&tick!==second&&Math.abs(sim.s-stop.pos)<120){
      stationClock(tick,clock)
      second=tick
    }
    const changed=route!==sim.service,now=Math.floor(tick/60),passed=hasDeparted(sim,stop)
    if(changed||minute!==now||passed!==departed||lineId!==sim.lineId||destination!==sim.destination){
      route=sim.service;lineId=sim.lineId;destination=sim.destination
      minute=now;departed=passed
      tunnel?.update?.(sim)
      for(const {screen,map,pole,other,ref,extraScreen,extraRef,farScreen,farRef} of directionSigns){
        if(screen)departureBoard(route,other,screen,stop,ref,sim)
        if(extraScreen)departureBoard(route,other,extraScreen,stop,extraRef,sim)
        if(farScreen)departureBoard(route,!other,farScreen,stop,farRef,sim)
        if(!changed)continue
        if(pole)polePlate(route,stop,other,ref,pole)
        lineMap(route,stop,other,map)
      }
    }
  }
  return root
}
