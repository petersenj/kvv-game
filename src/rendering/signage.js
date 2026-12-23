import * as T from 'three'
import { canvas } from './geometry.js'
import { lines } from '../network/network.js'
import { linePaint } from '../network/line-colors.js'
import { departureRows,timetableClock,timetableDate,timetableTime } from '../simulation/timetable.js'

// One mesh per sign design, even when the sign repeats at both ends of a
// platform. Each generated texture is owned and released with its station.
export function makeSigns(root,project) {
  const layouts=new Map()
  function add(map,[x,y,z],width,height,yaw=0) {
    if(project){
      const p=project(x,z,yaw,y)
      x=p.x;y+=p.y;z=p.z;yaw=p.yaw
    }
    addFixed(map,[x,y,z],width,height,yaw)
  }
  // Signs on a neighbouring mainline platform keep their own surveyed
  // orientation when the active tram track bends beside them.
  function addFixed(map,[x,y,z],width,height,yaw=0) {
    if(!layouts.has(map))layouts.set(map,{pos:[],uv:[],idx:[]})
    const {pos,uv,idx}=layouts.get(map)
    const n=pos.length/3,dx=width*Math.cos(yaw)/2,dz=-width*Math.sin(yaw)/2,dy=height/2
    pos.push(x-dx,y-dy,z-dz,x+dx,y-dy,z+dz,x+dx,y+dy,z+dz,x-dx,y+dy,z-dz)
    uv.push(0,0,1,0,1,1,0,1)
    idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  function finish() {
    for(const [map,{pos,uv,idx}] of layouts) {
      const geometry=new T.BufferGeometry()
      geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      geometry.setIndex(idx)
      root.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map,alphaTest:.32})))
    }
  }
  return {add,addFixed,finish}
}

function circle(g,x,y,r,color) {
  g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
}
// A changed switch can alter the destination while its platform stays loaded.
// Repaint the same textures and keep the sign geometry and materials intact.
function repaint(texture,width,height,draw) {
  if(!texture)return canvas(width,height,draw)
  const g=texture.image.getContext('2d')
  g.resetTransform()
  g.clearRect(0,0,width,height)
  draw(g,width,height)
  texture.needsUpdate=true
  return texture
}
function heading(stop) {
  const {name,sub}=stop
  if(sub || name.length<20)return [name,sub]
  const breaks=[...name.matchAll(/[ /-]/g)].map(m=>m.index+1)
  const cut=breaks.sort((a,b)=>Math.abs(a-name.length*.5)-Math.abs(b-name.length*.5))[0]
  return cut?[name.slice(0,cut).trim(),name.slice(cut).trim()]:[name,'']
}
export function stationBoard(stop) {
  return canvas(1280,256,(g,w,h)=>{
    const bg=g.createLinearGradient(0,0,0,h)
    bg.addColorStop(0,'#1d334a');bg.addColorStop(.24,'#13283d');bg.addColorStop(1,'#0c1828')
    g.fillStyle=bg;g.fillRect(0,0,w,h)
    g.textBaseline='middle'
    if(stop.surface) {
      circle(g,127,124,104,'#fac632')
      circle(g,127,124,97,'#087142')
      circle(g,127,124,83,'#ffda27')
      g.fillStyle='#087142';g.font='800 150px Inter';g.fillText('H',70,122)
    }else{
      g.fillStyle='#1952a0';g.fillRect(22,21,206,206)
      g.fillStyle='white';g.font='800 182px Inter';g.fillText('U',55,124)
    }
    const [main,subtitle]=heading(stop)
    g.fillStyle='#f7faff'
    g.font=main.length>17?'600 112px Barlow':'665 112px Inter'
    g.fillText(main,261,subtitle?88:128,w-302)
    if(subtitle){
      g.font='505 65px Inter';g.fillStyle='#d8e6f4'
      g.fillText(subtitle,264,188,w-302)
    }
    g.fillStyle=stop.color;g.fillRect(0,h-8,w,8)
    g.fillStyle='#91a0b0';for(const x of [10,w-10])for(const y of [14,h-19])circle(g,x,y,3,'#67717d')
  })
}
export function exitBoard(destination='') {
  return canvas(704,160,(g,w,h)=>{
    g.fillStyle='#132031';g.fillRect(0,0,w,h)
    g.fillStyle='#f9c630';g.fillRect(0,0,160,h)
    g.strokeStyle='#121b24';g.lineWidth=15
    g.beginPath();g.moveTo(81,132);g.lineTo(81,34);g.moveTo(35,77);g.lineTo(81,31);g.lineTo(127,77);g.stroke()
    g.font=destination?'640 72px Inter':'620 100px Inter'
    g.fillStyle='#fff';g.fillText('Ausgang',188,destination?76:115,480)
    if(destination){
      g.font='560 43px Inter';g.fillStyle='#d5e0e9'
      g.fillText(destination,191,134,489)
    }
  })
}
export function trackNumber(number,heading='') {
  return canvas(512,168,(g,w,h)=>{
    g.fillStyle='#13243b';g.fillRect(0,0,w,h)
    g.fillStyle='#f7f8f6';g.font='620 68px Inter'
    g.textBaseline='middle'
    g.fillText('Gleis',39,heading?56:84,265)
    g.fillStyle='#728598';g.fillRect(338,24,3,h-48)
    g.font='720 108px Inter';g.fillStyle='#ffffff'
    g.fillText(number,389,84,102)
    if(heading){
      g.font='600 44px Barlow';g.fillStyle='#d6e0e9'
      g.fillText(heading,39,119,276)
    }
  })
}
export function wallSign(stop) {
  return canvas(1080,192,(g,w,h)=>{
    g.fillStyle='#9e2931';g.font='600 99px Barlow';g.textAlign='center'
    g.fillText(stop.name.toLocaleUpperCase('de'),w/2,stop.sub?92:125,1050)
    if(stop.sub) { g.font='540 65px Barlow';g.fillText(stop.sub.toLocaleUpperCase('de'),w/2,170,1050) }
  })
}
// The enamel stop plates list routes, independent of the current time.
export function boardRows(route,other,stop) {
  const rows=[[route.id,(other?route.opposite:route.destination)||'Sonderfahrt']]
  const i=stop?.index,neighbor=route.stops?.[i+(other?-1:1)]
  if(neighbor)for(const line of lines){
    if(line.id===route.key||line.id===route.id||rows.length===3)continue
    const direction=[line.stops,line.back].findIndex(path=>
      path.some((id,j)=>id===stop.id&&path[j+1]===neighbor.id))
    if(direction<0)continue
    const id=line.id.split(' ')[0]
    if(!rows.some(([key])=>key===id))rows.push([id,line.ends[direction]])
  }
  return rows
}

