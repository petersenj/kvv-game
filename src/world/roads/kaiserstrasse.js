import { S,canvas,decal } from '../../rendering/geometry.js'
import { smooth } from '../../shared/math.js'
import { roadsideObject } from './roads-objects.js'
import { waitingBus } from '../traffic/street-tracks.js'
import register from '../../data/inner-city-trees.json' with {type:'json'}

// Kaiserstraße between Douglasstraße and Kaiserplatz. Both tracks lie in an
// asphalt street which cars use as well. The ordinary road mesh is 20 cm
// below the paved rails, so the street is built here at the level of the
// rails: lighter asphalt beside the tracks, a drainage channel, a paved strip
// with trees and parked cars, and the pavement up to the houses.
// Axis and lamps © OpenStreetMap contributors, 2026-12-26, ODbL 1.0. Trees:
// Stadt Karlsruhe, Baumkataster, see scripts/build-inner-city-trees.mjs.
// Widths follow way 36966884 and a street-level photo; parked cars are made up.
const axis=[[-357,-752.83],[-382.7,-754.95],[-477,-762.2],[-538,-766.8],[-576.5,-769.95],[-607,-772.4]]
const chain=[0]
for(let i=1;i<axis.length;i++)chain.push(chain[i-1]+Math.hypot(axis[i][0]-axis[i-1][0],axis[i][1]-axis[i-1][1]))
const total=chain.at(-1)
// Half widths: the edge of the track paving, the kerb, the parking strip and
// a line inside the houses. v is positive on the southern side.
const inner=2.6,kerb=5.9,strip=8.15,wall=12.3
const ramp=7,street=.034
const row=-4,size=192
const trees=register.kaiserstrasse

// Hirschstraße crosses. [side, from, to] along the axis.
const openings=[[-1,115.3,123.3],[1,116.4,125.4]]

const lamps=[
  [-534.6,-760.2],[-530.2,-773.4],[-599.3,-765.2],[-564.5,-776],[-548.6,-774.5],[-549.6,-760.8],[-513.6,-759],
  [-566.7,-763.8],[-600.5,-779.9],[-507.5,-772.7],[-493.7,-770.5],[-584.2,-764.8],[-583.6,-776.9],[-494.5,-758.8]
]

// Bus stop Europaplatz (Sparkasse), OSM nodes 402502204 and 3340117979. Line
// 73 to Neureut Kirchfeld starts here. The bus itself is part of the traffic.
// The layout of the shelter is estimated.
function busStop({b},frame){
  const box=(u,y,v,w,h,l,c,m)=>{
    // u runs along the kerb towards the front of the bus, v to the houses.
    const q=[-1,1].flatMap(j=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,k])=>frame(u+i*w/2,y+j*h/2,v+k*l/2)))
    b.loft([q.slice(0,4),q.slice(4)],c,m)
    b.fan(q.slice(4).reverse(),c,m)
  }
  const steel=0x596064
  for(const u of [-8.6,-4.8])for(const v of [2.75,4.05])box(u,1.17,v,.07,2.34,.07,steel,S.steel)
  box(-6.7,2.38,3.4,4.2,.09,1.75,0x6b7275,S.steel)
  box(-6.7,1.23,4.05,3.7,1.86,.03,0x92acb2,S.window)
  box(-8.6,1.23,3.4,.03,1.86,1.2,0x92acb2,S.window)
  box(-7.1,.47,3.72,2.2,.06,.4,0x976545,S.matte)
  for(const u of [-7.9,-6.3])box(u,.23,3.72,.06,.44,.3,steel,S.steel)
  box(-4.1,.46,3.7,.36,.9,.36,0x43554a,S.paint)
  box(0,1.45,1.05,.07,2.9,.07,steel,S.steel)
  // Solid panel between the two printed faces of the sign.
  box(0,2.35,1.05,.08,.875,.5,steel,S.steel)
}
function busSign(){
  return canvas(128,224,(g,w,h)=>{
    g.fillStyle='#b5142e';g.fillRect(0,0,w,h)
    g.fillStyle='#f8f6ea';g.fillRect(5,5,w-10,h-10)
    g.fillStyle='#f3cf26';g.beginPath();g.arc(w/2,54,42,0,2*Math.PI);g.fill()
    g.lineWidth=7;g.strokeStyle='#168451';g.stroke()
    g.textAlign='center';g.textBaseline='middle'
    g.fillStyle='#168451';g.font='800 56px Inter';g.fillText('H',w/2,57)
    g.fillStyle='#263543';g.font='700 18px Inter';g.fillText('Europaplatz',w/2,118,w-16)
    g.font='500 15px Inter';g.fillText('Sparkasse',w/2,138,w-16)
    g.font='800 25px Inter';g.fillText('73',w/2,172)
    g.font='500 13px Inter';g.fillText('Neureut Kirchfeld',w/2,198,w-16)
  })
}

