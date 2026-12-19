import { clampToStart as clamp } from '../../shared/math.js'
import {alignment,routeEdges} from '../../track/alignment.js'
import {routePlatforms} from '../../network/platform-routing.js'

// Keep the view and the scale bar in kilometres relative to central Karlsruhe.
// All track positions come from the same local UTM grid as the driving view.
export const mapOrigin=[336,-625]
const point=([x,z])=>({u:(x-mapOrigin[0])/1000,v:(z-mapOrigin[1])/1000})
const world=s=>[1000*s.u+mapOrigin[0],1000*s.v+mapOrigin[1]]
const cache=new WeakMap()

export function bounds(points){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(const {u,v} of points){
    left=Math.min(left,u);right=Math.max(right,u)
    top=Math.min(top,v);bottom=Math.max(bottom,v)
  }
  return {left,top,right,bottom}
}

function shape(points,inks=[]){
  return {points,inks,...bounds(points)}
}

function legs(ids,key,stations,platforms=false){
  if(ids.length<2)return []
  // Also support embedding mountMap with small standalone networks.
  if(ids.some((id,i)=>i&&!alignment(ids[i-1],id))){
    return ids.slice(1).map((id,i)=>alignment(ids[i],id)||
      {points:[world(stations.get(ids[i])),world(stations.get(id))]})
  }
  const route=routeEdges(ids,key)
  if(platforms)routePlatforms(ids,key,route,{})
  return route
}

// Local, express and opposite-direction services can all use one stretch
// of rail. Group by actual survey segments, including between stations that
// the express skips. Join them until a switch or a change of line colours.
export function networkTracks(data,stations,colour){
  if(!cache.has(data)){
    const nodes=new Map(),edges=new Map(),stops=new Map()
    function node(p){
      const k=p[0]+','+p[1]
      if(!nodes.has(k))nodes.set(k,{...point(p),id:nodes.size,edges:[]})
      return nodes.get(k)
    }
    function anchor(id,n){
      if(!stops.has(id))stops.set(id,new Map())
      const counts=stops.get(id)
      counts.set(n,(counts.get(n)||0)+1)
    }
    for(const [key,ids] of [...Object.entries(data.lines),...Object.entries(data.returns||{})]){
      const ink=colour(key)
      for(const [i,{points}] of legs(ids,key,stations).entries()){
        let a=node(points[0])
        anchor(ids[i],a)
        for(let j=1;j<points.length;j++){
          const b=node(points[j])
          if(a===b)continue
          const k=Math.min(a.id,b.id)+':'+Math.max(a.id,b.id)
          let edge=edges.get(k)
          if(!edge){
            edge={a,b,inks:[]}
            a.edges.push(edge);b.edges.push(edge)
            edges.set(k,edge)
          }
          if(!edge.inks.includes(ink))edge.inks.push(ink)
          a=b
        }
        anchor(ids[i+1],a)
      }
    }
    const paths=[],anchors=new Map()
    for(const [id,counts] of stops){
      // A junction can have multiple platform groups. In the network
      // overview use the busiest one. Selection uses the actual platform.
      const [{u,v}]=[...counts].sort((a,b)=>b[1]-a[1])[0]
      anchors.set(id,{u,v})
    }
    function follow(n){
      const result=[]
      while(true){
        result.push({u:n.u,v:n.v})
        if(n.edges.length!==2)break
        const [p,q]=n.edges
        if(p.seen===q.seen||p.inks.length!==q.inks.length||
          !p.inks.every((ink,i)=>q.inks[i]===ink))break
        const e=p.seen?q:p
        e.seen=true
        n=n===e.a?e.b:e.a
      }
      return result
    }
    for(const e of edges.values()){
      if(e.seen)continue
      e.seen=true
      paths.push(shape(follow(e.a).reverse().concat(follow(e.b)),e.inks))
    }
    cache.set(data,{anchors,paths})
  }
  const {anchors,paths}=cache.get(data)
  for(const [id,p] of anchors)Object.assign(stations.get(id),p)
  return paths
}

export function selection(data,route,stations){
  if(route.length<2)return []
  const ids=route.map(s=>s.id)
  // The dialog supplies a sequence of ids. Infer the service in either
  // direction, including a partial trip and a custom route across lines.
  const candidates=[...Object.entries(data.lines),...Object.entries(data.returns||{})].filter(([,path])=>{
    const i=path.indexOf(ids[0])
    return i>=0&&(path[i+1]===ids[1]||path[i-1]===ids[1])
  })
  const line=candidates.find(([,path])=>{
    const i=path.indexOf(ids[0]),dir=path[i+1]===ids[1]?1:-1
    return ids.every((id,j)=>path[i+j*dir]===id)
  })||candidates[0]
  const result=[]
  for(const [i,{points}] of legs(ids,line?.[0]||'',stations,true).entries()){
    const p=points.map(point)
    if(!i)Object.assign(route[0],p[0])
    Object.assign(route[i+1],p.at(-1))
    result.push(shape(p))
  }
  return result
}

