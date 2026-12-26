import {doorCentersFor,vehicleLength,coupledVehicle} from '../vehicle-layout.js'
import {linePaint} from '../../network/line-colors.js'
import * as T from 'three'
import { canvas, decal } from '../../rendering/geometry.js'
import { Parts, mount, ink, seal, alloy, steel, rubber, enamel, powder, lit, doors, ready, braking } from './cab-parts.js'
import { preciseClock, timetableTime } from '../../simulation/timetable.js'
import { eventStatus } from '../../simulation/driver-plan.js'

const white='#f3faff', blue='#afc9da', amber='#ffd257', green='#71ebbb', red='#ff7967'
const constrain=(v,max)=>Math.max(0,Math.min(v,max))
function text(p,value,x,y,size,color=white,width=700,align='left',weight=680){
  p.font=weight+' '+size+'px Inter, sans-serif'
  p.fillStyle=color;p.textAlign=align;p.textBaseline='middle'
  p.fillText(value,x,y,width)
}
function line(p,x,y,x2,y2,width,color) {
  p.beginPath();p.moveTo(x,y);p.lineTo(x2,y2)
  p.strokeStyle=color;p.lineWidth=width;p.stroke()
}
function disk(p,x,y,r,color) {
  p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fillStyle=color;p.fill()
}
function fill(p,x,y,w,h,color) {
  p.fillStyle=color;p.fillRect(x,y,w,h)
}
function meters(d) {
  return Math.abs(d)>=1000 ? (Math.abs(d)/1000).toFixed(2).replace('.',',')+' km' : Math.round(Math.abs(d))+' m'
}

function status(sim) {
  if(sim.emergency)return ['Notbremsung',red]
  if(sim.missed)return ['Halt verpasst',red]
  if(sim.doorMode==='closing')return ['Türen schließen',amber]
  if(sim.doorMode==='opening')return ['Türen öffnen',amber]
  if(sim.doors>0)return [sim.partialRelease?'Teilfreigabe':'Türen offen',amber]
  if(sim.inZone)return ['Am Haltepunkt',green]
  if(sim.cue)return [sim.cue,amber]
  if(sim.auto)return ['Autopilot',green]
  if(sim.acc<-.22)return ['Bremsen',amber]
  if(sim.cruise)return ['Dauerfahrt',green]
  return [sim.free?'Freie Fahrt':sim.speed>.1?'Fahrt':'Fahrbereit',green]
}

function drawDriver(p,sim) {
  const speed=Math.round(sim.speed)
  const time=new Date(8*3600000+12*60000+timetableTime(sim)*1000)
  fill(p,0,0,720,288,'#0b1c2a')
  fill(p,0,0,288,288,'#152e40')
  text(p,'km/h',144,39,29,blue,260,'center')
  text(p,speed,144,132,108,speed>sim.limit?amber:white,255,'center')
  text(p,sim.partialRelease?'Teilfreigabe':sim.doorMode==='closed'?'Türen zu':sim.platformSide<0?'Tür links':'Tür rechts',144,224,29,sim.doors?amber:green,268,'center')
  fill(p,24,263,240,10,'#486479')
  fill(p,144,263,Math.sign(sim.acc)*constrain(Math.abs(sim.acc)/1.4,1)*118,10,sim.acc<0?amber:green)
  fill(p,142,258,4,19,white)
  line(p,296,16,296,271,2,'#36515f')
  fill(p,315,14,385,47,'#253f51')
  text(p,'LIMIT',329,38,23,blue)
  text(p,(sim.limitEstimated?'≈':'')+sim.limit,412,38,34,amber,100)
  text(p,time.toISOString().slice(11,19),685,38,27,white,167,'right')
  text(p,sim.next?'NÄCHSTER HALT'+(sim.platformRef?'   Gl. '+sim.platformRef:''):'ENDSTATION',320,89,22,blue)
  text(p,(sim.next||sim.here).name,319,128,40,white,384)
  const change=sim.nextLimit
  text(p,sim.next?meters(sim.remaining):'Ziel erreicht',319,179,35,amber,change?172:370)
  if(change){
    const lower=change.limit<sim.limit
    const value=(lower?'↓ ':'↑ ')+(change.estimated?'≈':'')+change.limit
    text(p,value+' in '+meters(Math.max(1,change.start-sim.s)),692,179,24,lower?amber:green,191,'right')
  }
  const [label,color]=status(sim)
  fill(p,316,214,386,59,'#172d3a')
  fill(p,316,214,8,59,color)
  disk(p,351,243,9,color)
  text(p,label,376,244,30,color,313)
}

