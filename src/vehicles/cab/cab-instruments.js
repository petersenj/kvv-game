import {doorCentersFor,vehicleLength,coupledVehicle} from '../vehicle-layout.js'
import {linePaint} from '../../network/line-colors.js'
import * as T from 'three'
import { canvas, decal } from '../../rendering/geometry.js'
import { Parts, mount, ink, seal, alloy, steel, rubber, enamel, powder, lit, doors, ready, braking } from './cab-parts.js'
import { preciseClock, timetableTime } from '../../simulation/timetable.js'
import { eventStatus } from '../../simulation/driver-plan.js'
import { createRefresh } from './cab-refresh.js'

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

// A view has everything that a display shows. Drawing uses nothing else, so an
// unchanged view never needs another upload.
export function driverView(sim) {
  const speed=Math.round(sim.speed),change=sim.nextLimit
  const [label,color]=status(sim)
  const view={
    speed,fast:speed>sim.limit,limit:(sim.limitEstimated?'≈':'')+sim.limit,
    doors:sim.partialRelease?'Teilfreigabe':sim.doorMode==='closed'?'Türen zu':sim.platformSide<0?'Tür links':'Tür rechts',
    open:!!sim.doors,
    // Steps of a few pixels hide the small fluctuations of the acceleration.
    effort:Math.sign(sim.acc)*Math.round(constrain(Math.abs(sim.acc)/1.4,1)*20)/20||0,
    time:new Date(8*3600000+12*60000+timetableTime(sim)*1000).toISOString().slice(11,19),
    heading:sim.next?'NÄCHSTER HALT'+(sim.platformRef?'   Gl. '+sim.platformRef:''):'ENDSTATION',
    stop:(sim.next||sim.here).name,
    distance:sim.next?meters(sim.remaining):'Ziel erreicht',
    change:change&&{lower:change.limit<sim.limit,
      text:(change.limit<sim.limit?'↓ ':'↑ ')+(change.estimated?'≈':'')+change.limit+' in '+meters(Math.max(1,change.start-sim.s))},
    label,color
  }
  return {...view,urgent:[label,view.doors,view.open,view.limit,view.stop].join('|')}
}

function drawDriver(p,view) {
  fill(p,0,0,720,288,'#0b1c2a')
  fill(p,0,0,288,288,'#152e40')
  text(p,'km/h',144,39,29,blue,260,'center')
  text(p,view.speed,144,132,108,view.fast?amber:white,255,'center')
  text(p,view.doors,144,224,29,view.open?amber:green,268,'center')
  fill(p,24,263,240,10,'#486479')
  fill(p,144,263,view.effort*118,10,view.effort<0?amber:green)
  fill(p,142,258,4,19,white)
  line(p,296,16,296,271,2,'#36515f')
  fill(p,315,14,385,47,'#253f51')
  text(p,'LIMIT',329,38,23,blue)
  text(p,view.limit,412,38,34,amber,100)
  text(p,view.time,685,38,27,white,167,'right')
  text(p,view.heading,320,89,22,blue)
  text(p,view.stop,319,128,40,white,384)
  text(p,view.distance,319,179,35,amber,view.change?172:370)
  if(view.change)text(p,view.change.text,692,179,24,view.change.lower?amber:green,191,'right')
  fill(p,316,214,386,59,'#172d3a')
  fill(p,316,214,8,59,view.color)
  disk(p,351,243,9,view.color)
  text(p,view.label,376,244,30,view.color,313)
}

export function routeView(sim,branch,event) {
  const {service,lineId}=sim,{destination}=service,paint=linePaint(lineId)
  const line={lineId,destination,fill:service.rail?service.color:paint.fill,ink:paint.ink,
    event:event&&{departing:event.departing,late:event.late,clock:event.clock,text:event.text}}
  const urgent=[lineId,destination,event?.departing,event?.late,event?.clock]
  if(branch){
    const {index,options,title,distance,target}=branch
    const name=options[index]?.name||target
    return {...line,branch:{index,count:options.length,title,name,distance:meters(distance)},
      urgent:[...urgent,title,index,name].join('|')}
  }
  // With a timetable the list starts at the next stop and has arrival times.
  const calls=event?(sim.next?[sim.next,sim.call(2),sim.call(3)]:[sim.here]):[sim.here,sim.next,sim.call(2),sim.call(3)]
  const stops=calls.filter(Boolean).map(stop=>{
    const arrival=event?sim.schedule[stop.index]?.arrival:null
    return {name:stop.name,clock:arrival==null?null:preciseClock(arrival+sim.timetableOffset)}
  })
  return {...line,stops,next:!!sim.next,urgent:[...urgent,...stops.map(stop=>stop.name)].join('|')}
}

