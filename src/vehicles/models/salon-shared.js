import { S,decal } from '../../rendering/geometry.js'

const rail=0xf4bc2d, dark=0x323941, aluminium=0x84949b
const fabric=0xb52630, fabricEdge=0x691522
export function seat(b,x,z,d,regional=false) {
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
export function handRail(b,x,z){
  b.bar([x,.451,z],[x,2.668,z],.019,rail,S.cab,10)
  b.bar([x,.43,z],[x,.53,z],.034,aluminium,S.steel)
  b.bar([x,2.608,z],[x,2.699,z],.036,aluminium,S.steel)
  b.bar([x,1.373,z],[x,1.483,z],.043,dark,S.cab)
  const sign=Math.sign(x)
  b.box(x-sign*.036,1.428,z,.032,.093,.069,0xe3b735,S.cab)
  b.box(x-sign*.056,1.433,z,.018,.034,.039,0xcf3034,S.cab)
}
export function indicators(group,b,sign,z,enabled) {
  b.box(0,2.503,z,1.242,.311,.105,0x181e23,S.cab)
  b.box(0,2.327,z,1.108,.014,.101,0x535f69,S.steel)
  b.box(0,2.376,z,.673,.013,.119,enabled?0x82e0b0:0xbacaca,S.light)
  for(const s of [-1,1]){
    b.bar([s*.47,2.635,z],[s*.47,2.68,z],.02,aluminium,S.steel)
    decal(group,sign,[0,2.519,z+s*.056],1.15,.202,s<0?Math.PI:0,0,false)
  }
}
