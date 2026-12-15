import {linePaint} from './line-colors.js'
import * as T from 'three'
import { canvas, decal } from './geometry.js'
import { Parts, mount, ink, seal, trim, alloy, steel, rubber, enamel, powder, lit, doors, ready, braking } from './cab-parts.js'
import { timetableTime } from './timetable.js'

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
  const max=sim.maxSpeed>160 || sim.speed>160 || sim.limit>160 ? 320 : sim.free || sim.speed>80 || sim.limit>80 ? 160 : 80
  const over=speed>sim.limit+1
  const time=new Date(8*3600000+12*60000+timetableTime(sim)*1000)
  const face=p.createLinearGradient(0,0,150,300)
  face.addColorStop(0,'#1c303d');face.addColorStop(1,'#06101a')
  fill(p,0,0,720,288,face)
  // The target marker is independent of the current speed and of the scale.
  const a=v=>Math.PI*(.773+1.454*constrain(v/max,1))
  const arc=(end,color)=>{
    p.beginPath();p.arc(142,150,124,a(0),a(end))
    p.strokeStyle=color;p.lineWidth=9;p.stroke()
  }
  arc(max,'#395262');arc(sim.speed,over?amber:'#68dfc4')
  for(let i=0;i<=40;i++) {
    const t=a(max*i/40),c=Math.cos(t),s=Math.sin(t)
    const major=i%5===0, r=major?96:105
    line(p,142+c*r,150+s*r,142+c*114,150+s*114,major?4:2.6,major?white:blue)
    if(i%10===0)text(p,i/40*max,142+c*83,151+s*83,19,blue,40,'center')
  }
  for(const [v,col] of [[sim.limit,amber],[sim.speed,white]]){
    const c=Math.cos(a(v)),s=Math.sin(a(v))
    line(p,142+c*101,150+s*101,142+c*137,150+s*137,7,col)
  }
  text(p,speed,142,146,speed>=100?64:77,over?amber:white,127,'center',760)
  text(p,'km/h',142,202,25,blue,100,'center')
  // An effort bar with a fixed centre detent. Left is braking.
  fill(p,65,257,154,10,'#314450')
  fill(p,142,257,Math.sign(sim.acc)*constrain(Math.abs(sim.acc)/1.4,1)*77,10,sim.acc<0?amber:green)
  fill(p,140,251,4,22,white)
  line(p,296,16,296,271,2,'#36515f')
  fill(p,315,14,385,47,'#253f51')
  text(p,'LIMIT',329,38,23,blue)
  text(p,(sim.limitEstimated?'≈':'')+sim.limit,412,38,34,amber,100)
  text(p,time.toISOString().slice(11,19),685,38,27,white,167,'right')
  text(p,sim.next?'NÄCHSTER HALT':'ENDSTATION',320,89,22,blue)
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