function drawRoute(p,sim,branch,event) {
  const service=sim.service
  fill(p,0,0,472,270,'#0d1d2b')
  fill(p,0,0,472,64,'#243b4b')
  const paint=linePaint(sim.lineId)
  fill(p,8,7,82,50,service.rail?service.color:paint.fill)
  text(p,sim.lineId,49,33,36,paint.ink,70,'center',800)
  text(p,service.destination,107,34,32,white,348)
  // The countdown stays visible while a junction replaces the stop list.
  if(event){
    fill(p,0,64,472,48,'#152e40')
    text(p,event.departing?'Abfahrt':'Ankunft',20,89,24,blue,95)
    text(p,event.clock,122,89,26,white,125)
    text(p,event.text,452,89,32,event.late?red:amber,195,'right',760)
  }
  if(branch){
    const {index,options,title,distance,target}=branch
    const name=options[index]?.name||target
    if(event){
      text(p,title,20,137,27,blue,285)
      text(p,meters(distance),450,137,28,amber,130,'right')
    }else{
      text(p,'WEICHE',20,97,23,amber)
      text(p,meters(distance),450,97,28,amber,177,'right')
      text(p,title,20,136,28,blue,427)
    }
    fill(p,12,164,448,92,'#193d40')
    // Show the selected path, including junctions with more than two options.
    const n=options.length, step=Math.min(32,75/Math.max(1,n-1))
    for(let i=0;i<n;i++) {
      const x=65+step*(i-(n-1)/2)
      line(p,65,220,x,184,6,i===index?green:'#688891')
    }
    line(p,65,220,65,242,7,green)
    line(p,65,220,65+step*(index-(n-1)/2),184,7,green)
    text(p,'Fahrweg '+(index+1)+' / '+n,125,190,20,green)
    text(p,name,125,226,32,white,324)
    return
  }
  if(event){
    const stops=(sim.next?[sim.next,sim.call(2),sim.call(3)]:[sim.here]).filter(Boolean)
    line(p,35,139,35,139+(stops.length-1)*51,5,'#627e8c')
    for(let i=0;i<stops.length;i++){
      const y=139+i*51,color=i?white:amber
      const arrival=sim.schedule[stops[i].index]?.arrival
      if(!i)fill(p,58,y-22,406,45,'#293943')
      disk(p,35,y,i?9:13,color)
      if(i)disk(p,35,y,5,'#0d1d2b')
      text(p,stops[i].name,72,y+1,i?27:30,color,264)
      if(arrival!=null)text(p,preciseClock(arrival+sim.timetableOffset),455,y+1,25,color,108,'right')
    }
    return
  }
  const stops=[sim.here,sim.next,sim.call(2),sim.call(3)].filter(Boolean)
  line(p,35,94,35,94+(stops.length-1)*49,5,'#627e8c')
  for(let i=0;i<stops.length;i++){
    const y=94+i*49
    const active=sim.next?i===1:i===0
    const color=active?amber:i===0?'#95b0c1':white
    if(active)fill(p,58,y-21,400,44,'#293943')
    disk(p,35,y,active?13:9,color)
    if(!active)disk(p,35,y,5,'#0d1d2b')
    text(p,stops[i].name,72,y+1,active?30:27,color,377)
  }
}

