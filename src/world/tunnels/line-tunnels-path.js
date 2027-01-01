import { clampToStart as clamp } from '../../shared/math.js'
import survey from '../../data/line-tunnels-data.json' with {type:'json'}

// The line tunnels are georeferenced independently of stops and travel
// direction. Keep their surveyed portals fixed when switching running track.
const cell=128
const key=(x,z)=>Math.floor(x/cell)*65536+Math.floor(z/cell)
const bins=new Map(),tiles=new Set()

function axis(points){
  const chain=[0]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1]
    chain.push(chain.at(-1)+Math.hypot(points[i][0]-x,points[i][1]-z))
  }
  const length=chain.at(-1)
  function sample(t){
    const d=length*t
    let j=1
    while(j<chain.length-1&&chain[j]<d)j++
    const a=points[j-1],b=points[j],u=(d-chain[j-1])/(chain[j]-chain[j-1])
    return [a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])]
  }
  return {length,sample}
}

function prepare(record){
  const rails=record.axes.map(axis),double=rails.length===2
  const length=rails.reduce((v,r)=>v+r.length,0)/rails.length
  const total=Math.ceil(length/3),step=length/total
  const raw=d=>{
    const a=rails[0].sample(d/length)
    if(!double)return a
    const b=rails[1].sample(d/length)
    return [(a[0]+b[0])*.5,(a[1]+b[1])*.5]
  }
  // Soften the vertices of the surveyed alignment by a similar amount to
  // Track.frame(). Unlike a global spline, this also preserves short straights.
  const path=[]
  for(let i=0;i<=total;i++){
    const d=i*step,r=Math.min(d,length-d,15)/5
    let x=0,z=0
    for(let j=-5;j<=5;j++){
      const p=raw(d+j*r),w=(6-Math.abs(j))/36
      x+=w*p[0];z+=w*p[1]
    }
    path.push([x,z])
  }
  const frames=path.map(([x,z],i)=>{
    const a=path[Math.max(0,i-1)],b=path[Math.min(total,i+1)]
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
    return {x,z,b:dx/l,c:-dz/l,s:i*step}
  })
  function frame(s){
    const t=s/step,j=clamp(Math.floor(t),0,total-1)
    const a=frames[j],v=frames[j+1]
    const b=a.b+(v.b-a.b)*clamp(t-j,0,1),c=a.c+(v.c-a.c)*clamp(t-j,0,1)
    const l=Math.hypot(b,c)
    return {x:a.x+(v.x-a.x)*(t-j),z:a.z+(v.z-a.z)*(t-j),b:b/l,c:c/l,s}
  }
  const half=record.width?record.width*.5:
    record.ref==='4950'?6.13:record.ref==='4111'?5.53:record.underpass&&double?5.34:double?5.05:
    record.ref==='4201'?3.88:record.underpass?3.39:record.name==='Rappentunnel'?3.39:2.87
  const height=record.height??(record.underpass?5.92:double?8.05:record.ref==='4201'?6.9:6.42)
  const spring=record.underpass?height-.06:double?2.12:record.ref==='4201'?3.04:3.47
  const tube={...record,nominal:record.length,half,spring,height,frames,length,frame,double,rails}
  // Bin short stretches instead of searching a full 900 m tube per camera
  // frame. Include approach space for the exterior camera and for the HUD.
  const ranges=new Map()
  for(let j=0;j<=total;j++){
    const {x,z}=frames[j]
    for(let i=Math.floor((x-64)/cell);i<=Math.floor((x+64)/cell);i++){
      for(let k=Math.floor((z-64)/cell);k<=Math.floor((z+64)/cell);k++){
        const id=i*65536+k
        if(!ranges.has(id))ranges.set(id,{tube,start:Math.max(1,j)})
        ranges.get(id).end=Math.min(total,j+1)
      }
    }
    for(let i=Math.floor((x-110)/192);i<=Math.floor((x+110)/192);i++){
      for(let k=Math.floor((z-110)/192);k<=Math.floor((z+110)/192);k++)tiles.add(i*65536+k)
    }
  }
  for(const [id,range]of ranges){
    if(!bins.has(id))bins.set(id,[])
    bins.get(id).push(range)
  }
  return tube
}

