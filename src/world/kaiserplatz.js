import {Group} from 'three'
import {Batch,S} from '../rendering/geometry.js'

// The lawn within the tram ring at Kaiserplatz, with the equestrian statue
// of Wilhelm I (Adolf Heer, 1897). It faces east, as if riding into the
// city. Lawn and statue share one mesh of about 1,600 triangles.
// Outline, paths and position © OpenStreetMap contributors, 2026-12-24
// (ways 284686739, 650081272 and 661802437, node 879634519), EPSG:25832.
// The rim keeps clear of the ballast. Heights are estimated from photos.
const centre=[-685.4,-779.4],street=11.3
const outline=[
  [-668.3,-751.6],[-675.4,-750.1],[-683.5,-749.4],[-690.6,-750.2],[-697.8,-751.7],[-705.6,-754.1],
  [-712.0,-756.9],[-719.4,-761.1],[-722.9,-763.8],[-726.5,-768.4],[-728.3,-772.3],[-729.1,-775.3],
  [-729.6,-781.7],[-728.7,-786.8],[-726.3,-792.6],[-723.6,-796.3],[-719.6,-799.3],[-714.3,-802.3],
  [-708.2,-804.2],[-701.2,-806.3],[-692.6,-807.9],[-687.4,-808.3],[-681.8,-808.1],[-677.2,-807.3],
  [-671.9,-806.2],[-666.6,-804.3],[-660.2,-801.4],[-655.2,-798.0],[-650.2,-794.2],[-646.7,-789.5],
  [-644.4,-784.8],[-643.7,-776.6],[-644.6,-770.3],[-647.0,-765.2],[-649.4,-762.2],[-652.0,-759.5],
  [-654.8,-757.5],[-658.4,-755.3],[-663.5,-753.2]
]
const paths=[
  [[-727,-790.9],[-719.5,-789.6],[-712.1,-789.1],[-698.2,-790.7],[-693.2,-791.8],[-687.9,-791.9],[-680.2,-791.6],
    [-673.8,-789.9],[-665.6,-786.5],[-656.6,-784.2],[-647.2,-783.4],[-645.5,-783.3]],
  [[-727,-773.6],[-718.1,-773.3],[-711.7,-772.2],[-698.4,-768.1],[-693.1,-766.4],[-683.9,-765],[-678.2,-764.9],
    [-663.4,-767.7],[-658.1,-767.9],[-648.6,-766.4]]
]
const tile=[-4,-5],origin=tile.map(i=>i*192)
export const kaiserplatzTile=(ix,iz)=>ix===tile[0]&&iz===tile[1]

// Height of the lawn against the distance from the centre to the rim.
const profile=[[0,1.2],[.35,1.14],[.6,.9],[.8,.48],[.93,.15],[1,.03]]
export function kaiserplatzHeight(x,z){
  const px=x-centre[0],pz=z-centre[1]
  for(const [i,a] of outline.entries()){
    const b=outline[(i+1)%outline.length]
    const ax=a[0]-centre[0],az=a[1]-centre[1],bx=b[0]-centre[0],bz=b[1]-centre[1]
    const det=ax*bz-az*bx,u=(px*bz-pz*bx)/det,v=(ax*pz-az*px)/det
    if(u< -1e-9||v< -1e-9)continue
    // Each ring of the mesh is parallel to the rim, so this is exact.
    const t=u+v,j=profile.findIndex(([r])=>r>=t)
    if(j<0)return 0
    if(!j)return profile[0][1]
    const [r,h]=profile[j-1],[q,k]=profile[j]
    return h+(k-h)*(t-r)/(q-r)
  }
  return 0
}

function lawn(b){
  const green=0x96a95a
  const rings=profile.slice(1).map(([r,h])=>outline.map(([x,z])=>[(x-centre[0])*r,h,(z-centre[1])*r]))
  b.loft(rings,green,S.lawn)
  const n=b.p.length/3
  b.vertex([0,profile[0][1],0],green,S.lawn)
  for(const p of rings[0])b.vertex(p,green,S.lawn)
  for(let i=0;i<outline.length;i++)b.idx.push(n,n+1+(i+1)%outline.length,n+1+i)
}

function path(b,points){
  const line=[]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i],n=Math.ceil(Math.hypot(u-x,v-z)/1.6)
    for(let k=i>1?1:0;k<=n;k++)line.push([x+(u-x)*k/n,z+(v-z)*k/n])
  }
  const row=i=>{
    const a=line[Math.max(0,i-1)],c=line[Math.min(line.length-1,i+1)],len=Math.hypot(c[0]-a[0],c[1]-a[1])
    return [-1.1,1.1].map(w=>{
      const x=line[i][0]-(c[1]-a[1])/len*w,z=line[i][1]+(c[0]-a[0])/len*w
      return [x-centre[0],kaiserplatzHeight(x,z)+.05,z-centre[1]]
    })
  }
  b.loft(line.map((_,i)=>row(i)),0x9a968c,S.pavers,false)
}

