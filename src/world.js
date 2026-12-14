import { buildRegionalPlatforms,hasRegionalPlatforms } from './regional-platforms.js'
import { platformLevel } from './regional-platforms-data.js'
import { buildTraffic } from './traffic.js'
import { buildSidetracks } from './sidetracks.js'
import { buildYardTrains } from './yard-trains.js'
import { buildRailSignals } from './rail-signals.js'
import { buildCatenary } from './catenary.js'
import { buildLineTunnels,lineTunnelDepth,lineTunnel } from './line-tunnels.js'
import { buildRiverBridges,riverBridgeDepth } from './river-bridges.js'
import { buildOverpasses } from './overpasses.js'
import * as T from 'three'
import { clamp,smooth } from './simulation.js'
import { dispose } from './geometry.js'
import { buildStation,platformHeight } from './station.js'
import { buildOperatingPoint } from './operating-point.js'
import { buildPlazaStop } from './plaza.js'
import { fromPlan } from './plaza-survey.js'
import { createLens } from './lens.js'
import { streamLandscape } from './landscape.js'
import { streamStations } from './nearby-stations.js'
import { streamMarket } from './market-scene.js'
import { sectionsNear } from './vicinity.js'
import { orbitView,platformView } from './camera-clearance.js'
import { buildTerrain } from './terrain.js'
import { buildSection } from './track.js'
import { createCab } from './cab.js'
import { makeTrain } from './train.js'
import { coupledVehicle,regionalVehicle,shortVehicle } from './vehicle-layout.js'
import { createSprint } from './sprint.js'
import { createMaterials } from './materials.js'
import { secondPlatform } from './terminal-rails.js'
import { counterServices } from './network.js'

export const modes=['Außenansicht','Führerstand','Frontkamera','Verfolger','Fahrgastraum','Überblick','Bahnsteig']
const vector=a=>new T.Vector3(...a)
const rare=new Set(['E','17','18','1E', '4E'])

