import {linePaint} from '../../network/line-colors.js'
import { S,canvas } from '../../rendering/geometry.js'
import { lines,stopName } from '../../network/network.js'
import { ticketMachine } from '../station-furniture.js'
import { ceilingAt } from './station-tunnel-plan.js'

const ivory=0xe6e5e0,steel=0x9ca6a8
const ink=0x1f282d

function expanded(g,message,w,y,spacing){
  let x=(w-g.measureText(message).width-(message.length-1)*spacing)*.5
  for(const char of message){
    g.fillText(char,x,y)
    x+=spacing+g.measureText(char).width
  }
}

// The wall names are individual, widely spaced red capitals set in two
// consecutive rows of the stone cladding, rather than backlit box signs.
export function wallLetters(stop){
  const first=stop.name.toUpperCase()
  let second=stop.id==='eu'?'':stop.sub?.toUpperCase()
  if(stop.id==='ka'||stop.id==='py')second='('+second+')'
  const width=Math.max(first.length,second?.length||0)*66+70
  return {w:width/241,h:250/241,map:canvas(width,250,(g,w,h)=>{
    g.font='580 79px Inter'
    g.fillStyle='#8c1821'
    g.shadowColor='#43282ac0';g.shadowBlur=1;g.shadowOffsetX=1.46;g.shadowOffsetY=2.3
    expanded(g,first,w,second?92:152,6.35)
    if(second)expanded(g,second,w,212,6.35)
  })}
}

export function directionPlate(number){
  return canvas(820,104,(g,w,h)=>{
    g.fillStyle='#d7d7cf';g.fillRect(0,0,w,h)
    g.fillStyle='#1f292d';g.font='460 83px Inter'
    g.fillText('Gleis  '+number,27,84)
    g.strokeStyle='#525758';g.lineWidth=3
    for(let i=0;i<3;i++){
      const x=w-202+i*63
      g.strokeRect(x,26,52,52)
      g.beginPath();g.moveTo(x,26);g.lineTo(x+52,78);g.stroke()
      g.beginPath();g.arc(x+26,52,13,0,Math.PI*2);g.stroke()
    }
  })
}

function accessPlate(title,lift){
  return canvas(624,108,(g,w,h)=>{
    g.fillStyle='#4d585d';g.fillRect(0,0,w,h)
    g.strokeStyle='#f8f6f1';g.lineWidth=6
    g.beginPath();g.moveTo(48,85);g.lineTo(48,24)
    g.moveTo(23,48);g.lineTo(48,21);g.lineTo(73,48);g.stroke()
    g.fillStyle='#ffffff';g.font='570 42px Inter';g.fillText(lift?'Aufzug':'Ausgang',100,46)
    g.font='505 33px Inter';g.fillText(title,101,90,509)
  })
}

function timetables(stop,service,other){
  const next=service.stops[stop.index+(other?-1:1)]?.id
  const routes=[]
  for(const line of lines){
    const i=line.stops.indexOf(stop.id)
    if(i<0)continue
    const direction=line.stops[i+1]===next?1:line.stops[i-1]===next?-1:0
    const id=line.id.split(' ')[0]
    if(!direction||routes.some(r=>r.id===id))continue
    const names=(direction===1?line.stops.slice(i):line.stops.slice(0,i+1).reverse()).map(stopName)
    routes.push({id,color:line.color,destination:line.ends[direction<0?1:0],names})
    if(routes.length===6)break
  }
  if(!routes.length)return null
  const w=168
  const map=canvas(w*routes.length,812,g=>{
    for(const [i,row] of routes.entries()){
      const x=i*w
      g.fillStyle='#f3f1ec';g.fillRect(x,0,w,812)
      g.fillStyle='#c2bfb9';g.fillRect(x,0,2,812)
      g.fillStyle='#a91a38';g.fillRect(x+5,3,w-9,46)
      g.font='italic 750 28px Inter';g.fillStyle='white';g.fillText('KVV',x+18,36)
      g.fillStyle=row.color||'#363532';g.fillRect(x+17,74,78,36)
      g.fillStyle=linePaint(row.id).ink;g.font='675 30px Inter';g.fillText(row.id,x+23,103,63)
      g.fillStyle='#212021';g.font='640 14px Inter';g.fillText(row.destination,x+15,138,143)
      const list=row.names.slice(0,27)
      g.fillRect(x+16,179,2,21*(list.length-1))
      g.font='480 12px Inter'
      for(const [j,label] of list.entries()){
        const y=178+j*21
        g.beginPath();g.arc(x+17,y,3.8,0,Math.PI*2);g.fill()
        g.fillText(label,x+28,y+4,124)
      }
    }
  })
  return {map,w:routes.length*.458}
}

