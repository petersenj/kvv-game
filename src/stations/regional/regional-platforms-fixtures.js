import * as T from 'three'
import { Batch, S, canvas } from '../../rendering/geometry.js'
import { kiosk, makeSigns, stationClock } from '../../rendering/signage.js'
import { departureRows,hasDeparted,scheduledDepartures,timetableClock,timetableDate,timetableTime } from '../../simulation/timetable.js'
import { linePaint } from '../../network/line-colors.js'
import { roofProfile } from './regional-platforms-structures.js'
import { hasProfile } from './platform-profile.js'
import { slabHeight } from './regional-platform-grade.js'
import { locator,wayfindingMap } from './regional-wayfinding-map.js'
import network from '../../data/network-data.json' with {type:'json'}

const steel=0x9ca8af, graphite=0x384855, blue=0x123774, white=0xf5f8f2
const sides=[-1,1], halfTurn=Math.PI, across=Math.PI/2

// Each station owns its textures. Pack all fixed signs, including the two
// different reading directions on an island, into one material and draw call.
function* signSheet(root,faces,dynamic=false) {
  if(!faces.length)return
  const art=new Map(faces.map(f=>[f.key,f]))
  const width=dynamic?(art.size>16?1536:768):1024
  let x=0,y=0,row=0
  for(const item of [...art.values()].sort((a,b)=>b.h-a.h)){
    if(x+item.w>width){y+=row;x=0;row=0}
    item.u=x;item.v=y
    x+=item.w;row=Math.max(row,item.h)
  }
  const height=y+row
  const paint=(g,entry,sim)=>{
    g.save()
    g.translate(entry.u,entry.v)
    entry.draw(g,entry.w,entry.h,sim)
    g.restore()
  }
  const map=canvas(width,height,()=>{})
  for(const entry of art.values()){
    paint(map.image.getContext('2d'),entry)
    yield
  }
  const pos=[],uv=[],idx=[]
  for(const face of faces){
    const {u,v,w,h}=art.get(face.key)
    const [x,y,z]=face.p,dx=Math.cos(face.a)*face.width*.5,dz=-Math.sin(face.a)*face.width*.5,dy=face.height*.5
    const start=pos.length/3
    pos.push(x-dx,y-dy,z-dz,x+dx,y-dy,z+dz,x+dx,y+dy,z+dz,x-dx,y+dy,z-dz)
    // Inset the UVs so the colour from the next board stays out of the rim.
    const l=(u+3)/width,r=(u+w-3)/width,t=1-(v+3)/height,b=1-(v+h-3)/height
    uv.push(l,b,r,b,r,t,l,t)
    idx.push(start,start+1,start+2,start,start+2,start+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(idx)
  root.add(new T.Mesh(geo,new T.MeshBasicMaterial({map})))
  if(dynamic)return sim=>{
    for(const entry of art.values())paint(map.image.getContext('2d'),entry,sim)
    map.needsUpdate=true
  }
}

function stationName(name) {
  return {key:'name/'+name,w:1024,h:160,draw(g,w,h){
    g.fillStyle='#0a3172';g.fillRect(0,0,w,h)
    g.fillStyle='#f8fbff';g.font='650 106px Inter, sans-serif'
    g.textAlign='center';g.textBaseline='middle'
    const split=[...name.matchAll(/[ /-]/g)].map(m=>m.index+1)
      .sort((a,b)=>Math.abs(a-name.length/2)-Math.abs(b-name.length/2))[0]
    if(split && g.measureText(name).width>1460){
      g.font='640 64px Inter, sans-serif'
      g.fillText(name.slice(0,split).trim(),w/2,47,w-68)
      g.fillText(name.slice(split).trim(),w/2,114,w-68)
    }else g.fillText(name,w/2,h/2+2,w-68)
  }}
}

function numbers(left,right) {
  return {key:'tracks/'+left+'/'+right,w:336,h:144,draw(g,w,h){
    g.fillStyle='#0a3172';g.fillRect(0,0,w,h)
    g.fillStyle='#f8fbff';g.strokeStyle=g.fillStyle
    g.font='675 111px Inter, sans-serif'
    g.textAlign='center';g.textBaseline='middle'
    const both=left && right
    for(const d of sides){
      const ref=d===-1?left:right
      if(!ref)continue
      g.fillText(ref,w/2+d*(both?57:-26),h/2+4,both?92:184)
      g.save();g.translate(w/2+d*(both?131:97),h/2);g.scale(d,1)
      g.lineWidth=9;g.beginPath();g.moveTo(-21,0);g.lineTo(20,0)
      g.moveTo(0,-21);g.lineTo(21,0);g.lineTo(0,21);g.stroke();g.restore()
    }
    if(both){g.fillStyle='#7690b6';g.fillRect(w/2-1,18,2,h-36)}
  }}
}

function square(ref){
  return {key:'square/'+ref,w:192,h:192,draw(g,w,h){
    g.fillStyle='#0a2b62';g.fillRect(0,0,w,h)
    g.fillStyle='#f6f9ff';g.font='535 164px Inter, sans-serif'
    g.textAlign='center';g.textBaseline='middle'
    g.fillText(ref,w/2,h/2+4,w-27)
  }}
}

// A stair and arrow share the yellow corner of the wayfinding panel.
// Only advertise transfers whose stairs join the same mapped passage.
function stairsIcon(g,up,direction){
  g.save()
  g.translate(13,15)
  if(up){g.translate(0,98);g.scale(1,-1)}
  if(direction<0){g.translate(102,0);g.scale(-1,1)}
  g.strokeStyle='#152438';g.lineWidth=7;g.lineJoin='miter'
  g.beginPath()
  g.moveTo(6,47)
  for(let i=0;i<4;i++){g.lineTo(22+i*16,47+i*13);g.lineTo(22+i*16,60+i*13)}
  g.lineTo(94,99)
  g.stroke()
  g.lineWidth=10
  g.beginPath()
  if(direction){
    g.moveTo(25,27);g.lineTo(87,27)
    g.moveTo(64,4);g.lineTo(87,27);g.lineTo(64,50)
  }else{
    g.moveTo(32,5);g.lineTo(85,57)
    g.moveTo(85,16);g.lineTo(85,57);g.lineTo(44,57)
  }
  g.stroke()
  g.restore()
}
function exitPanel(up,transfer='',direction=0){
  return {key:'exit/'+up+'/'+transfer+'/'+direction,w:512,h:128,draw(g,w,h){
    g.fillStyle='#0a3172';g.fillRect(0,0,w,h)
    g.fillStyle='#ffcf33';g.fillRect(0,0,128,h)
    stairsIcon(g,up,direction)
    g.fillStyle='white';g.font=transfer?'670 58px Inter':'640 76px Inter'
    g.fillText('Ausgang',149,transfer?58:88,w-174)
    if(transfer){
      g.font='580 38px Inter'
      g.fillText((transfer.includes('–')||transfer.includes(',')?'Gleise ':'Gleis ')+transfer,150,106,w-172)
    }
  }}
}
const overpass=exitPanel(true)

// Some signs carry both a track code and a section letter (4D), others
// only the section. Keep those two parts visually distinct at eye level.
function section(text,ref){
  const pair=/^(\d+)([A-Z])$/.exec(text)
  const number=pair?.[1]||ref,letter=pair?.[2]||text
  return {key:'section/'+text+'/'+number,w:192,h:192,draw(g,w,h){
    g.fillStyle='#f0f3f5';g.fillRect(0,0,w,h)
    g.lineWidth=6;g.strokeStyle='#19366a';g.strokeRect(7,7,w-14,h-14)
    g.fillStyle='#16396e';g.font='680 148px Inter'
    g.textAlign='center';g.textBaseline='middle'
    if(number){
      g.fillRect(7,7,79,h-14)
      g.fillText(letter,135,102,79)
      g.fillStyle='white';g.font='650 118px Inter'
      g.fillText(number,47,101,63)
    }else g.fillText(letter,w/2,h/2+5,w-43)
  }}
}

const liftSign={key:'lift',w:320,h:76,draw(g,w,h){
  g.fillStyle='#11326b';g.fillRect(0,0,w,h)
  g.fillStyle='#f9fbfc';g.font='635 51px Inter'
  g.fillText('Aufzug',107,55,w-120)
  g.lineWidth=4;g.strokeStyle='#f5fbff'
  for(const [x,d] of [[24,-1],[51,1]]){
    g.beginPath();g.moveTo(x,38-d*22);g.lineTo(x,38+d*22)
    g.moveTo(x-9,38+d*12);g.lineTo(x,38+d*22);g.lineTo(x+9,38+d*12);g.stroke()
  }
  g.strokeRect(67,14,30,49)
  g.beginPath();g.arc(82,25,4,0,2*Math.PI);g.fill()
  g.fillRect(76,31,12,13)
  for(const x of [77,84])g.fillRect(x,42,4,14)
}}

// A numbered secondary platform can show its own scheduled service. When
// GTFS gives no track number, the direction is known only on the active
// platform. Keep such follow-up entries explicitly unnumbered.
function regionalBoard({name,ref='',blue,inactive,route,stop}){
  return {key:'board/'+ref+'/'+blue+'/'+inactive,w:768,h:224,draw(g,w,h,sim={}){
    const service=inactive?null:sim.service||route
    const rows=inactive&&!ref?[]:departureRows(service,false,stop,ref,sim)
    const light=blue?'#f2f7ff':'#ffd072',dim=blue?'#b0c9ec':'#d99e49'
    g.fillStyle=blue?'#0c3477':'#101b25';g.fillRect(0,0,w,h)
    g.textAlign='left';g.fillStyle=light
    if(!rows.length){
      const inset=ref?148:26
      if(ref){
        g.fillStyle='#ebf2fa';g.fillRect(9,9,119,h-18)
        g.fillStyle='#12376d';g.textAlign='center'
        g.font='640 31px Inter';g.fillText('Gleis',68,58,98)
        g.font='660 97px Inter';g.fillText(ref,68,168,104)
      }
      g.textAlign='left';g.fillStyle=light;g.font='680 66px Barlow'
      g.fillText(name,inset,98,w-inset-19)
      g.fillStyle=dim;g.fillRect(inset,119,w-inset-20,2)
      g.font='515 39px Inter';g.fillText('Fahrplan siehe Aushang',inset,184,w-inset-20)
      return
    }
    const first=rows[0],track=first.ref?'Gleis '+first.ref:''
    g.font='650 70px Barlow'
    g.fillText(first.line,20,74,112)
    g.fillText(first.target,142,74,442)
    g.textAlign='right';g.fillText(first.when,w-19,74,146)
    g.fillStyle=dim;g.fillRect(19,91,w-38,2)
    g.textAlign='left';g.font='590 32px Inter'
    g.fillText(track,20,132,180)
    g.fillText('Plan '+timetableClock(timetableTime(sim)),w-220,132,202)
    if(rows.length===1){
      const next=service?.stops?.[stop.index+1]
      const text=first.own&&next?'Nächster Halt   '+next.name:'Weitere Fahrten siehe Aushang'
      g.font='570 44px Barlow';g.fillStyle=light;g.fillText(text,20,198,w-39)
    }else{
      const next=rows[1]
      g.fillStyle=light;g.font='580 51px Barlow'
      g.fillText(next.line,20,198,103)
      g.fillText(next.target,141,198,348)
      if(next.ref)g.fillText('Gl. '+next.ref,505,198,110)
      g.textAlign='right';g.fillText(next.when,w-19,198,122)
    }
    if(!blue){
      g.fillStyle='#0c152337'
      for(let i=0;i<w;i+=4)g.fillRect(i,0,1,h)
      for(let i=0;i<h;i+=4)g.fillRect(0,i,w,1)
    }
  }}
}

// A printed sample of the same offline service day as the driver's clock.
// A sparse service may run only in one half of the day. In that case divide
// the observed departures into consecutive columns, without inventing times.
export function timetableColumns(id){
  const rows=from=>scheduledDepartures(id,{time:(from*60-492)*60,horizon:359,limit:17})
  const am=rows(6),pm=rows(12)
  if(am.length&&pm.length)return [['Vormittag',am],['Nachmittag',pm]]
  const day=scheduledDepartures(id,{time:-492*60,horizon:1439,limit:34})
  if(day.length<2)return day.length?[['Tagesfahrplan',day]]:[]
  const split=Math.ceil(day.length/2)
  return [day.slice(0,split),day.slice(split)].map(part=>
    ['ab '+timetableClock((part[0].minute-492)*60),part])
}

function shortSchedule(g,rows,date){
  const tracks=rows.some(q=>q.ref)
  const text=(x,y,s,size=17,limit=260,colour='#203041')=>{
    g.fillStyle=colour;g.font='620 '+size+'px Inter, sans-serif';g.fillText(s,x,y,limit)
  }
  g.fillStyle='#ffe888';g.fillRect(15,76,610,359)
  text(33,114,'Abfahrten',27)
  text(489,113,date,19)
  g.fillStyle='#283746';g.fillRect(30,130,580,31)
  for(const [x,title]of [[39,'Zeit'],[118,'Linie'],[190,'Nächster Halt'],[363,'Ziel']])text(x,151,title,15,155,'white')
  if(tracks)text(558,151,'Gleis',15,45,'white')
  const pitch=Math.min(56,213/rows.length)
  for(const [i,row]of rows.entries()){
    const y=166+(i+.5)*pitch
    const {fill,ink}=linePaint(row.line)
    if(i%2){g.fillStyle='#f8dd73';g.fillRect(30,y-pitch/2,580,pitch)}
    text(39,y+6,timetableClock((row.minute-492)*60),20)
    g.fillStyle=fill;g.fillRect(112,y-12,54,24)
    text(119,y+6,row.line,17,42,ink)
    text(190,y+6,network.stops[row.next]?.[0]||row.target,16,158)
    text(363,y+6,row.target,16,tracks?182:235)
    if(row.ref)text(563,y+6,row.ref,16,36)
  }
  g.fillStyle='#bba65b';g.fillRect(32,391,578,1.5)
  text(34,418,'Fahrplanauszug der Stadtbahn',16,390)
  text(559,418,'KVV',19)
}

function timetable(name,columns,location='') {
  return {key:'times/'+name+'/'+location,w:640,h:448,draw(g,w,h){
    const date=timetableDate().split('-').reverse().join('.')
    g.fillStyle='#c9d2d5';g.fillRect(0,0,w,h)
    g.fillStyle='#0a3172';g.fillRect(0,0,w,64)
    g.fillStyle='white';g.font='650 33px Inter, sans-serif'
    g.fillText('Fahrplan',17,44)
    if(location){
      // The sheet lists the whole station. This label locates the case.
      g.fillStyle='#e3edff';g.fillRect(180,7,121,50)
      g.fillStyle='#11326b';g.textAlign='center';g.font='570 15px Inter'
      g.fillText('Standort',240,25)
      g.font='670 21px Inter'
      g.fillText('Gleis '+location,240,48,107)
    }
    g.fillStyle='white';g.textAlign='right';g.font='560 25px Inter, sans-serif'
    g.fillText(name,w-18,43,location?w-338:w-220)
    g.textAlign='left'
    const rows=columns.flatMap(([,part])=>part)
    if(rows.length<=8)return shortSchedule(g,rows,date)
    for(const [column,[title,departures]] of columns.entries()){
      const x=15+310*column,showTrack=departures.some(r=>r.ref)
      g.fillStyle='#ffe888';g.fillRect(x,76,300,h-89)
      g.fillStyle='#203041';g.font='720 21px Inter';g.fillText('Abfahrt',x+11,102)
      g.font='580 15px Inter';g.fillText(title,x+118,101)
      g.fillStyle='#ce2931';g.fillRect(x+253,87,35,14)
      g.fillStyle='white';g.font='780 10px Inter';g.fillText('KVV',x+259,98)
      g.fillStyle='#283746';g.fillRect(x+9,112,282,19)
      g.fillStyle='#ffffff';g.font='620 11px Inter'
      for(const [label,u] of [['Zeit',14],['Linie',64],['Ziel',103]])g.fillText(label,x+u,126)
      if(showTrack)g.fillText('Gleis',x+260,126)
      for(const [j,row]of departures.entries()){
        const top=144+j*16
        const {fill,ink}=linePaint(row.line)
        if(j%2){g.fillStyle='#f8dd73';g.fillRect(x+9,top-12,282,16)}
        g.fillStyle=fill;g.fillRect(x+61,top-11,34,14)
        g.textAlign='center';g.fillStyle=ink;g.font='700 11px Inter';g.fillText(row.line,x+78,top,32)
        g.textAlign='left';g.fillStyle='#19283c';g.font='670 12px Inter'
        g.fillText(timetableClock((row.minute-492)*60),x+14,top)
        g.font='540 11px Inter';g.fillText(row.target,x+103,top,showTrack?150:184)
        if(row.ref)g.fillText(row.ref,x+264,top,26)
      }
      g.fillStyle='#203041';g.font='600 11px Inter'
      g.fillText('Fahrplanauszug   '+date,x+11,423)
      g.fillText('KVV',x+261,423)
    }
  }}
}

function lamp(b,cap){
  b.bar([0,0,0],[0,4.76,0],.083,steel,S.steel,8,.047)
  b.bar([0,.01,0],[0,.36,0],.121,graphite,S.steel,8,.095)
  if(cap){
    b.bar([0,4.472,0],[0,4.561,0],.075,0xfffaeb,S.light,6,.214)
    b.bar([0,4.561,0],[0,4.591,0],.245,0x354c49,S.steel,12)
    b.bar([0,4.591,0],[0,4.785,0],.244,0x314942,S.steel,12,.053)
    b.bar([0,4.785,0],[0,4.81,0],.06,steel,S.steel,8)
    return
  }
  b.box(0,4.66,0,1.14,.074,.076,graphite,S.steel)
  for(const d of sides){
    b.bar([0,4.25,0],[d*.44,4.64,0],.026,steel,S.steel,5)
    const x=d*.495
    b.box(x,4.702,0,.57,.103,.326,graphite,S.steel)
    b.box(x,4.758,0,.522,.023,.278,steel,S.steel)
    b.box(x,4.629,0,.51,.049,.259,0xfffaeb,S.light)
  }
}

function bench(b,{seats=3,colour},x=0,z=0){
  const count=T.MathUtils.clamp(Math.round(seats)||3,1,10),length=.66*count
  const shade=/gr[ae]y|silver/i.test(colour)?0x9da6ac:colour==='brown'?0xa37e59:0x255593
  const foot=Math.max(.15,length*.35)
  for(const d of sides){
    const pos=z+d*foot
    b.box(x,.03,pos,.54,.06,.147,graphite,S.steel)
    b.box(x,.206,pos,.172,.349,.089,steel,S.steel)
  }
  b.box(x,.361,z,.13,.102,length,graphite,S.steel)
  for(let i=0;i<count;i++){
    const pos=z+(i+.5-count*.5)*.66
    // Pressed metal shell with a folded front lip and curved lumbar support.
    const profile=[[.273,.405],[.241,.462],[-.135,.437],[-.213,.496],[-.293,.869],[-.285,.924],[-.249,.937]]
    b.loft([-.302,.302].map(d=>profile.map(([u,v])=>[x+u,v,pos+d])),shade,S.paint,false)
    b.box(x-.006,.414,pos,.478,.044,.055,steel,S.steel)
    b.box(x+.207,.409,pos,.065,.044,.557,graphite,S.steel)
    for(const h of [.716,.753,.79]){
      const u=x-.213-(h-.496)*.214+.004
      b.quad([u,h,pos-.221],[u,h,pos+.221],[u-.002,h+.01,pos+.221],[u-.002,h+.01,pos-.221],0x293848,S.rubber)
    }
  }
  for(let i=0;i<=count;i++){
    const u=z+(i-count*.5)*.66
    b.bar([x,.38,u],[x,.647,u],.02,steel,S.steel,5)
    b.box(x,.659,u,.413,.046,.054,graphite,S.rubber)
  }
  return length
}

// On roofed islands a simple windbreak can sit directly behind the seats.
function windbreak(b,glass,length){
  const x=-.323,end=length/2+.02
  for(const z of [-end,0,end])b.box(x,1.108,z,.05,2.216,.054,steel,S.steel)
  for(const y of [.196,2.19])b.box(x,y,0,.052,.052,end*2,graphite,S.steel)
  glass.quad([x,.196,-end],[x,.196,end],[x,2.19,end],[x,2.19,-end],0x91acba,S.window)
  for(const y of [1.315,1.42])b.box(x,y,0,.009,.029,end*2,white,S.bright)
}

function bin(b){
  b.bar([0,0,0],[0,.1,0],.17,graphite,S.rubber,10)
  b.bar([0,.08,0],[0,.738,0],.174,steel,S.steel,12,.194)
  b.bar([0,.739,0],[0,.751,0],.172,0x1b2533,S.dark,12)
  for(const d of sides)b.box(0,.808,.179*d,.054,.181,.032,graphite,S.steel)
  b.bar([0,.889,0],[0,.953,0],.214,graphite,S.steel,12,.176)
  b.box(.191,.52,0,.02,.133,.123,blue)
  for(let i=-1;i<=1;i++)b.box(.205,.52,i*.021,.009,.058,.012,white)
}

// Fit adjacent OSM ticket machine positions inside their 66 × 91 cm bays.
function ticket(b,brand){
  const accent=/bweg/i.test(brand)?0xfed32f:/kvv|verkehrsverbund/i.test(brand)?0xe1921a:0xc92534
  b.box(-.032,.982,0,.512,1.964,.848,graphite,S.steel)
  b.box(-.027,1.062,0,.537,1.82,.871,accent,S.paint)
  b.box(.236,1.103,0,.051,1.432,.814,0xb7c0c6,S.steel)
  b.box(0,1.991,0,.642,.115,.908,graphite,S.steel)
  b.box(.278,1.927,0,.078,.024,.802,0xfffaed,S.light)
  b.box(.273,1.324,.102,.056,.71,.526,0x202935,S.dark)
  // Coin slot, card reader, cash slot and the recessed collection tray.
  for(const [y,h] of [[1.63,.081],[1.122,.069]]){
    b.box(.277,y,-.276,.054,h+.052,.186,graphite,S.steel)
    b.box(.307,y,-.276,.026,h,.153,0x1b2532,S.rubber)
    b.box(.323,y+.01,-.276,.011,.014,.124,0x6ee5a8,S.light)
  }
  b.box(.278,1.38,-.276,.051,.268,.185,graphite,S.steel)
  b.box(.307,1.38,-.276,.027,.245,.164,0x19232b,S.rubber)
  b.box(.323,1.449,-.276,.006,.064,.123,0xacc7c2,S.bright)
  for(let i=0;i<3;i++)for(let j=0;j<4;j++){
    const y=1.397-.034*j,z=-.214-i*.046
    const color=j===3?[0xd83d32,0xf5c62a,0x4ea766][i]:0xc2cacc
    b.quad([.326,y,z],[.326,y,z-.033],[.326,y-.022,z-.033],[.326,y-.022,z],color)
  }
  b.box(.267,.706,0,.059,.286,.667,graphite,S.steel)
  b.box(.296,.706,0,.016,.189,.593,0x161e26,S.rubber)
  b.box(.287,.61,0,.081,.037,.602,steel,S.steel)
}

function shelter(b,glass,{width=2,length=4.6,name,colour,seats},label,shade){
  // Keep the footings inside the eaves where a curved platform tapers.
  const end=length*.5,front=width*.5,rear=-front+.2,side=end-Math.min(.24,length*.065)
  const paneWidth=width-.428
  const bays=Math.max(1,Math.round(2*side/1.49))
  // Glass windbreaks, frames and the two bands of bird-strike markings.
  function pane(x,z,dx,dz) {
    const at=(t,y)=>[x+t*dx,y,z+t*dz]
    glass.quad(at(0,.21),at(0,2.38),at(1,2.38),at(1,.21),0x92acbc,S.window)
    const count=Math.ceil(Math.hypot(dx,dz)*5)
    for(let i=0;i<count;i++)for(const y of [1.32,1.434]){
      const a=(i+.18)/count,t=(i+.82)/count
      b.quad(at(a,y),at(a,y+.037),at(t,y+.037),at(t,y),0xeaf0ec,S.bright)
    }
    b.box(x+dx/2,.196,z+dz/2,Math.abs(dx)||.053,.066,Math.abs(dz)||.053,steel,S.steel)
  }
  const column=(x,z)=>{
    b.box(x,1.234,z,.091,2.468,.083,graphite,S.steel)
    b.box(x,.075,z,.146,.15,.142,steel,S.steel)
  }
  for(let i=0;i<=bays;i++){
    const z=-side+i*2*side/bays
    column(rear,z)
    b.box(0,2.432,z,width-.07,.084,.085,graphite,S.steel)
    if(i<bays)pane(rear,z,0,side*2/bays)
  }
  for(const d of sides){
    const z=side*d
    column(front-.228,z)
    pane(rear,z,paneWidth,0)
    b.box((rear+front-.228)/2,1.036,z,paneWidth,.052,.061,steel,S.steel)
  }
  // Arched translucent roof, ribs and folded edge channels.
  const arch=t=>2.474+.215*Math.sin(t*Math.PI)
  const segments=8
  for(let i=0;i<segments;i++){
    const point=(k,z)=>[-front+width*k/segments,arch(k/segments),z]
    glass.quad(point(i,-end),point(i+1,-end),point(i+1,end),point(i,end),0x7d93a3,S.window)
    for(let j=0;j<=bays;j++){
      const z=side*(2*j/bays-1)
      const a=point(i,z),c=point(i+1,z)
      b.quad(a,c,[c[0],c[1]-.072,z],[a[0],a[1]-.072,z],graphite,S.steel)
    }
  }
  for(const d of sides)b.box(d*(front-.055),2.472,0,.11,.157,length,graphite,S.steel)
  b.box(0,2.396,0,.144,.069,length-.15,steel,S.steel)
  b.box(0,2.351,0,.105,.032,length-.35,white,S.light)
  if(name && length>2){
    const w=Math.min(3.21,length-.52),h=Math.min(.478,w*.19)
    b.box(rear,2.047,0,.126,h+.039,w+.044,blue,S.paint)
    for(const d of sides)label(stationName(name),rear+d*.068,2.047,0,w,h,d*across)
  }
  if(width>1.16 && length>=2.45 && seats!==0){
    const x=.65-front
    const n=Math.max(1,Math.floor((length-.35)/3.03))
    for(let i=0;i<n;i++){
      const z=length*((i+.5)/n-.5)
      const benchLength=bench(b,{seats:Math.min(seats||3,Math.floor((length/n-.32)/.66)),colour},x,z)
      shade(x,z,1.18,benchLength+.89)
    }
  }
  shade(rear,0,.89,length+.3)
}

// A sign can straddle the eaves of a splayed roof. Each hanger follows its
// own vertical projection or reaches back to the closest edge of the canopy.
function suspension(station){
  const roofs=(station?.roofs||[]).filter(r=>r.axis && !r.hall).map(r=>({
    outline:r.outline,...roofProfile(r,station)
  }))
  return ([x,y,z])=>{
    let best=Infinity,anchor=[x,y,z]
    for(const roof of roofs){
      let inside=false,near=Infinity,ax=x,az=z
      const ring=roof.outline
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [u,v]=ring[j],[a,b]=ring[i],dx=a-u,dz=b-v
        if((v>z)!==(b>z) && x<u+(z-v)*dx/dz)inside=!inside
        const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)))
        const px=u+dx*t,pz=v+dz*t,d=(px-x)**2+(pz-z)**2
        if(d<near){near=d;ax=px;az=pz}
      }
      if(inside){ax=x;az=z;near=0}
      const h=roof.level(roof.frame.across([ax,az]),roof.frame.along([ax,az]))
      const cost=near+Math.abs(h-y-.13)*.05
      if(cost>=best)continue
      best=cost
      anchor=[ax,h,az]
    }
    return anchor
  }
}

