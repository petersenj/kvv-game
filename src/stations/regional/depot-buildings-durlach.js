import { S,tint } from '../../rendering/geometry.js'
import { screen,pairedDoor,visor,stationMark } from './depot-buildings-details.js'

// Karlsruhe-Durlach. The gable, ridge and entrances are measured. The roof
// turret and glazing are estimated from street and track photos, notably
// commons.wikimedia.org/wiki/File:Karlsruhe_Durlach_Bahnhof_20070531.jpg
// and File:Kadurlach.JPG. The ridge lies 9.2 m behind the central gable.
function lantern({at,batch}){
  const x=7.95,d=-9.2,top=16.09,half=1.48
  const ring=(y,r)=>[[-r,r],[r,r],[r,-r],[-r,-r]].map(([u,v])=>at(x+u,y,d+v))
  const copper=0x414242,roof=0x7d7770
  batch.loft([ring(10.98,half),ring(top,half)],copper,S.steel)
  batch.loft([ring(top-.109,1.62),ring(top,1.62),ring(17.39,1.04),ring(17.9,.065)],roof,S.steel)
  const base=ring(top,1.62),hip=ring(17.39,1.04),crown=at(x,17.92,d)
  for(let i=0;i<4;i++){
    batch.bar(base[i],hip[i],.032,0x55514f,S.steel,4)
    batch.bar(hip[i],crown,.033,0x584e45,S.steel,4)
    const face=(u,y,v)=>at(x+[u,v,-u,-v][i],y,d+[v,-u,-v,u][i])
    batch.quad(face(-1.62,top-.109,1.62),face(1.62,top-.109,1.62),
      face(1.48,top-.116,1.48),face(-1.48,top-.116,1.48),0x2a2926)
    for(let j=0;j<=6;j++){
      const u=(j-3)*.482
      batch.bar(face(u,11.67,half),face(u,top,half),.022,0x343738,S.steel,4)
    }
    if(i%2===0){
      batch.bar(face(0,14.73,half),face(0,14.73,half+.071),.875,0x392d28,S.steel,28)
      batch.clock(face,0,14.73,1.72,half+.077,1)
    }
  }
  batch.bar(crown,at(x,18.33,d),.047,0x302d28,S.steel,6)
  batch.sphere(...at(x,18.21,d),.097,.097,.097,0x544d42,S.steel,6)
}

function tallWindow(f,x,lit){
  const frame=0xeee9db
  f.rect(x,3.01,1.84,3.97,.036,0x746756)
  screen(f,x,1.18,4.82,1.65,4,[1.78,2.34,2.91,3.28,4.13],frame,lit)
  f.rect(x,3.28,1.65,.133,.085,frame)
  f.rect(x,3,.12,3.64,.086,frame)
  f.ledge(x,1.117,1.98,.14,.164,0xcbbb9e)
  f.ledge(x,4.949,2.09,.216,.118,0xcebda4)
}

export function durlachFront(root,f,s,i,doors,signage){
  const {width:w,rect,ledge,batch,at}=f
  const center=w/2
  rect(center,.3,w,.6,.018,0xa36c60,S.concrete)
  ledge(center,5.94,w,.21,.198,0xc3b194)
  ledge(center,6.049,w,.07,.243,0xe2ceb1)
  if(w<1.6)return
  for(const x of [.218,w-.218]){
    rect(x,3.12,.423,5.16,.031,tint(s.stone,1.14),S.concrete)
    ledge(x,5.441,.603,.181,.118,s.stone)
  }
  if(i===12){
    lantern(f)
    for(const sign of [-1,1]){
      const x=center+sign*7.69
      batch.bar(at(x,6.16,.211),at(7.95,10.64,.211),.151,0xe4d6be,S.concrete,4)
      batch.bar(at(x,6.036,.19),at(7.95,10.507,.19),.064,0x857663,S.concrete,4)
      tallWindow(f,center+sign*5.26,true)
      screen(f,center+sign*1.41,3.604,4.934,2.16,4,[4.27],0xe9e5d7,true)
    }
    stationMark(root,f,7.95,7.41,1.72,.181)
    screen(f,7.95,8.48,9.37,.72,2,[8.91],0xb8ab94)
    ledge(7.95,8.412,.919,.115,.117,s.stone)
    rect(8.16,1.66,6.04,3.007,.035,0x39362f)
    screen(f,8.16,.177,3.06,5.88,6,[2.42],0x383c39,true)
    pairedDoor(f,doors[0],2.96,2.991,0x4a4b41,.105)
    visor(f,8.16,3.217,7.09,2.73,0x55524b)
  }else if(i===1||i===8){
    const count=i===8?3:4
    for(let j=0;j<count;j++)tallWindow(f,(j+.5)*w/count,(j+i)%3!==0)
  }else{
    const n=Math.max(1,Math.round(w/3.84))
    for(let j=0;j<n;j++){
      const x=(j+.5)*w/n
      if(doors.some(u=>Math.abs(x-u)<2.178))continue
      if(i===0&&Math.abs(center-x)<2.5)continue
      if(i===0||i===6)tallWindow(f,x,j%3===0)
      else if(i===3||i===7)screen(f,x,1.89,4.36,1.57,2,[3.19],0xdfdbcb)
    }
    for(const x of doors)pairedDoor(f,x,2.49,3.12)
    if(i===0)signage(root,f,s,'Karlsruhe-Durlach',center,3.239)
  }
  batch.bar(at(.312,.33,.13),at(.312,5.985,.13),.058,s.gutter,S.steel,5)
}
