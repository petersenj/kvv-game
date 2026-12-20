import { S, canvas, decal } from '../rendering/geometry.js'
import { seatedRider } from '../passengers/passengers.js'
import { label } from '../network/network.js'
import { linePaint } from '../network/line-colors.js'

const rail=0xf4bc2d, dark=0x323941, aluminium=0x84949b, light=0xf7eed9
const trim=0xbbbdbb, fabric=0xb52630, fabricEdge=0x691522
function seat(b,x,z,d,regional=false) {
  // Seat pan and seat back share a curved profile. A raised lip follows
  // the upholstery, and a hand grip is moulded into the upper shell.
  const quad=(w,profile,c,m=S.cab)=>b.loft(profile.map(([y,dz])=>[
    [x-w*.5,y,z+d*dz],[x+w*.5,y,z+d*dz]
  ]),c,m,false)
  const shell=[[.748,.211],[.749,-.16],[.769,-.225],[.826,-.251],[1.274,-.299],[1.399,-.328],[1.436,-.311],[1.447,-.266]]
  quad(.428,shell,dark)
  const cushion=[[.748,.211],[.769,.24],[.833,.236],[.848,.185],[.816,-.131],[.861,-.161],
    [1.029,-.174],[1.203,-.229],[1.339,-.232],[1.414,-.253],[1.447,-.266]]
  quad(.412,cushion,regional?0xc22c30:fabric)
  const edge=[[.748,.211],[.749,-.16],[.769,-.225],[.826,-.251],[1.274,-.299],[1.399,-.328],
    [1.436,-.311],[1.447,-.266],[1.414,-.253],[1.339,-.232],[1.203,-.229],[1.029,-.174],[.861,-.161],
    [.816,-.131],[.848,.185],[.833,.236],[.769,.24]]
  for(const s of [-1,1]){
    b.fan(edge.map(([y,v])=>[x+s*.21,y,z+d*v]),regional?0x772122:fabricEdge,S.cab)
    if(regional)continue
    b.bar([x+s*.158,1.386,z-d*.283],[x+s*.155,1.507,z-d*.275],.02,aluminium,S.steel,6)
    b.bar([x+s*.159,1.507,z-d*.275],[x+s*.121,1.54,z-d*.274],.019,aluminium,S.steel,6)
  }
  if(regional){
    b.box(x,1.431,z-d*.293,.174,.079,.063,0x26373e,S.steel)
    const headrest=[[1.456,.127,.031],[1.468,.149,.046],[1.482,.158,.051],
      [1.628,.158,.051],[1.654,.149,.046],[1.666,.127,.031]].map(([y,w,t])=>{
      const ring=[]
      for(let j=0;j<4;j++)for(let k=0;k<3;k++){
        const a=(j+k*.5)*Math.PI/2
        ring.push([x+(j===0||j===3?1:-1)*(w-.027)+.027*Math.cos(a),
          y,z-d*.298+(j<2?1:-1)*(t-.027)+.027*Math.sin(a)])
      }
      return ring
    })
    b.loft(headrest,0xca292b,S.cab)
    b.fan(headrest[0],0x952429,S.cab)
    b.fan(headrest.at(-1),0xc33738,S.cab)
    const handle=v=>[x-Math.sign(x)*v[0],v[1],z-d*.287]
    const path=[[.125,1.409],[.211,1.425],[.227,1.454],[.227,1.611],[.207,1.632],[.127,1.632]]
    for(let i=1;i<path.length;i++)b.bar(handle(path[i-1]),handle(path[i]),.013,aluminium,S.steel,6)
  }else b.bar([x-.132,1.54,z-d*.274],[x+.132,1.54,z-d*.274],.019,rail,S.cab,8)
  b.box(x,.585,z,.087,.316,.172,0x646e72,S.cab)
  b.box(x,.712,z-.077*d,.306,.075,.374,0x3e474b,S.cab)
  b.box(x,.437,z,.192,.023,.255,aluminium,S.steel)
  for(const v of [.043,.119]){
    b.box(x,1.317-v,-d*(.311-v*.17)+z,.351,.019,.019,0x445462,S.cab)
  }
}
function handRail(b,x,z){
  b.bar([x,.451,z],[x,2.668,z],.019,rail,S.cab,10)
  b.bar([x,.43,z],[x,.53,z],.034,aluminium,S.steel)
  b.bar([x,2.608,z],[x,2.699,z],.036,aluminium,S.steel)
  b.bar([x,1.373,z],[x,1.483,z],.043,dark,S.cab)
  const sign=Math.sign(x)
  b.box(x-sign*.036,1.428,z,.032,.093,.069,0xe3b735,S.cab)
  b.box(x-sign*.056,1.433,z,.018,.034,.039,0xcf3034,S.cab)
}
function indicators(group,b,sign,z,enabled) {
  b.box(0,2.503,z,1.242,.311,.105,0x181e23,S.cab)
  b.box(0,2.327,z,1.108,.014,.101,0x535f69,S.steel)
  b.box(0,2.376,z,.673,.013,.119,enabled?0x82e0b0:0xbacaca,S.light)
  for(const s of [-1,1]){
    b.bar([s*.47,2.635,z],[s*.47,2.68,z],.02,aluminium,S.steel)
    decal(group,sign,[0,2.519,z+s*.056],1.15,.202,s<0?Math.PI:0,0,false)
  }
}
// The interior display follows stop changes even if the driver skips a station.
export function passengerDisplayText(service,stop){
  const terminal=service?.stops&&stop&&!stop.technical&&stop.index===service.stops.length-1
  return terminal?'Endstation. Bitte aussteigen':stop?label(stop):'Endstation'
}