function world(u,v){
  let i=1
  while(i<axis.length-1&&chain[i]<u)i++
  const [a,b]=axis[i-1],[c,d]=axis[i],l=chain[i]-chain[i-1],dx=(c-a)/l,dz=(d-b)/l,t=u-chain[i-1]
  return [a+t*dx+v*dz,b+t*dz-v*dx]
}
function local(x,z){
  let best=Infinity,u=0,v=0
  for(let i=1;i<axis.length;i++){
    const [a,b]=axis[i-1],l=chain[i]-chain[i-1],dx=(axis[i][0]-a)/l,dz=(axis[i][1]-b)/l
    const t=Math.max(0,Math.min(l,(x-a)*dx+(z-b)*dz)),d=Math.hypot(x-a-t*dx,z-b-t*dz)
    if(d<best){best=d;u=chain[i-1]+t;v=(x-a)*dz-(z-b)*dx}
  }
  return {u,v}
}

// Height above the street datum. Both ends run down to the ordinary roads.
const section=[[0,.236],[inner,.236],[kerb,.212],[kerb+.16,.24],[strip,.252],[wall,.27]]
export function kaiserstrasseHeight(u,v){
  const d=Math.abs(v)
  let i=1
  while(i<section.length-1&&section[i][0]<d)i++
  const [a,h]=section[i-1],[b,k]=section[i]
  const y=h+(k-h)*Math.min(1,(d-a)/(b-a))
  return street+(y-street)*smooth(Math.min(u,total-u)/ramp)
}

const open=(side,u,margin=0)=>openings.some(([s,a,b])=>s===side&&u>a-margin&&u<b+margin)

export const kaiserstrasseTrees=trees
export function onKaiserstrasse(x,z){
  const {u,v}=local(x,z)
  return u>0&&u<total&&Math.abs(v)<wall
}
export function kaiserstrasseCars(){
  const cars=[],stopAt=local(...waitingBus.front).u+6
  const posts=[...trees,...lamps].map(([x,z])=>local(x,z))
  let seed=7
  for(const side of [-1,1])for(let u=11;u<total-11;u+=5.9){
    seed=seed*16807%2147483647
    // Leave some of the bays empty.
    if(seed%100<24||open(side,u,6.5))continue
    if(side>0&&Math.abs(u-stopAt)<19)continue
    if(posts.some(p=>p.v*side>0&&Math.abs(p.u-u)<3))continue
    cars.push({u,v:side*(kerb+1.28),side})
  }
  return cars
}

