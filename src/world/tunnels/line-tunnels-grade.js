import { elevationNear } from '../../track/gradients.js'
import { boreAt } from './line-tunnels-path.js'

// Use the measured running rails, not the height of the terrain above
// the bore. Both travel directions must place the same portal and lining.
const grades=new WeakMap()
export function tunnelGrade(tube){
  if(grades.has(tube))return grades.get(tube)
  const rows=tube.frames.map(f=>{
    const rails=tube.rails.map(rail=>{
      const [x,z]=rail.sample(f.s/tube.length)
      const side=(x-f.x)*f.c+(z-f.z)*f.b
      return {side,h:elevationNear(x,z,f.b,-f.c,9,NaN)}
    }).filter(p=>Number.isFinite(p.h)).sort((a,b)=>a.side-b.side)
    if(!rails.length)rails.push({side:0,h:elevationNear(f.x,f.z,f.b,-f.c)})
    const a=rails[0],b=rails.at(-1),mean=(a.h+b.h)*.5
    // Keep the walkways and hangers at the level of their own rail.
    // The change of grade lies between the tracks, away from sleepers.
    const mid=(a.side+b.side)/2,range=Math.max(.31,(b.side-a.side)*.5-1.42)
    return {a,b,mean,mid,range}
  })
  function at(row,d){
    if(d==null)return row.mean
    const t=Math.max(-1,Math.min(1,(d-row.mid)/row.range))
    return row.mean+t*(row.b.h-row.a.h)*.5
  }
  function grade(s,d){
    const u=Math.max(0,Math.min(1,s/tube.length))*(rows.length-1)
    const i=Math.min(rows.length-2,Math.floor(u))
    return at(rows[i],d)*(1-u+i)+at(rows[i+1],d)*(u-i)
  }
  grades.set(tube,grade)
  return grade
}

// Absolute level of the upper road, including clearance above the
// lining. The two rectangular underpasses have a thinner concrete slab.
export function lineTunnelRoadHeight(x,z,margin=0){
  const q=boreAt(x,z,margin)
  if(!q)return -Infinity
  const {tube,s}=q
  return 11.5+tunnelGrade(tube)(s)+tube.height+(tube.underpass?.628:.91)
}

// Portal planes tell us how far daylight travels, but by themselves also
// put every tree, road and hillside between them in darkness. Describe
// the actual curved bore in a handful of sections normal to its chord.
const envelopes=new WeakMap()
export function tunnelEnvelope(tube){
  if(envelopes.has(tube))return envelopes.get(tube)
  const a=tube.frames[0],end=tube.frames.at(-1),grade=tunnelGrade(tube)
  const length=Math.hypot(end.x-a.x,end.z-a.z)
  const dx=(end.x-a.x)/length,dz=(end.z-a.z)/length,step=16/length
  const rows=tube.frames.map(f=>({
    t:step*((f.x-a.x)*dx+(f.z-a.z)*dz),
    side:(f.z-a.z)*dx-(f.x-a.x)*dz,
    y:11.5+grade(f.s),
    width:tube.half/Math.max(.35,f.b*dx-f.c*dz)
  }))
  const profile=new Float32Array(17*4)
  for(let i=0,k=1;i<=16;i++){
    while(k<rows.length-1&&rows[k].t<i)k++
    const p=rows[k-1],q=rows[k],w=(i-p.t)/(q.t-p.t)
    const y=p.y+w*(q.y-p.y)
    profile.set([p.side+w*(q.side-p.side),y+tube.height,tube.half,y-.36],4*i)
  }
  // Include the inside of a bend even where it departs from its chord.
  for(const {t,side,width}of rows){
    const i=Math.min(15,Math.max(0,Math.floor(t))),k=4*i
    const half=width+Math.abs(side-profile[k]-(t-i)*(profile[k+4]-profile[k]))
    profile[k+2]=Math.max(profile[k+2],half)
    profile[k+6]=Math.max(profile[k+6],half)
  }
  const envelope={x:a.x,z:a.z,dx,dz,step,profile}
  envelopes.set(tube,envelope)
  return envelope
}
