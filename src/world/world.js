import { regionalPlatformSteps,hasRegionalPlatforms } from '../stations/regional/regional-platforms.js'
import { platformLevel } from '../stations/regional/regional-platforms-data.js'
import { buildTraffic } from './traffic/traffic.js'
import { buildSidetracks } from '../track/infrastructure/sidetracks.js'
import { buildYardTrains } from '../vehicles/yard-trains.js'
import { buildParkedTrams } from '../vehicles/parked-trams.js'
import { buildRailSignals } from '../track/infrastructure/rail-signals.js'
import { buildCatenary } from '../track/infrastructure/catenary.js'
import { buildFriedrichstalWalls,buildTrackWalls } from './track-walls.js'
import { buildLineTunnels,lineTunnelDepth,lineTunnel } from './tunnels/line-tunnels.js'
import { buildRiverBridges,riverBridgeDepth } from './bridges/river-bridges.js'
import { buildOverpasses } from './bridges/overpasses.js'
import { buildLevelCrossings } from './crossings/level-crossings.js'
import * as T from 'three'
import { clamp, smooth } from '../shared/math.js'
import { dispose } from '../rendering/geometry.js'
import { stationSteps,platformHeight } from '../stations/station.js'
import { buildOperatingPoint } from '../track/infrastructure/operating-point.js'
import { plazaSteps } from '../stations/hbf/plaza.js'
import { fromPlan } from '../stations/hbf/plaza-survey.js'
import { createPacer, graphicsPresets, graphicsSettings, readGraphics, renderPlan, savedGraphics, saveGraphics } from '../rendering/graphics.js'
import { createLens } from '../rendering/lens.js'
import { vehicleFirst } from '../rendering/draw-order.js'
import { createWarmup } from '../rendering/shader-warmup.js'
import { renderClipped } from '../rendering/clipping.js'
import { streamLandscape } from './landscape.js'
import { createTunnelExit } from './tunnel-exit.js'
import { streamStations } from './nearby-stations.js'
import { streamStreetPortals } from './tunnels/street-portals.js'
import { createStationPrep,wantsPlaza } from './station-prep.js'
import { streamMarket } from '../stations/tunnel/market-scene.js'
import { sectionsNear } from './vicinity.js'
import { orbitView,platformView } from './camera-clearance.js'
import { cameraRoom } from './track-screens.js'
import { buildTerrain } from './terrain/terrain.js'
import { buildSection } from '../track/track-mesh.js'
import { createCab } from '../vehicles/cab/cab.js'
import { makeTrain } from '../vehicles/train.js'
import { coupledVehicle,vehicleType } from '../vehicles/vehicle-layout.js'
import { createSprint } from '../vehicles/sprint/sprint.js'
import { createMaterials } from '../rendering/materials.js'
import { secondPlatform } from '../network/terminal-rails.js'
import { counterpart } from '../track/counterpart.js'
import { createCounterTraffic,createCounterSignal } from '../simulation/counter-traffic.js'
import { timetableTime } from '../simulation/timetable.js'

export const modes=['Außenansicht','Führerstand','Frontkamera','Verfolger','Fahrgastraum','Überblick','Bahnsteig']
const vector=a=>new T.Vector3(...a)
// Stations show within 320 m. Start building them this much earlier.
const hallRange=320,hallLead=90

function* hallSteps(track,stop,additional,mat){
  const station=stop.technical?buildOperatingPoint(track,stop,mat):
    stop.id==='k89'?yield* plazaSteps(track,stop,mat):
    hasRegionalPlatforms(stop)?yield* regionalPlatformSteps(track,stop,mat):yield* stationSteps(track.bayMain||track,stop,mat,track)
  if(additional&&!hasRegionalPlatforms(stop)&&additional.pos>=track.begin){
    const place=counterpart(track,stop),other=yield* stationSteps(place.track,place.stop,mat)
    const p=place.track.frame(place.stop.pos)
    other.userData.marker.visible=false
    station.attach(other)
    const update=station.userData.update
    station.userData.update=sim=>{
      update(sim)
      // Beyond the drawn rails, only the distance across the street counts.
      const f=sim.track.frame(sim.s)
      const s=place.track===track?sim.s:place.stop.pos-Math.hypot(f.x-p.x,f.z-p.z)
      other.userData.update({s,time:sim.time,timetableTime:timetableTime(sim),service:sim.service,lineId:sim.lineId,track:place.track,
        dwell:0,doors:0,doorMode:'closed'})
    }
  }
  return station
}