export const tunnels=survey.tunnels.map(prepare)

export function projection(tube,x,z,start=1,end=tube.frames.length-1){
  const {frames,length}=tube
  let best=Infinity,at=0,cross=0,dir=0
  for(let j=start;j<=end;j++){
    const a=frames[j-1],v=frames[j]
    const dx=v.x-a.x,dz=v.z-a.z,u=x-a.x,w=z-a.z
    const t=(dx*u+dz*w)/(dx*dx+dz*dz)
    const k=clamp(t,0,1)
    const dist=(u-k*dx)**2+(w-k*dz)**2
    if(dist>=best)continue
    best=dist
    at=a.s+((j===1&&t<0||j===frames.length-1&&t>1)?t:k)*(v.s-a.s)
    cross=(w*dx-u*dz)/Math.hypot(dx,dz)
    dir=j
  }
  return {s:at,depth:Math.min(at,length-at),cross,distance:Math.sqrt(best),dir}
}

// Signed longitudinal position relative to the closer portal. A nearby
// crossing rail, or a distant extension of a portal tangent, is not inside.
function locate(track,s){
  const f=track.frame(s),list=bins.get(key(f.x,f.z))
  if(!list||(f.level??f.y)<11.38)return null
  let best=null
  for(const {tube,start,end}of list){
    const q=projection(tube,f.x,f.z,start,end)
    if(q.depth< -54||q.distance>55)continue
    const frame=tube.frames[q.dir]
    if(Math.abs(f.b*frame.b+f.c*frame.c)<.75)continue
    if(Math.abs(q.cross)>tube.half-.27+Math.max(0,-q.depth)*.117)continue
    if(!best||q.depth>best.depth)best={...q,tube}
  }
  return best
}
export function lineTunnelDepth(track,s){
  return locate(track,s)?.depth??-Infinity
}
export function lineTunnelMouth(track,s){
  const q=locate(track,s)
  if(!q||q.depth>440)return null
  const first=q.s<q.tube.length*.5
  const f=q.tube.frames.at(first?0:-1)
  const other=q.tube.frames.at(first?-1:0)
  return {x:f.x,z:f.z,nx:first?-f.b:f.b,nz:first?f.c:-f.c,distance:Math.abs(q.depth),tube:q.tube,
    opposite:{x:other.x,z:other.z,nx:first?other.b:-other.b,nz:first?-other.c:other.c}}
}
export function lineTunnel(track,s){
  const t=clamp((lineTunnelDepth(track,s)+2.5)/15,0,1)
  return t*t*(3-2*t)
}

export function lineTunnelAt(x,z,margin=0){
  const list=bins.get(key(x,z))
  if(!list)return false
  for(const {tube,start,end}of list){
    const q=projection(tube,x,z,start,end)
    if(q.depth>=-margin&&q.distance<=tube.half+margin)return true
  }
  return false
}

// Unlike the circular search at a portal, an upper road must not
// extend the tunnel into the open approach by half its own width.
export function boreAt(x,z,margin=0){
  const list=bins.get(key(x,z))
  if(list)for(const {tube,start,end}of list){
    const q=projection(tube,x,z,start,end)
    if(q.depth>=0&&Math.abs(q.cross)<=tube.half+margin)return {...q,tube}
  }
  return null
}

// Only suppress an at-grade footprint intersecting the enclosed corridor.
// Most buildings above the bore are already absent from the rail cutout.
export function suppressTunnelFootprint(ix,iz,coords){
  if(!tiles.has(ix*65536+iz))return false
  const x=ix*192,z=iz*192
  for(let i=0,j=coords.length-2;i<coords.length;j=i,i+=2){
    const u=x+coords[i],v=z+coords[i+1]
    const dx=coords[j]-coords[i],dz=coords[j+1]-coords[i+1]
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/3.2))
    for(let k=0;k<n;k++)if(lineTunnelAt(u+dx*k/n,v+dz*k/n,1.35))return true
  }
  return false
}