function display(g,material,x,y,w,h,texture){
  const b=new Parts()
  b.bezel(x,y,-.014,w+.055,h+.061,.024,.009,seal,rubber)
  b.bezel(x,y,.007,w+.045,h+.052,.009,.006,0x293039,powder)
  b.studs(x,y,.016,w+.023,h+.03,.003)
  b.bezel(x,y,.015,w+.008,h+.008,.004,.003,seal,rubber)
  b.box(x-w*.5+.018,y-h*.5-.014,.017,.008,.003,.001,0x72ffa9,lit)
  b.mesh(material,g)
  texture.minFilter=T.LinearMipmapNearestFilter
  decal(g,texture,[x,y,.0195],w,h,0,0,false)
}

function speedometer(root,material){
  const g=mount(root,-.065,.032,0),b=new Parts()
  b.turn(0,0,0,[[0,.079],[.005,.081],[.012,.079]],ink,rubber,56)
  b.turn(0,0,.011,[[0,.078],[.005,.076],[.006,.074]],alloy,steel,56)
  b.turn(0,0,.016,[[0,.075],[.005,.073],[.006,.071]],seal,rubber,56)
  const dial=canvas(512,512,()=>{})
  decal(g,dial,[0,0,.0224],.14,.14,0)
  const n=new Parts(),needle=mount(g,0,0,.0235)
  n.bar([-.014,0,0],[.062,0,0],.0032,0xfbf3de,lit,8,.001)
  n.mesh(material,needle)
  b.turn(0,0,.025,[[0,.01],[.004,.009],[.005,.006]],ink,enamel,24)
  for(const [x,c,m] of [[-.055,0x55efba,ready],[0,0xffbd3b,doors],[.055,0xff6642,braking]]){
    b.bezel(x,-.073,.003,.028,.011,.005,.004,seal,rubber)
    b.bezel(x,-.073,.008,.021,.006,.003,.002,c,m)
  }
  b.mesh(material,g)
  let last
  return sim=>{
    const max=sim.maxSpeed>160?320:sim.maxSpeed>120?160:sim.maxSpeed>80?120:100
    const a=v=>Math.PI*(.75+1.5*constrain(v/max,1))
    if(max!==last){
      const p=dial.image.getContext('2d')
      p.clearRect(0,0,512,512)
      const glass=p.createLinearGradient(0,0,190,490)
      glass.addColorStop(0,'#444a4f');glass.addColorStop(.52,'#1d2024');glass.addColorStop(1,'#0f1216')
      disk(p,256,256,256,glass)
      const step=max===320?40:max===160?20:10
      for(let i=0;i<=max/step*5;i++){
        const v=i*step/5,c=Math.cos(a(v)),s=Math.sin(a(v)),r=i%5?218:198
        line(p,256+c*r,256+s*r,256+c*238,256+s*238,i%5?3:6,white)
        if(i%5===0)text(p,v,256+c*165,256+s*165,35,white,72,'center')
      }
      text(p,'km/h',256,331,28,white,120,'center')
      text(p,'V',256,182,23,blue,45,'center')
      dial.needsUpdate=true
      last=max
    }
    needle.rotation.z=-a(sim.speed)
  }
}

