import * as T from 'three'
import { S,canvas,decal } from '../../rendering/geometry.js'
import { screen,pairedDoor,visor,stationMark } from './depot-buildings-details.js'

// The face numbers refer to the surveyed LoD2 partitions, not the routing
// direction. Cladding divisions and relief depths are photo estimates.
const gold=0xc9a465,pearl=0xeee9da,graphite=0x41494b

function type(root,f,text,x,y,w,h,d,curve=0){
  if(typeof document==='undefined')return
  const map=canvas(Math.round(100*w/h),100,(ctx,width)=>{
    ctx.textAlign='center'
    ctx.font='bold 92px Arial, sans-serif'
    ctx.fillStyle='#25262a'
    ctx.fillText(text,width/2+3,88,width-12)
    ctx.fillStyle='#fff9eb'
    ctx.fillText(text,width/2,84,width-12)
  })
  const mesh=decal(root,map,f.at(x,y,d),w,h,f.yaw,0,true)
  if(curve){
    mesh.geometry.dispose()
    mesh.geometry=new T.PlaneGeometry(w,h,12)
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++)p.setZ(i,-curve*p.getX(i)**2)
  }
}

function crown(f,h,depth=.34){
  f.ledge(f.width*.5,h-.21,f.width,.363,depth,pearl)
  f.ledge(f.width*.5,h-.013,f.width,.065,depth+.029,0x514f47,S.steel)
}

function curtain(f,l,r,n,frame,pier=0,offset=0){
  const {height:h,batch,at,ledge,rect}=f
  const top=h-.349,b=.175,y=(top+b)/2,bay=(r-l)/n
  batch.curtain(at,l,r,b,top,.046,offset)
  for(const z of [b+.05,2.53,3.126,top-.78,top-.04]){
    ledge((l+r)*.5,z,r-l,.063,.133,frame,S.steel,.046)
  }
  for(let i=0;i<n;i++){
    const u=l+i*bay
    for(const k of [.25,.75])rect(u+bay*k,y,.06,top-b,.089,frame,S.steel)
    rect(u+bay*.5,1.36,.063,2.36,.091,frame,S.steel)
    rect(u+bay*.5,top-.406,.074,.773,.09,frame,S.steel)
  }
  for(let i=0;i<=n;i++)ledge(l+i*bay,y,pier||.092,top-b,pier?.382:.173,pier?pearl:frame,S.steel)
}

function office(f,doors,levels,spacing,frame,grid=false){
  const {width:w,height:h}=f
  if(w<1.6)return
  const count=Math.max(1,Math.round(w/spacing)),dx=w/count,dy=h/levels
  const win=Math.min(dx-.54,1.82)
  for(let j=0;j<levels;j++){
    const base=dy*j
    if(grid)f.ledge(w/2,base+.159,w,.288,.128,0xd1cdc0)
    for(let k=0;k<count;k++){
      const x=dx*(k+.5)
      if(!j&&doors.some(u=>Math.abs(u-x)<win*.5+1.23))continue
      const top=base+dy-.56,b=Math.max(top-1.83,base+.75)
      f.ledge(x,b-.068,win+.209,.109,.126,0xcac1ab)
      screen(f,x,b,top,win,2,[],frame,(j*7+k*3)%11<2)
    }
  }
  if(grid)for(let k=0;k<=count;k++)f.ledge(k*dx,h/2,.196,h,.131,0xd1cdc0)
  for(const x of doors)pairedDoor(f,x,Math.min(w-.11,2.02,1.84*Math.min(x,w-x)),2.76,frame)
}

function stone(f,x0,x1,type=10,color=0x756f69){
  const {at,height:h,batch}=f
  batch.surface([at(x0,0,.022),at(x1,0,.022),at(x1,h-.075,.022),at(x0,h-.075,.022)],color,type)
}

