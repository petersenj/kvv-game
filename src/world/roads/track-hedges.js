import { reliefDrop } from '../terrain/relief.js'
import data from '../../data/albtal-hedges.json' with {type:'json'}

// A trimmed hedge lines both sides of the Alb valley line in Ettlingen, see
// scripts/build-albtal-hedges.mjs. Width and height are estimates.
export const hedgeLines=data.lines.map(line=>line.map(([x,z])=>[x/10,z/10]))
export const hedgeWidth=.8,hedgeHeight=2
const half=hedgeWidth/2,size=192,foliage=22
const greens=[0x78a54e,0x819f55,0x6d9450]

const tiles=new Map()
for(const line of hedgeLines){
  // One normal per point, so neighbouring sections and tiles meet exactly.
  const rows=line.map(([x,z],i)=>{
    const [a,b]=line[Math.max(0,i-1)],[u,v]=line[Math.min(line.length-1,i+1)],l=Math.hypot(u-a,v-b)
    return {x,z,nx:-(v-b)/l,nz:(u-a)/l,h:hedgeHeight+.08*Math.sin(x*.9+z*.6)}
  })
  for(let i=1;i<rows.length;i++){
    const p=rows[i-1],q=rows[i]
    const key=Math.floor((p.x+q.x)/2/size)+','+Math.floor((p.z+q.z)/2/size)
    if(!tiles.has(key))tiles.set(key,[])
    tiles.get(key).push({p,q,first:i===1,last:i===rows.length-1,tone:greens[(i*7>>2)%greens.length]})
  }
}

export function addTrackHedges({ix,iz,d}){
  for(const {p,q,first,last,tone} of tiles.get(ix+','+iz)||[]){
    const at=(r,side,y)=>[r.x+side*r.nx-ix*size,y-reliefDrop(r.x,r.z),r.z+side*r.nz-iz*size]
    // The leaves of the texture have a ragged upper edge. The closed top sits
    // a little lower, so no sky shows between the two sides.
    for(const side of [-half,half])
      d.stamp('hedge',at(p,side,-.15),at(q,side,-.15),at(q,side*.92,q.h),at(p,side*.92,p.h),tone,foliage)
    d.stamp('hedge',at(p,-half*.94,p.h-.2),at(q,-half*.94,q.h-.2),at(q,half*.94,q.h-.2),at(p,half*.94,p.h-.2),tone,foliage)
    for(const r of [first&&p,last&&q])if(r)
      d.stamp('hedge',at(r,-half,-.15),at(r,half,-.15),at(r,half*.92,r.h),at(r,-half*.92,r.h),tone,foliage)
  }
}