function stoneSeat(b,side,x,z,shadow,benches){
  const {at,dir}=side
  // Cantilevered stone with a radiused leading lip. The shadow beneath it
  // remains open, as it does on the concealed wall brackets.
  b.box(at(x-.31),.803,z,.617,.131,1.43,0xe6e4df)
  b.box(at(x-.563),.724,z,.123,.179,1.43,0xd4d3ce)
  b.bar([at(x-.581),.823,z-.712],[at(x-.581),.823,z+.712],.045,ivory,S.matte,7)
  b.box(at(x-.236),.721,z,.416,.061,1.24,0x737573,S.steel)
  shadow(at(x-.36),z,1.516,2.214)
  benches.push({x:at(x-.328),z,dir})
}

function cylinder(b,side,r,z,shadow){
  const x=side.at(r-.223)
  b.bar([x,.764,z],[x,1.483,z],.178,steel,S.steel,12,.19)
  b.bar([x,1.482,z],[x,1.502,z],.193,0xc0c6c7,S.steel,12)
  b.bar([x,1.502,z],[x,1.506,z],.164,0x212324,S.rubber,12)
  b.box(side.at(r-.052),1.121,z,.11,.44,.096,0x535f64,S.steel)
  shadow(x,z,1.053,1.12)
}

function servicePanel(b,side,x,z){
  const {at}=side
  const c=side.location===1?0x1465a5:0xb12b30
  b.box(at(x-.109),1.682,z,.21,2.17,.296,c,S.paint)
  b.bar([at(x-.203),.596,z],[at(x-.203),2.77,z],.147,c,S.paint,10)
  b.box(at(x-.349),1.936,z,.021,.254,.118,0xf6f7f0)
  b.box(at(x-.351),1.371,z,.021,.126,.118,0x373f44,S.steel)
  b.box(at(x-.366),1.375,z,.011,.044,.052,0xf4ca6f,S.light)
}

export function display(b,signs,side,screen,plate,plan,d,r=2.968){
  const {at,wall}=side
  const x=at(r),z=plan.z(d),y=3.176
  const stub=r>wall,sign=stub?-1:1
  const railStart=at(r-.873*sign)
  const span=Math.abs(wall-r)+.873
  b.box(x,y,z,1.76,1.016,.134,ink,S.rubber)
  b.box(x,y+.639,z,1.778,.232,.172,0xa5aaa9,S.steel)
  b.box((at(wall)+railStart)*.5,3.873,z,span,.129,.143,0xd8d9d4,S.matte)
  const high=stub?5.61:ceilingAt(plan,d)
  b.box(at(r+1.6*sign),(high+3.89)*.5,z,.049,high-3.89,.046,steel,S.steel)
  const arm=at(r+1.27*sign)
  b.box(arm,3.7,z,.066,.345,.068,0xc5c5c0,S.steel)
  b.sphere(arm,3.534,z,.125,.11,.125,ivory,S.matte,8)
  b.sphere(arm,3.473,z,.089,.092,.089,0x151d27,S.glass,8)
  for(const k of [-1,1]){
    const yaw=k>0?0:Math.PI
    signs.add(screen,[x,y,z+k*.071],1.62,.911,yaw)
    signs.add(plate,[x,y+.638,z+k*.09],1.75,.215,yaw)
  }
}

function wayOut(b,signs,side,plan,flight){
  const {at}=side
  const {d,rise,inside,label,lanes}=flight
  const axis=plan.forward*rise
  const v=plan.z(d)-axis*.126
  const span=lanes.length===3?5.4:lanes==='s'?2.63:lanes==='e'?1.54:lanes==='ee'?2.92:4.03
  const x=at(inside+span*.5),y=3.768
  const width=Math.min(span-.15,2.158)
  b.box(x,y,v,width+.04,.398,.082,0x727d7e,S.steel)
  signs.add(accessPlate(label,false),[x,y,v-axis*.046],width,.36,axis<0?0:Math.PI)
  const x0=at(Math.min(inside,side.wall)-.27)
  b.box(x0,3.173,v,.469,.219,.12,0x068677,S.paint)
  for(const k of [-1,1]){
    const z=v+k*.067
    b.box(x0,3.173,z,.437,.193,.011,0x10c694,S.light)
    b.box(x0+.086,3.175,z+.009*k,.045,.138,.011,lightColor,S.light)
    b.box(x0-.081,3.175,z+.009*k,.108,.023,.011,lightColor,S.light)
    for(const s of [-1,1])b.bar([x0-.138,3.175,z+.009*k],[x0-.098,3.175+s*.042,z+.009*k],.009,lightColor,S.light,4)
  }
}
const lightColor=0xeaffec

