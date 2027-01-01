import {cabInput} from './vehicles/cab/cab-input.js'
import {menus} from './ui/menus.js'
import {punctuality} from './simulation/timetable.js'
import {groundTextures} from './rendering/ground-textures.js'
import {loadSurfaces} from './world/terrain/surfaces.js'
import {walkSurface} from './simulation/walk-surface.js'
import {bindJoystick,canWalk,walkCamera,walkingKeys} from './simulation/walk.js'
import { clamp } from './shared/math.js'
import { Simulation } from './simulation/simulation.js'
import {hazard} from './simulation/turn-signals.js'
import {Sound} from './simulation/audio.js'
import {initialRoute,route,lines,linePath,makeService} from './network/network.js'
import {surveyCamera} from './world/survey-camera.js'
import {World,modes} from './world/world.js'
import {$,icon,initUI,setupRoute,updateUI,write} from './ui/ui.js'

initUI()
let sim,world,input={},paused=false,invalid=true,lastTime=0,noticeTimer
let automaticView=true,rate=1,lastPanel=0,flowing=false
const menu=$('menu'),sound=new Sound()
const web=typeof __WEB__!=='undefined'&&__WEB__?globalThis.__railWeb:null
let waiting=false,pendingWalk=false,panel,drag
// The first part states what happened. The optional hint says what to do next.
function notify(message,hint='',ms=2600){
  clearTimeout(noticeTimer)
  const title=document.createElement('b')
  title.textContent=message
  $('message').replaceChildren(title,...hint?[' '+hint]:[])
  $('message').hidden=false
  noticeTimer=setTimeout(()=>$('message').hidden=true,ms)
}
function release(){drag=null;panel?.cancel();input={};world?.walk?.release();invalid=true}
function resume() {
  dialogs.clean()
  menu.close();paused=false;sound.pause(false);lastTime=performance.now();invalid=true
}
function lock(){
  paused=true;release();sound.pause(true);$('message').hidden=true
}
function start(service=initialRoute(),free=sim?.free??false,mode=0,sprint=sim?.service.sprint??false,arrivalLoop,returnTrip=false) {
  release()
  document.body.classList.remove('walking')
  $('line').querySelector('small').textContent='Fahrtrichtung'
  const before=sim
  const arrivalOffset=arrivalLoop&&before ? before.s-before.here.pos : undefined
  sim=new Simulation({...service,sprint:!!(free&&sprint)},free,arrivalLoop,arrivalOffset)
  pendingWalk=false
  web?.ready(sim,rate)
  if(before){
    for(const key of ['rain','night','assist','manualClock','customLine','customTarget'])sim[key]=before[key]
    if(returnTrip||sim.manualClock)sim.timetableOffset=before.timetableTime
    if(returnTrip&&sim.night)sim.dayOffset=(before.dayOffset??0)+before.time
  }
  world.reset(sim);setupRoute(sim);automaticView=mode===0||mode===5
  world.setMode(mode===6?0:mode)
  if(mode===6)enterWalk()
  resume()
}
function time(value){
  rate=clamp(value,1,8)
  $('pace').hidden=rate===1;$('pace').textContent=rate+'×'
}
const dialogs=menus({get sim(){return sim},get world(){return world},get rate(){return rate},
  sound,lock,resume,start,time,toggleFree,toggleSprint,auto:toggleAuto})