function drawRoute(p,view) {
  const {branch,stops,event}=view
  fill(p,0,0,472,270,'#0d1d2b')
  fill(p,0,0,472,64,'#243b4b')
  fill(p,8,7,82,50,view.fill)
  text(p,view.lineId,49,33,36,view.ink,70,'center',800)
  text(p,view.destination,107,34,32,white,348)
  // The countdown stays visible while a junction replaces the stop list.
  if(event){
    fill(p,0,64,472,48,'#152e40')
    text(p,event.departing?'Abfahrt':'Ankunft',20,89,24,blue,95)
    text(p,event.clock,122,89,26,white,125)
    text(p,event.text,452,89,32,event.late?red:amber,195,'right',760)
  }
  if(branch){
    const {index,count:n,title,name,distance}=branch
    if(event){
      text(p,title,20,137,27,blue,285)
      text(p,distance,450,137,28,amber,130,'right')
    }else{
      text(p,'WEICHE',20,97,23,amber)
      text(p,distance,450,97,28,amber,177,'right')
      text(p,title,20,136,28,blue,427)
    }
    fill(p,12,164,448,92,'#193d40')
    // Show the selected path, including junctions with more than two options.
    const step=Math.min(32,75/Math.max(1,n-1))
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
    line(p,35,139,35,139+(stops.length-1)*51,5,'#627e8c')
    for(let i=0;i<stops.length;i++){
      const y=139+i*51,color=i?white:amber
      if(!i)fill(p,58,y-22,406,45,'#293943')
      disk(p,35,y,i?9:13,color)
      if(i)disk(p,35,y,5,'#0d1d2b')
      text(p,stops[i].name,72,y+1,i?27:30,color,264)
      if(stops[i].clock)text(p,stops[i].clock,455,y+1,25,color,108,'right')
    }
    return
  }
  line(p,35,94,35,94+(stops.length-1)*49,5,'#627e8c')
  for(let i=0;i<stops.length;i++){
    const y=94+i*49
    const active=view.next?i===1:i===0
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
  // Uploading a canvas to an sRGB texture is several times slower in Chrome.
  // Keep the plain bytes and let the shader decode them, as for a video.
  texture.colorSpace=T.NoColorSpace
  decal(g,texture,[x,y,.0195],w,h,0,0,false).material.defines={DECODE_VIDEO_TEXTURE:''}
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

export function statusView(sim){
  const side=sim.platformSide<0?-1:1,units=coupledVehicle(sim.service)?2:1
  const [label,color]=status(sim)
  const doors=doorCentersFor(sim.service).map((s,i)=>[-1,1].map(d=>!!sim.doors&&side===d&&!!(sim.doorMask&(1<<i))))
  return {
    label,color,units,doors,at:doorCentersFor(sim.service).map(s=>s/vehicleLength(sim.service)),
    values:[['Bremsdruck',(sim.speed<.2?2.9:constrain(-sim.acc*2.35,5.6)).toFixed(1)+' bar'],
      ['Antrieb',sim.acc>0?'Zugkraft':sim.acc<-.22?'Bremsen':'Bereit'],
      ['Wischer',sim.wiper===1?'Ein':sim.wiper===-1?'Aus':'Auto']],
    urgent:[label,doors,sim.wiper].join('|')
  }
}

function drawStatus(p,view,model){
  fill(p,0,0,640,420,'#11262d')
  fill(p,0,0,640,70,'#294c58')
  text(p,model,26,34,32,white,226)
  text(p,'Fahrzeugstatus',614,34,28,white,315,'right')
  text(p,'Türen',26,115,29,blue)
  text(p,view.label,615,115,30,view.color,380,'right')
  const n=view.units
  for(let i=0;i<n;i++){
    const x=28+i*585/n,w=585/n-8
    fill(p,x,172,w,70,'#59747b')
    fill(p,x+5,177,w-10,60,'#193d45')
  }
  for(const [i,open] of view.doors.entries()){
    const x=28+577*view.at[i],w=20/n
    for(const k of [0,1])fill(p,x-w,k?233:163,w*2,18,open[k]?amber:green)
  }
  for(const [i,[name,value]] of view.values.entries()){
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
  // The needle moves in every frame. The figures next to it change four times
  // per second, the route twice and the vehicle status once.
  const screens=[[driver,drawDriver],[route,drawRoute],[aux,(p,view)=>drawStatus(p,view,model)]]
  const refresh=createRefresh([250,500,1000])
  let lastTime,previous,service
  return (sim,scale=1,now=performance.now())=>{
    gauge(sim)
    // On a scheduled run, show the stops until the branch is on this leg.
    // In free mode the current switch selection is always available.
    const upcoming=sim.switchInfo
    const branch=sim.free||upcoming?.distance<=sim.remaining?upcoming:null
    const views=[driverView(sim),routeView(sim,branch,eventStatus(sim)),statusView(sim)]
    const change=sim!==previous||service!==sim.service||sim.time<lastTime
    lastTime=sim.time;previous=sim;service=sim.service
    for(const i of refresh(views,now,scale,change)){
      const [texture,draw]=screens[i]
      draw(texture.image.getContext('2d'),views[i])
      texture.needsUpdate=true
    }
  }
}
