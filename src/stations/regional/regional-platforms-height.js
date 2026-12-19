import { clampToStart as clamp } from '../../shared/math.js'
import { elevationNear } from '../../track/gradients.js'
import { reliefDrop,roadDrop } from '../../world/terrain/relief.js'
import { overpassAt } from '../../world/bridges/overpasses.js'
import { riverBridgeAt } from '../../world/bridges/river-bridges-data.js'

// A long platform is cut in planes normal to the running line. Shared
// planes keep the tactile strips, stair openings and coping flush, even
// on a curved island. Heights are relative to the cab at the stop board.

// Retain the bends of the vertical profile, eliminating flat and nearly
// straight sections. A uniform four-metre grid would unnecessarily cut
// every triangle of a 400 m platform and every line of tactile paving.
function simplify(samples){
  const keep=[samples[0]]
  function part(i,j){
    const a=samples[i],b=samples[j],slope=(b.y-a.y)/(b.d-a.d)
    let best=.0007,split=0
    for(let k=i+1;k<j;k++){
      const p=samples[k],diff=Math.abs(p.y-a.y-slope*(p.d-a.d))
      if(diff>best){best=diff;split=k}
    }
    if(split){part(i,split);part(split,j)}
    else keep.push(b)
  }
  part(0,samples.length-1)
  return keep
}

function profile(nx,nz,samples){
  const points=simplify(samples)
  const cuts=points.slice(1,-1).map(p=>[nx,nz,p.d])
  function rise(x,z){
    const d=x*nx+z*nz
    let i=0,j=points.length-1
    while(j-i>1){
      const k=(i+j)>>1
      if(points[k].d<=d)i=k
      else j=k
    }
    const a=points[i],b=points[j]
    return a.y+(b.y-a.y)*clamp((d-a.d)/(b.d-a.d),0,1)
  }
  return {rise,cuts}
}

// Adjoining ramp footprints must inherit the same rail profile as the
// two slabs they join. Find shared OSM corners before sampling either end.
function groups(platforms){
  const sets=[],corners=new Map()
  for(const p of platforms){
    const keys=p.outline.map(([x,z])=>Math.round(x*20)*65536+Math.round(z*20))
    const neighbours=new Set(keys.map(k=>corners.get(k)).filter(Boolean))
    const group={platforms:[p],keys}
    for(const n of neighbours){
      group.platforms.push(...n.platforms)
      group.keys.push(...n.keys)
      sets.splice(sets.indexOf(n),1)
    }
    for(const key of group.keys)corners.set(key,group)
    sets.push(group)
  }
  return sets
}

export function fitRegionalGrades(station,track,stop,active){
  const [ox,oz]=station.origin
  const base=track.frame(stop.pos)
  const nx=base.b,nz=-base.c
  const project=(x,z)=>nx*x+nz*z
  const origin=project(base.x-ox,base.z-oz)
  const datum=base.y-(base.level??base.y)
  const ground=(x,z)=>11.30-reliefDrop(x+ox,z+oz)-base.y
  const street=(x,z)=>11.348-roadDrop(x+ox,z+oz)-base.y
  const bridge=(x,z)=>overpassAt(x+ox,z+oz,4)||riverBridgeAt(x+ox,z+oz,4)
  const samples=new Map()
  function main(s){
    if(samples.has(s))return samples.get(s)
    const f=track.frame(s)
    const d=project(f.x-ox,f.z-oz),w=nx*(f.z-oz)-nz*(f.x-ox)
    const sample={d,w,y:f.y-base.y}
    samples.set(s,sample)
    return sample
  }
  for(const {platforms} of groups(station.platforms)){
    let a=Infinity,b=-Infinity
    const rings=platforms.map(p=>p.outline.map(([x,z])=>{
      const d=project(x,z)
      a=Math.min(a,d);b=Math.max(b,d)
      return [d,nx*z-nz*x]
    }))
    // Sample at the actual four-metre joints of Track.height. Keep the
    // running centreline through the doors, including on a curved approach.
    const start=4*Math.floor((stop.pos+a-origin)/4)-8
    const end=4*Math.ceil((stop.pos+b-origin)/4)+8
    const data=[]
    const live=platforms.includes(active)
    for(let s=start;s<=end;s+=4){
      const f=main(s)
      if(data.length&&f.d<=data.at(-1).d+.01)continue
      const d=clamp(f.d,a+.001,b-.001)
      let y=f.y
      if(!live){
        // A parallel platform may already be climbing after a turnout.
        // Look up its own alignment, blending to the active one where a
        // platform also borders the line the player is driving.
        let left=Infinity,right=-Infinity
        for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
          const [u,x]=ring[j],[v,z]=ring[i]
          if((u>d)===(v>d))continue
          const w=x+(z-x)*(d-u)/(v-u)
          left=Math.min(left,w);right=Math.max(right,w)
        }
        const distance=Math.max(left-f.w,f.w-right)
        if(distance>3&&Number.isFinite(distance)){
          const w=.5*(left+right),yaw=platforms[0].yaw
          const h=elevationNear(ox+d*nx-w*nz,oz+d*nz+w*nx,Math.sin(yaw),Math.cos(yaw),10,datum+y)
          y+=clamp(h-datum-y,-.49,.49)*clamp((distance-3)/3,0,1)
        }
      }
      data.push({d:f.d,y})
    }
    if(data.length<2)continue
    if(!live){
      // A point between diverging rails can be closest to a different
      // alignment from its neighbours. Avoid a step at the changeover.
      const heights=data.map(p=>p.y)
      for(let i=1;i<data.length-1;i++)data[i].y=(heights[i-1]+2*heights[i]+heights[i+1])*.25
      for(const rows of [data,data.slice().reverse()])for(let i=1;i<rows.length;i++){
        const dy=Math.abs(rows[i].d-rows[i-1].d)*.036
        rows[i].y=clamp(rows[i].y,rows[i-1].y-dy,rows[i-1].y+dy)
      }
    }
    const grade=profile(nx,nz,data)
    grade.ground=ground
    grade.street=street
    grade.bridge=bridge
    for(const p of platforms)p.grade=grade
  }
}
