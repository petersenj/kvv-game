import { S } from '../rendering/geometry.js'
const steel=0x9ca8af, graphite=0x273342, ivory=0xeef1f0
export function bench(b,x,z,dir,wood=0xab7b51) {
  for(const a of [-1,1]) {
    b.box(x,.57,z+a*.96,.39,.39,.08,0x697683,S.steel)
    b.box(x,.397,z+a*.96,.57,.055,.23,0x4e5e68,S.steel)
  }
  for(let i=0;i<6;i++)b.box(x-.258+i*.102,.829,z,.094,.069,2.77,wood+i*0x020303)
  for(const a of [-1,0,1]) {
    b.bar([x-.25*dir,.823,z+a*1.17],[x-.25*dir,1.065,z+a*1.17],.026,steel,S.steel)
    b.bar([x-.25*dir,1.065,z+a*1.17],[x+.25*dir,1.065,z+a*1.17],.026,steel,S.steel)
    b.bar([x+.25*dir,.823,z+a*1.17],[x+.25*dir,1.065,z+a*1.17],.026,steel,S.steel)
  }
}
export function tactile(b,at,z,span) {
  const x=at(2.139),u=at(span)
  b.box((x+u)/2,.381,z,Math.abs(u-x),.009,.343,0xc5c9c6,S.tile)
  for(let i=-3;i<=3;i++)b.box((x+u)/2,.39,z+i*.043,Math.abs(u-x),.009,.019,0xb5b7b1)
  b.box(x,.385,z,.486,.009,.546,0xc7cbc7,S.tile)
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const a=x+i*.048,d=z+j*.054
    b.quad([a-.012,.395,d],[a,.395,d+.015],[a+.012,.395,d],[a,.395,d-.015],0x818b93)
  }
}

export function platformClock(b,signs,clock,x,y,z,ceiling){
  b.bar([x,y,z-.084],[x,y,z+.084],.393,0x495761,S.steel,32)
  b.box(x,(y+ceiling)/2,z,.06,ceiling-y,.082,graphite,S.steel)
  for(const k of [-1,1])signs.add(clock,[x,y,z+k*.093],.749,.749,k===1?0:Math.PI)
}

export function wasteBin(b,x,z,dir){
  b.bar([x,.392,z],[x,1.092,z],.187,0x69757c,S.steel,12,.205)
  b.bar([x,1.069,z],[x,1.113,z],.208,0xaeb9bb,S.steel,12)
  b.bar([x,1.113,z],[x,1.124,z],.179,0x151f26,S.rubber,12)
  b.bar([x,1.229,z],[x,1.291,z],.214,0x8795a0,S.steel,12,.193)
  for(const k of [-1,1]) b.box(x+.056*dir,1.158,z+k*.177,.051,.23,.022,0x53626b,S.steel)
  b.box(x-.198*dir,.876,z,.012,.123,.114,0x2b5266)
  for(let i=-1;i<=1;i++) b.box(x-.208*dir,.872,z+i*.021,.009,.059,.011,ivory,S.light)
}

export function ticketMachine(b,signs,image,at,z,dir){
  const red=0xad302c
  b.box(at(6.794),1.425,z,.531,2.085,1.073,0x454e55,S.steel)
  b.box(at(6.78),1.539,z,.525,1.899,1.084,red)
  b.box(at(6.796),2.53,z,.644,.159,1.137,0x343e45,S.steel)
  b.box(at(6.446),2.49,z,.037,.032,.981,0xf6f7df,S.light)
  b.box(at(6.477),1.838,z+.122,.096,.896,.676,graphite,S.steel)
  signs.add(image,[at(6.416),1.843,z+.122],.607,.811,-dir*Math.PI/2)
  b.box(at(6.475),1.068,z,.105,.341,.745,0x88909a,S.steel)
  b.box(at(6.412),1.077,z,.025,.184,.638,graphite,S.rubber)
  b.box(at(6.388),1.005,z,.14,.026,.642,aluminiumColor,S.steel)
  for(const [y,h] of [[2.062,.081],[1.754,.226],[1.485,.073]]){
    b.box(at(6.485),y,z-.368,.113,h+.044,.205,0x596674,S.steel)
    b.box(at(6.42),y,z-.368,.063,h,.164,0x121e23,S.rubber)
    b.box(at(6.379),y+.009,z-.368,.033,.014,.132,0x41e399,S.light)
  }
}
const aluminiumColor=0x85939b