export function passengerDisplay(service,regional=false) {
  const panel=canvas(1280,regional?360:224,()=>{})
  const g=panel.image.getContext('2d')
  let previous,previousCode,doorState,lastDestination,lastSide
  function update(stop,code,doors,destination=service.destination,platformSide=1){
    if(previous===stop && previousCode===code && doors===doorState && destination===lastDestination && platformSide===lastSide)return
    previous=stop;previousCode=code;doorState=doors
    lastDestination=destination;lastSide=platformSide
    const lineCode=String(code).split(' ')[0]
    const paint=linePaint(lineCode)
    const heading=doors?(platformSide===-1?'Ausstieg links':'Ausstieg rechts'):'Nächster Halt'
    if(regional){
      g.fillStyle='#061728';g.fillRect(0,0,1280,360)
      g.textBaseline='middle'
      g.fillStyle=paint.fill;g.fillRect(12,9,175,89)
      g.fillStyle=paint.ink;g.textAlign='center';g.font='800 79px Inter'
      g.fillText(lineCode,99,51,162)
      g.textAlign='left';g.fillStyle='#efefe7';g.font='600 74px Inter'
      g.fillText(destination||'Stadtbahn',211,52,1034)
      g.fillStyle='#f0ecdd';g.fillRect(12,108,1256,240)
      g.fillStyle='#405568';g.font='650 54px Inter'
      g.fillText(heading,45,156)
      g.fillStyle='#101e2c';g.font='600 147px Barlow'
      g.fillText(passengerDisplayText(service,stop),42,257,1194)
      panel.needsUpdate=true
      return
    }
    g.fillStyle='#061318';g.fillRect(0,0,1280,224)
    g.textBaseline='middle'
    g.fillStyle=paint.fill;g.fillRect(16,14,174,196)
    g.fillStyle=paint.ink;g.textAlign='center';g.font='800 115px Inter'
    g.fillText(lineCode,103,103,151)
    g.textAlign='left';g.fillStyle=doors?'#8fdfbd':'#d9e3ed'
    g.font='640 53px Inter'
    g.fillText(heading,225,44)
    g.fillStyle='#fff3c9';g.font='600 135px Barlow'
    g.fillText(passengerDisplayText(service,stop),221,135,1028)
    panel.needsUpdate=true
  }
  update(service.stops?.[service.first??0],service.id,true)
  return {panel,update}
}
function carriageMap() {
  return canvas(1024,180,(g,w,h)=>{
    g.fillStyle='#eeeae2';g.fillRect(0,0,w,h)
    g.textBaseline='middle'
    g.fillStyle='#152332';g.font='bold 34px Inter'
    g.fillText('Karlsruhe    ·    Innenstadt',24,33)
    const stops=['Mühlburger Tor','Europaplatz','Marktplatz','Kronenplatz','Durlacher Tor','Gottesauer Platz']
    g.fillStyle='#c42821';g.fillRect(88,78,843,9)
    g.textAlign='center'
    for(let i=0;i<stops.length;i++){
      const x=88+i*168
      g.fillStyle='#16222b';g.beginPath();g.arc(x,82,12,0,Math.PI*2);g.fill()
      g.fillStyle='#fff';g.beginPath();g.arc(x,82,7,0,Math.PI*2);g.fill()
      g.fillStyle='#16222b';g.font='600 25px Barlow';g.fillText(stops[i],x,129,160)
    }
  })
}
export function addSalon(group,b,sign,car,start,end,openings,bays,rightOnly=false) {
  // Keep the five entrances, including the middle car's single central
  // doorway, free of seats and vertical handrails. The front and rear
  // seating bays sit above their respective bogies.
  const banks=bays||(car===0?[[4.08,4],[8.79,2]]:car===2?[[4.11,2],[8.82,4]]:
    [[2.36,4],[end-2.36,4]])
  const mid=(start+end)/2,len=end-start
  const chart=car===0?carriageMap():null
  b.box(0,.363,mid,2.534,.134,len,0x595c5e,S.cab)
  b.box(0,.43,mid,.765,.006,len,0x4c5256,S.cab)
  b.box(0,2.776,mid,2.531,.155,len,0xd1cdc3,S.cab)
  for(let i=0;i<Math.floor(len/1.1);i++){
    const z=start+.62+i*1.1
    b.box(0,2.688,z,.845,.017,.962,0xacaead,S.cab)
    for(const d of [-1,1]) {
      b.box(.392*d,2.675,z,.012,.008,.913,0x808689,S.cab)
      b.box(.311*d,2.676,z-.37,.015,.009,.041,dark,S.cab)
    }
    b.box(0,.436,z,.743,.006,.007,0x31373b,S.cab)
  }
  for(const d of [-1,1]){
    const sideOpenings=rightOnly&&d<0?[]:openings
    b.box(d*.422,.437,mid,.022,.005,len,0x96a1a1,S.cab)
    b.box(d*.756,2.681,mid,.469,.036,len,aluminium,S.cab)
    b.box(d*.764,2.656,mid,.213,.026,len-.15,light,S.light)
    b.box(d*.556,2.65,mid,.037,.023,len-.048,0x454a52,S.cab)
    b.box(d*.985,2.613,mid,.109,.127,len,trim,S.cab)
    b.quad([d*.925,2.654,start],[d*.925,2.654,end],[d*1.218,2.397,end],[d*1.218,2.397,start],0xd0d0cb,S.cab)
    b.box(d*1.177,2.416,mid,.055,.039,len,aluminium,S.steel)
    if(chart) decal(group,chart,[d*1.065,2.519,mid],1.72,.276,-d*Math.PI/2,.686,false)
    const a=car===0?1.744:start+.1,c=car===2?end-.79:end-.085
    b.bar([d*.631,2.351,a],[d*.631,2.351,c],.019,rail,S.cab)
    for(const z of sideOpenings) {
      // The centre of each doorway remains clear for boarding.
      b.box(d*.836,.436,z,.84,.008,1.434,0x72787a,S.cab)
      b.box(d*1.171,.443,z,.106,.014,1.425,rail,S.cab)
      for(const s of [-1,1]) {
        const zz=z+s*.703
        b.bar([d*.631,2.345,zz],[d*.631,2.662,zz],.018,aluminium,S.steel)
        b.bar([d*1.138,.444,zz],[d*1.138,2.562,zz],.023,rail,S.cab)
        b.bar([d*.632,2.351,zz],[d*1.138,2.351,zz],.017,aluminium,S.steel)
        b.bar([d*1.137,1.084,zz],[d*.721,1.084,zz],.017,rail,S.cab)
        b.bar([d*.721,1.084,zz],[d*.721,.451,zz],.017,aluminium,S.steel)
        b.box(d*.791,.443,zz,.206,.024,.094,0x373d42,S.cab)
      }
    }
    for(const [center,rows] of banks)for(const z of [center-rows*.39,center,center+rows*.39]){
      if(sideOpenings.some(entry=>Math.abs(entry-z)<1.07))continue
      if(z!==center){
        handRail(b,d===-1?-.294:.709,z)
        b.bar([d===-1?-.294:.61,2.35,z],[d*1.188,2.35,z],.018,rail,S.cab,8)
      }else{
        b.bar([d*.631,2.351,z],[d*.631,2.67,z],.017,aluminium,S.steel,8)
      }
      for(const s of [-1,1]){
        const zz=z+.39*s
        b.box(d*.633,2.285,zz,.032,.138,.047,dark,S.cab)
        const grip=[[-.012,2.222],[-.078,2.134],[-.064,2.111],[.064,2.111],[.078,2.134],[.012,2.222]]
        for(let i=1;i<grip.length;i++){
          const [u,y]=grip[i-1],[v,t]=grip[i]
          b.bar([d*.631,y,zz+u],[d*.631,t,zz+v],.012,rail,S.cab,6)
        }
      }
    }
  }

  for(const d of [-1,1]){
    for(const [center,rows] of banks)for(let i=0;i<rows;i++){
      const z=center+(i-(rows-1)/2)*.892
      const dir=i<rows/2?1:-1
      seat(b,d*.982,z,dir)
      if(d<0)seat(b,-.531,z,dir)
      if(rows===4&&((d===1 && i===1)||(d===-1 && i===2))){
        const first=b.attr.length
        seatedRider(b,d*.982,z-dir*.073,dir*Math.PI/2,car*3+(d===1?2:1))
        // The saloon's own lights keep passengers visible after a tunnel entry.
        for(let j=first+3;j<b.attr.length;j+=4)if(b.attr[j]===S.matte)b.attr[j]=S.cab
      }
    }
  }
  indicators(group,b,sign,banks[0][0]+.239,true)
  for(const z of [start,end]){
    const facing=z===start?1:-1
    if((car===0&&facing===1)||(car===2&&facing===-1))continue
    for(const d of [-1,1]){
      b.box(d*.958,1.505,z,.59,2.177,.097,0x484f56,S.cab)
      b.box(d*.681,1.506,z+.05*facing,.079,2.159,.088,0x9ca5a7,S.steel)
      b.bar([d*.733,.442,z+.196*facing],[d*.733,2.438,z+.196*facing],.025,rail,S.cab)
    }
    b.box(0,2.533,z,1.47,.278,.163,dark,S.cab)
  }
  if(car===0){
    // Door to the enclosed driving compartment, viewed from the saloon.
    b.box(0,1.532,1.771,.814,2.198,.038,0x636b71,S.cab)
    b.panel(0,1.899,1.796,.65,1.113,.048,0x101924,S.glass)
    b.box(.286,1.245,1.831,.154,.034,.041,aluminium,S.steel)
    indicators(group,b,sign,1.803,false)
  }
}

