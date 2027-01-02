import {getRailGraph,railTileSize} from '../network/sidetracks-graph.js'
import {junctionDistance} from './junction-level.js'
import {streetNear} from '../network/street-rails.js'
import {smooth} from '../shared/math.js'

// On a turn the smoothed route cuts the corner, and the two tracks can lie up
// to six metres apart there. A pair drawn halfway between leaves pieces of
// the surveyed rails beside it. Follow each of the two rails through the rail
// graph instead and put the running pair exactly on them.
const reach=6,lead=24,blur=4
const cell=v=>Math.floor(v/railTileSize)

// The rail under a point, in the direction of travel.
function railAt(g,p,u,v){
  let best,distance=1
  // A span can reach 16 m beyond the tile it is listed in.
  const tiles=new Set([-16,16].flatMap(a=>[-16,16].map(b=>g.ranges(cell(p.x+a),cell(p.z+b)))))
  for(const {edge,first,last} of [...tiles].flatMap(list=>list||[])){
    if(!(edge.flags&1))continue
    for(let i=first;i<last;i++){
      const [x,z]=edge.points[i],dx=edge.points[i+1][0]-x,dz=edge.points[i+1][1]-z,len=Math.hypot(dx,dz)
      const along=(dx*u+dz*v)/len
      if(Math.abs(along)<.97)continue
      const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(len*len)))
      const d=Math.hypot(p.x-x-t*dx,p.z-z-t*dz)
      if(d<distance){distance=d;best={id:edge.id,reverse:along<0}}
    }
  }
  return best
}
// The shortest way along the rails from one to the other.
function trace(g,from,to,limit){
  if(!from||!to)return
  const key=s=>s.id*2+Number(s.reverse),todo=[{...from,d:0}],seen=new Set()
  while(todo.length){
    todo.sort((a,b)=>b.d-a.d)
    const s=todo.pop()
    if(seen.has(key(s)))continue
    seen.add(key(s))
    if(key(s)===key(to)){
      const parts=[]
      for(let q=s;q;q=q.prev)parts.unshift(q.reverse?g.edges[q.id].points.toReversed():g.edges[q.id].points)
      return parts.flatMap((points,i)=>i?points.slice(1):points)
    }
    if(s.d>limit)continue
    for(const next of g.options(s.id,s.reverse))if(Math.abs(next.yaw)<.6)
      todo.push({id:next.id,reverse:next.reverse,d:s.d+g.edges[next.id].length,prev:s})
  }
}
function nearest(path,p,distance=4.5){
  let best
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z
    const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)))
    const q={x:x+t*dx,z:z+t*dz},d=Math.hypot(p.x-q.x,p.z-q.z)
    if(d<distance){distance=d;best=q}
  }
  return best
}
// Distance to the other rail on the left, square to the running one.
function across(path,p){
  let best
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[u,v]=path[i]
    const a=(x-p.x)*p.b-(z-p.z)*p.c,d=(u-p.x)*p.b-(v-p.z)*p.c
    if(a>0===d>0)continue
    const t=a/(a-d),gap=-(x+t*(u-x)-p.x)*p.c-(z+t*(v-z)-p.z)*p.b
    if(gap>-.05&&gap<9&&!(best<gap))best=gap
  }
  return best
}
const soft=data=>data.map((_,i)=>{
  let sum=0
  for(let j=-blur;j<=blur;j++)sum+=(blur+1-Math.abs(j))*data[Math.max(0,Math.min(data.length-1,i+j))]
  return sum/(blur+1)**2
})
const heading=(x,z,k)=>{
  const l=Math.max(0,k-2),r=Math.min(x.length-1,k+2)
  return Math.atan2(x[r]-x[l],z[l]-z[r])
}