// The Kombilösung uses wide LCD panels with a red station header. Keep the
// shared line badge colours and enough space for long names.
function tunnelMonitor(route,other,texture,stop,ref,sim){
  return repaint(texture,1280,720,(g,w,h)=>{
    const rows=departureRows(route,other,stop,ref,sim,5)
    const bg=g.createLinearGradient(0,0,w*.3,h)
    bg.addColorStop(0,'#e6f4f9');bg.addColorStop(.63,'#d7eaf4');bg.addColorStop(1,'#c7e4f2')
    g.fillStyle=bg;g.fillRect(0,0,w,h)
    const red=g.createLinearGradient(0,0,w,0)
    red.addColorStop(0,'#b41739');red.addColorStop(.74,'#9b1133');red.addColorStop(1,'#82102a')
    g.fillStyle=red;g.fillRect(0,0,w,98)
    g.textBaseline='middle'
    circle(g,56,49,32,'#f4fcff')
    circle(g,56,49,28,'#a41232')
    g.textAlign='center';g.fillStyle='#f4fcff'
    g.font='785 41px Inter';g.fillText('H',56,51)
    const title=stop.name+(stop.sub?' ('+stop.sub+')':'')
    g.textAlign='left';g.font='600 50px Inter'
    g.fillText(title+(ref?'  Gleis '+ref:''),119,51,w-368)
    g.textAlign='right';g.font='620 52px Inter'
    g.fillText(timetableClock(timetableTime(sim)),w-27,51,196)
    for(let i=0;i<rows.length;i++){
      const {line,target,when,own}=rows[i],y=157+i*110
      const {fill,ink}=linePaint(line)
      if(i){
        g.fillStyle='#a8c4d2';g.fillRect(31,y-55,w-62,2)
      }
      g.fillStyle=fill;g.beginPath();g.roundRect(35,y-34,144,68,line.startsWith('S')?32:6);g.fill()
      g.textAlign='center';g.fillStyle=ink;g.font='730 53px Inter'
      g.fillText(line,107,y+2,126)
      g.fillStyle='#131b22';g.textAlign='left';g.font=own?'650 58px Inter':'535 57px Inter'
      g.fillText(target,209,y+2,777)
      g.textAlign='right';g.font=own?'650 54px Inter':'515 53px Inter'
      g.fillText(when,w-36,y+2,230)
    }
    if(rows.length<2){
      g.fillStyle='#23384b';g.textAlign='left';g.font='490 46px Inter'
      g.fillText('Weitere Informationen am Fahrplanaushang',39,rows.length?269:168,w-78)
    }
    const day=timetableDate(timetableTime(sim)).split('-').reverse().join('.')
    g.fillStyle='#911336';g.fillRect(0,h-59,w,59)
    g.fillStyle='#fffbfc';g.font='540 30px Inter';g.textAlign='left'
    g.fillText('Abfahrten laut Fahrplan',34,h-29)
    g.textAlign='right';g.fillText(day,w-34,h-29)
  })
}
export function departureBoard(route,other=false,texture,stop,ref='',sim={}){
  if(stop?.surface===false)return tunnelMonitor(route,other,texture,stop,ref,sim)
  return repaint(texture,880,288,(g,w,h)=>{
    const rows=departureRows(route,other,stop,ref,sim)
    const numbers=rows.some(row=>!row.own&&!row.ref)&&ref
    g.fillStyle='#0a0e14';g.fillRect(0,0,w,h)
    g.font='600 31px Inter';g.fillStyle='#c9d5df';g.textAlign='left'
    g.fillText('Linie',24,39);g.fillText('Ziel',136,39)
    g.fillText('Plan '+timetableClock(timetableTime(sim)),688,39,166)
    if(ref)g.fillText(numbers?'Gleis':'Gleis '+ref,508,39,162)
    g.fillStyle='#53616d';g.fillRect(24,53,828,2)
    g.fillStyle='#ffb020';g.font='600 62px Barlow'
    g.shadowColor='#efa231';g.shadowBlur=1.5
    for(let i=0;i<rows.length;i++) {
      const {line,target,ref:platform,when,own}=rows[i]
      const y=118+i*72
      g.fillStyle=own?'#ffcd5b':'#ffb020'
      g.textAlign='left'
      g.fillText(line,24,y,97)
      g.fillText(target,136,y,numbers?358:542)
      if(numbers)g.fillText(platform||'–',522,y,120)
      g.textAlign='right';g.fillText(when,854,y,160)
    }
    if(rows.length<2){
      g.textAlign='left';g.font='565 42px Barlow'
      g.fillStyle='#c7a364'
      g.fillText(rows.length?'Weitere Fahrten siehe Aushang':'Fahrplan siehe Aushang',24,rows.length?204:140,w-48)
    }
    g.shadowBlur=0;g.fillStyle='#0b101654'
    for(let i=64;i<h;i+=5)g.fillRect(0,i,w,1)
    for(let i=0;i<w;i+=5)g.fillRect(i,64,1,h-64)
  })
}