// Loft oval sections [x, y, half height, half width] along the middle
// plane of the statue, or beside it.
function body(b,sections,color,z=0,k=8){
  const rings=sections.map(([x,y,a,w],i)=>{
    const p=sections[Math.max(0,i-1)],q=sections[Math.min(sections.length-1,i+1)]
    const len=Math.hypot(q[0]-p[0],q[1]-p[1]),dx=(q[0]-p[0])/len,dy=(q[1]-p[1])/len
    return Array.from({length:k},(_,j)=>{
      const t=j*2*Math.PI/k,u=a*Math.cos(t)
      return [x-dy*u,y+dx*u,z+w*Math.sin(t)]
    })
  })
  b.loft(rings,color,S.matte)
  b.fan(rings[0].slice().reverse(),color,S.matte)
  b.fan(rings.at(-1),color,S.matte)
}

function statue(b){
  const bronze=0x5d8674,dark=0x48695c
  const limb=(points,r,color=bronze)=>{
    for(let i=1;i<points.length;i++)b.bar(points[i-1],points[i],r[i-1],color,S.matte,6,r[i])
  }
  // Horse, walking with the left foreleg raised.
  body(b,[[-1.45,1.95,.22,.2],[-1.2,1.97,.52,.46],[-.6,1.85,.55,.52],[.2,1.82,.55,.52],[.85,1.95,.58,.47],[1.22,2.02,.4,.32]],bronze)
  body(b,[[.8,2.1,.55,.34],[1.2,2.72,.36,.22],[1.4,3.3,.22,.17]],bronze)
  body(b,[[1.28,3.42,.17,.15],[1.55,3.16,.23,.17],[1.88,2.68,.13,.12]],bronze)
  body(b,[[-1.38,2.2,.1,.1],[-1.75,1.75,.17,.15],[-1.85,.85,.05,.05]],dark,0,6)
  for(const z of [-.09,.09])b.bar([1.3,3.5,z],[1.33,3.78,z*1.3],.07,bronze,S.matte,5,.01)
  limb([[-1.1,1.75,.28],[-1.32,.9,.28],[-1.2,.05,.28]],[.32,.13,.12])
  limb([[-1.05,1.75,-.28],[-.95,.9,-.28],[-.82,.05,-.28]],[.32,.13,.12])
  limb([[.95,1.75,.26],[1.06,.9,.26],[1.06,.05,.26]],[.25,.12,.12])
  limb([[.95,1.75,-.26],[1.55,1.5,-.26],[1.48,.85,-.26]],[.25,.13,.11])
  // Rider in a general's coat and spiked helmet.
  body(b,[[-.08,2.25,.34,.4],[-.06,2.75,.27,.31],[0,3.2,.28,.42],[.02,3.48,.12,.16]],bronze)
  body(b,[[.05,2.5,.2,.42],[-.6,2.4,.16,.56],[-1.05,1.75,.08,.5]],dark)
  b.sphere(.07,3.66,0,.19,.23,.17,bronze,S.matte,7)
  limb([[.05,3.72,0],[.04,3.94,0],[.04,4.2,0]],[.24,.09,.01],dark)
  for(const s of [-1,1]){
    limb([[0,3.3,s*.4],[.02,2.85,s*.56],[.55,2.8,s*.16]],[.15,.12,.08])
    limb([[-.02,2.35,s*.3],[.5,2.02,s*.6],[.3,1.3,s*.62],[.62,1.22,s*.66]],[.24,.18,.12,.08],s<0?bronze:dark)
  }
}

function pedestal(b){
  const granite=0x80584c,light=0x94685a,dark=0x6d4a41,bronze=0x48695c
  let y=0
  const block=(w,h,d,color)=>{b.box(0,y+h/2,0,w,h,d,color,S.matte);y+=h}
  // The lowest step continues below the lawn.
  b.box(0,-.15,0,7.4,.3,5.8,dark,S.matte)
  block(7.4,.35,5.8,granite);block(6.6,.35,5,light);block(5.8,.35,4.2,granite)
  block(4.9,1.3,3.4,dark);block(5.1,.15,3.6,light)
  const panel=y+1.1
  block(4.2,2.2,2.6,granite)
  block(4.6,.2,3,light);block(4.9,.2,3.3,dark);block(4.3,.25,2.7,light)
  block(4.1,.18,1.5,0x5d8674)
  for(const s of [-1,1])b.box(0,panel,s*1.33,3.3,1.75,.1,bronze,S.matte)
  return y
}

export function buildKaiserplatz(mat){
  const root=new Group(),b=new Batch()
  root.name='Kaiserplatz · Kaiser-Wilhelm-Denkmal'
  root.position.set(origin[0],street,origin[1])
  lawn(b)
  for(const line of paths)path(b,line)
  const figure=new Batch(),top=pedestal(figure),first=figure.p.length
  statue(figure)
  // Turn towards Kaiserstraße and stand the statue on its pedestal.
  const cos=Math.cos(.085),sin=Math.sin(.085),scale=1.15,n=b.p.length/3
  for(let i=0;i<figure.p.length;i+=3){
    const k=i<first?1:scale,x=figure.p[i]*k,z=figure.p[i+2]*k
    b.p.push(x*cos-z*sin,profile[0][1]-.05+(i<first?figure.p[i+1]:top+figure.p[i+1]*k),x*sin+z*cos)
  }
  b.attr.push(...figure.attr)
  for(const i of figure.idx)b.idx.push(n+i)
  // The building fade in landscape.js expects vertices local to the tile.
  for(let i=0;i<b.p.length;i+=3){
    b.p[i]+=centre[0]-origin[0]
    b.p[i+2]+=centre[1]-origin[1]
  }
  b.mesh(mat.main,root)
  return root
}