export class World {
  constructor(canvas,updateTextures) {
    this.canvas=canvas
    this.renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
    this.cam=new T.PerspectiveCamera(47,1,.04,460)
    this.scene=new T.Scene()
    this.mat=createMaterials()
    this.lens=createLens()
    this.warmup=createWarmup(this.renderer,this.mat.shared)
    this.pacer=createPacer()
    this.tunnelExit=createTunnelExit()
    this.prep=createStationPrep(this.renderer,this.mat.shared)
    this.mirrorCam=new T.PerspectiveCamera()
    this.floor=new T.WebGLRenderTarget(512,256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    this.scene.background=new T.Color(0x0b121e)
    this.mode=0; this.pan=0;this.tilt=0;this.zoom=1
    this.sections=new Map();this.halls=new Map();this.streets=new Map();this.nearby=new Map()
    const gl=this.renderer.getContext(),caps=this.renderer.capabilities
    this.limits={
      mobile:matchMedia('(pointer:coarse)').matches,
      edge:Math.min(caps.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)),
      samples:caps.maxSamples,filtering:caps.getMaxAnisotropy()||1
    }
    this.updateTextures=updateTextures
    // Without a saved manual choice a slow device may move on to a lower profile.
    const saved=savedGraphics()
    this.autoProfile=!saved||!!saved.auto
    this.setGraphics(readGraphics(this.limits.mobile),false)
  }
  setGraphics(settings,persist=true){
    this.graphics=graphicsSettings(settings)
    this.pacer.reset()
    this.resize()
    this.texturesReady=this.updateTextures?.(this.mat,this.plan)
    if(persist){this.autoProfile=false;saveGraphics(this.graphics)}
  }
  // Called with the time since the previous frame while the scene is moving.
  pace(ms){
    if(!this.graphics.adaptive)return
    const change=this.pacer.sample(ms)
    if(change==='scale')this.resize()
    if(change==='floor'&&this.autoProfile){
      const list=graphicsPresets(this.limits.mobile)
      const index=list.findIndex(p=>Object.keys(this.graphics).every(k=>p[k]===this.graphics[k]))
      if(index<=0){this.autoProfile=false;return}
      this.setGraphics(list[index-1],false)
      saveGraphics(this.graphics,true)
    }
  }
  resize() {
    const w=this.canvas.clientWidth||1,h=this.canvas.clientHeight||1
    const plan=this.plan=renderPlan(this.graphics,w,h,window.devicePixelRatio||1,this.limits,this.graphics.adaptive?this.pacer.scale:1)
    const {width,height,sceneWidth,sceneHeight}=plan
    if(width!==this.canvas.width||height!==this.canvas.height)
      this.renderer.setDrawingBufferSize(width,height,1)
    this.cam.aspect=w/h
    this.cam.far=Math.max(460,plan.distance+95)
    this.cam.updateProjectionMatrix()
    this.mat.uniforms.uSize.value.set(sceneWidth,sceneHeight)
    this.mat.uniforms.uWind.value=plan.vegetation
    const scale=plan.reflections===2?.5:.25
    this.floor.setSize(Math.ceil(width*scale),Math.ceil(height*scale))
  }
  reset(sim){
    this.warmup.reset();this.tunnelExit.reset();this.prep.reset();this.initial=true
    this.backgroundPlaza=null
    this.market=null
    this.streetPortals=new Map()
    this.sections.clear();this.halls.clear();this.streets.clear();this.nearby.clear()
    dispose(this.scene,this.mat.shared)
    this.scene.clear()
    this.track=sim.track
    this.terrain=buildTerrain(this.mat)
    this.traffic=buildTraffic(this.mat)
    this.adjacent=buildSidetracks(this.mat)
    this.yardTrains=buildYardTrains(this.mat)
    this.parkedTrams=buildParkedTrams(this.mat)
    this.railSignals=buildRailSignals(this.mat)
    this.catenary=buildCatenary(this.mat)
    this.lineTunnels=buildLineTunnels(this.mat)
    this.trackWalls=[buildTrackWalls,buildFriedrichstalWalls].map(build=>build(this.mat,this.scene))
    this.riverBridges=buildRiverBridges(this.mat)
    this.overpasses=buildOverpasses(this.mat)
    this.scene.add(this.overpasses)
    this.levelCrossings=buildLevelCrossings(this.mat)
    this.scene.add(this.levelCrossings)
    this.scene.add(this.terrain,this.traffic,this.adjacent,this.yardTrains,this.parkedTrams,this.railSignals,this.catenary,this.lineTunnels,this.riverBridges)
    this.train=sim.service.sprint?createSprint(this.mat,sim.service):makeTrain(this.mat,sim.service)
    this.cab=createCab(this.mat,this.train.model)
    this.scene.add(this.cab.group,this.train.group)
    this.counterTrains=new Map()
    this.counter=null
    this.counterTraffic=createCounterTraffic()
    this.counterSignal=createCounterSignal()
    this.setMode(0)
  }
  counterFor(service){
    const kind=vehicleType({...service,sprint:false})
    const key=kind+(coupledVehicle(service)?2:1)
    let train=this.counterTrains.get(key)
    if(!train){
      train=makeTrain(this.mat,{...service,sprint:false},true)
      this.scene.add(train.group)
      this.counterTrains.set(key,train)
    }else train.setDestination(service.id,service.destination)
    return train
  }
  setMode(mode){
    if(mode!==6)this.walk=null
    this.survey?.leave();this.survey=null
    this.deskView=false
    this.mode=mode; this.pan=0; this.tilt=mode===1?-.144:0; this.zoom=1; this.sight=null
  }
  reroute(sim,from) {
    this.track=sim.track
    this.prep.reset()
    for (const [i,sec] of this.sections) if((i+1)*48>=from-12) {
      dispose(sec,this.mat.shared);this.sections.delete(i)
    }
    for (const [i,h] of this.halls) if(!sim.service.stops[i]||sim.service.stops[i].pos>=from-64) {
      dispose(h,this.mat.shared);this.halls.delete(i)
    }
  }
  load(s,sim) {
    const {track,scene,mat}=this
    const preparing=this.tunnelExit.prepare(this,sim)
    if(!preparing){
      this.terrain.userData.update(sim)
      streamLandscape(this,sim)
    }
    // Closed crossings hold the road traffic of the same frame.
    this.levelCrossings.userData.update(sim)
    if(!preparing){
      this.traffic.userData.update(sim)
      this.adjacent.userData.update(sim)
      this.railSignals.userData.update(sim)
      this.catenary.userData.update(sim)
    }
    this.yardTrains.userData.update(sim)
    this.parkedTrams.userData.update(sim)
    this.lineTunnels.userData.update(sim)
    for(const walls of this.trackWalls)walls.update(sim)
    this.riverBridges.userData.update(sim)
    this.overpasses.userData.update(sim)
    const chunk=Math.floor(s/48),f=track.frame(s)
    const nearbySections=sectionsNear(track,s,f)
    for(const i of nearbySections){
      if(this.sections.has(i)) continue
      const sec=buildSection(track.bayMain||track,i*48,mat)
      scene.add(sec);this.sections.set(i,sec)
    }
    for(const [i,sec] of this.sections) {
      if(Math.abs(i-chunk)>7&&!nearbySections.has(i)) {dispose(sec,mat.shared);this.sections.delete(i)}
    }
    let activePlaza=false
    for(const stop of track.route.stops) {
      if(stop.virtual)continue
      if(stop.index<track.low||stop.index>track.high)continue
      const additional=secondPlatform(stop)
      const separation=Math.min(Math.abs(s-stop.pos),additional?Math.abs(s-additional.pos):Infinity)
      const near=separation<hallRange
      const ahead=stop.pos>s||additional?.pos>s
      if(near&&stop.id==='k89')activePlaza=true
      if((near||ahead&&separation<hallRange+hallLead)&&!this.halls.has(stop.index)){
        const station=this.prep.request('hall/'+stop.index,near,()=>hallSteps(track,stop,additional,mat),
          {first:group=>group.userData.update?.(sim),owner:track})
        if(station){this.halls.set(stop.index,station);scene.add(station)}
      }
      const hall=this.halls.get(stop.index)
      if(hall) {
        hall.visible=near
        if(hall.userData.marker)hall.userData.marker.visible=!!hall.userData.fixedStopBoard||
          this.mode!==0&&(sim.free||!stop.nonstop)
        if(near)hall.userData.update?.(sim)
        else if(separation>420){dispose(hall,mat.shared);this.halls.delete(stop.index)}
      }
    }
    // The tram platforms and ticket office are also visible from the
    // regional station and from lines passing the forecourt without a stop.
    streamStations(this,sim,f)
    streamMarket(this,sim,f)
    streamStreetPortals(this,f)
    const distance=Math.hypot(f.x-85,f.z-995)
    const outside=(f.level??f.y)>=7,plaza=!activePlaza&&outside&&distance<377
    const plazaHall='hall/'+track.route.stops.find(q=>q.id==='k89')?.index
    if(!activePlaza&&outside&&distance<440&&!this.backgroundPlaza&&wantsPlaza(this.prep,plaza,plazaHall)){
      const group=this.prep.request('plaza',plaza,()=>plazaSteps(null,null,mat),{first:group=>group.userData.update(sim)})
      if(group){this.backgroundPlaza=group;scene.add(group)}
    }
    if(plaza&&this.backgroundPlaza){
      this.backgroundPlaza.visible=true
      this.backgroundPlaza.userData.update(sim)
    }else if(this.backgroundPlaza){
      this.backgroundPlaza.visible=false
      if(distance>443||activePlaza||(f.level??f.y)<7){
        dispose(this.backgroundPlaza,mat.shared)
        this.backgroundPlaza=null
      }
    }
    this.prep.advance()
  }
  camera(sim,station,nearest) {
    const {cam,track}=this,s=sim.s
    const t=sim.time,v=sim.v
    const bob=Math.sin(t*7.4)*.009*Math.min(1,v/8)
    const f=track.frame(s)
    const bore=lineTunnelDepth(track,s)
    let target
    cam.up.set(0,1,0)
    cam.near=.04
    let orbit=false
    if(this.survey){
      this.survey.pose(cam)
    }else if(this.mode===6){
      this.walk.pose(cam,this.pan,this.tilt)
    }else if(this.mode===5 && (f.level??f.y)>11.38 && bore< -25 && lineTunnelDepth(track,s-43)< -20) {
      orbit=true
      const wide=Math.max(1,1.42/cam.aspect)
      const plaza=nearest.id==='k89' && Math.abs(nearest.pos-s)<92
      const hall=nearest.id==='k90' && Math.abs(nearest.pos-s)<110
      const durlach=nearest.id==='k801' && Math.abs(nearest.pos-s)<92
      if(plaza){
        // Look east along the four platforms with the station building behind
        // them. Westbound trains stop at the western end, so stand beyond it, with
        // leaves of the street tree in the corner and room for the route strip.
        const [tx,tz]=fromPlan([-44,-19])
        target=new T.Vector3(tx,4,tz)
        const [x,z]=fromPlan([-103,-51])
        cam.position.set(x,31,z)
      }else if(hall||durlach){
        target=vector(track.at(s-10,0,1.61))
        const side=f.b>0?-1:1
        cam.position.set(...(hall?track.at(s+15.7,side*11.8,6.725):track.at(s+29,side*26,14.4)))
      }else{
        target=vector(track.at(s-14,0,1.64))
        const yard=hasRegionalPlatforms(nearest)
        cam.position.set(...track.at(s+(yard?28:17),yard?31:16,yard?24:17))
      }
      const radius=cam.position.sub(target).length()/this.zoom
      const a=Math.atan2(cam.position.x,cam.position.z)+this.pan
      const h=clamp(Math.asin(cam.position.y/(radius*this.zoom))+this.tilt,.09,
        hall?Math.asin(Math.min(.998,6.35/radius)):1.52)
      orbitView(this,cam.position,target,a,h,radius,!plaza&&!hall,
        this.halls.get(nearest.index),sim,Math.abs(s-nearest.pos)<8)
      cam.fov=Math.min(87,(plaza?51:hall||durlach?52:49)+19*(wide-1))
    }else if(this.mode===0) {
      const portrait=Math.max(0,1.35/cam.aspect-1)
      const hall=this.halls.get(nearest.index)
      const cabinOffset=hall?.userData.cameraX??4.37
      const cameraZ=Math.min(5.28+portrait*2.7,Math.max(2,hall?.userData.cameraReach??Infinity))
      const baseX=nearest.bay&&nearest.index?-2.49:2.49
      const base=bore> -19?1.94:baseX+(cabinOffset-baseX)*station
      const narrow=clamp((riverBridgeDepth(f.x,f.z)+24)/16,0,1)
      const cameraX=Math.min(cameraRoom(track.frame(s+cameraZ)),base+(1.94-base)*narrow*narrow*(3-2*narrow))
      cam.position.set(...track.at(s+cameraZ,cameraX,1.53+bob))
      target=vector(track.at(s-2.65,.23,1.78))
      if(nearest.surface)platformView(this,cam.position,target,hall,sim,cameraX,cameraZ)
      cam.fov=46+Math.min(15,portrait*9)
    }else if(this.mode===3||this.mode===5) {
      const length=this.train.length
      cam.position.set(...track.at(s-length-6.74,-1.318,3.985+bob))
      target=vector(track.at(s-length+5.34,0,1.6))
      cam.fov=65
    }else{
      const h=this.mode===1?2.16:2.67
      cam.position.set(...track.at(s+.15,0,h+bob))
      // A seated driver looks along the cab even when the rails curve ahead.
      target=cam.position.clone().add(new T.Vector3(f.b,track.grade(s)-.033,-f.c))
      cam.fov=this.mode===1?64:69
    }
    const posed=this.survey||this.mode===6
    if(this.mode===4)this.train.rideCamera(cam)
    else if(!posed)cam.lookAt(target)
    if(!orbit&&!posed){cam.rotateY(this.pan);cam.rotateX(this.tilt)}
    cam.zoom=orbit||this.survey?1:this.zoom
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.train.group.visible=!this.survey&&(this.mode===0||this.mode>=3)
    // Vehicles would hide the rails and lanes in a survey.
    if(this.survey){
      this.traffic.visible=false
      if(this.counter)this.counter.group.visible=false
    }
  }
  draw(sim) {
    const {track,train,mat,scene,cam,renderer}=this
    const s=sim.s, route=sim.service
    // Resolve the train before road traffic reserves crossings in load().
    const service=this.counterTraffic(sim)
    this.load(s,sim)
    if(this.initial)this.tunnelExit.warm(this,sim)
    let nearest=route.stops[0]
    for(const stop of route.stops) if(Math.abs(stop.pos-s)<Math.abs(nearest.pos-s))nearest=stop
    const local=s-nearest.pos
    const inStation=smooth((local+67)/22)*(1-smooth((local-10)/22))
    const sun=smooth(((track.level?.(s)??track.height(s))-3.4)/3.6)*(1-lineTunnel(track,s))
    const hall=smooth((local+76)/18)*(1-smooth((local-32)/16))
    const u=mat.uniforms
    u.uHall.value=hall;u.uSun.value=sun;u.uOffset.value=local
    u.uHighBeam.value=+!!sim.highBeam
    u.uNight.value=sim.night?1:0;u.uRain.value=sim.rain?1:0
    u.uHead.value.set(...track.at(s,0,1))
    u.uUrbanDatum.value=track.level(s)===11.5?u.uHead.value.y-12.5:0
    u.uForward.value.copy(vector(track.at(s+2,0,1)).sub(u.uHead.value)).normalize()
    scene.background.set(0x0c1522).lerp(new T.Color(sim.night?0x4b5870:sim.rain?0xc3cbd3:0x9bc8e3),sun)
    train.move(track,s,sim.doors,0,false,sim.platformSide,sim.doorMask)
    // Switching between line service and free driving also changes the sign.
    train.setDestination(sim.lineId,sim.service.destination)
    train.updateDisplays?.(sim)
    train.signal(sim.braking,sim.turnLit)
    if(this.counter)this.counter.group.visible=false
    const counterLit=this.counterSignal(sim,service)
    if(service){
      this.counter=this.counterFor(service)
      this.counter.group.visible=true
      this.counter.move(track.opposite,s+sim.counterDistance,0,0,true)
      this.counter.signal(false,counterLit)
    }
    this.camera(sim,inStation,nearest)
    // A camera-relative origin preserves sub-millimetre separation between
    // window glazing, decals, switches and signs even 100 km down the line.
    scene.position.set(-cam.position.x,0,-cam.position.z)
    cam.position.add(scene.position)
    cam.updateMatrixWorld()
    u.uHead.value.add(scene.position)
    u.uOrigin.value.copy(scene.position)
    const level=hasRegionalPlatforms(nearest)?platformLevel(track,nearest):track.height(nearest.pos)+(this.halls.get(nearest.index)?.userData.platformY??platformHeight)
    u.uRainTime.value=sim.time
    u.uTimetableTime.value=timetableTime(sim)
    // Containers stream their own children, so look one level into them.
    const containers=[this.traffic,this.adjacent,this.yardTrains,this.parkedTrams,this.railSignals,this.catenary,this.lineTunnels,this.riverBridges,this.overpasses,this.levelCrossings]
    this.warmup.update([...scene.children,...containers.flatMap(group=>group.children)],scene,cam,this.lens.sceneTarget(this.plan,u),this.initial)
    this.tunnelExit.draw(this,this.lens.sceneTarget(this.plan,u))
    if(this.initial&&!this.warmed){this.warmed=true;this.lens.warm(renderer,cam,scene,mat)}
    this.initial=false
    const mirror=hall>.01 && (!nearest.surface||sim.rain) && this.plan.reflections>0 && cam.position.y>level
    u.uFade.value=0;u.uFloor.value=null
    this.cab.group.visible=false
    if(mirror){
      const c=this.mirrorCam
      c.copy(cam)
      c.position.y=2*level-c.position.y
      const dir=cam.getWorldDirection(new T.Vector3())
      dir.y*=-1
      c.lookAt(dir.add(c.position))
      u.uLevel.value=level;u.uMirror.value=1
      renderer.setRenderTarget(this.floor);renderClipped(renderer,scene,c)
      renderer.setRenderTarget(null)
      u.uMirror.value=0;u.uFade.value=hall;u.uFloor.value=this.floor.texture
    }
    this.cab.group.visible=this.mode===1
    if(this.mode===1)this.cab.update(sim,this.graphics.adaptive?this.pacer.scale:1)
    const vehicle=this.mode===1?this.cab.group:this.mode===4?this.train.group:null
    renderer.setOpaqueSort(vehicle&&vehicleFirst(vehicle))
    this.lens.render(renderer,scene,cam,mat,this.plan,this.mode,sim.time,sim)
    renderer.setOpaqueSort(null)
    this.warmup.restore()
    scene.position.set(0,0,0)
  }
}