export function lineMap(route,stop,other=false,texture) {
  return repaint(texture,480,760,(g,w,h)=>{
    const dark='#172636',blue='#1c5781',paper='#eff3f5'
    g.fillStyle=paper;g.fillRect(0,0,w,h)
    g.fillStyle=dark;g.fillRect(0,0,w,124)
    g.fillStyle='#fff';g.font='bold 34px Inter';g.fillText('Fahrplan',23,46)
    g.font='500 33px Inter';g.fillText(stop.name,23,97,w-42)
    g.fillStyle=stop.color;g.fillRect(0,120,w,7)
    const stops=route.stops||[]
    const list=other?[...stops].reverse():stops
    const current=stops[stop.index]?.id===stop.id?stop.index:stops.findIndex(s=>s.id===stop.id)
    const center=Math.max(0,other?list.length-1-current:current)
    const offset=Math.max(0,Math.min(center-4,list.length-10))
    const slice=list.slice(offset,offset+10)
    const interval=Math.min(43,324/Math.max(1,slice.length-1))
    g.fillStyle=blue;g.font='700 29px Inter'
    g.fillText('Linie '+(route.key||route.id)+'   '+((other?route.opposite:route.destination)||''),22,173,430)
    g.fillRect(43,211,8,Math.max(0,(slice.length-1)*interval))
    slice.forEach((s,i)=>{
      const y=211+i*interval,here=i+offset===center
      circle(g,47,y,here?15:10,here?'#d14135':blue)
      circle(g,47,y,here?8:5,paper)
      g.font=(here?'720':'510')+' 21px Inter'
      g.fillStyle=here?'#b82f26':dark;g.fillText(s.name,77,y+7,374)
    })
    g.fillStyle=blue;g.fillRect(22,573,w-44,2)
    g.font='700 22px Inter';g.fillText('Fahrgastinformation',22,616)
    g.fillStyle='#576272';g.font='500 19px Inter'
    g.fillText('Karlsruher Verkehrsverbund',22,652)
    g.fillText('www.kvv.de',22,687)
    g.fillStyle='#ffc532';g.fillRect(0,722,w,38)
    g.fillStyle=dark;g.font='bold 19px Inter';g.fillText('KARLSRUHE',22,747)
  })
}