// Screen-space normals keep the ribbons equally wide at every zoom level.
// Bound the miter for sharp depot turns and short platform approaches.
function normals(points){
  let prev
  for(let i=0;i<points.length;i++){
    const p=points[i],next=points[i+1]
    let right=prev
    if(next){
      const dx=next.x-p.x,dy=next.y-p.y,len=Math.hypot(dx,dy)
      right={x:-dy/len,y:dx/len}
    }
    if(!prev)prev=right
    const scale=1/Math.max(.82,1+prev.x*right.x+prev.y*right.y)
    p.nx=(right.x+prev.x)*scale;p.ny=(right.y+prev.y)*scale
    prev=right
  }
}

function append(path,points,offset=0){
  const first=points[0]
  path.moveTo(first.x+first.nx*offset,first.y+first.ny*offset)
  for(let i=1;i<points.length;i++){
    const p=points[i]
    path.lineTo(p.x+p.nx*offset,p.y+p.ny*offset)
  }
}

function stroke(ctx,path,ink,width){
  ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke(path)
}

// Even with both endpoints off screen, a long leg shows its direction.
// Space arrows by distance along the curve and leave station symbols clear.
function arrows(path,points){
  let total=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    total+=Math.hypot(b.x-a.x,b.y-a.y)
  }
  if(total<123)return
  const gap=total/Math.ceil(total/245)
  let d=gap/2
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(b.x-a.x,b.y-a.y)
    while(d<=len){
      const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len,x=a.x+d*dx,y=a.y+d*dy
      path.moveTo(x-1.6*dx+2*dy,y-1.6*dy-2*dx)
      path.lineTo(x+1.6*dx,y+1.6*dy)
      path.lineTo(x-1.6*dx-2*dy,y-1.6*dy+2*dx)
      d+=gap
    }
    d-=len
  }
}

export function tracks(ctx,paths,route,{x,y,z},w,h,ink,yellow){
  const segments=[]
  const ribbon=clamp(1.65+z*.006,1.7,3.4)
  const width=n=>Math.min(ribbon,clamp(6+z*.033,6,16)/n)
  const count=z<12?1:z<43?2:z<93?3:z<190?4:8
  const screenX=u=>w/2+(u-x)*z,screenY=v=>h/2+(v-y)*z
  const left=x-(w/2+19)/z,right=x+(w/2+19)/z,top=y-(h/2+19)/z,bottom=y+(h/2+19)/z
  const hidden=p=>p.right<left||p.left>right||p.bottom<top||p.top>bottom
  function project(path,active,margin){
    const points=[]
    for(const p of path.points){
      const a=points.at(-1),b={x:screenX(p.u),y:screenY(p.v),nx:0,ny:0}
      if(a){
        const d=(a.x-b.x)**2+(a.y-b.y)**2
        if(d<1e-10||(d<.09&&p!==path.points.at(-1)))continue
        if(Math.max(a.x,b.x)>=-margin&&Math.min(a.x,b.x)<=w+margin&&
          Math.max(a.y,b.y)>=-margin&&Math.min(a.y,b.y)<=h+margin)
          segments.push({a,b,active,margin})
      }
      points.push(b)
    }
    return points
  }
  const groups=new Map()
  for(const path of paths){
    if(hidden(path))continue
    const n=Math.min(count,path.inks.length),size=width(n)
    const points=project(path,false,n*size/2+1)
    if(points.length<2)continue
    if(!groups.has(n))groups.set(n,{base:new Path2D(),lanes:new Map()})
    const {base,lanes}=groups.get(n)
    append(base,points)
    if(n>1)normals(points)
    for(let i=0;i<n;i++){
      const colour=path.inks[i]
      if(!lanes.has(colour))lanes.set(colour,new Path2D())
      append(lanes.get(colour),points,(i-(n-1)/2)*size)
    }
  }
  for(const [n,{base}] of groups)stroke(ctx,base,ink,n*width(n)+2)
  ctx.globalAlpha=route.length ? .52 : .95
  for(const [n,{lanes}] of groups){
    for(const [colour,path] of lanes)stroke(ctx,path,colour,width(n)+.32)
  }
  ctx.globalAlpha=1
  if(route.length){
    const path=new Path2D(),direction=new Path2D(),size=clamp(3.4+z*.04,3.5,6.6)
    for(const leg of route){
      if(hidden(leg))continue
      const points=project(leg,true,size/2+2)
      if(points.length>1)append(path,points)
      if(size>=6)arrows(direction,points)
    }
    stroke(ctx,path,ink,size+3.4)
    stroke(ctx,path,yellow,size)
    if(size>=6)stroke(ctx,direction,'#70420c',1.65)
  }
  return segments
}
