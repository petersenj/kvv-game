import * as T from 'three'
import { Batch, S } from '../../rendering/geometry.js'
import { smooth, clamp } from '../../shared/math.js'
import { slidingSteps } from '../train-running.js'
import { sprintDoors } from '../vehicle-layout.js'
import { sides, flank, length, steel, frost, seal, scarlet, trim, pane, sill, pearl } from './sprint-parts.js'

function roofGear(b){
  // Air intakes sit in a recessed duct between the painted fairings.
  for(const z of [6.232,13.768]){
    b.box(0,3.257,z,1.48,.032,2.935,0x535f68,S.steel)
    for(const d of sides){
      const cover=[[.454,3.283],[.548,3.354],[.69,3.367],[.77,3.328],[.807,3.246]]
      b.loft([z-1.42,z+1.42].map(v=>cover.map(([x,y])=>[d*x,y,v])),0xc8d3dd,S.paint,false)
      for(const f of sides){
        b.fan(cover.map(([x,y])=>[d*x,y,z+1.42*f]),0x929eab,S.body)
      }
    }
    for(let i=0;i<17;i++){
      const v=z+(i-8)*.151
      b.box(0,3.31,v,.984,.063,.097,trim,S.steel)
      b.box(0,3.342,v+.028,.984,.013,.028,0x748493,S.steel)
    }
  }
  // Hinged arm, pitch link, paired insulators and two contact strips.
  // The common overhead wire centre is at 4.760 with a 25 mm section.
  b.box(0,3.27,10,1.572,.052,3.634,0x536473,S.steel)
  for(const d of sides){
    const path=(x,y,z)=>[d*x,y,z]
    for(const z of [8.961,11.142]){
      b.bar(path(.491,3.28,z),path(.491,3.521,z),.065,0x5d352c,S.steel)
      for(let j=0;j<4;j++)b.bar(path(.491,3.343+j*.045,z),path(.491,3.367+j*.045,z),.098,0x643a36,S.rubber,10)
    }
    b.box(d*.49,3.54,10,.095,.086,2.567,trim,S.steel)
    b.bar(path(.393,3.599,10.96),path(.314,4.063,8.874),.044,0x394857,S.steel,10)
    b.bar(path(.317,4.063,8.874),path(.266,4.607,10.754),.032,trim,S.steel)
    b.bar(path(.256,4.134,8.979),path(.372,4.548,10.754),.016,trim,S.steel,6)
    b.bar(path(.452,3.568,10.063),path(.38,3.984,8.978),.017,steel,S.steel,6)
    b.bar(path(.36,4.065,8.874),path(.277,4.065,8.874),.073,0x5f6b77,S.steel,12)
    b.bar(path(.272,4.612,10.754),path(.37,4.683,10.754),.031,0x62584f,S.steel)
    b.box(d*.37,4.685,10.754,.063,.047,.542,0x253342,S.steel)
  }
  for(const [y,z,w] of [[3.579,10.96,.513],[4.063,8.874,.34],[4.607,10.754,.39]]){
    b.bar([-w,y,z],[w,y,z],.042,0x394956,S.steel)
  }
  for(const z of [10.546,10.962]){
    b.box(0,4.717,z,1.62,.029,.064,0x445462,S.steel)
    b.box(0,4.739,z,1.604,.017,.041,0x13181d,S.rubber)
    for(const d of sides){
      b.bar([d*.801,4.728,z],[d*.942,4.643,z],.018,trim,S.steel,6)
      b.bar([d*.942,4.643,z],[d*1.003,4.529,z],.018,trim,S.steel,6)
    }
  }
}