function diagnostics(p,sim,model){
  fill(p,0,0,640,420,'#11262d')
  fill(p,0,0,640,70,'#294c58')
  text(p,model,26,34,32,white,226)
  text(p,'Fahrzeugstatus',614,34,28,white,315,'right')
  text(p,'Türen',26,115,29,blue)
  text(p,status(sim)[0],615,115,30,status(sim)[1],380,'right')
  const side=sim.platformSide<0?-1:1
  const n=coupledVehicle(sim.service)?2:1
  for(let i=0;i<n;i++){
    const x=28+i*585/n,w=585/n-8
    fill(p,x,172,w,70,'#59747b')
    fill(p,x+5,177,w-10,60,'#193d45')
  }
  const carLength=vehicleLength(sim.service)
  for(const [i,s] of doorCentersFor(sim.service).entries()){
    const x=28+577*s/carLength,w=20/n
    for(const d of [-1,1]){
      const open=sim.doors&&side===d&&(sim.doorMask&(1<<i))
      fill(p,x-w,d===-1?163:233,w*2,18,open?amber:green)
    }
  }
  for(const [i,name,value] of [[0,'Bremsdruck',(sim.speed<.2?2.9:constrain(-sim.acc*2.35,5.6)).toFixed(1)+' bar'],
    [1,'Antrieb',sim.acc>0?'Zugkraft':sim.acc<-.22?'Bremsen':'Bereit'],
    [2,'Wischer',sim.wiper===1?'Ein':sim.wiper===-1?'Aus':'Auto']]){
    text(p,name,26+i*205,315,25,blue,188)
    text(p,value,26+i*205,367,32,white,182)
  }
}

export function instruments(root,material,desk,add,model){
  const driver=canvas(720,288,()=>{}),route=canvas(472,270,()=>{})
  display(desk,material,-.445,0,.226,.121,driver)
  display(desk,material,.443,.026,.222,.133,route)
  add(desk,'focus','Pultansicht wechseln · D',-.445,0,.02,.225,.124)
  add(desk,'map','Fahrplan und Netz · L',.443,.026,.02,.223,.134)
  const plate=canvas(560,70,p=>{
    p.fillStyle='#24282c';p.fillRect(0,0,560,70)
    text(p,model,18,36,39,white,239)
    text(p,'FÜHRERSTAND  1',542,36,28,blue,260,'right')
  })
  decal(desk,plate,[-.445,-.113,-.012],.224,.028,0,0,false)
  const side=mount(root,.722,-.465,-.735,-.61,-.87)
  const aux=canvas(640,420,()=>{})
  const b=new Parts()
  b.bezel(0,-.17,-.144,.424,.67,.124,.012,0x677579,powder)
  b.bezel(0,0,-.025,.429,.299,.009,.007,0x12161a,powder)
  b.bezel(0,.15,-.151,.45,.016,.224,.005,0x929fa4,powder)
  b.mesh(material,side)
  display(side,material,0,0,.344,.224,aux)
  add(side,'settings','Einstellungen',0,0,.02,.345,.224)
  const gauge=speedometer(desk,material)
  add(desk,'focus','Pultansicht wechseln · D',-.065,.032,.025,.146,.146)
  let lastTime=-1,previous,service,lastStatus,routeKey
  return sim=>{
    gauge(sim)
    const state=[sim.doorMode,sim.emergency,sim.auto,sim.free,sim.cruise,sim.cue,sim.current,sim.wiper,sim.limit,sim.limitEstimated,sim.night].join('|')
    const change=sim!==previous||service!==sim.service
    if(change||state!==lastStatus||sim.time<lastTime||sim.time-lastTime>=.083){
      drawDriver(driver.image.getContext('2d'),sim)
      diagnostics(aux.image.getContext('2d'),sim,model)
      aux.needsUpdate=driver.needsUpdate=true
      lastTime=sim.time;previous=sim;service=sim.service;lastStatus=state
    }
    // On a scheduled run, show the stops until the branch is on this leg.
    // In free mode the current switch selection is always available.
    const upcoming=sim.switchInfo
    const branch=sim.free||upcoming?.distance<=sim.remaining?upcoming:null
    const event=eventStatus(sim)
    const key=[sim.lineId,sim.current,sim.free,event?.departing,event?.clock,event?.text,
      ...(branch?[branch.title,branch.index,branch.target,meters(branch.distance)]:[])].join('|')
    if(change||routeKey!==key){
      drawRoute(route.image.getContext('2d'),sim,branch,event)
      route.needsUpdate=true;routeKey=key
    }
  }
}