// Timetable time starts at 08:12 on the driver's display.
export function stationClock(time=0,texture) {
  return repaint(texture,256,256,g=>{
    g.save()
    g.translate(128,128)
    circle(g,0,0,127,'#14212a')
    circle(g,0,0,119,'#f3f5ef')
    for(let i=0;i<60;i++){
      const major=i%5===0
      g.fillStyle='#192329'
      g.fillRect(major?-5:-1.6,-112,major?10:3.2,major?28:10)
      g.rotate(Math.PI/30)
    }
    const t=8*3600+12*60+time
    for(const [period,length,width,color] of [[43200,71,13,'#13232a'],[3600,99,10,'#13232a'],[60,86,3,'#da352b']]){
      g.save();g.rotate(Math.PI*2*t/period)
      g.fillStyle=color;g.fillRect(-width/2,-length,width,length+16)
      if(period===60)circle(g,0,-length,10,color)
      g.restore()
    }
    circle(g,0,0,7,'#ad261d')
    g.restore()
  })
}

export function poster(stop,k) {
  return canvas(384,618,(g,w,h)=>{
    const light='#fbf2da'
    const top=k===1?'#165476':'#902a41',bottom=k===1?'#69b6b8':'#ef9d59'
    const bg=g.createLinearGradient(0,0,0,h)
    bg.addColorStop(0,top);bg.addColorStop(1,bottom);g.fillStyle=bg;g.fillRect(0,0,w,h)
    g.fillStyle=light;g.font='600 73px Barlow'
    g.fillText(k===1?'KARLSRUHE':'KULTURNACHT',22,90,w-44)
    g.font='550 24px Inter'
    g.fillText(k===1?'Die Fächerstadt':'Bühne frei für die Stadt',25,134,w-46)
    circle(g,238,335,146,k===1?'#ffcd56':'#ffd395')
    // Original print-style silhouettes of the palace and the market pyramid.
    if(k===1){
      for(const [y,c,dx] of [[455,'#bf5b38',0],[485,'#244253',17],[520,'#162a3d',8]]){
        g.fillStyle=c
        g.fillRect(0,y-54,w,230)
        for(let i=0;i<10;i++)g.fillRect(i*43+dx,y-73-(i%3)*16,29,51)
        g.fillRect(157,y-116,71,122);g.fillRect(174,y-163,37,56)
        g.beginPath();g.moveTo(164,y-164);g.lineTo(192,y-208);g.lineTo(222,y-164);g.fill()
        g.fillStyle='#ffe2a2'
        for(let i=0;i<16;i++)g.fillRect(i*24+9,y-38,7,17)
      }
    } else {
      for(const [x,y,c] of [[250,238,'#e55f42'],[262,332,'#17263b'],[45,383,'#412738']]) {
        g.fillStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(x+215,590);g.lineTo(x-293,590);g.fill()
      }
    }
    g.fillStyle='#112334';g.fillRect(0,544,w,74)
    g.fillStyle=light;g.font='700 21px Inter';g.fillText('KA   /   KULTUR',23,589)
  })
}
export function kiosk() {
  return canvas(288,384,(g,w,h)=>{
    g.fillStyle='#151c25';g.fillRect(0,0,w,h)
    g.fillStyle='#dedede';g.font='bold 25px Inter';g.fillText('Fahrkarten',18,37)
    g.fillStyle='#e2f1f8';g.fillRect(13,57,w-26,250)
    g.fillStyle='#104977';g.fillRect(14,58,w-28,41)
    g.fillStyle='white';g.font='bold 17px Inter';g.fillText('Ziel wählen',26,84)
    for(let i=0;i<4;i++){
      g.fillStyle=i===0?'#ffc42a':'#bed7e7'
      g.fillRect(24,111+i*45,w-48,36)
      g.fillStyle='#16243d';g.fillText(['Einzelfahrt','Tageskarte','Zeitkarten','Weitere Angebote'][i],35,136+i*45)
    }
    g.fillStyle='#a1b3c2';g.font='600 19px Inter';g.fillText('DE    EN    FR',24,353)
  })
}