const {pause,finish,points}=dialogs
const routes=()=>dialogs.routes()
function cruise(){
  if(!sim.free)return notify('Für Dauerfahrt zuerst Freie Fahrt mit G aktivieren')
  sim.auto=false;sim.cruise=!sim.cruise
  if(sim.cruise && sim.doorMode==='open' && !sim.dwell)sim.toggleDoors()
  notify(sim.cruise?'Dauerfahrt':'Dauerfahrt aus',sim.cruise?'Mit S bremsen':'')
  invalid=true
}
function weather(key){
  sim[key]=!sim[key];invalid=true
  notify(key==='night'?(sim.night?'Nacht':'Tag'):(sim.rain?'Regen':'Klar'),'',1200)
}
function view(){camera(world.walk?world.walk.previous:(world.mode+1)%6)}
function enterWalk(){
  if(world.walk)return
  if(!canWalk(sim))return notify('Zum Aussteigen am Bahnsteig halten und mit T die Türen öffnen')
  if(web&&!web.ready(sim,rate)){pendingWalk=true;return}
  if(!world.halls.has(sim.current))world.load(sim.s,sim)
  const surface=walkSurface(world,sim)
  if(!surface)return notify('Hier gibt es keine freie Fläche zum Aussteigen')
  release()
  sim.auto=sim.cruise=false
  world.walk=walkCamera(surface,world.mode)
  world.setMode(6)
  automaticView=false
  document.body.classList.add('walking')
  const ref=sim.here.railRef||sim.here.platformCode
  $('line').querySelector('small').textContent=ref?'Bahnsteig, Gleis '+ref:'Bahnsteig'
  write('destination',sim.here.name)
  $('message').hidden=true
  invalid=true
}
function camera(index){
  panel?.cancel();drag=null
  if(index===6)return enterWalk()
  if(world.walk){
    release()
    document.body.classList.remove('walking')
    $('line').querySelector('small').textContent='Fahrtrichtung'
    setupRoute(sim)
  }
  world.setMode(index);automaticView=false;invalid=true
}
function toggleAuto(){
  if(world.walk)camera(1)
  sim.auto=!sim.auto;sim.cruise=false;release();resume()
  if(sim.indicator!==hazard)sim.indicator=0
  notify(sim.auto?'Autopilot aktiv':'Manuelle Steuerung',sim.auto?'Mit A übernehmen':'')
}
function doors(){
  if(paused)return
  sim.auto=false;sim.cruise=false
  if(sim.missed)sim.recover()
  else sim.toggleDoors()
  invalid=true
}
function press(k){
  if(paused)return
  if(k==='power' && sim.free && sim.doorMode==='open' && sim.dwell===0)sim.toggleDoors()
  else if(k==='power' && sim.doorMode==='open')notify('Türen offen','Zuerst mit T schließen')
  if(k!=='power')sim.cruise=false
  input[k]=true;invalid=true
}
function toggleFree(){
  if(world.walk)camera(world.walk.previous)
  if(sim.service.rail)return dialogs.routes(false,true,true)
  const sprint=sim.service.sprint
  if(sprint&&(sim.v||!['open','closed'].includes(sim.doorMode)))return notify('Zum Fahrzeugwechsel anhalten und Türvorgang abwarten')
  sim.setFree(!sim.free)
  if(sprint)resetVehicle()
  setupRoute(sim);invalid=true
  notify(sim.free?'Freie Fahrt':'Linienfahrt',sim.free?'Q und E stellen die Weiche':'Halte wieder aktiv')
}
function resetVehicle(){
  const previous=world.mode
  release()
  world.reset(sim)
  world.setMode(previous)
  setupRoute(sim)
  lastTime=performance.now()
  invalid=true
}
function toggleSprint(){
  if(world.walk)return notify('Mit 7 zum Zug zurückkehren')
  if(sim.v||!['open','closed'].includes(sim.doorMode))return notify('Zum Fahrzeugwechsel anhalten und Türvorgang abwarten')
  if(!sim.free)sim.setFree(true)
  if(!sim.selectSprint(!sim.service.sprint))return
  resetVehicle()
  notify(sim.service.sprint?'Sprint 320':world.train.model,sim.service.sprint?'Mit V dauerhaft beschleunigen':'Linienfahrzeug')
}
function focusDesk(){
  if(world.mode!==1)return
  const close=!world.deskView
  world.setMode(1)
  world.deskView=close
  if(close){
    world.tilt=-.416
    world.zoom=clamp(world.cam.aspect*1.04,.95,1.83)
  }
  invalid=true
}
function indicate(side){
  if(paused||waiting||world.walk)return
  sim.indicate(side);invalid=true
  const name=side===hazard?'Warnblinker':side<0?'Blinker links':'Blinker rechts'
  notify(sim.indicator?name:side===hazard?'Warnblinker aus':'Blinker aus','',1000)
}
function cabAction(id){
  if(paused||waiting||world.mode!==1)return
  invalid=true
  const toggle=(key,name)=>{
    sim[key]=!sim[key]
    notify(name+(sim[key]?' ein':' aus'),'',1300)
  }
  switch(id){
    case 'open':case 'close':
      if(sim.doorMode===(id==='open'?'closed':'open'))doors()
      else notify(sim.doorMode==='closed'?'Türen bereits geschlossen':sim.doorMode==='open'?'Türen bereits offen':'Türvorgang läuft','',1200)
      break
    case 'emergency':
      sim.cruise=sim.auto=false
      if(sim.v>0){
        sim.activateEmergency()
        notify('Notbremsung')
      }else notify('Zug steht','',1200)
      break
    case 'left':case 'right':sim.switch(id==='left'?-1:1);break
    case 'blinkLeft':case 'blinkRight':indicate(id==='blinkLeft'?-1:1);break
    case 'hazard':indicate(hazard);break
    case 'points':
      if(sim.free&&sim.switchInfo)points()
      else sim.switch(1)
      break
    case 'wiper':
      sim.wiper=sim.wiper===1?-1:sim.wiper===-1?0:1
      notify('Scheibenwischer',['Aus','Automatik','Ein'][sim.wiper+1],1300)
      break
    case 'assist':
      if(sim.free)notify('Bremsassistent nur im Linienbetrieb')
      else toggle('assist','Bremsassistent')
      break
    case 'recover':
      if(sim.missed)sim.recover()
      else notify('Kein verpasster Halt','',1300)
      break
    case 'mute':$('sound').click();break
    case 'high':toggle('highBeam','Fernlicht');break
    case 'lamp':toggle('deskLamp','Pultbeleuchtung');break
    case 'light':weather('night');break
    case 'rain':weather('rain');break
    case 'bell':sound.bell();notify('Glocke','',600);break
    case 'auto':toggleAuto();break
    case 'reverse':sim.reverse();break
    case 'focus':focusDesk();break
    case 'map':routes();break
    case 'free':toggleFree();break
    case 'walk':enterWalk();break
    case 'cruise':cruise();break
    case 'settings':dialogs.settings();break
  }
}
function bind(){
  $('desk').onclick=focusDesk
  $('walk').onclick=enterWalk
  $('leaveWalk').onclick=view
  bindJoystick($('walkPad'),()=>world.walk)
  $('mode').onclick=toggleFree
  $('driverPlan').onclick=dialogs.schedule
  $('sprint').onclick=toggleSprint
  $('pointsPrev').onclick=()=>sim.switch(-1)
  $('pointsNext').onclick=()=>sim.switch(1)
  $('pointsInfo').onclick=points
  $('view').onclick=view;$('pause').onclick=pause;$('line').onclick=routes;$('next').onclick=routes
  $('doors').onclick=doors
  $('blinkLeft').onclick=()=>indicate(-1)
  $('blinkRight').onclick=()=>indicate(1)
  $('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
  window.addEventListener('pointerdown',()=>sound.init(),true)
  window.addEventListener('keydown',()=>sound.init(),true)
  $('sound').onclick=()=>{
    sound.mute(sound.enabled);sound.init()
    $('sound').innerHTML=icon(sound.enabled?'volume':'mute')
    $('sound').setAttribute('aria-pressed',String(!sound.enabled))
    notify(sound.enabled?'Ton an':'Ton aus','',1200)
  }
  for(const k of ['power','brake']){
    const el=$(k)
    el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);press(k)}
    el.onlostpointercapture=el.onpointercancel=el.onpointerup=()=>{input[k]=false;invalid=true}
  }
  const bindings={KeyW:'power',ArrowUp:'power',KeyS:'brake',ArrowDown:'brake',Space:'emergency'}
  const shortcuts={
    Digit1:()=>camera(0), Digit2:()=>camera(1), Digit3:()=>camera(2),
    Digit4:()=>camera(3), Digit5:()=>camera(4), Digit6:()=>camera(5),
    KeyC:view,
    KeyD:()=>{if(!world.walk)focusDesk()},
    KeyH:()=>document.body.classList.toggle('hide-hud'),
    KeyF:()=>$('full').click(),
    KeyM:()=>$('sound').click(),
    KeyN:()=>weather('night'),
    KeyJ:()=>weather('rain'),
    KeyA:toggleAuto,
    KeyG:toggleFree,
    KeyZ:toggleSprint,
    KeyV:cruise,
    KeyQ:()=>sim.switch(-1),
    KeyE:()=>sim.switch(1),
    KeyX:()=>sim.reverse(),
    Comma:()=>indicate(-1),
    Period:()=>indicate(1),
    KeyB:()=>sound.bell(),
    KeyT:doors,
    KeyR:()=>sim.recover(),
    KeyI:dialogs.schedule,
    KeyL:routes,
    KeyO:()=>dialogs.routes(false,true),
    Escape:pause,
    KeyP:pause
  }
  window.addEventListener('keydown',e=>{
    if(paused || waiting || e.metaKey || e.ctrlKey || e.altKey)return
    if(world.walk){
      if(walkingKeys.has(e.code)){
        e.preventDefault();world.walk.keys.add(e.code);return
      }
      if(['KeyT','Digit7','Escape'].includes(e.code)){
        e.preventDefault()
        if(!e.repeat)view()
        return
      }
      if(['KeyV','KeyB','KeyX','KeyQ','KeyE','KeyR','Space'].includes(e.code)){e.preventDefault();return}
    }else if(e.code==='Digit7'&&!e.repeat){enterWalk();return}
    const action=bindings[e.code]
    // Both shortcuts can move focus to the station search during keydown.
    // Do not insert the same keystroke into the newly focused field.
    // Escape opens a modal here. Avoid sending the browser's subsequent
    // native cancel event to the very same modal in this keystroke.
    if(action||e.code==='KeyO'||e.code==='KeyG'||e.code==='Escape')e.preventDefault()
    if(['+','-','='].includes(e.key) && !e.repeat){time(rate*(e.key==='-'?.5:2));return}
    if(e.repeat)return
    if(action)press(action)
    else shortcuts[e.code]?.()
  })
  window.addEventListener('keyup',e=>{
    world.walk?.keys.delete(e.code)
    if(bindings[e.code]){input[bindings[e.code]]=false;invalid=true}
  })
  window.addEventListener('blur',release)
  window.addEventListener('resize',()=>{world.resize();invalid=true})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && !paused && (sim.v>0||sim.auto||sim.cruise))pause()
  })
  const canvas=$('scene')
  panel=cabInput(canvas,$('cabTip'),{
    world,enabled:()=>!paused&&!waiting,run:cabAction,
    effort(value){
      if(value!=null){
        sim.auto=sim.cruise=false
        if(value>0&&!(sim.cabEffort>0)&&sim.doorMode==='open')notify('Zuerst die Türen schließen','',1200)
      }
      sim.cabEffort=value
      invalid=true
    }
  })
  canvas.onpointerdown=e=>{
    if(paused||waiting||drag||panel.down(e))return
    drag=[e.clientX,e.clientY,world.pan,world.tilt,e.pointerId];canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(!drag){panel.move(e);return}
    if(e.pointerId!==drag[4])return
    const range=world.mode===4&&world.train.panRange||[-1.45,1.45]
    world.pan=world.mode>=5?drag[2]+(e.clientX-drag[0])*.005:clamp(drag[2]+(e.clientX-drag[0])*.003,...range)
    world.tilt=clamp(drag[3]+(e.clientY-drag[1])*.003,world.walk?-1.31:world.mode===1?-1.05:-.62,world.mode>=5?1.38:.62)
    invalid=true
  }
  canvas.onlostpointercapture=e=>{if(drag?.[4]===e.pointerId)drag=null}
  canvas.ondblclick=e=>{if(panel.pick(e))return;world.walk?.reset();world.setMode(world.mode);invalid=true}
  canvas.onwheel=e=>{world.zoom=clamp(world.zoom-e.deltaY*.001,world.mode===5?.49:.84,world.mode===5||world.mode===1?3:1.8);invalid=true}
}
function frame(now){
  const dt=clamp((now-lastTime)/1000,0,.2),interval=now-lastTime
  let drew=false
  lastTime=now
  if(!paused){
    // Keep the train at the last complete scene while a new area loads.
    // Never integrate elapsed download time as acceleration or travel.
    if(web&&!web.ready(sim,rate)){
      if(!waiting){waiting=true;release();sound.pause(true)}
      requestAnimationFrame(frame)
      return
    }
    if(waiting){waiting=false;sound.pause(false);invalid=true}
    if(pendingWalk){pendingWalk=false;enterWalk()}
    const moving=!!sim.cabEffort||sim.dwell>0||sim.v>0||sim.doorMode==='closing'||sim.doorMode==='opening'||sim.auto||input.power||sim.cruise||!!sim.turnSignal
    const lever=sim.cabEffort
    const driving=lever?{...input,power:input.power||Math.max(0,lever),brake:input.brake||Math.max(0,-lever)}
      :sim.cruise?{...input,power:true}:input
    if(world.survey)world.survey.update(dt)
    else if(world.walk){
      sim.time+=dt
      sim.dwell=Math.max(0,sim.dwell-dt)
      if(world.walk.update(world,dt))invalid=true
    }else for(let rest=dt*rate;rest>0;rest-=1/60)sim.step(Math.min(1/60,rest),driving)
    if(automaticView&&sim.v>.1){world.setMode(1);automaticView=false;invalid=true}
    for(const ev of sim.events.splice(0)){
      sound.event(ev)
      if(ev.type==='points'&&ev.detail)notify(ev.detail.kind?ev.detail.title:'Richtung',ev.detail.kind?ev.detail.target:sim.service.destination,1800)
      if(ev.type==='route'){world.reroute(sim,ev.detail);setupRoute(sim)}
      if(ev.type==='pass')notify(ev.detail,'Durchfahrt',1300)
      if(ev.type==='hint')notify(ev.detail,ev.hint)
      if(ev.type==='ready'&&!sim.auto&&!driving.power)notify('Fahrbereit','Zum Fahren W halten',2300)
      if(ev.type==='announce')notify(ev.terminal?'Endstation':ev.detail,ev.terminal?'Bitte aussteigen':[ev.next&&'Nächster Halt',ev.exit].filter(Boolean).join(', '))
      if(ev.type==='arrival'){
        const {name,delay,planned,score}=ev.detail
        notify(name,(planned==null?'':punctuality(delay)+', ')+score+' Punkte')
      }
      if(ev.type==='finish')finish()
      invalid=true
    }
    if(invalid||moving||sim.dwell>0||now-lastPanel>125){
      lastPanel=now
      $('desk').hidden=world.mode!==1
      $('desk').setAttribute('aria-pressed',String(world.deskView))
      write('deskLabel',world.deskView?'Strecke':'Fahrpult')
      document.body.classList.toggle('in-cab',world.mode===1)
      document.body.classList.toggle('desk-view',world.deskView)
      updateUI(sim,driving,world.mode)
    }
    // Other trains, cars and people also move while this train stands still.
    if(web&&!web.ready(sim,rate)){requestAnimationFrame(frame);return}
    // Only consecutive frames measure the speed of the graphics.
    if(flowing)world.pace(interval)
    world.draw(sim);sound.update(sim);invalid=false;drew=true
    if(web)web.drawn()
  }
  flowing=drew
  requestAnimationFrame(frame)
}
async function main(){
  await Promise.all([loadSurfaces(),document.fonts.load('600 18px Inter'),document.fonts.load('600 18px Barlow')])
  world=new World($('scene'),groundTextures())
  const query=new URLSearchParams(location.hash.slice(1)||web?.route)
  const index=lines.findIndex(line=>line.id===query.get('linie'))
  let service=initialRoute()
  if(index>=0){
    const reverse=query.has('zurueck')
    const ids=linePath(lines[index],reverse)
    const first=ids.indexOf(query.get('start'))
    service=route(index,reverse,first>=0&&first<ids.length-1?first:0)
  }
  start(service,query.has('frei')||query.has('sprint'),0,query.has('sprint'))
  if(query.has('kamera'))camera(clamp(Math.trunc(Number(query.get('kamera'))||1)-1,0,modes.length-1))
  bind()
  if(typeof __INSPECT__!=='undefined'&&__INSPECT__){
    // Captures and measurements need a fixed resolution.
    world.autoProfile=false
    const survey=surveyCamera({world,camera,canvas:$('scene'),notify,redraw(){invalid=true},
      get sim(){return sim},enabled:()=>!paused&&!waiting,
      start(index,first){start(route(index,false,first),true,5)}})
    window.inspectSimulation={get sim(){return sim},world,survey,start,route,makeService,camera,resume,time,walkSurface,
      lock(){lock();world.pacer.reset();world.resize()},
      draw(){world.draw(sim);updateUI(sim,input,world.mode);invalid=false}}
  }
  frame(performance.now())
  if(!web)$('loader').hidden=true
}
main().catch(e=>{
  console.error(e)
  if(web)web.fail('3D-Grafik konnte nicht starten. Bitte aktiviere WebGL 2 in deinem Browser.')
  else $('loadText').textContent='3D-Grafik konnte nicht starten. Bitte öffne die Datei in Chrome oder Safari mit aktiviertem WebGL 2.'
})