export function platformDetails(scene,side,art){
  const {b,signs,shadow,benches,plan,stop,letters,service}=scene
  const {at,dir,profile,wall,bay}=side
  const {map,screen,prints,machine}=art
  const {z}=plan
  const face=-dir*Math.PI/2
  // Where a staircase projects into the hall, its inner wall carries the
  // enamel names. Do not mount panels behind the lift or over an opening.
  const occupied=(d,span)=>side.lifts.some(([p])=>Math.abs(p-d)<span*.5+1.42)
  const wallAt=(d,span=1)=>{
    if(occupied(d,span))return null
    for(const a of side.flights){
      const offset=(d-a.d)*a.rise
      if(a.drift&&offset>-3.55-span*.5&&offset<a.run+span*.5)return null
      if(offset>span*.5+.15 && offset<a.run-span*.5-.2&&a.inside<wall)
        return a.inside-.091
      if(offset>-3.55-span*.5 && offset<a.run+span*.5 && offset<span*.5+.34)return null
    }
    return wall
  }
  for(const d of side.names){
    const r=wallAt(d,letters.w)
    if(r)signs.add(letters.map,[at(r-.026),2.625,z(d)],letters.w,letters.h,face)
  }
  for(const d of side.seats){
    const r=bay?wall-.76:wallAt(d,1.45)
    if(r)stoneSeat(b,side,r,z(d),shadow,benches)
  }
  if(!bay){
    const timetable=timetables(stop,service,!profile.active)
    for(const d of side.routes){
      const r=wallAt(d,3.24)
      if(!r)continue
      if(timetable)signs.add(timetable.map,[at(r-.024),1.783,z(d)],timetable.w,2.163,face)
      const t=d+2.036
      const u=wallAt(t,.42)
      if(u)servicePanel(b,side,u,z(t))
    }
    for(const d of side.posters){
      for(const [i,texture] of [prints[0],map,prints[1]].entries()){
        const q=d+(i-1)*1.31,r=wallAt(q,1.24)
        if(!r)continue
        const v=z(q)
        b.box(at(r-.057),1.774,v,.105,2.126,1.312,0x2d3539,S.steel)
        signs.add(texture,[at(r-.113),1.774,v],1.218,2.005,face)
      }
      const q=d-2.57,r=wallAt(q,.5)
      if(r)cylinder(b,side,r,z(q),shadow)
    }
    if(side.machine!==undefined){
      const d=side.machine
      ticketMachine(b,signs,machine,x=>at(x+wall-7.15),z(d),dir)
      side.obstacle(d,1.21,wall-.92)
      shadow(at(wall-.455),z(d),1.42,2.08)
    }
    for(const d of [-27.4,29.3]){
      const r=wallAt(d,4.35)
      if(!r||side.seats.some(s=>Math.abs(s-d)<3.15)||side.routes.some(s=>Math.abs(s-d)<3.72))continue
      b.bar([at(r-.091),1.326,z(d-2.146)],[at(r-.091),1.326,z(d+2.146)],.025,steel,S.steel,7)
      for(let j=-2;j<=2;j++)b.box(at(r-.051),1.295,z(d+j),.102,.064,.017,steel,S.steel)
    }
  }
  const plate=directionPlate(profile.ref)
  const monitors=plan.underpass?[-25,3.5,26.8]:[-27.8,3.5,32.2]
  for(const d of monitors)display(b,signs,side,screen,plate,plan,d)
  for(const a of side.flights)wayOut(b,signs,side,plan,a)
  for(const [d,r,k] of side.lifts){
    const v=z(d)+k*plan.forward*1.221
    const yaw=k*plan.forward===1?0:Math.PI
    signs.add(accessPlate(plan.exits[d<0?0:1],true),[at(r),3.062,v],1.819,.318,yaw)
  }
}