// The rails under both ends of a section, on the running side and opposite.
function railsBetween(x,z,spacing,from,to){
  const g=getRailGraph()
  return [1,-1].map(side=>trace(g,...[from,to].map(k=>{
    const a=heading(x,z,k),c=Math.cos(a),b=Math.sin(a),o=side*.5*spacing[k]
    return railAt(g,{x:x[k]+o*c,z:z[k]+o*b},b,-c)
  }),1.4*(to-from)))
}
function follow(x,z,spacing,from,to,rails){
  const n=to-from+1,u=new Float64Array(n),v=new Float64Array(n)
  const weight=k=>smooth(Math.min(k,n-1-k)/lead)
  for(let k=0;k<n;k++){
    const a=heading(x,z,from+k),o=.5*spacing[from+k]
    u[k]=x[from+k]+o*Math.cos(a);v[k]=z[from+k]+o*Math.sin(a)
  }
  // The first pass moves the rail, the second takes out what the rounding
  // of the surveyed corners has left.
  for(let pass=0;pass<2;pass++){
    const shift=Array.from(u,(_,k)=>{
      const p={x:u[k],z:v[k]},q=nearest(rails[0],p)||p,w=weight(k)
      return [(q.x-p.x)*w,(q.z-p.z)*w]
    })
    const du=soft(shift.map(q=>q[0])),dv=soft(shift.map(q=>q[1]))
    for(let k=0;k<n;k++){u[k]+=du[k];v[k]+=dv[k]}
  }
  const normal=k=>{const a=heading(u,v,k);return {x:u[k],z:v[k],c:Math.cos(a),b:Math.sin(a)}}
  const gaps=soft(Array.from(u,(_,k)=>{
    const now=spacing[from+k],p=normal(k)
    // Past a switch both follow the same rail.
    const gap=across(rails[1],p)??(nearest(rails[1],p,.3)?0:now)
    return now+(gap-now)*weight(k)
  }))
  for(let k=1;k<n-1;k++){
    const {c,b}=normal(k)
    const gap=spacing[from+k]=Math.max(0,gaps[k])
    x[from+k]=u[k]-.5*gap*c;z[from+k]=v[k]-.5*gap*b
  }
}

// An S-bend, as from Kapellenstraße into Durlacher Allee, hardly changes the
// direction of the route, but the smoothing cuts its corners just the same.
function strays(x,z,spacing,from,to){
  const g=getRailGraph()
  for(let k=from;k<=to;k+=4){
    const a=heading(x,z,k),o=.5*spacing[k],u=x[k]+o*Math.cos(a),v=z[k]+o*Math.sin(a)
    if(Math.min(...g.nearby(u,v,4).filter(e=>e.flags&1).map(e=>g.project(e,u,v).distance))>.4)return true
  }
}
export function fitJunctionTurns(x,z,spacing){
  for(let i=0;i<x.length;i++){
    if(!(junctionDistance(x[i],z[i])<reach))continue
    let end=i
    while(end+1<x.length&&junctionDistance(x[end+1],z[end+1])<reach)end++
    const from=i-lead,to=end+lead
    i=end
    if(from<2||to>x.length-3)continue
    const turn=heading(x,z,to)-heading(x,z,from)
    if(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<.5&&!strays(x,z,spacing,from,to))continue
    const rails=railsBetween(x,z,spacing,from,to)
    if(rails[0]&&rails[1]&&spacing[from]>2.6&&spacing[to]>2.6)follow(x,z,spacing,from,to,rails)
  }
}

// On a tight curve of a single track in a street the smoothing also cuts the
// corner. Past a metre and a half the surveyed rail would show beside it.
export function fitSingleTurns(x,z,spacing){
  const g=getRailGraph()
  const off=k=>{
    if(spacing[k]>.05||!(streetNear(x[k],z[k])?.distance<1))return NaN
    return Math.min(...g.nearby(x[k],z[k],3).map(e=>g.project(e,x[k],z[k]).distance))
  }
  for(let i=1;i<x.length;i++){
    if(!(off(i)>1)||off(i)===Infinity)continue
    let from=i,to=i
    while(from>0&&off(from)>.1)from--
    while(to<x.length-1&&off(to)>.1)to++
    i=to
    from-=lead;to+=lead
    if(from<2||to>x.length-3)continue
    const rails=railsBetween(x,z,spacing,from,to)
    if(rails[0]&&rails[1])follow(x,z,spacing,from,to,rails)
  }
}

// Where a single track in a street divides, the smoothed pair opens too
// gradually and lies beside the rails of the switch, on another side for
// either direction. Open it as the switch does.
export function fitStreetSwitches(x,z,spacing){
  for(let i=1;i<x.length;i++){
    const opens=spacing[i-1]<1.3&&spacing[i]>=1.3,closes=spacing[i-1]>=1.3&&spacing[i]<1.3
    if(!opens&&!closes||streetNear(x[i],z[i])?.distance!==0)continue
    const dir=opens?1:-1
    let one=i,two=i
    while(one>0&&one<x.length-1&&Math.abs(one-i)<60&&spacing[one]>.05)one-=dir
    while(two>0&&two<x.length-1&&Math.abs(two-i)<60&&(spacing[two]<2.6||spacing[two+dir]>spacing[two]+.005))two+=dir
    if(spacing[one]>.05||spacing[two]<2.6)continue
    const [from,to]=[one-dir*lead,two+dir*lead].sort((a,b)=>a-b)
    if(from<2||to>x.length-3)continue
    const rails=railsBetween(x,z,spacing,from,to)
    if(!rails[0]||!rails[1])continue
    follow(x,z,spacing,from,to,rails)
    i=to
  }
}