export function addKaiserstrasse(ctx){
  const {b,d,ix,iz}=ctx
  if(iz!==row||ix<-4||ix>-2)return
  const west=ix*size,east=west+size
  const inside=(u,v)=>{const [x]=world(u,v);return x>=west&&x<east}
  const p=(u,v,y=0)=>{
    const [x,z]=world(u,v)
    return [x-west,kaiserstrasseHeight(u,v)+y,z-iz*size]
  }
  // Seen from above, in either order of the two edges.
  const face=(u,w,v,k,c,m,lift=0)=>{
    const q=[p(u,v,lift),p(u,k,lift),p(w,k,lift),p(w,v,lift)]
    if(k<v)q.reverse()
    b.quad(...q,c,m)
    return q
  }
  const cuts=new Set([0,total,...chain,...openings.flatMap(o=>o.slice(1))])
  for(let u=1.75;u<ramp;u+=1.75){cuts.add(u);cuts.add(total-u)}
  // The street is straight between these rows, so a few long quads do. A row
  // on each tile edge keeps the halves apart.
  for(const x of [-384,-576])cuts.add(local(x,-752.8-(-357-x)*.078).u)
  const rows=[...cuts].sort((a,c)=>a-c)
  for(let i=1;i<rows.length;i++){
    const u=rows[i-1],w=rows[i]
    if(w-u<.01||!inside((u+w)*.5,0))continue
    for(const side of [-1,1]){
      const at=v=>v*side
      face(u,w,at(inner),at(kerb),0x9b968c,S.asphalt)
      if(open(side,(u+w)*.5)){
        // The side street comes up to the level of the rails.
        const [l,n]=[p(u,at(kerb)),p(w,at(kerb))]
        const [o,q]=[[u,wall],[w,wall]].map(([s,v])=>{const e=p(s,at(v));e[1]=street+.002;return e})
        const quad=[l,o,q,n]
        if(side<0)quad.reverse()
        b.quad(...quad,0x7f7d79,S.asphalt)
        continue
      }
      face(u,w,at(kerb),at(kerb+.16),0x55534f,S.concrete)
      face(u,w,at(kerb+.16),at(kerb+.34),0xbcb9ae,S.concrete)
      face(u,w,at(kerb+.34),at(strip),0x9f9b93,S.concrete)
      const first=b.idx.length
      face(u,w,at(strip),at(wall),0xbeb9b0,S.concrete)
      ;(b.footways??=[]).push([first,b.idx.length])
      face(u,w,at(strip),at(strip+.14),0x8b8780,S.concrete,.003)
      const n=Math.ceil((w-u)/4.6)
      for(let j=0;j<n;j++)for(const [v,k,c] of [[kerb+.34,strip,0xb3aea4],[strip+.14,strip+2.1,0xd6d0c4]]){
        const e=u+(w-u)*j/n,f=u+(w-u)*(j+1)/n
        const q=[p(e,at(v),.004),p(f,at(v),.004),p(f,at(k),.004),p(e,at(k),.004)]
        d.stamp('paving',...(side<0?q:[q[1],q[0],q[3],q[2]]),c,S.asphalt)
      }
    }
  }
  // Kerbs along the mouths of Hirschstraße.
  for(const [side,...ends] of openings)for(const u of ends){
    if(!inside(u,0))continue
    const q=[p(u,side*kerb),p(u,side*wall)],foot=q.map(([x,,z])=>[x,0,z])
    b.quad(q[0],q[1],foot[1],foot[0],0xaaa69c,S.concrete)
    b.quad(q[1],q[0],foot[0],foot[1],0xaaa69c,S.concrete)
  }
  const [a,c]=[world(0,0),world(total,0)],heading=Math.atan2(c[1]-a[1],c[0]-a[0])
  const object=(kind,{u,v},angle,value)=>{
    if(!inside(u,v))return
    const [x,,z]=p(u,v),y=kaiserstrasseHeight(u,v),turn=Math.round(angle/(2*Math.PI)*256)&255
    const bytes=kind===64?value:[turn,value]
    let i=0
    roadsideObject({...ctx,drop:()=>-y},kind,{x,y:z},{byte:()=>bytes[i++]})
  }
  const front=local(...waitingBus.front)
  if(inside(front.u,kerb)){
    // The axis runs west, the bus faces east.
    const frame=(u,y,v)=>p(front.u-u,kerb+v,y)
    busStop(ctx,frame)
    // The checks build this tile in Node, where nothing can be painted.
    const texture=globalThis.document&&busSign(),[x,y,z]=frame(0,2.35,1.05)
    const {dx,dz}=waitingBus,yaw=Math.atan2(dx,dz)
    if(texture)for(const side of [1,-1])
      decal(ctx.root,texture,[x+side*dx*.055,y,z+side*dz*.055],.49,.865,side>0?yaw:yaw+Math.PI,0,false)
  }
  // Drawn last, so the seeded scenery of the tile stays as it was.
  for(const [i,[x,z]] of trees.entries())object(64,local(x,z),0,[96+i*37%31,50+i*13%9])
  for(const [x,z] of lamps){
    const q=local(x,z)
    object(70,q,heading+(q.v>0?.5:-.5)*Math.PI,9)
  }
  for(const q of kaiserstrasseCars())object(69,q,heading+(q.side>0?Math.PI:0),0)
}