function drawRoute(p,sim,branch) {
  const service=sim.service
  fill(p,0,0,472,270,'#0d1d2b')
  fill(p,0,0,472,64,'#243b4b')
  fill(p,8,7,82,50,service.color||amber)
  text(p,service.id,49,33,36,linePaint(service.id).ink,70,'center',800)
  text(p,service.destination,107,34,32,white,348)
  if(branch){
    const {index,options,title,distance,target}=branch
    const name=options[index]?.name||target
    text(p,'WEICHE',20,97,23,amber)
    text(p,meters(distance),450,97,28,amber,177,'right')
    text(p,title,20,136,28,blue,427)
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

// The display is recessed into a rubber gasket. Each key has a distinct cap,
// an inset base and a narrow printed bar on the crown.
function display(root,material,x,y,z,yaw,w,h,texture){
  const g=mount(root,x,y,z,-.237,yaw), b=new Parts()
  b.bezel(0,-.013,-.118,w+.093,h+.086,.102,.03,trim,powder,.015)
  b.bezel(0,0,-.027,w+.083,h+.067,.028,.022,seal,rubber)
  b.bezel(0,0,-.013,w+.075,h+.059,.024,.016,0x29343b,powder)
  b.bezel(0,0,.009,w+.024,h+.023,.006,.009,seal,rubber)
  b.studs(0,0,.011,w+.047,h+.032,.0038)
  for(const d of [-1,1]){
    for(let i=0;i<5;i++){
      const cx=d*(w*.5+.024),cy=h*(i-2)/4.92
      b.bezel(cx,cy,.011,.021,.027,.005,.004,seal,rubber)
      b.bezel(cx,cy,.014,.017,.024,.006,.003,0x59666e,powder)
      b.box(cx,cy,.0204,.0076,.002,.001,0xafbbc2,enamel)
    }
  }
  b.box(-w*.5+.016,-h*.5-.02,.012,.014,.004,.003,0x70ebb5,lit)
  b.box(-w*.5+.04,-h*.5-.02,.012,.011,.004,.003,0xffcd48,doors)
  b.mesh(material,g)
  texture.minFilter=T.LinearMipmapNearestFilter
  decal(g,texture,[0,0,.0158],w,h,0,0,false)
}

function pressureGauge(root,material){
  const g=mount(root,-.494,-.33,-1.194,-.235,.262),b=new Parts()
  b.bezel(0,-.011,-.11,.255,.296,.1,.036,trim,powder,.015)
  b.bezel(0,0,-.023,.238,.263,.03,.021,ink,rubber)
  b.bezel(0,0,.003,.224,.254,.01,.017,0x374349,powder)
  b.studs(0,0,.013,.199,.225)
  b.turn(0,.009,.012,[[0,.106],[.009,.105],[.016,.098]],seal,rubber,56)
  b.turn(0,.009,.026,[[0,.101],[.004,.1],[.006,.095]],alloy,steel,56)
  b.turn(0,.009,.031,[[0,.096],[.004,.096],[.008,.089]],ink,rubber,56)
  const face=canvas(320,320,p=>{
    const col=p.createLinearGradient(120,0,200,320)
    col.addColorStop(0,'#243443');col.addColorStop(1,'#090f14')
    disk(p,160,160,159,col)
    for(let i=0;i<=50;i++){
      const a=Math.PI*(.75+1.5*i/50),c=Math.cos(a),s=Math.sin(a)
      const r=i%5?132:122
      line(p,160+c*r,160+s*r,160+c*144,160+s*144,i%5?2.4:5,i>45?red:white)
      if(i%5===0)text(p,i/5,160+c*101,161+s*101,26,white,42,'center')
    }
    text(p,'bar',160,93,22,blue,90,'center')
    text(p,'DRUCK',160,237,19,blue,130,'center')
    const highlight=p.createLinearGradient(90,60,158,168)
    highlight.addColorStop(0,'#8facc119');highlight.addColorStop(1,'#7eb0c500')
    disk(p,160,160,154,highlight)
  })
  decal(g,face,[0,.009,.0398],.176,.176,0)
  // Fixed supply pointer and a simulated brake line linked to deceleration.
  b.bar([-.009,0,.041],[.064,.043,.041],.0032,0xff6952,lit,8,.0012)
  b.turn(0,.009,.043,[[0,.012],[.004,.012],[.006,.009]],alloy,steel,18)
  b.turn(0,.009,.048,[[0,.007],[.003,.006]],ink,enamel,16)
  for(const [x,color,source] of [[-.057,0x55efba,ready],[0,0xffbd3b,doors],[.057,0xff6642,braking]]){
    b.bezel(x,-.107,.013,.045,.02,.005,.004,seal,rubber)
    b.bezel(x,-.107,.017,.035,.01,.003,.003,color,source)
  }
  b.mesh(material,g)
  const needle=mount(g,0,.009,.044),n=new Parts()
  n.bar([-.017,0,0],[.078,0,0],.0033,0xf5f8ee,lit,8,.0014)
  n.mesh(material,needle)
  return sim=>{
    const pressure=sim.speed<.2?2.9:constrain(-sim.acc*2.35,5.6)
    needle.rotation.z=Math.PI*(1.25-.15*pressure)
  }
}

export function instruments(root,material){
  const driver=canvas(720,288,()=>{}),route=canvas(472,270,()=>{})
  display(root,material,-.048,-.325,-1.226,0,.546,.218,driver)
  display(root,material,.49,-.328,-1.197,-.282,.349,.2,route)
  const gauge=pressureGauge(root,material)
  let lastTime=-1,previous,service,lastStatus,routeKey
  return sim=>{
    gauge(sim)
    const state=[sim.doorMode,sim.emergency,sim.auto,sim.free,sim.cruise,sim.cue,sim.current,sim.limit,sim.limitEstimated,sim.night].join('|')
    const change=sim!==previous||service!==sim.service
    if(change||state!==lastStatus||sim.time<lastTime||sim.time-lastTime>=.083){
      drawDriver(driver.image.getContext('2d'),sim)
      driver.needsUpdate=true
      lastTime=sim.time;previous=sim;service=sim.service;lastStatus=state
    }
    // On a scheduled run, show the stops until the branch is on this leg.
    // In free mode the current switch selection is always available.
    const upcoming=sim.switchInfo
    const branch=sim.free||upcoming?.distance<=sim.remaining?upcoming:null
    const key=branch?[branch.title,branch.index,branch.target,meters(branch.distance)].join('|'):sim.current+'/'+sim.free
    if(change||routeKey!==key){
      drawRoute(route.image.getContext('2d'),sim,branch)
      route.needsUpdate=true;routeKey=key
    }
  }
}