export class World {
  constructor(canvas) {
    this.canvas=canvas
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
    this.cam=new T.PerspectiveCamera(47,1,.04,460)
    this.scene=new T.Scene()
    this.mat=createMaterials()
    this.lens=createLens()
    this.mirrorCam=new T.PerspectiveCamera()
    this.floor=new T.WebGLRenderTarget(512,256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    this.scene.background=new T.Color(0x0b121e)
    this.mode=0; this.pan=0;this.tilt=0;this.zoom=1
    this.sections=new Map();this.halls=new Map();this.streets=new Map();this.nearby=new Map()
    this.quality=1
    this.resize()
  }
  resize() {
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    const ratio=Math.min(window.devicePixelRatio || 1,1.65,2260/w)*this.quality
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w,h,false)
    this.cam.aspect=w/h
    this.cam.updateProjectionMatrix()
    this.renderer.getDrawingBufferSize(this.mat.uniforms.uSize.value)
    this.floor.setSize(Math.ceil(w*ratio*.5),Math.ceil(h*ratio*.5))
  }
  reset(sim){
    this.backgroundPlaza=null
    this.market=null
    this.sections.clear();this.halls.clear();this.streets.clear();this.nearby.clear()
    dispose(this.scene,this.mat.shared)
    this.scene.clear()
    this.track=sim.track
    this.terrain=buildTerrain(this.mat)
    this.traffic=buildTraffic(this.mat)
    this.adjacent=buildSidetracks(this.mat)
    this.yardTrains=buildYardTrains(this.mat)
    this.railSignals=buildRailSignals(this.mat)
    this.catenary=buildCatenary(this.mat)
    this.lineTunnels=buildLineTunnels(this.mat)
    this.riverBridges=buildRiverBridges(this.mat)
    this.overpasses=buildOverpasses(this.mat)
    this.scene.add(this.overpasses)
    this.scene.add(this.terrain,this.traffic,this.adjacent,this.yardTrains,this.railSignals,this.catenary,this.lineTunnels,this.riverBridges)
    this.cab=createCab(this.mat)
    this.scene.add(this.cab.group)
    this.train=sim.service.sprint?createSprint(this.mat,sim.service):makeTrain(this.mat,sim.service)
    this.scene.add(this.train.group)
    this.counterTrains=new Map()
    this.counterChoice={id:sim.service.id,vehicle:sim.service.vehicle||sim.service.id,destination:sim.service.opposite}
    this.counterNext=0
    this.counter=this.counterFor(this.counterChoice)
    this.setMode(0)
  }
  counterFor(service){
    const kind=shortVehicle(service)?'short':regionalVehicle(service)?'regional':'local'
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
    this.mode=mode; this.pan=0; this.tilt=0; this.zoom=1; this.sight=null
  }
  reroute(sim,from) {
    this.track=sim.track
    this.train.setDestination(sim.service.id,sim.service.destination)
    this.counterChoice=null
    this.counterNext=0
    for (const [i,sec] of this.sections) if((i+1)*48>=from-12) {
      dispose(sec,this.mat.shared);this.sections.delete(i)
    }
    for (const [i,h] of this.halls) if(!sim.service.stops[i]||sim.service.stops[i].pos>=from-64) {
      dispose(h,this.mat.shared);this.halls.delete(i)
    }
  }
  load(s,sim) {
    const {track,scene,mat}=this
    this.terrain.userData.update(sim)
    streamLandscape(this,sim)
    this.traffic.userData.update(sim)
    this.adjacent.userData.update(sim)
    this.yardTrains.userData.update(sim)
    this.railSignals.userData.update(sim)
    this.catenary.userData.update(sim)
    this.lineTunnels.userData.update(sim)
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
      const near=separation<320
      if(near&&stop.id==='k89')activePlaza=true
      if(near && !this.halls.has(stop.index)){
        const station=stop.technical?buildOperatingPoint(track,stop,mat):
          stop.id==='k89'?buildPlazaStop(track,stop,mat):
          hasRegionalPlatforms(stop)?buildRegionalPlatforms(track,stop,mat):buildStation(track.bayMain||track,stop,mat)
        if(additional){
          const other=buildStation(track,additional,mat)
          other.userData.marker.visible=false
          station.attach(other)
          const update=station.userData.update
          station.userData.update=sim=>{
            update(sim)
            other.userData.update({s:sim.s,time:sim.time,service:sim.service,track,
              dwell:0,doors:0,doorMode:'closed'})
          }
        }
        this.halls.set(stop.index,station);scene.add(station)
      }
      const hall=this.halls.get(stop.index)
      if(hall) {
        hall.visible=near
        if(hall.userData.marker)hall.userData.marker.visible=this.mode!==0&&(sim.free||!stop.nonstop)
        if(near)hall.userData.update?.(sim)
        else if(separation>420){dispose(hall,mat.shared);this.halls.delete(stop.index)}
      }
    }
    // The tram platforms and ticket office are also visible from the
    // regional station and from lines passing the forecourt without a stop.
    streamStations(this,sim,f)
    streamMarket(this,sim,f)
    const distance=Math.hypot(f.x-85,f.z-995)
    if(!activePlaza&&distance<377&&(f.level??f.y)>=7){
      if(!this.backgroundPlaza){
        this.backgroundPlaza=buildPlazaStop(null,null,mat)
        scene.add(this.backgroundPlaza)
      }
      this.backgroundPlaza.visible=true
      this.backgroundPlaza.userData.update(sim)
    }else if(this.backgroundPlaza){
      this.backgroundPlaza.visible=false
      if(distance>443||activePlaza||(f.level??f.y)<7){
        dispose(this.backgroundPlaza,mat.shared)
        this.backgroundPlaza=null
      }
    }
  }
  camera(sim,station,nearest) {
    const {cam,track}=this,s=sim.s
    const t=sim.time,v=sim.v
    const bob=Math.sin(t*7.4)*.009*Math.min(1,v/8)
    const f=track.frame(s)
    const bore=lineTunnelDepth(track,s)
    let target
    cam.up.set(0,1,0)
    let orbit=false
    if(this.mode===6){
      this.walk.pose(cam,this.pan,this.tilt)
    }else if(this.mode===5 && (f.level??f.y)>11.38 && bore< -25 && lineTunnelDepth(track,s-43)< -20) {
      orbit=true
      const wide=Math.max(1,1.42/cam.aspect)
      const plaza=nearest.id==='k89' && Math.abs(nearest.pos-s)<92
      const hall=nearest.id==='k90' && Math.abs(nearest.pos-s)<110
      const durlach=nearest.id==='k801' && Math.abs(nearest.pos-s)<92
      if(plaza){
        // Look along the four platforms from just in front of the north
        // facade. Leave room below the west stop board for the route strip.
        const [tx,tz]=fromPlan([-36,-21])
        target=new T.Vector3(tx,12.35,tz)
        const [x,z]=fromPlan([-91,-56.5])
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
      cam.fov=Math.min(87,(plaza?39:hall||durlach?52:49)+19*(wide-1))
    }else if(this.mode===0) {
      const portrait=Math.max(0,1.35/cam.aspect-1)
      const hall=this.halls.get(nearest.index)
      const cabinOffset=hall?.userData.cameraX??4.37
      const cameraZ=5.28+portrait*2.7
      const baseX=nearest.bay&&nearest.index?-2.49:2.49
      const base=bore> -19?1.94:baseX+(cabinOffset-baseX)*station
      const narrow=clamp((riverBridgeDepth(f.x,f.z)+24)/16,0,1)
      const cameraX=base+(1.94-base)*narrow*narrow*(3-2*narrow)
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
    if(this.mode===4)this.train.rideCamera(cam)
    else if(this.mode!==6)cam.lookAt(target)
    if(!orbit&&this.mode!==6){cam.rotateY(this.pan);cam.rotateX(this.tilt)}
    cam.zoom=orbit?1:this.zoom
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.train.group.visible=this.mode===0||this.mode>=3
  }
  draw(sim) {
    const {track,train,mat,scene,cam,renderer}=this
    const s=sim.s, route=sim.service
    this.load(s,sim)
    let nearest=route.stops[0]
    for(const stop of route.stops) if(Math.abs(stop.pos-s)<Math.abs(nearest.pos-s))nearest=stop
    const local=s-nearest.pos
    const inStation=smooth((local+67)/22)*(1-smooth((local-10)/22))
    const sun=smooth(((track.level?.(s)??track.height(s))-3.4)/3.6)*(1-lineTunnel(track,s))
    const hall=smooth((local+76)/18)*(1-smooth((local-32)/16))
    const u=mat.uniforms
    u.uHall.value=hall;u.uSun.value=sun;u.uOffset.value=local
    u.uNight.value=sim.night?1:0;u.uRain.value=sim.rain?1:0
    u.uHead.value.set(...track.at(s,0,1))
    u.uUrbanDatum.value=track.level(s)===11.5?u.uHead.value.y-12.5:0
    u.uForward.value.copy(vector(track.at(s+2,0,1)).sub(u.uHead.value)).normalize()
    scene.background.set(0x0c1522).lerp(new T.Color(sim.night?0x4b5870:sim.rain?0xc3cbd3:0x9bc8e3),sun)
    train.move(track,s,sim.doors,0,false,sim.platformSide,sim.doorMask)
    train.updateDisplays?.(sim)
    const counterS=sim.s+355-((sim.travel+sim.time*10.4)%1040)
    const {services}=counterServices(route,counterS)
    // Night lines (NL1, NL2) run only at night, all other services only by day.
    const night=q=>/^NL/.test(q.id)
    const options=(services.length?services:[{
      id:route.id,vehicle:route.vehicle||route.id,destination:route.opposite
    }]).filter(q=>night(q)===!!sim.night)
    const current=this.counterChoice
    const eligible=options.some(q=>q.id===current?.id&&q.destination===current?.destination)
    if(!options.length)this.counterChoice=null
    else if(!eligible||sim.time>=this.counterNext){
      const alternatives=options.filter(q=>q.id!==current?.id||q.destination!==current?.destination)
      const pool=alternatives.length?alternatives:options
      // Depot and special workings are rare compared with regular services.
      const weight=q=>rare.has(q.id)?.12:1
      let pick=Math.random()*pool.reduce((n,q)=>n+weight(q),0)
      this.counterChoice=pool.find(q=>(pick-=weight(q))<0)||pool.at(-1)
      this.counterNext=sim.time+45+Math.random()*45
    }
    sim.counterDistance=this.counterChoice?counterS-s:Infinity
    for(const candidate of this.counterTrains.values())candidate.group.visible=false
    if(this.counterChoice)this.counter=this.counterFor(this.counterChoice)
    const counter=this.counter
    counter.group.visible=!!this.counterChoice && !!sim.next && counterS>=route.stops[track.low].pos && counterS+38<=route.stops[track.high].pos &&
      Math.abs(counterS-s)<212 && [0,9,19,29,38].every(d=>!track.singleAt(counterS+d))
    if(counter.group.visible)counter.move(track.opposite,counterS,0,0,true)
    this.camera(sim,inStation,nearest)
    // A camera-relative origin preserves sub-millimetre separation between
    // window glazing, decals, switches and signs even 100 km down the line.
    scene.position.set(-cam.position.x,0,-cam.position.z)
    cam.position.add(scene.position)
    cam.updateMatrixWorld()
    u.uHead.value.add(scene.position)
    u.uOrigin.value.copy(scene.position)
    const level=hasRegionalPlatforms(nearest)?platformLevel(track,nearest):track.height(nearest.pos)+(this.halls.get(nearest.index)?.userData.platformY??platformHeight)
    const mirror=hall>.01 && (!nearest.surface||sim.rain) && this.quality>.64 && cam.position.y>level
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
      renderer.setRenderTarget(this.floor);renderer.render(scene,c)
      renderer.setRenderTarget(null)
      u.uMirror.value=0;u.uFade.value=hall;u.uFloor.value=this.floor.texture
    }
    this.cab.group.visible=this.mode===1
    if(this.mode===1)this.cab.update(sim,cam)
    this.lens.render(renderer,scene,cam,mat,this.quality,this.mode,sim.time,sim)
    scene.position.set(0,0,0)
  }
}