// Cityguide Pforzheim, pp. 108–109. Dark masonry with gold inlays,
// exposed dial, gold-anodised aluminium canopy and brass curtain wall.
function pforzheim(root,f,i,doors,signage,s,name){
  const {width:w,height:h,batch,at}=f
  crown(f,h)
  if(s.secondary){
    office(f,doors,2,2.49,0x8c784d)
    return
  }
  if(i===1){
    const l=4.46
    stone(f,0,l)
    batch.clock(at,l*.54,5.75,2.062,.169,2)
    curtain(f,l,w,5,gold)
  }else if(i===0){
    curtain(f,0,w,3,gold,0,19.54)
    for(const x of doors)pairedDoor(f,x,2.63,2.97,0x80663d,.166,true)
    visor(f,w*.5,3.224,w+.28,3.48,0xb08e58)
    for(let j=0;j<18;j++)f.ledge((j+.5)*w/18,3.151,.027,.02,3.4,0x866b3f,S.steel)
  }else if(i===5){
    const end=w-11.78
    curtain(f,0,end,4,gold,0,33.13)
    stone(f,end,w)
    for(let j=0;j<12;j++){
      const x=end+1.07+j*.798
      screen(f,x,1.987,3.054,.369,1,[],0x9b9587)
    }
    stationMark(root,f,w-2.012,6.49,1.46,.214,true)
  }else if(i===3){
    stone(f,0,w)
    const l=11.94,r=w-4.77
    curtain(f,l,r,11,0xa48b65,.191)
    for(let j=0;j<8;j++)screen(f,1.21+j*1.28,1.68,3.03,.582,1,[],0x958872)
    signage(root,f,s,name,w/2,3.57)
  }else{
    stone(f,0,w)
    const n=Math.floor(w/1.82)
    for(let j=0;j<n;j++)screen(f,w*(j+.5)/n,h-2.18,h-1.12,.789,1,[],0x716551)
    for(const x of doors)pairedDoor(f,x,2.17,3.09,gold)
  }
}

// The Hauptbahnhof sign, three entrance bays, nine clerestory openings
// and offset clock wall follow the east elevation seen from Willy-Brandt-Platz.
function heilbronn(root,f,i,doors,signage,s,name){
  const {width:w,height:h,batch,at,ledge}=f
  crown(f,h,i===10?.93:.382)
  if(i===10){
    curtain(f,0,w,8,0x947f60,.286)
    for(const x of doors)pairedDoor(f,x,2.78,2.95,0x6a6048,.179,true)
    visor(f,7.92,3.203,15.87,3.79,graphite)
    // The thin central uprights are set back from the radius of the canopy.
    for(const x of [5.06,10.15])batch.bar(at(x,.19,2.56),at(x,3.16,2.56),.067,graphite,S.steel,7)
    for(const x of [2.26,4.7,7.2,9.7,12.2])ledge(x,h+.62,.041,1.57,.14,graphite,S.steel,-.19)
    for(const y of [h+.47,h+1.05])ledge(7.31,y,11.44,.037,.104,0x88887e,S.steel,-.079)
    stationMark(root,f,2.58,h+.883,1.914,.26)
    type(root,f,'Hauptbahnhof',8.63,h+.88,9.03,1.47,.202)
  }else if(i===8){
    stone(f,0,w,2,0xc2a888)
    batch.clock(at,w*.5,6.05,2.37,.185,2)
  }else if(i===7){
    stone(f,0,w,2,0xc5ac87)
    for(const [row,start,n] of [[0,0,5],[1,1.25,2],[2,2.9,2]]){
      for(let j=0;j<n;j++){
        const x=6.9+(start+j)*1.59,top=h-1.055-row*.789
        screen(f,x,top-.423,top,.856,1,[],pearl)
      }
    }
    stationMark(root,f,w-2.483,3.923,1.26,.209)
    for(const x of doors)pairedDoor(f,x,1.984,2.61)
  }else if(i===14){
    stone(f,0,w,2,0xb39f87)
    curtain(f,15.92,w-.16,6,0x948871,.249)
    for(let j=0;j<8;j++)screen(f,1.2+j*1.86,5.72,7.14,.757,2,[],pearl)
    for(const x of doors)pairedDoor(f,x,2.05,3.009)
    signage(root,f,s,name,28.28,3.61)
  }else if(i===19||i===18){
    curtain(f,.38,w-.38,4,0x576061,.211)
    ledge(w/2,4.157,w,.43,.22,0xc2ccca)
  }else if(w>1.59){
    office(f,doors,h>9.7?3:h>6.48?2:1,2.97,0xd7d3c3)
  }
}

