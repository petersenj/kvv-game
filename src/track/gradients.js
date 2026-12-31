import { inflateBytes } from '../shared/packed-data.js'
import packed from '../data/gradients-data.json' with {type:'json'}
import {getRailGraph} from '../network/sidetracks-graph.js'
import {railSegments} from '../network/rail-segments.js'
import {streetNear,streetDrop} from '../network/street-rails.js'
import {trackCrossings} from '../network/track-crossings.js'
import {junctionAdjustment,junctionHeight,junctionShare,railShare} from './junction-level.js'
import {smooth as ease} from '../shared/math.js'

// Metres relative to the city tramway. A segment's endpoints share node
// height with its continuation. At a crossing only the tangent distinguishes
// the upper and lower railway. Distance to the nearest vertex cannot do so.
const count=packed.count
let values,starts,sizes

// The terrain survey sees the road deck, not the tramway underneath it.
// Estimate the Weinweg rail depth and approaches from the mapped portals.
export const weinwegUnderpass={x:2827.08,z:-191.805,dx:.9605,dz:.2783,length:61.82,approach:205}
function weinwegAdjustment(edge,s){
  if(!(edge.flags&1))return 0
  const first=edge.points[0],last=edge.points.at(-1)
  if(Math.max(first[0],last[0])<2620||Math.min(first[0],last[0])>3090||
     Math.max(first[1],last[1])< -260||Math.min(first[1],last[1])> -105)return 0
  let i=1
  while(i<edge.chain.length-1&&edge.chain[i]<s)i++
  const a=edge.points[i-1],b=edge.points[i]
  const t=Math.max(0,Math.min(1,(s-edge.chain[i-1])/(edge.chain[i]-edge.chain[i-1])))
  const {x:ox,z:oz,dx,dz,length,approach}=weinwegUnderpass
  const x=a[0]+t*(b[0]-a[0])-ox,z=a[1]+t*(b[1]-a[1])-oz
  const along=x*dx+z*dz,cross=z*dx-x*dz
  if(Math.abs(cross)>8)return 0
  const fade=Math.max(0,Math.min(1,Math.min((along+approach)/approach,(length+approach-along)/approach)))
  return -5.8*fade*fade*(3-2*fade)
}

// Rails in a street lie level with it.
function streetAdjustment(edge,s){
  if(!(edge.flags&1))return 0
  const {points,chain}=edge
  let i=1
  while(i<chain.length-1&&chain[i]<s)i++
  const a=points[i-1],b=points[i]
  if(!streetNear(...a)&&!streetNear(...b))return 0
  const t=Math.max(0,Math.min(1,(s-chain[i-1])/(chain[i]-chain[i-1])))
  return streetDrop(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]))
}

function prepare(){
  const {edges}=getRailGraph()
  const ranges=inflateBytes(packed.spans),src=inflateBytes(packed.samples)
  if(src.length!==count*3||ranges.length!==edges.length*2)throw Error('Gleisdaten und Höhenprofile passen nicht zusammen')
  starts=new Uint32Array(edges.length)
  sizes=new Uint16Array(edges.length)
  values=new Int32Array(count)
  let k=0
  for(const edge of edges){
    const i=edge.id,n=ranges[2*i]+256*ranges[2*i+1]
    starts[i]=k
    sizes[i]=n
    for(let j=0,h=0;j<=n;j++,k++){
      h+=((src[k]+256*src[k+count]+65536*src[k+count*2])<<8)>>8
      values[k]=h
    }
  }
  if(k!==count)throw Error('Unvollständiges Gleisprofil')
}

// Two tracks that cross share one height there. Their surveys can differ by
// a few centimetres, which would hide one rail below the paving of the other.
let shared
function crossingAdjustment(edge,s){
  const reach=30
  if(!shared){
    shared=new Map()
    for(const q of trackCrossings()){
      const height=edges=>{
        for(const e of edges){
          const i=e.points.findIndex(p=>Math.hypot(p[0]-q.x,p[1]-q.z)<.05)
          if(i>=0)return surveyed(e,e.chain[i])
        }
      }
      const a=height(q.a),b=height(q.b)
      if(a===undefined||b===undefined)continue
      for(const [edges,shift] of [[q.a,(b-a)/2],[q.b,(a-b)/2]])
        for(const e of edges)shared.set(e.id,{q,shift})
    }
  }
  const at=shared.get(edge.id)
  if(!at)return 0
  const {points,chain}=edge
  let i=1
  while(i<chain.length-1&&chain[i]<s)i++
  const a=points[i-1],b=points[i],t=Math.max(0,Math.min(1,(s-chain[i-1])/(chain[i]-chain[i-1])))
  const d=Math.hypot(a[0]+t*(b[0]-a[0])-at.q.x,a[1]+t*(b[1]-a[1])-at.q.z)/reach
  return d<1?at.shift*(1-d*d*(3-2*d)):0
}

export function railElevation(edge,s){
  const h=surveyed(edge,s)+crossingAdjustment(edge,s)
  return h+junctionAdjustment(edge,s,h,surveyed)
}

