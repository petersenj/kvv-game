import {getRailGraph} from './sidetracks-graph.js'

const clip=t=>Math.max(0,Math.min(1,t))
// Beyond a crossing of the two running tracks (railway_crossing in OSM) the
// arms belong to different streets. The other arm is no opposite track there,
// or the train would be drawn over to it as if there were points.
let crossings
export function trackCrossings(){
  if(crossings)return crossings
  crossings=[]
  const {edges,nodes}=getRailGraph(),seen=new Map()
  const ahead=(edge,i,dir)=>{
    // Follow the rail for 60 m, through nodes without points.
    const path=[edge.points[i]],used=[edge]
    let length=0
    for(let e=edge,j=i+dir;length<60;){
      if(e.points[j]){
        length+=Math.hypot(e.points[j][0]-path.at(-1)[0],e.points[j][1]-path.at(-1)[1])
        path.push(e.points[j]);j+=dir
        continue
      }
      const id=dir>0?e.to:e.from,at=nodes.get(id).edges
      const next=at.length===2&&edges[at[0]===e.id?at[1]:at[0]]
      if(!next||used.includes(next))break
      used.push(e=next)
      dir=e.from===id?1:-1
      j=dir>0?1:e.points.length-2
    }
    return {path,used,length}
  }
  const along25=path=>{
    let left=25
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i],len=Math.hypot(u-x,v-z)
      if(len>=left)return [x+(u-x)*left/len,z+(v-z)*left/len]
      left-=len
    }
    return path.at(-1)
  }
  const apart=(p,{path})=>Math.min(...path.slice(1).map((b,i)=>{
    const a=path[i],dx=b[0]-a[0],dz=b[1]-a[1]
    const t=clip(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz))
    return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)
  }))
  for(const edge of edges){
    if(!(edge.flags&1))continue
    for(let i=1;i<edge.points.length-1;i++){
      const id=edge.points[i].map(v=>Math.round(v*100)).join(),other=seen.get(id)
      if(!other){seen.set(id,[edge,i]);continue}
      if(other[0]===edge)continue
      const a=[ahead(edge,i,1),ahead(edge,i,-1)],b=[ahead(...other,1),ahead(...other,-1)]
      const [x,z]=edge.points[i]
      const along=(p,q)=>(p.path[1][0]-x)*(q.path[1][0]-x)+(p.path[1][1]-z)*(q.path[1][1]-z)
      if(along(a[0],b[0])<0)b.reverse()
      const gaps=a.map((arm,k)=>arm.length<45||b[k].length<45?NaN:apart(arm.path.at(-1),b[k]))
      // Tracks that cross and then run on side by side remain a pair.
      const k=gaps.findIndex((gap,k)=>gap>12&&gaps[1-k]<6&&apart(along25(a[k].path),b[k])>6)
      if(k<0)continue
      const end=a[k].path.at(-1),back=a[1-k].path.at(-1)
      const len=Math.hypot(end[0]-back[0],end[1]-back[1])
      crossings.push({x,z,dx:(end[0]-back[0])/len,dz:(end[1]-back[1])/len,a:a[k].used,b:b[k].used,
        pathA:a[k].path,pathB:b[k].path})
    }
  }
  return crossings
}