function bogie(mat){
  const pivot=new T.Group(),frame=new Batch(),wheel=new Batch()
  const radius=.321,h=.07+radius
  pivot.name='Drehgestell'
  frame.box(0,h+.029,0,1.75,.178,.678,trim,S.steel)
  wheel.bar([-.779,0,0],[.779,0,0],.083,trim,S.steel)
  for(const d of sides){
    const disc=(a,c,r,tone,m=S.steel,n=20)=>wheel.bar([d*a,0,0],[d*c,0,0],r,tone,m,n)
    disc(.652,.682,.344,0x494e54)
    disc(.682,.792,radius,0x868c8e)
    disc(.792,.818,.277,0x2a343b)
    disc(.819,.853,.193,0x6a7074)
    disc(.854,.866,.106,trim)
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3
      const y=.141*Math.cos(a),z=.141*Math.sin(a)
      wheel.bar([d*.853,y,z],[d*.868,y,z],.018,seal,S.rubber,6)
    }
    frame.box(d*.943,h,0,.135,.153,2.158,0x24303a,S.steel)
    frame.bar([d*.937,.452,0],[d*.937,.687,0],.164,seal,S.rubber,12)
    for(const s of sides){
      frame.box(d*.925,h,s*.865,.191,.221,.324,0x44505a,S.steel)
      frame.bar([d*.854,h,s*.865],[d*1.041,h,s*.865],.092,0x636e7b,S.steel,12)
      frame.bar([d*.891,.311,s*.57],[d*.878,.538,s*.57],.082,seal,S.rubber)
      frame.bar([d*.865,.56,s*.24],[d*.865,.357,s*.75],.039,0x606974,S.steel)
    }
  }
  frame.mesh(mat.main,pivot)
  const front=wheel.mesh(mat.main,pivot),rear=front.clone()
  pivot.add(rear)
  front.position.set(0,h,-.865)
  rear.position.set(0,h,.865)
  return pivot
}

function entrance(b,z){
  for(const d of sides){
    const add=(x,y,u,w,h,l,c,m=S.paint)=>b.box(d*x,y,u,w,h,l,c,m)
    add(1.233,.276,z,.082,.177,1.501,trim,S.body)
    add(1.255,.345,z,.051,.041,1.47,seal,S.rubber)
    add(1.243,.42,z,.083,.025,1.47,steel,S.steel)
    add(1.245,2.564,z,.085,.106,1.502,seal,S.rubber)
    add(1.295,2.578,z,.016,.016,1.323,frost,S.light)
    add(1.184,2.539,z,.073,.144,1.436,0xa9b8c2,S.cab)
    add(1.152,2.464,z,.043,.013,1.39,0xffefd7,S.light)
    for(const s of sides){
      const u=z+s*.721
      add(1.24,1.465,u,.092,2.109,.061,seal,S.rubber)
      add(1.17,1.465,u,.057,2.104,.097,steel,S.steel)
      add(1.136,1.465,u,.017,2.104,.073,0xe3e6e5,S.cab)
      add(1.132,1.467,u,.015,.261,.075,trim,S.cab)
      add(1.122,1.454,u,.016,.059,.046,scarlet,S.cab)
      add(1.288,1.37,u,.011,1.84,.014,scarlet)
    }
  }
}