// Paving beside the rails is 4.1 cm above their datum of 11.5 m, the road
// 3.4 cm above 11.3 m. Keep the road a centimetre lower to avoid flicker.
const flush=11.5+.041-.01-(11.3+.034)
// Full width of the street that is level with the rails, and its margin.
const level=4.5,margin=7
// The height roads, paths and terrain take on beside rails in a street, as
// a drop below 11.3 m, and how closely they follow it from 0 to 1.
export function streetGround(x,z){
  const street=streetNear(x,z)
  if(!street)return
  const junction=junctionShare(x,z)
  const share=Math.max(junction,ease((level+margin-street.distance)/margin))
  if(!share)return
  let h=junction<1?elevationNear(x,z,0,0,level+margin+4,NaN):0
  if(junction){
    const shared=junctionHeight(x,z,surveyed)
    h=Number.isFinite(h)?h+(shared-h)*junction:shared
  }
  if(Number.isFinite(h))return {share,drop:-flush-h}
}
// How far the ground at (u,v) beside a rail at (x,z) is above that rail. A
// track laid level across a sloping junction would cover its neighbours.
export function junctionTilt(x,z,u,v){
  const share=railShare(x,z)
  if(!share)return 0
  const tilt=junctionHeight(u,v,surveyed)-junctionHeight(x,z,surveyed)
  return Number.isFinite(tilt)?tilt*share:0
}
function surveyed(edge,s){
  if(!values)prepare()
  const n=sizes[edge.id]
  if(!n)return 0
  const p=Math.min(n,Math.max(0,n*s/edge.length)),j=Math.min(n-1,Math.floor(p))
  const k=starts[edge.id]+j
  return (values[k]+(values[k+1]-values[k])*(p-j))*.01+weinwegAdjustment(edge,s)-streetAdjustment(edge,s)
}

// dx and dz are unit vectors in the running direction. Either sign is OK.
// Use a distance fallback only for accessories placed off the centreline.
export function elevationNear(x,z,dx=0,dz=0,radius=9,otherwise=0){
  if(!values)prepare()
  const list=railSegments().near(x,z)
  if(!list)return otherwise
  let best=radius*radius,match,s
  for(const seg of list){
    const u=x-seg.x,v=z-seg.z
    const cross=dx*seg.dz-dz*seg.dx
    if(Math.abs(cross)>.49)continue
    const t=Math.max(0,Math.min(seg.len,u*seg.dx+v*seg.dz))
    const dist=(u-t*seg.dx)**2+(v-t*seg.dz)**2+196*cross*cross
    if(dist>=best)continue
    best=dist
    match=seg.edge
    s=seg.s+t
  }
  return match?railElevation(match,s):otherwise
}

const step=4
function sample(track,i){
  const k=Math.max(0,Math.min(track.yaw.length-1,step*i))
  const x=track.east[k],z=track.north[k]
  const a=track.yaw[k],dx=Math.sin(a),dz=-Math.cos(a),r=.5*track.spacing[k]
  return elevationNear(x-r*dz,z+r*dx,dx,dz,6,NaN)
}

// Profiles are sampled lazily in four-metre intervals. A short gap in the
// map (such as a tramway under reconstruction) joins its surveyed ends.
// This also extends the last level under the rear bogie at a terminal.
function raw(track,i){
  const a=track.rawAltitude
  i=Math.max(0,Math.min(a.length-1,i))
  if(!Number.isNaN(a[i]))return a[i]
  let h=sample(track,i)
  if(!Number.isFinite(h)){
    let l=i,r=i,p=NaN,q=NaN
    while(l>0&&i-l<230&&!Number.isFinite(p))p=sample(track,--l)
    while(r<a.length-1&&r-i<230&&!Number.isFinite(q))q=sample(track,++r)
    if(!Number.isFinite(p))p=Number.isFinite(q)?q:0
    if(!Number.isFinite(q))q=p
    for(let j=l;j<=r;j++)a[j]=p+(q-p)*(j-l)/Math.max(1,r-l)
    return a[i]
  }
  a[i]=h
  return h
}

function smooth(track,i){
  const h=track.altitude
  if(!Number.isNaN(h[i]))return h[i]
  const a=raw(track,i-2),b=raw(track,i-1),c=raw(track,i),d=raw(track,i+1),e=raw(track,i+2)
  return h[i]=(a+4*b+6*c+4*d+e)/16
}

export function trackElevation(track,s){
  if(!track.altitude){
    const n=Math.ceil((track.yaw.length-1)/step)+1
    track.rawAltitude=new Float64Array(n).fill(NaN)
    track.altitude=new Float64Array(n).fill(NaN)
  }
  const u=Math.max(0,Math.min(track.altitude.length-1,(s+600)/step))
  const i=Math.min(track.altitude.length-2,Math.floor(u))
  const a=smooth(track,i)
  return a+(smooth(track,i+1)-a)*(u-i)
}
