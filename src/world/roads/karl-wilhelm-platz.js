import {ShapeUtils,Vector2} from 'three'
import site from '../../data/karl-wilhelm-platz.json' with {type:'json'}
import {S} from '../../rendering/geometry.js'

// Lawns, globe lamps and furniture of the two gardens on Karl-Wilhelm-Platz.
// © OpenStreetMap contributors, ODbL 1.0, see scripts/build-karl-wilhelm-platz.mjs.
// Heights and shapes are estimates. The horse chestnuts are in waldstadt-trees.json.
const [tx,tz]=site.tile,at=v=>v/100
const inTile=(ix,iz)=>ix===tx&&iz===tz
const lamps=site.lamps.map(p=>p.map(at))
// The middle of the square, where the trams stop.
const middle=[1820-tx*192,-872-tz*192]

// OSM has round lanterns here instead of the usual street lamps.
export const globeLampAt=({ix,iz},x,z)=>inTile(ix,iz)&&lamps.some(([u,v])=>Math.hypot(u-x,v-z)<1)

export function globeLamp(b,q){
  const pole=0x2f3b38
  b.bar(q(0,0,0),q(0,.75,0),.12,pole,S.steel,7,.085)
  b.bar(q(0,.75,0),q(0,3.65,0),.055,pole,S.steel,6,.042)
  b.bar(q(0,3.62,0),q(0,3.74,0),.1,pole,S.steel,7,.13)
  const [x,y,z]=q(0,3.98,0)
  b.sphere(x,y,z,.27,.27,.27,0xfff3da,S.light,9)
}

export function karlWilhelmPlatz({b,ix,iz,drop}){
  if(!inTile(ix,iz))return
  const ground=(x,z)=>-(drop?.(x,z)||0)
  for(const row of site.lawns){
    const outline=Array.from({length:row.length/2},(_,i)=>new Vector2(at(row[2*i]),at(row[2*i+1])))
    const first=b.p.length/3
    for(const p of outline)b.vertex([p.x,ground(p.x,p.y)+.1,p.y],0x7f9a55,S.lawn)
    // The stone edging, and the lawn a little above the paving.
    for(const [i,j,k] of ShapeUtils.triangulateShape(outline,[])){
      const [p,q,r]=[i,j,k].map(n=>outline[n]),up=(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)<0
      b.idx.push(...up?[first+i,first+j,first+k]:[first+i,first+k,first+j])
    }
    for(const [i,p] of outline.entries()){
      const q=outline[(i+1)%outline.length],length=Math.hypot(q.x-p.x,q.y-p.y)
      if(length<.05)continue
      const u=(q.x-p.x)/length,v=(q.y-p.y)/length,w=.06,n=ground(p.x,p.y),m=ground(q.x,q.y)
      const side=(a,y,o)=>[a.x-v*o,y,a.y+u*o]
      b.quad(side(p,n+.13,-w),side(q,m+.13,-w),side(q,m+.13,w),side(p,n+.13,w),0xa9a699,S.concrete)
      for(const o of [-w,w])b.quad(side(p,n,o),side(q,m,o),side(q,m+.13,o),side(p,n+.13,o),0x9c998d,S.concrete)
    }
  }
  const box=(x,z,w,h,d,color,surface=S.paint)=>b.box(x,ground(x,z)+h/2,z,w,h,d,color,surface)
  for(const [x,z] of site.cabinets)box(at(x),at(z),.75,1.15,.4,0x8f978f)
  for(const [x,z] of site.grit){box(at(x),at(z),1,.62,.7,0xc9962f);box(at(x),at(z),1.06,.7,.3,0xb5841f)}
  for(const [x,z] of site.baskets){
    const u=at(x),v=at(z),y=ground(u,v)
    b.bar([u,y,v],[u,y+1.15,v],.035,0x4a5350,S.steel,5)
    b.bar([u+.2,y+.45,v],[u+.2,y+1.02,v],.17,0xd46b21,S.paint,8,.2)
  }
  for(const [x,z] of site.columns){
    const u=at(x),v=at(z),y=ground(u,v)
    b.bar([u,y,v],[u,y+.35,v],.68,0x7d7f78,S.concrete,16)
    b.bar([u,y+.35,v],[u,y+2.95,v],.6,0xd9d2bd,S.paint,16)
    // Posters around the column, in place of real advertising.
    for(const [k,color] of [0x9d3b33,0x33617c,0xd0a63c,0x4c7a56,0x6d4b78].entries()){
      const a=k*2*Math.PI/5,w=.5,p=(t,h)=>[u+Math.cos(a+t)*.615,y+h,v+Math.sin(a+t)*.615]
      for(let i=-2;i<2;i++)b.quad(p(i*w/2,.75),p((i+1)*w/2,.75),p((i+1)*w/2,2.55),p(i*w/2,2.55),color,S.paint)
    }
    b.bar([u,y+2.95,v],[u,y+3.1,v],.74,0x3e4a45,S.paint,16)
    b.bar([u,y+3.1,v],[u,y+3.5,v],.7,0x4c5a53,S.paint,16,.08)
  }
  // Steel hoops in a row along the kerb, each for two bicycles. OSM has no
  // direction, so the row follows the ring road around the square.
  for(const [x,z,capacity] of site.stands){
    const u=at(x),v=at(z),away=Math.hypot(u-middle[0],v-middle[1]),y=ground(u,v)
    const ox=(u-middle[0])/away,oz=(v-middle[1])/away,n=Math.max(1,Math.round(capacity/2))
    for(let i=0;i<n;i++){
      const d=(i-(n-1)/2)*1.1,cx=u-oz*d,cz=v+ox*d
      const p=(a,h)=>[cx+ox*a,y+h,cz+oz*a]
      for(const a of [-.38,.38])b.bar(p(a,0),p(a,.82),.025,0x8c9496,S.steel,5)
      b.bar(p(-.39,.82),p(.39,.82),.025,0x8c9496,S.steel,5)
      if((i+n)%3)bicycle(b,(a,h,s)=>[cx+ox*a-oz*s,y+h,cz+oz*a+ox*s],[0x394f63,0x7a2f2b,0x2f3532,0x58705b][(i+capacity)%4])
    }
  }
}

// A parked bicycle leaning against its hoop.
function bicycle(b,q,color){
  const s=.2,wheel=(a)=>{
    const ring=Array.from({length:11},(_,i)=>q(a+.33*Math.cos(i*Math.PI/5),.34+.33*Math.sin(i*Math.PI/5),s))
    for(let i=1;i<ring.length;i++)b.bar(ring[i-1],ring[i],.016,0x26292a,S.rubber,3)
  }
  wheel(-.52);wheel(.52)
  const tube=(a,c,r=.018)=>b.bar(q(...a),q(...c),r,color,S.paint,4)
  tube([-.52,.34,s],[-.18,.3,s]);tube([-.18,.3,s],[-.28,.86,s]);tube([-.25,.76,s],[.34,.8,s])
  tube([-.18,.3,s],[.34,.74,s]);tube([-.52,.34,s],[-.25,.76,s],.012);tube([.52,.34,s],[.33,.95,s])
  b.bar(q(.33,.96,s-.24),q(.33,.96,s+.24),.014,0x555b5d,S.steel,4)
  b.bar(q(-.4,.9,s),q(-.16,.9,s),.05,0x252728,S.rubber,5,.03)
}
