import { getRailGraph } from '../network/sidetracks-graph.js'

// OSM rail flags: 16 embedded in the street, 4096 in a lawn, 8192 at a level
// crossing of a road or a path.
const surfaces=16|4096|8192,size=16
const reach=1.1
let paved,running

function segments(accept){
  const index=new Map()
  for(const {flags,points} of getRailGraph().edges){
    if(!accept(flags))continue
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i],length=Math.hypot(u-x,v-z)
      if(length<.001)continue
      const row={x,z,dx:(u-x)/length,dz:(v-z)/length,length,flags}
      for(let a=Math.floor((Math.min(x,u)-reach)/size);a<=Math.floor((Math.max(x,u)+reach)/size);a++)
        for(let c=Math.floor((Math.min(z,v)-reach)/size);c<=Math.floor((Math.max(z,v)+reach)/size);c++){
          const key=a*65536+c
          if(!index.has(key))index.set(key,[])
          index.get(key).push(row)
        }
    }
  }
  return index
}

// The running rail of a regional line covers the mapped one. Give it the same
// surface, or a crossing would only be paved on the track next to it.
export function regionalSurface(x,z,bed,from,to){
  const rows=paved??=segments(flags=>flags&surfaces)
  for(let k=Math.max(1,from);k<=Math.min(x.length-2,to);k++){
    if(bed[k])continue
    const near=rows.get(Math.floor(x[k]/size)*65536+Math.floor(z[k]/size))
    if(!near)continue
    const tx=x[k+1]-x[k-1],tz=z[k+1]-z[k-1],step=Math.hypot(tx,tz)
    let best=reach
    for(const q of near){
      const a=x[k]-q.x,c=z[k]-q.z,s=a*q.dx+c*q.dz
      if(s<-.5||s>q.length+.5||Math.abs(tx*q.dx+tz*q.dz)<.94*step)continue
      const d=Math.abs(a*q.dz-c*q.dx)
      if(d<best){best=d;bed[k]=q.flags&surfaces}
    }
  }
}

// Tram sections take their surface from a sample every few metres and can miss
// a narrow crossing on one of the two tracks.
export function pavedCrossings(x,z,bed,from,to){
  const found=new Uint16Array(bed.length)
  regionalSurface(x,z,found,from,to)
  for(let k=from;k<=to;k++)bed[k]|=found[k]&8192
}

// Lateral distance to the running track beside this one, 0 without any. A
// regional line draws just its own rail, the mapped neighbour is scenery.
export function trackBeside({x,z,c,b}){
  running??=segments(flags=>!(flags&4))
  let best=6.5,side=0
  // Rows only cover their own cells, so look in all cells within reach.
  const cell=v=>Math.floor(v/size)
  for(let i=cell(x-6.5);i<=cell(x+6.5);i++)for(let j=cell(z-6.5);j<=cell(z+6.5);j++){
    for(const q of running.get(i*65536+j)||[]){
      // The forward vector of a frame is (b, -c).
      if(Math.abs(q.dx*b-q.dz*c)<.985)continue
      const s=(x-q.x)*q.dx+(z-q.z)*q.dz
      if(s<-1||s>q.length+1)continue
      const across=(q.x+s*q.dx-x)*c+(q.z+s*q.dz-z)*b
      if(Math.abs(across)<2.6||Math.abs(across)>=best)continue
      best=Math.abs(across);side=across
    }
  }
  return side
}