// The ET has a raised deck above the end bogies, opposing pairs of seats,
// steel grab rails and a continuously accessible central gangway.
export function addRegionalSalon(group,b,sign,car,start,end,openings){
  const first=b.p.length
  const ivory=0xe5dfcf,slate=0x5c6166,steel=0xa2adb3
  const mid=(start+end)/2,len=end-start
  b.box(0,.37,mid,2.528,.121,len,slate,S.cab)
  b.box(0,.43,mid,.686,.008,len,0x515555,S.cab)
  b.box(0,2.82,mid,2.54,.146,len,ivory,S.cab)
  for(const d of [-1,1]){
    b.box(d*.419,2.719,mid,.027,.063,len,0x6a6f6f,S.steel)
    b.box(d*.581,2.728,mid,.291,.051,len,0xb7b9b3,S.cab)
    b.box(d*.738,2.717,mid,.028,.052,len,0x5e686d,S.steel)
    b.box(d*.515,2.686,mid,.016,.018,len,0x919999,S.steel)
    for(let i=0;i<Math.floor(len/1.065);i++){
      const z=start+.545+i*1.065
      b.box(d*.609,2.697,z,.163,.023,.998,light,S.light)
      b.bar([d*.517,2.692,z],[d*.517,2.466,z],.017,steel,S.steel)
      b.box(d*.344,.437,z,.012,.008,1.063,0xa0a5a2,S.cab)
    }
    b.bar([d*.517,2.464,start+.033],[d*.517,2.464,end-.033],.021,steel,S.steel)
    b.loft([start,end].map(z=>[[d*.738,2.72,z],[d*1.024,2.694,z],[d*1.23,2.525,z]]),ivory,S.cab,false)
    for(const z of openings){
      b.box(d*.872,.437,z,.828,.012,1.407,0x6f7776,S.cab)
      b.box(d*1.224,.441,z,.105,.014,1.426,0xf5c62a,S.cab)
      for(const s of [-1,1]){
        const v=z+s*.739
        b.box(d*1.181,1.552,v,.082,2.223,.087,ivory,S.cab)
        b.bar([d*1.061,.446,v],[d*1.061,2.659,v],.024,steel,S.steel)
        b.bar([d*1.061,2.464,v],[d*.517,2.464,v],.019,steel,S.steel)
        b.bar([d*1.061,1.248,v],[d*.563,1.248,v],.021,steel,S.steel)
        b.bar([d*.563,.445,v],[d*.563,1.248,v],.023,steel,S.steel)
        b.box(d*1.057,1.439,v,.093,.162,.094,0x393e42,S.cab)
        b.box(d*1.008,1.466,v,.032,.073,.065,0xe6b528,S.cab)
        b.box(d*.99,1.466,v,.012,.032,.037,0xb62123,S.cab)
      }
    }
  }
  const banks=car===1?[[mid-2.389,4],[mid+2.389,4]]:[[car===0?3.428:end-1.217,2],[(openings[0]+openings[1])/2,4]]
  let row=0
  for(const [center,count] of banks){
    const upper=car!==1&&count===2
    const base=upper?.188:0
    if(upper){
      b.box(0,.524,center,2.491,.188,2.437,slate,S.cab)
      b.box(0,.621,center+(car===0?1:-1)*1.163,2.497,.011,.078,0xfddc47,S.cab)
    }
    for(let i=0;i<count;i++,row++){
      const z=center+(i-(count-1)/2)*(upper?1.294:.849),dir=i<count/2?1:-1
      const from=b.p.length
      for(const d of [-1,1]){
        for(const x of [.541,.979])seat(b,d*x,z,dir,true)
        if((row*3+car+d+5)%7===0){
          const p=b.attr.length
          seatedRider(b,d*.979,z-dir*.073,dir*Math.PI/2,(car*5+row)%12)
          for(let n=p+3;n<b.attr.length;n+=4)if(b.attr[n]===S.matte)b.attr[n]=S.cab
        }
      }
      if(upper)for(let k=from+1;k<b.p.length;k+=3)b.p[k]+=base
    }
  }
  for(const z of [start,end]){
    const facing=z===start?1:-1
    if((car===0&&facing===1)||(car===2&&facing===-1))continue
    for(const d of [-1,1]){
      b.box(d*.969,1.528,z,.596,2.231,.117,ivory,S.cab)
      b.box(d*.668,1.527,z+.061*facing,.069,2.212,.096,steel,S.steel)
      b.bar([d*.728,.439,z+.196*facing],[d*.728,2.467,z+.196*facing],.025,steel,S.steel)
      b.box(d*.873,1.866,z+.089*facing,.092,.183,.042,0xb93c23,S.cab)
    }
    b.box(0,2.604,z,1.493,.281,.169,ivory,S.cab)
  }
  const dz=car===1?mid:(openings[0]+openings[1])/2
  b.box(0,2.426,dz,1.032,.349,.144,0x232b30,S.cab)
  for(const d of [-1,1]){
    b.bar([d*.389,2.571,dz],[d*.389,2.756,dz],.024,steel,S.steel)
    decal(group,sign,[0,2.619,dz+d*.076],.975,.274,d===1?0:Math.PI,0,false)
  }
  if(car!==1){
    const z=car===0?start:end,d=car===0?1:-1
    b.box(0,1.554,z,2.471,2.286,.062,ivory,S.cab)
    b.box(0,1.649,z+d*.05,.87,2.074,.039,0x6d777e,S.cab)
    b.panel(0,1.835,z+d*.078,.712,1.088,.055,0x24353d,S.glass)
    b.box(.287,1.258,z+d*.112,.152,.036,.048,steel,S.steel)
  }
  for(let i=first+1;i<b.p.length;i+=3)b.p[i]+=.2
}
