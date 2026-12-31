import {getRailGraph} from '../network/sidetracks-graph.js'
import {junctionRails} from '../network/street-rails.js'
import {smooth} from '../shared/math.js'

// Several tracks cross in the asphalt of a street junction. Their surveys
// differ by up to 8 cm there, and from the road by as much again. Tracks,
// roads and the terrain below them share this one smoothed height instead.
// It is stored on the 2 m grid of the terrain and interpolated in the same
// triangles, so that nothing stands proud of the ground.
const step=2,size=64
const flat=8,margin=9,ease=24
const key=(a,b)=>a*65536+b,tile=v=>Math.floor(v/size)
const spans=new Map()
for(const span of junctionRails){
  const u=span.x+span.dx*span.len,v=span.z+span.dz*span.len
  for(let a=tile(Math.min(span.x,u)-ease);a<=tile(Math.max(span.x,u)+ease);a++)
    for(let b=tile(Math.min(span.z,v)-ease);b<=tile(Math.max(span.z,v)+ease);b++){
      if(!spans.has(key(a,b)))spans.set(key(a,b),[])
      spans.get(key(a,b)).push(span)
    }
}
export function junctionDistance(x,z){
  let best=Infinity
  for(const s of spans.get(key(tile(x),tile(z)))||[]){
    const u=x-s.x,v=z-s.z,t=Math.max(0,Math.min(s.len,u*s.dx+v*s.dz))
    best=Math.min(best,Math.hypot(u-t*s.dx,v-t*s.dz))
  }
  return best
}
// How far roads and terrain follow the junction, and how far the rails do.
export const junctionShare=(x,z)=>smooth((flat+margin-junctionDistance(x,z))/margin)
export const railShare=(x,z)=>smooth((ease-junctionDistance(x,z))/ease)

let samples
function prepare(surveyed){
  samples=new Map()
  for(const edge of getRailGraph().edges){
    if(!(edge.flags&1))continue
    for(let i=1;i<edge.points.length;i++){
      const [x,z]=edge.points[i-1],[u,v]=edge.points[i],from=edge.chain[i-1],len=edge.chain[i]-from
      if(!spans.has(key(tile(x),tile(z)))&&!spans.has(key(tile(u),tile(v))))continue
      const n=Math.max(1,Math.ceil(len/2))
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,p={x:x+t*(u-x),z:z+t*(v-z),h:surveyed(edge,from+t*len),w:len/n}
        const k=key(tile(p.x),tile(p.z))
        if(!samples.has(k))samples.set(k,[])
        samples.get(k).push(p)
      }
    }
  }
}
const grid=new Map()
function node(i,j){
  const k=key(i,j)
  let h=grid.get(k)
  if(h===undefined){
    const x=i*step,z=j*step
    let sum=0,weight=0
    for(let a=tile(x)-1;a<=tile(x)+1;a++)for(let b=tile(z)-1;b<=tile(z)+1;b++){
      for(const p of samples.get(key(a,b))||[]){
        const w=p.w/((p.x-x)**2+(p.z-z)**2+9)**2
        sum+=w*p.h;weight+=w
      }
    }
    grid.set(k,h=weight?sum/weight:NaN)
  }
  return h
}
// Height of the rails, relative to the tramway, at any place in a junction.
// `surveyed` gives the original height of an edge.
export function junctionHeight(x,z,surveyed){
  if(!samples)prepare(surveyed)
  const i=Math.floor(x/step),j=Math.floor(z/step),a=x/step-i,b=z/step-j
  if(a+b<=1)return node(i,j)*(1-a-b)+node(i+1,j)*a+node(i,j+1)*b
  return node(i+1,j+1)*(a+b-1)+node(i+1,j)*(1-b)+node(i,j+1)*(1-a)
}
export function junctionAdjustment(edge,s,h,surveyed){
  if(!(edge.flags&1))return 0
  const {points,chain}=edge
  let i=1
  while(i<chain.length-1&&chain[i]<s)i++
  const a=points[i-1],b=points[i]
  if(!spans.has(key(tile(a[0]),tile(a[1])))&&!spans.has(key(tile(b[0]),tile(b[1]))))return 0
  const t=Math.max(0,Math.min(1,(s-chain[i-1])/(chain[i]-chain[i-1])))
  const x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]),share=railShare(x,z)
  const level=share?junctionHeight(x,z,surveyed):NaN
  return Number.isFinite(level)?(level-h)*share:0
}