// Coordinates are relative to the owning station. Local X runs across the
// platform, -Z follows the tracks and the origin rests on the pavement.
export function makeFixtures(mat,station){
  const root=new T.Group()
  const anchor=suspension(station)
  // Keep the yellow timetable on the boarding side. At interchanges use
  // the reverse of the same case for the station-specific platform plan.
  const interchange=station.platforms.length>=3&&station.platforms.some(p=>p.stairs?.length)
  let diagram,columns
  let b=new Batch(),glass=new Batch(),faces=[],shadows=[],signs=makeSigns(root)
  let clock,screen,second=0,service,stop,refresh,minute=0,departed=false,lineId,destination,boards=[]
  function add(kind,x,y,z,yaw=0,opt={},platform){
    if(kind==='column')return
    if(kind==='exitRail')yaw=opt.angle
    if(opt.face===-1 && kind!=='track')yaw+=halfTurn
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const at=(u,v,w)=>[x+u*c+w*s,y+v,z+w*c-u*s]
    const graded=platform&&(platform.grade||hasProfile(platform))
    const ground=(u,w)=>.07+slabHeight(platform,x+c*u+s*w,z+c*w-s*u)
    const shade=(u,w,width,length)=>{
      const p=at(u,.009,w)
      let rise=0,fall=0
      if(graded){
        p[1]=ground(u,w)+.009
        rise=ground(u+width/2,w)-ground(u-width/2,w)
        fall=ground(u,w-length/2)-ground(u,w+length/2)
      }
      shadows.push({p,yaw,width,length,rise,fall})
    }
    const label=(art,u,v,w,width,height,a,list=faces)=>list.push({...art,p:at(u,v,w),width,height,a:yaw+a})
    const post=(height,w=0,u=0)=>{
      b.bar([u,.02,w],[u,height,w],.057,steel,S.steel,8,.046)
      b.box(u,.057,w,.149,.114,.149,graphite,S.steel)
      shade(u,w,.74,.74)
    }
    const start=b.p.length,glassStart=glass.p.length
    const {name='',ceiling}=opt
    if(kind==='name'){
      const length=opt.length||3.8,h=Math.min(.624,length*.256)
      if(length<1.9)post(2.56)
      else for(const d of sides)post(2.655,d*(length/2-.342))
      b.box(0,2.285,0,.128,h,length,graphite,S.steel)
      b.box(0,2.285+h/2,0,.177,.024,length+.031,steel,S.steel)
      for(const d of sides)label(stationName(name),.07*d,2.285,0,length-.047,h-.039,d*across)
    }else if(kind==='bridgeExit'){
      const width=Math.min(2.42,opt.width+.039)
      for(const d of sides)post(2.75,0,d*(opt.width/2-.053))
      b.box(0,2.77,0,opt.width+.065,.068,.084,steel,S.steel)
      b.box(0,2.654,0,width,.564,.132,graphite,S.steel)
      label(overpass,0,2.654,.072,width-.046,.52,0)
    }else if(kind==='exitRail'){
      const h=Math.min(.537,opt.width*.25)
      b.box(0,.757,.068,opt.width,h,.099,graphite,S.steel)
      label(exitPanel(false,opt.transfer),0,.757,.124,opt.width-.036,h-.036,0)
      for(const d of sides)b.box(d*opt.width*.29,.767,.028,.054,.397,.069,steel,S.steel)
    }else if(kind==='lift'){
      for(const d of sides)label(liftSign,0,2.555,d*(opt.length/2+.116),Math.min(1.48,opt.width-.17),.352,d<0?halfTurn:0)
    }else if(kind==='validator'||kind==='request'){
      const validate=kind==='validator'
      post(validate?1.26:1.55)
      b.box(0,1.14,0,.22,.414,.243,graphite,S.steel)
      b.box(.013,1.15,0,.244,.388,.226,validate?0xe7be31:0xf24638,S.paint)
      b.box(.144,1.21,0,.02,.081,.176,0x26373e,S.rubber)
      b.box(.157,1.22,0,.013,.017,.103,0x87e6b2,S.light)
      if(validate){
        b.box(.14,1.054,0,.029,.03,.186,0x10161b,S.dark)
        b.box(.153,1.032,0,.074,.021,.194,steel,S.steel)
      }else b.bar([.122,1.067,0],[.165,1.067,0],.059,0xffd439,S.paint,10)
    }else if(kind==='track'||kind==='section'||kind==='clock'||kind==='display'||kind==='exit'){
      const track=kind==='track',sector=kind==='section'
      const left=String(opt.left??''),right=String(opt.right??'')
      if(track && !left && !right)return
      let height=ceiling?Math.min(3.042,ceiling-.525):2.784
      if(ceiling){
        const single=kind==='clock'||sector||opt.compact||(track && opt.squares && (!left||!right))
        const spread=track?.49:Math.min(.773,(opt.width||2.38)*.33)
        const supports=(single?[0]:[-spread,spread]).map(u=>[u,...anchor(at(u,ceiling,0))])
        for(const [,,py] of supports)height=Math.min(height,py-y-.587)
        for(const [u,px,py,pz] of supports){
          const ax=(px-x)*c-(pz-z)*s,az=(px-x)*s+(pz-z)*c,top=py-y
          const reach=Math.hypot(ax-u,az)>.01
          const end=top-(reach ? .22 : .059)
          b.box(u,(height+end)/2,0,.047,end-height,.066,graphite,S.steel)
          if(reach)b.bar([u,end,0],[ax,top-.055,az],.033,graphite,S.steel,5)
          b.box(ax,top-.031,az,.147,.068,.14,graphite,S.steel)
        }
      }else if(kind==='exit'){
        for(const d of sides)post(height,0,d*.911)
      }else if(track && opt.lamp){
        lamp(b,true);shade(0,0,.78,.78)
      }else post(height)
      if(sector){
        const width=opt.width||.624
        b.box(0,height,0,width,width,.108,0x1d3249,S.steel)
        for(const d of sides)label(section(opt.text,opt.ref),0,height,d*.062,width-.018,width-.018,d<0?halfTurn:0)
      }else if(track && opt.compact){
        const art=(a,b)=>a&&b?numbers(a,b):square(a||b)
        const width=left&&right?1.11:.548
        b.box(0,height,0,width,.548,.139,graphite,S.steel)
        label(art(left,right),0,height,.076,width-.036,.516,0)
        label(art(right,left),0,height,-.076,width-.036,.516,halfTurn)
      }else if(track && opt.squares){
        if(left && right && !ceiling){
          for(const d of sides)b.box(0,height+d*.186,0,.732,.041,.046,steel,S.steel)
        }
        for(const d of sides){
          const ref=d===-1?left:right
          if(!ref)continue
          const u=left && right?d*.49:0
          b.box(u,height,0,.67,.67,.138,0x132b48,S.steel)
          for(const k of sides)label(square(ref),u,height,k*.075,.647,.647,k<0?halfTurn:0)
        }
      }else if(track){
        b.box(0,height,0,1.65,.716,.137,graphite,S.steel)
        label(numbers(left,right),0,height,.075,1.61,.675,0)
        label(numbers(right,left),0,height,-.075,1.61,.675,halfTurn)
      }else if(kind==='exit'){
        b.box(0,height,0,2,.523,.122,graphite,S.steel)
        for(const d of sides)label(exitPanel(false,opt.transfer,(opt.arrow||0)*d),0,height,.068*d,1.957,.484,d<0?halfTurn:0)
      }else if(kind==='display'){
        service=opt.route;stop=opt.stop
        const panel=regionalBoard(opt)
        const w=opt.width||2.38,h=Math.min(.796,w*.349)
        b.box(0,height,0,w,h,.182,0x1c2f40,S.steel)
        b.box(0,height+h*.5,0,w+.024,.047,.236,0x546577,S.steel)
        b.box(0,height-h*.5,0,w-.017,.031,.196,graphite,S.steel)
        for(const d of sides)label(panel,0,height,.098*d,w-.092,h-.094,d<0?halfTurn:0,boards)
      }else{
        clock??=stationClock()
        b.bar([0,height,-.086],[0,height,.086],.39,graphite,S.steel,28)
        for(const d of sides)signs.add(clock,at(0,height,d*.094),.747,.747,yaw+(d<0?halfTurn:0))
      }
    }else if(kind==='lamp'){
      lamp(b,opt.cap);shade(0,0,.79,.79)
    }else if(kind==='bench'){
      const length=bench(b,opt)
      if(opt.windbreak)windbreak(b,glass,length)
      shade(0,0,1.253,length+.957)
    }else if(kind==='bin'){
      bin(b);shade(0,0,.89,.898)
    }else if(kind==='shelter'){
      shelter(b,glass,opt,label,shade)
    }else if(kind==='ticket'){
      ticket(b,opt.brand)
      screen??=kiosk()
      signs.add(screen,at(.308,1.324,.102),.477,.645,yaw+across)
      shade(0,0,1.407,1.814)
    }else if(kind==='timetable'){
      columns??=timetableColumns(opt.stop.id)
      for(const d of sides)post(2.01,.653*d)
      b.box(0,1.424,0,.123,1.147,1.535,graphite,S.steel)
      b.box(0,1.424,0,.138,1.093,1.476,steel,S.steel)
      for(const d of sides){
        if(!columns.length||interchange&&d===opt.planSide){
          diagram??=wayfindingMap(station,opt.stop.id,name)
          label(diagram.art,d*.076,1.424,0,1.412,1.006,d*across)
          const [u,v]=diagram.position(x,z)
          label(locator,d*.078,1.424+v*1.006,-d*u*1.412,.036,.036,d*across)
        }else label(timetable(name,columns,opt.location),d*.076,1.424,0,1.412,1.006,d*across)
      }
    }
    // Bake only this fixture's vertices before normals are calculated.
    function place(p,i){
      for(;i<p.length;i+=3){
        const u=p[i],v=p[i+1],w=p[i+2]
        // Extend just the feet of furniture on a ramp. Benches, shelter
        // roofs and station name signs stay horizontal across their posts.
        if(graded&&v<.18)p[i+1]+=(ground(u,w)-y)*(1-Math.max(0,v)/.18)
        p[i]=x+c*u+s*w;p[i+1]+=y;p[i+2]=z+c*w-s*u
      }
    }
    place(b.p,start)
    place(glass.p,glassStart)
  }
  function* finish(group){
    yield* b.meshSteps(mat.main,root)
    yield
    yield* glass.meshSteps(mat.glazing,root)
    yield* signSheet(root,faces)
    refresh=yield* signSheet(root,boards,true)
    signs.finish()
    if(shadows.length && mat.shadow){
      const spots=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
        map:mat.shadow,transparent:true,opacity:.48,depthWrite:false}),shadows.length)
      const tx=new T.Object3D()
      shadows.forEach(({p,yaw,width,length,rise,fall},i)=>{
        tx.position.set(...p);tx.rotation.set(-across,yaw,0,'YXZ')
        tx.scale.set(width,length,1);tx.updateMatrix()
        tx.matrix.elements[1]=rise
        tx.matrix.elements[5]=fall
        spots.setMatrixAt(i,tx.matrix)
      })
      root.add(spots)
    }
    group.add(root)
    // The live sign callback survives until the station is streamed out.
    b=glass=faces=shadows=signs=boards=null
  }
  function update(sim){
    const tick=Math.floor(timetableTime(sim))
    if(clock && tick!==second){stationClock(tick,clock);second=tick}
    const passed=stop&&hasDeparted(sim,stop)
    if(refresh && (sim.service!==service||minute!==Math.floor(tick/60)||passed!==departed||lineId!==sim.lineId||destination!==sim.destination)){
      service=sim.service;lineId=sim.lineId;destination=sim.destination
      minute=Math.floor(tick/60)
      departed=passed
      refresh(sim)
    }
  }
  return {add,finish,update}
}
