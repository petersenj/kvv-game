import { getRailGraph } from '../network/sidetracks-graph.js'
import { terminalTail } from '../network/terminal-rails.js'
import { plazaTail } from '../stations/hbf/plaza-survey.js'

// Continue a mainline berth on its own surveyed track. The visible end of
// the line may be a buffer stop or just the end of the selected service.
// This extension supports the rear bogie, camera and the adjacent platform.
export function continuation(x,z,dx,dz,max){
  const g=getRailGraph()
  let best
  for(const edge of g.nearby(x,z,3)){
    const p=g.project(edge,x,z)
    let j=1
    while(j<edge.chain.length-1&&edge.chain[j]<p.s)j++
    const a=edge.points[j-1],b=edge.points[j]
    const dot=((b[0]-a[0])*dx+(b[1]-a[1])*dz)/(edge.chain[j]-edge.chain[j-1])
    if(Math.abs(dot)<.89)continue
    const reverse=dot<0,remaining=reverse?p.s:edge.length-p.s
    const cost=p.distance+17*(1-Math.abs(dot))+(remaining<.03?.1:0)
    if(!best||best.cost>cost)best={edge,reverse,j,cost}
  }
  if(!best)return []
  let {edge,reverse,j}=best
  const path=[]
  let distance=0
  for(let n=0;n<50;n++){
    const step=reverse?-1:1
    for(let i=reverse?j-1:j;i>=0&&i<edge.points.length;i+=step){
      const [u,v]=edge.points[i],d=Math.hypot(u-x,v-z)
      if(d<.1)continue
      if(!path.length&&d<2.8&&((u-x)*dx+(v-z)*dz)/d<.7)continue
      path.push([u,v])
      x=u;z=v;distance+=d
      if(distance>=max)return path
    }
    const option=g.options(edge.id,reverse).sort((a,b)=>Math.abs(a.yaw)-Math.abs(b.yaw))[0]
    if(!option||Math.abs(option.yaw)>.83)break
    reverse=option.reverse;edge=g.edges[option.id]
    j=reverse?edge.points.length-1:1
  }
  return path
}

export function padEnd(x,z,stop,dir,count){
  const start=600+stop.pos
  const i=start-dir*10
  const angle=Math.atan2(x[start]-x[i],z[start]-z[i])
  let dx=Math.sin(angle),dz=Math.cos(angle)
  let u=x[start],v=z[start],walked=0,index=1
  const path=stop.id==='k89'?plazaTail(stop.railRef,dir):
    terminalTail(stop,dir)??(stop.single?continuation(u,v,dx,dz,count):[])
  for(const [a,b] of path){
    const len=Math.hypot(a-u,b-v)
    if(len<.01)continue
    dx=(a-u)/len;dz=(b-v)/len
    for(;index<=Math.min(count,walked+len);index++){
      x[start+index*dir]=u+(index-walked)*dx
      z[start+index*dir]=v+(index-walked)*dz
    }
    u=a;v=b;walked+=len
    if(index>count)break
  }
  for(;index<=count;index++){
    x[start+index*dir]=u+(index-walked)*dx
    z[start+index*dir]=v+(index-walked)*dz
  }
  // Beyond a mapped buffer stop keep the virtual tangent for cameras only.
  if(!stop.surface)return 355
  if(stop.albtalPair==='west')return dir<0?57:18
  if(stop.id==='k89')return 151
  if(stop.id==='08121:1114')return dir<0?102:69
  if(stop.id==='k501'&&stop.loop)return dir<0?225:66
  if(stop.id==='k605'&&stop.loop)return dir<0?158:55
  if(stop.loop)return Math.min(count,walked,stop.loop.length+(stop.id==='k18'?127:96))
  // S7 and S8 end at Tullastraße, but the rails go on past the 2b stop board.
  if(stop.id==='k7'&&dir>0)return Math.max(40,Math.min(walked,122))
  return dir<0?Math.max(41,Math.min(walked,122)):Math.max(9,Math.min(walked,122))
}
