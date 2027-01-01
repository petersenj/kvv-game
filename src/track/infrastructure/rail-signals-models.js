import * as T from 'three'
import { Batch,S,canvas } from '../../rendering/geometry.js'
import { tramMainSignal,tramWallBoard,wallBracket } from '../../data/tram-stop-boards.js'

// Geometry is procedural. The object IDs, side, heading, captions and
// types come from OSM. Mast construction, heights and fittings are visual
// interpretations. References for the H/V exit signals and repeaters:
// https://stellwerke.info/stw/stw.php?id=1494 (Bretten)
// https://www.bahnstatistik.de/SB-DB.htm
const LOW=1,REPEATER=2,SHUNT=4,SLOW=8,APPROACH=16,COMBINED=32,AMBER=128,HEATED=256,SUBSTITUTE=512
const dark=0x171b1c,iron=0x495451,zinc=0x829088,edge=0x667670,white=0xe6e7dc
const red=0xff2521,green=0x25ff92,yellow=0xffb71a,neutral=0xeefaff
const dirs=[-1,1]
const labelInk='#15181c',paper='#e8e8de'

// Faces are put on a single sheet for the entire tile. Halo quads also
// share one draw call and face the same direction as their lenses.
function sheet(parent,faces,flare){
  if(!faces.length)return
  const halo=!!flare,cols=Math.min(faces.length,4),rows=Math.ceil(faces.length/cols)
  const map=flare||canvas(cols*128,rows*96,g=>{
    g.textAlign='center'
    g.textBaseline='middle'
    faces.forEach(({text,ink,bg,w,h},i)=>{
      const x=i%cols*128,y=Math.floor(i/cols)*96
      g.fillStyle=bg;g.fillRect(x,y,128,96)
      g.save();g.translate(x+64,y+51)
      g.scale(Math.min(1,1.52*h/w),1)
      g.font='bold 83px "Arial Narrow", Arial, sans-serif'
      g.fillStyle=ink
      g.fillText(text,0,0,110/Math.min(1,1.52*h/w))
      g.restore()
    })
  })
  const pos=[],uv=[],col=[],idx=[]
  for(const [i,face] of faces.entries()){
    const {x,y,z,c,b,w,h}=face,u=c*w*.5,v=b*w*.5,t=h*.5
    pos.push(x-u,y-t,z-v,x+u,y-t,z+v,x+u,y+t,z+v,x-u,y+t,z-v)
    if(halo){
      uv.push(0,0,1,0,1,1,0,1)
      const color=new T.Color(face.color)
      for(let j=0;j<4;j++)col.push(color.r,color.g,color.b)
    }else{
      const px=i%cols,py=Math.floor(i/cols)
      const l=(px+.027)/cols,r=(px+.973)/cols,lo=1-(py+.964)/rows,hi=1-(py+.036)/rows
      uv.push(l,lo,r,lo,r,hi,l,hi)
    }
    const a=4*i
    idx.push(a,a+1,a+2,a,a+2,a+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(halo)geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  geo.setIndex(idx)
  const material=new T.MeshBasicMaterial(halo?{map,vertexColors:true,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,opacity:.61}:{map})
  parent.add(new T.Mesh(geo,material))
}

function plate(b,loop,z,depth,face,back=iron,material=S.matte){
  const ring=d=>loop.map(([x,y])=>[x,y,d])
  const front=ring(z),rear=ring(z-depth)
  b.loft([rear,front],back,S.steel)
  b.fan(rear.reverse(),back,S.steel)
  b.fan(front,face,material)
}

function footing(b,width,platform,detail){
  // The ballast under the same object can switch from the player bed to
  // a yard shoulder. Carry the footing down to the lower of the two.
  const h=platform?.038:.29
  b.box(0,.026-h*.5,0,width,h,width*1.04,0x848582,S.concrete)
  b.box(0,.042,0,width*.83,.036,width*.86,iron,S.steel)
  if(detail)for(const d of dirs)for(const e of dirs){
    b.box(width*.32*d,.069,width*.32*e,.036,.031,.034,0x545851,S.steel)
  }
}

function post(b,site,height,lattice,detail){
  footing(b,lattice?.417:.263,site.base,detail)
  if(!lattice||!detail){
    const w=lattice?.173:.076
    b.box(0,height*.5,0,w,height,w,edge,S.steel)
    return
  }
  for(const d of dirs){
    b.box(d*.087,height*.5,0,.052,height,.19,edge,S.steel)
    b.box(d*.102,height*.5,.087,.048,height,.022,zinc,S.steel)
  }
  b.box(0,.622,0,.222,1.203,.192,iron,S.steel)
  b.box(0,.622,.102,.164,.963,.031,0x738077,S.steel)
  for(let y=1.17;y<height-.15;y+=.42){
    b.box(0,y,-.021,.18,.033,.081,iron,S.steel)
    for(const dir of dirs){
      const q=dir*.079
      b.quad([-q-.012,y,.042],[-q+.012,y,.042],[q+.012,y+.425,.042],[q-.012,y+.425,.042],zinc,S.steel)
    }
  }
  // Narrow rear service ladder, with the bent handrail at the inspection
  // step. Keep the whole assembly on the safe side of the clearance line.
  for(const d of dirs){
    b.box(.124*d,height*.5+.52,-.193,.028,height-.94,.039,zinc,S.steel)
    b.box(.124*d,height-.004,-.112,.028,.039,.179,zinc,S.steel)
  }
  for(let y=1.13;y<height;y+=.286)b.box(0,y,-.196,.248,.021,.029,edge,S.steel)
}

function lamp(ctx,x,y,z,r,color,lit){
  const {b,detail,flare}=ctx
  const shade=color===red?0x471619:color===green?0x0d2923:color===yellow?0x3b2b14:0x293034
  if(detail){
    b.bar([x,y,z-.025],[x,y,z+.024],r*1.23,0x303636,S.rubber,10,r*1.11)
    // Open-bottomed sun visor, curved above each separate lens.
    const arc=t=>Array.from({length:10},(_,i)=>{
      const a=i/9*3.67-.264
      const top=Math.sin(a)
      return [x+r*1.23*Math.cos(a),y+r*1.23*top,z+.012+t*r*(1.08+1.23*top)]
    })
    b.loft([arc(0),arc(1)],0x23282a,S.rubber,false)
  }
  const z0=z+.032
  const ring=Array.from({length:detail?12:8},(_,i)=>{
    const a=i*Math.PI/(detail?6:4)
    return [x+r*Math.cos(a),y+r*Math.sin(a),z0]
  })
  b.fan(ring,lit?color:shade,lit?S.light:S.rubber)
  if(lit){
    if(detail)b.fan(ring.map(([u,v])=>[x+(u-x)*.58,y+(v-y)*.58,z0+.005]),
      color===red?0xff7357:color===green?0x9cffc4:color===yellow?0xffdb71:neutral,S.light)
    flare(x,y,z0+.019,r*9.3,color)
  }else if(detail){
    b.quad([x-r*.64,y+r*.25,z0+.004],[x-r*.18,y+r*.47,z0+.004],
      [x-r*.11,y+r*.62,z0+.004],[x-r*.51,y+r*.53,z0+.004],0x526265,S.rubber)
  }
}

function screen(b,y,w,h,z=.237){
  const a=w/2,l=y-h/2,t=y+h/2,k=Math.min(.126,w*.16,h*.16)
  const corners=[[-a+k,l],[a-k,l],[a,l+k],[a,t-k],[a-k,t],[-a+k,t],[-a,t-k],[-a,l+k]]
  plate(b,corners,z,.161,dark,0x303839,S.rubber)
}

function equipment(ctx,y,h,w){
  const {b,detail}=ctx
  screen(b,y,w,h)
  if(!detail)return
  for(const d of dirs){
    b.box(.27*w*d,y,-.018,.38*w,h*.75,.248,iron,S.steel)
    b.box(.27*w*d,y,-.153,.29*w,h*.65,.033,edge,S.steel)
    b.box(.44*w*d,y,.116,.024,h*.64,.112,0x515c56,S.steel)
    for(const j of dirs){
      b.box(.365*w*d,y+j*h*.394,.245,.023,.023,.008,edge,S.steel)
    }
  }
}

function distant(ctx,y,active,repeat=false,off=false){
  const {b,site}=ctx
  const outline=[[-.445,y-.21],[-.225,y-.441],[.446,y+.227],[.202,y+.469]]
  plate(b,outline,.251,.17,dark,iron,S.rubber)
  for(const d of dirs){
    const x=d*.197,v=y+d*.197
    lamp(ctx,x-.071,v+.071,.252,.078,green,!off&&active&&!(d===1&&site.flags&SLOW))
    lamp(ctx,x+.071,v-.071,.252,.078,yellow,!off&&(!active||d===1&&site.flags&SLOW))
  }
  if(repeat){
    b.box(-.188,y+.183,.165,.22,.21,.17,dark,S.rubber)
    lamp(ctx,-.188,y+.183,.254,.067,neutral,true)
  }
}

function ne2(b,y,z){
  const w=.43,h=.78
  b.box(0,y,z,w,.78,.045,dark)
  b.box(0,y,z+.028,w-.044,h-.045,.013,white,S.paint)
  for(const d of dirs){
    const a=d*.176,r=z+.043
    b.quad([-a,y-.343,r],[-a,y-.245,r],[a,y+.343,r],[a,y+.245,r],dark,S.rubber)
  }
}

function lightSignal(ctx,active){
  const {b,detail,site,label}=ctx
  const {kind,flags,ref}=site
  const low=!!(flags&LOW),repeat=!!(flags&REPEATER)
  const sh=kind==='sh',vr=kind==='vr',aux=kind==='rep'
  const ks=kind==='ks',distantKs=kind==='vks'
  const head=low?.63:aux?2.54:sh?3.43:vr||distantKs?4.16:5.28
  post(b,site,head+.11,!low&&!aux,detail)
  if(aux){
    equipment(ctx,head,.46,.38)
    const col=active?neutral:0x343b3c
    for(const d of [-1,0,1]){
      const x=d*.056,y=head+d*.087
      b.bar([x,y,.238],[x,y,.252],.038,col,active?S.light:S.rubber,8)
    }
    return
  }
  if(vr){
    distant(ctx,head,active,repeat)
    if(!repeat)ne2(b,head-1.22,.117)
  }else if(sh){
    equipment(ctx,head,.473,.585)
    for(const d of dirs){
      lamp(ctx,.158*d,head+.115,.243,.071,red,!active)
      lamp(ctx,.067*d,head-.092+.059*d,.243,.052,neutral,active)
    }
  }else if(ks||distantKs){
    equipment(ctx,head,1.027,.69)
    if(!distantKs)lamp(ctx,0,head+.235,.244,.101,red,!active)
    const three=!!(flags&COMBINED)||distantKs
    lamp(ctx,three?-.157:0,head-.155,.244,.104,green,active)
    if(three)lamp(ctx,.157,head-.155,.244,.104,yellow,distantKs&&!active)
    if(repeat)lamp(ctx,-.174,head-.382,.244,.054,neutral,true)
    if(distantKs&&!repeat)ne2(b,head-1.24,.117)
    if(flags&COMBINED)plate(b,[[-.169,head-.69],[0,head-1.04],[.169,head-.69]],.133,.033,0xf5c545)
  }else{
    // H/V exit signals with an integrated shunt signal have two red
    // lenses. Entry and block screens have the single central red lens.
    const twin=!!(flags&SHUNT),amber=!!(flags&AMBER)
    equipment(ctx,head,twin?1.57:1.26,twin?.674:.524)
    lamp(ctx,0,head+(twin?.531:.36),.245,.105,green,active)
    if(twin){
      for(const d of dirs){
        lamp(ctx,d*.159,head+.166,.245,.098,red,!active)
        lamp(ctx,d*.096,head-.182+d*.095,.245,.057,neutral,false)
      }
    }else lamp(ctx,0,head,.245,.101,red,!active)
    if(amber)lamp(ctx,0,head-(twin?.52:.357),.245,.101,yellow,active&&!!(flags&SLOW))
    if(flags&SUBSTITUTE&&detail){
      const y=head-(twin?1.014:.869)
      screen(b,y,.36,.36)
      for(const i of [-1,0,1])lamp(ctx,.089*i,y+(i?-.066:.079),.245,.038,neutral,false)
    }
    if(flags&APPROACH)distant(ctx,head-1.826,active,false,!active)
  }
  if(!low&&!vr&&!distantKs){
    const y=sh?1.133:1.849,h=sh?.81:1.412
    b.box(0,y,.128,.138,h,.046,white,S.paint)
    b.box(0,y,.155,.137,h*.504,.019,0xb52128,S.paint)
  }
  if(ref&&detail){
    const y=low?.249:sh?2.314:vr||distantKs?2.024:flags&APPROACH?2.801:3.37
    const width=Math.min(.47,.245+Math.max(0,ref.length-2)*.048)
    b.box(0,y,.16,width,.272,.045,0x282f2e,S.steel)
    label(0,y,.187,width-.021,.25,ref)
  }
}

import {elevationNear} from '../gradients.js'

export function signalModels(sites,align,ox,oz,detail,mat,held){
  const root=new T.Group(),b=new Batch(),faces=[],halos=[]
  root.name='Gleisausstattung'
  root.position.set(ox,11.5,oz)
  for(const site of sites){
    const state=align(site)
    if(!state)continue
    const {c,b:s,kind}=site,x=site.x-ox,z=site.z-oz
    const base=site.base+elevationNear(site.axisX,site.axisZ,s,-c,8,elevationNear(site.x,site.z))
    const face=(u,y,v,w,h)=>({x:x+c*u-s*v,y:y+base,z:z+s*u+c*v,c,b:s,w,h})
    const ctx={b,site,detail,
      label:(u,y,v,w,h,text,ink=labelInk,bg=paper)=>faces.push({...face(u,y,v,w,h),text,ink,bg}),
      flare:(u,y,v,d,color)=>halos.push({...face(u,y,v,d,d),color})}
    const first=b.p.length
    if(['hp','ks','vr','vks','sh','rep'].includes(kind))lightSignal(ctx,state.active&&site!==held)
    else if(['motor','manual','drive'].includes(kind))pointsCabinet(ctx)
    else fixedSign(ctx)
    if(state.stopBoard){
      const y=kind==='sh'?1.86:2.42
      b.box(0,y,.19,.463,.476,.084,dark,S.rubber)
      b.box(0,y,.24,.388,.396,.019,white,S.paint)
      b.box(0,y,.255,.236,.064,.016,dark,S.rubber)
      for(const d of dirs)b.box(d*.099,y,.255,.054,.283,.019,dark,S.rubber)
      if(state.singleBoard){
        b.box(.36,y,.19,.22,.22,.084,dark,S.rubber)
        ctx.label(.36,y,.24,.18,.18,'1')
      }
    }
    if(state.singleBoard&&(kind==='ne5'||kind==='sh7')&&(!site.ref||/^GT\s*8$/i.test(site.ref)))
      squareSign(ctx,site.ref?1.38:1.75,.28,.22,'1')
    for(let i=first;i<b.p.length;i+=3){
      const u=b.p[i],v=b.p[i+2]
      b.p[i]=x+c*u-s*v
      b.p[i+1]+=base
      b.p[i+2]=z+s*u+c*v
    }
  }
  if(!b.p.length)return
  b.mesh(mat.main,root)
  sheet(root,faces)
  sheet(root,halos,mat.flare)
  return root
}

function squareSign(ctx,y,w,h,caption){
  const {b,label}=ctx
  b.box(0,y,.054,w,h,.037,iron,S.steel)
  b.box(0,y,.078,w-.007,h-.007,.018,dark,S.rubber)
  label(0,y,.093,w-.041,h-.041,caption)
}

// Two arms carry the board, bolted to a plate on the wall to its right.
function wallMount(b,head,detail){
  const wall=wallBracket/100
  b.box(wall-.012,head,.01,.024,.6,.2,zinc,S.steel)
  for(const d of dirs){
    b.bar([-.16,head+d*.2,.01],[wall,head+d*.2,.01],.022,edge,S.steel)
    if(detail)for(const e of dirs)b.box(wall-.03,head+d*.26,.01+e*.07,.02,.03,.03,0x545851,S.steel)
  }
}

function fixedSign(ctx){
  const {b,detail,site,label}=ctx
  const {kind,flags,ref}=site,low=!!(flags&LOW)
  const head=low?.455:site.base?2.185:2.41
  if(flags&tramWallBoard)wallMount(b,head,detail)
  else post(b,site,flags&tramMainSignal?3.5:head+.092,false,detail)
  if(kind==='ne5'||kind==='sh7'){
    const y=low&&ref?head+.201:head,h=low?.575:.671
    // Keep a dwarf board between two tracks clear of the cars on both.
    const w=low?Math.max(.24,Math.min(.42,2*Math.abs(site.offset)-2.72)):.479
    b.box(0,y,.061,w,h,.053,dark,S.rubber)
    b.box(0,y,.093,w-.041,h-.044,.018,white,S.paint)
    b.box(0,y,.106,.61*w,.104*h,.012,dark,S.rubber)
    for(const d of dirs)b.box(d*.276*w,y,.106,.137*w,h*.813,.012,dark,S.rubber)
    if(ref)squareSign(ctx,y-h*.5-.143,Math.min(low?w:.763,.427+ref.length*.029),.231,ref)
    if(flags&tramMainSignal){
      b.box(0,3.04,.1,.38,.68,.17,dark,S.rubber)
      b.box(0,3.04,.195,.055,.29,.016,white,S.light)
    }
  }else if(kind==='length'){
    squareSign(ctx,head,Math.min(.764,.393+ref.length*.039),.326,ref)
  }else if(kind==='ne2')ne2(b,head,.062)
  else if(kind==='ne3'){
    b.box(0,head,.058,.214,1.53,.042,white,S.paint)
    for(let i=0;i<Number(ref);i++){
      const y=head+.467-i*.372
      b.quad([-.107,y-.164,.083],[.107,y+.05,.083],[.107,y+.166,.083],[-.107,y-.048,.083],dark)
    }
  }else if(kind==='ra10'){
    const ring=Array.from({length:15},(_,i)=>[-.356*Math.cos(i*Math.PI/14),head-.169+.356*Math.sin(i*Math.PI/14)])
    plate(b,ring,.068,.036,white,iron,S.paint)
    label(0,head+.053,.08,.23,.093,'Halt')
    label(0,head-.054,.08,.573,.101,'für Rangierfahrten')
  }else if(kind==='ne1'){
    const corners=r=>[[-.417*r,head-.255*r],[.417*r,head-.255*r],[.265*r,head+.255*r],[-.265*r,head+.255*r]]
    plate(b,corners(1),.072,.043,dark)
    plate(b,corners(.904),.079,.007,white,iron,S.paint)
  }else if(kind==='bü4')squareSign(ctx,head,.437,.627,'P')
  else if(kind==='bü')squareSign(ctx,head,.68,.34,('Bü '+ref).trim())
  else if(kind==='lf7')squareSign(ctx,head,.589,.647,ref)
  else{
    // Lf 6, Zs 3 and Zs 3v. Only unambiguous single numeric values on
    // permanent signs are imported. A speed shown here never alters play.
    const flip=low?-1:1,lf=kind==='lf6',orange=kind==='zs3v'
    const ring=r=>[[-.439*r,head+.264*flip*r],[0,head-.486*flip*r],[.439*r,head+.264*flip*r]]
    plate(b,ring(1),.075,.046,white)
    plate(b,ring(.932),.082,.007,dark)
    if(lf)plate(b,ring(.839),.09,.008,0xf4b636,iron,S.paint)
    label(0,head+.052*flip,.098,.28,.249,ref,lf?labelInk:orange?'#ffbf35':paper,lf?'#f4b636':'#171b1c')
  }
}

function pointsCabinet(ctx){
  const {b,detail,site,label}=ctx
  const {kind,ref,flags,offset}=site
  const manual=kind==='manual',powered=kind==='motor'
  const color=powered?0xdfb339:manual?0x756248:edge
  const d=-Math.sign(offset)
  const w=powered?.60:.504
  b.box(0,-.116,0,w+.047,.181,.719,0x443f38,S.steel)
  b.box(0,.028,0,w,.137,.592,iron,S.steel)
  b.box(0,.114,0,w-.017,.048,.574,color,S.paint)
  if(!detail)return
  // The connecting rods go under the near rail, below its head. No moving
  // blade here. The geometry of the blades belongs to sidetracks-mesh.js.
  const span=Math.abs(offset)-.74
  for(const s of dirs){
    b.box(d*span*.5,-.047,s*.116,span,.043,.052,0x443e37,S.steel)
    b.box(0,.147,s*.185,w-.044,.027,.039,0x967f53,S.steel)
    for(const t of dirs)b.box(t*(w*.5-.048),.17,s*.185,.037,.026,.037,0x3c4748,S.steel)
  }
  b.box(-d*w*.486,.023,0,.071,.172,.181,0x272b29,S.rubber)
  if(flags&HEATED)b.bar([-.03,.026,-.316],[d*.328,-.111,-.425],.039,0x453123,S.rubber,6)
  if(manual){
    b.box(0,.211,0,.222,.145,.162,0x252928,S.steel)
    b.bar([0,.224,0],[-d*.217,.476,.052],.026,iron,S.steel,6)
    b.bar([-d*.217,.476,-.014],[-d*.217,.476,.12],.072,0x646560,S.steel,8)
  }
  if(ref)label(0,.029,.301,.317,.103,ref)
}