// The curved tower above the south end of platform 1 is recorded in
// 33 small cadastral segments. Use the actual wall vertices for its bands
// and the continuous soffit. The vertical projections mark the pilasters.
// Photo reference: www.vwa-baden.de/fileadmin/user_upload/Bruchsal_Bahnhof.jpg
function bruchsalTower(root,f,points,wallFrame){
  const {batch,at}=f
  const path=[105,48,49,100,44,45,85,88,52,53,40,41,71,56,54,73,83,62,63,90,101,58,59,94]
  const pointsOnArc=path.map(k=>points[k])
  const dirs=pointsOnArc.slice(1).map((b,j)=>{
    const a=pointsOnArc[j],r=Math.hypot(b[0]-a[0],b[2]-a[2])
    return [(a[2]-b[2])/r,(b[0]-a[0])/r]
  })
  const normals=pointsOnArc.map((p,j)=>{
    const a=dirs[Math.max(0,j-1)],b=dirs[Math.min(j,dirs.length-1)]
    const length=1+a[0]*b[0]+a[1]*b[1]
    return [(a[0]+b[0])/length,(a[1]+b[1])/length]
  })
  const edge=(j,y,d)=>[pointsOnArc[j][0]+d*normals[j][0],y,pointsOnArc[j][2]+d*normals[j][1]]
  const ivory=0xefe9dc
  for(let j=0;j<pointsOnArc.length-1;j++){
    const frame=wallFrame(batch,pointsOnArc[j],pointsOnArc[j+1],14.87)
    const {width:w}=frame
    const strip=(y0,y1,d0,d1,c,m=S.concrete)=>batch.quad(
      edge(j,y0,d0),edge(j+1,y0,d0),edge(j+1,y1,d1),edge(j,y1,d1),c,m)
    for(const [b,t] of [[.25,3.68],[5.29,7.05],[8.64,10.55]]){
      frame.batch.curtain(frame.at,0,w,b,t,.056,j*.63)
      frame.rect(.012,(b+t)/2,.048,t-b,.097,ivory,S.paint)
      if(w>1)for(let k=1;k<3;k++)frame.rect(k*w/3,(b+t)/2,.069,t-b,.097,ivory,S.paint)
    }
    for(const [b,t] of [[3.65,4.01],[5.17,5.34],[7.03,7.42],[8.54,8.69],[10.49,10.83]])
      strip(b,t,.111,.111,ivory)
    for(const y of [4.01,7.42]){
      batch.surface([edge(j,y,.031),edge(j+1,y,.031),edge(j+1,y+1.16,.031),edge(j,y+1.16,.031)],0xac6c4a,1)
    }
    strip(10.82,11.19,.099,.664,ivory)
    strip(11.19,11.34,.664,.664,ivory)
    strip(11.34,13.54,.61,.411,0x29414a,S.window)
    strip(13.54,13.54,.406,2.012,ivory)
    strip(13.54,13.69,2.012,2.012,graphite,S.steel)
    strip(13.69,13.69,2.012,.374,0x7f7c74,S.steel)
    strip(13.69,14.67,.387,.387,ivory)
    strip(14.67,14.89,.387,.474,ivory)
    strip(14.89,14.89,.474,-.025,0x514f47,S.steel)
    if(j%2===0||w>.63)batch.bar(edge(j,11.329,.66),edge(j,13.54,.47),.048,ivory,S.paint,5)
    if(w>1){
      for(const k of [1/3,2/3]){
        const u=(y,d)=>frame.at(w*k,y,d)
        batch.bar(u(11.329,.66),u(13.54,.47),.048,ivory,S.paint,5)
      }
    }
  }
  for(const [j,k] of [[78,79],[67,86],[36,34],[69,80]]){
    const p=wallFrame(batch,points[j],points[k],10.62)
    p.ledge(p.width/2,5.392,p.width+.032,10.46,.159,ivory)
  }
  const main=wallFrame(batch,points[40],points[41],3.64)
  pairedDoor(main,main.width*.5,2.08,3.39,graphite,.132,true)
  type(root,f,'B R U C H S A L',55.49,7.975,6.281,.929,2.941,.044)
  batch.bar(at(55.48,14.81,-.96),at(55.48,17.42,-.96),.029,graphite,S.steel,5)
}

function bruchsal(root,f,i,doors,signage,s,name,points,wallFrame){
  const {width:w,height:h,ledge}=f
  if(i>=14&&i<=46)return
  if(w<.6)return
  crown(f,h)
  if(i===59){
    bruchsalTower(root,f,points,wallFrame)
    curtain(f,.37,w-.32,10,graphite,.095)
    ledge(w/2,h-.853,w-.19,.781,.125,0x919999,S.steel)
    for(const x of doors)pairedDoor(f,x,3.04,3.057,graphite,.201,true)
    signage(root,f,s,name,w*.5,3.597)
  }else if([52,53,54,57].includes(i)){
    curtain(f,0,w,Math.round(w/4.64),graphite,.14)
    ledge(w/2,h-.828,w,.758,.179,0x858d90,S.steel)
    visor(f,w/2,3.543,w,2.98,0x868988)
    if(i===52){
      const x=doors[0]
      pairedDoor(f,x,3.567,3.153,graphite,.209,true)
      stationMark(root,f,x,4.418,1.974,.253)
    }
  }else{
    office(f,doors,h>10.9?4:h>6.7?2:1,2.88,0xe4e4dd,true)
  }
}

export function modernFront(root,f,i,doors,signage,s,name,points,wallFrame){
  switch(s.key){
    case 'w318089987':
    case 'w852156821':pforzheim(root,f,i,doors,signage,s,name);break
    case 'w641540751':heilbronn(root,f,i,doors,signage,s,name);break
    case 'w101930414':bruchsal(root,f,i,doors,signage,s,name,points,wallFrame);break
    default:return false
  }
  return true
}