function leafShape(b,g,dir,sgn,x,z){
  const outer=(offset,y,w,h,c,m=S.paint)=>b.box(x+dir*offset,y,z,.009,h,w,c,m)
  b.box(x,.638,z,.057,.414,.683,seal,S.rubber)
  b.box(x,2.453,z,.057,.126,.683,seal,S.rubber)
  outer(.031,.641,.663,.395,scarlet)
  outer(.032,2.449,.663,.103,scarlet)
  outer(-.031,.648,.656,.363,0x70818d,S.cab)
  pane(b,g,dir,x+dir*.028,1.616,z,.683,1.546,.063,.049)
  for(const s of sides){
    const u=z+s*.327
    b.box(x+dir*.019,1.476,u,.029,2.079,.024,seal,S.rubber)
    if(s===sgn)b.box(x+dir*.039,1.464,u,.008,2.053,.019,scarlet,S.paint)
  }
  for(const q of [-.053,.04]){
    b.box(x+dir*q,1.116,z,.017,.032,.662,q<0?steel:0xc2ced0,S.steel)
    b.box(x+dir*q,1.147,z,.012,.014,.662,seal,S.rubber)
  }
  for(const y of [.976,2.177]){
    for(let j=-2;j<3;j++)b.box(x+dir*.037,y,z+j*.101,.006,.014,.061,0xb6c1c4,S.cab)
  }
  const u=z-sgn*.194
  const disc=(a,c,r,col,m)=>b.bar([x+dir*a,1.326,u],[x+dir*c,1.326,u],r,col,m,14)
  disc(-.023,.039,.079,seal,S.rubber)
  disc(.039,.046,.069,steel,S.steel)
  const start=b.attr.length/4
  disc(.046,.052,.054,0x334651,S.light)
  const stop=b.attr.length/4
  disc(.052,.059,.038,trim,S.rubber)
  for(const s of sides)for(const h of sides)b.bar(
    [x+dir*.061,1.326,u+s*.028],[x+dir*.061,1.326+.013*h,u+s*.009],.0032,pearl,S.cab,4)
  return [start,stop]
}
function doors(car,b,mat,traffic){
  const fixed=new Batch(),panes=new Batch(),leaves=[],steps=[],templates=[]
  const tread=new Batch()
  tread.box(0,.388,0,.409,.043,1.335,0x535f69,S.steel)
  tread.box(.18,.412,0,.044,.009,1.311,0xf6c84a,S.cab)
  tread.box(.205,.394,0,.005,.028,1.325,0xf4bc39,S.cab)
  for(let j=0;j<9;j++)tread.box(-.156+j*.035,.412,0,.012,.012,1.284,0x26323e,S.rubber)
  for(const z of sprintDoors){
    entrance(b,z)
    const step=tread.mesh(mat.main,car)
    step.position.z=z
    step.name='Schiebetritt'
    steps.push(step)
    for(const sgn of sides){
      leafShape(fixed,panes,-1,sgn,-flank,z+sgn*.345)
      const leaf=new T.Group()
      const shell=new Batch(),glass=new Batch()
      const [start,end]=leafShape(shell,glass,1,sgn,0,0)
      const tone=shell.mesh(mat.main,leaf).geometry.attributes.tone
      glass.mesh(mat.glazing,leaf)
      leaf.name='Türflügel'
      car.add(leaf)
      leaves.push({leaf,sgn,z,locked:false})
      templates.push({tone,start,end,state:0})
    }
  }
  const other=[fixed.mesh(mat.main,car),panes.mesh(mat.glazing,car)]
  const deploy=slidingSteps(steps)
  function move(track,pos,openness,d,mask){
    for(const o of other)o.scale.x=d
    deploy(track,pos,d,smooth(openness*3),mask)
    for(let i=0;i<leaves.length;i++){
      const door=leaves[i]
      door.locked=!(mask&(1<<(i>>1)))
      const open=door.locked?0:openness
      const plug=smooth(open*5)*.117
      const slide=smooth((open-.13)/.87)*.701
      door.leaf.scale.x=d
      door.leaf.position.set(d*(flank+plug),0,door.z+door.sgn*(.345+slide))
    }
    if(!traffic)mat.doorLight?.(leaves,d,openness)
  }
  function indicate(sim){
    const state=sim.doorMode==='closing'?(sim.time%.5<.27?2:0):sim.doorMode==='closed'?0:1
    for(const [i,t] of templates.entries()){
      const code=leaves[i].locked?0:state
      if(t.state===code)continue
      t.state=code
      const rgb=code===1?[.146,1,.528]:code===2?[1,.17,.126]:[.2,.274,.32]
      for(let j=t.start;j<t.end;j++)t.tone.setXYZ(j,...rgb)
      t.tone.needsUpdate=true
    }
  }
  return {move,indicate}
}

export function sprintRunning(car,b,mat,traffic){
  roofGear(b)
  b.box(0,.254,10,2.272,.147,11.321,trim,S.rubber)
  const first=bogie(mat),last=first.clone(),pivots=[first,last]
  first.position.z=2.978
  last.position.z=length-first.position.z
  car.add(first,last)
  const vestibules=doors(car,b,mat,traffic)
  function move(track,pos,openness,reverse,side,mask){
    const sign=reverse?1:-1
    const yaw=car.rotation.y
    for(const pivot of pivots){
      // The opposite traffic alignment exposes only at(), and always
      // faces the reverse direction.
      const f=track.frame?.(pos+sign*pivot.position.z)
      const delta=f?Math.atan2(sign*f.b,-sign*f.c)-yaw:0
      pivot.rotation.y=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.41,.41)
      pivot.children[1].rotation.x=pivot.children[2].rotation.x=pos*sign/.321
    }
    vestibules.move(track,pos,openness,side===-1?-1:1,mask)
    return (first.rotation.y-last.rotation.y)/(last.position.z-first.position.z)
  }
  return {move,indicate:vestibules.indicate}
}
