import data from '../data/sidetracks-data.json' with {type:'json'}
import { hausBethlehemLoop } from './haus-bethlehem-loop.js'
import { cityStreetRail } from './city-street-rails.js'

// Coordinates are in the same local metres as alignment.js. Edges are
// undirected. An oriented traversal is {id, reverse}, with s measured from
// edge.from in the stored orientation, even on a reverse traversal.
export const railTileSize=128
const tileKey=(x,z)=>x*65536+z
const tile=x=>Math.floor(x/railTileSize)
const maxSpan=32
let graph

// In Friedrichstal the surveyed stop nodes on track 1 drift east by up to
// 1.26 m. LGL DOP20 shows parallel rails through the entire platform, as
// on both approach sections. Keep both junction coordinates unchanged.
function friedrichstalRail(path,ref){
  if(ref!=='1'||path.length<=5)return path
  const [flags,x,z]=path,scale=data.scale
  const near=(a,b,u,v)=>Math.abs(a/scale-u)<.65&&Math.abs(b/scale-v)<.65
  const north=(a,b)=>near(a,b,5622.42,-10842.69)
  const south=(a,b)=>near(a,b,5582.21,-10627.99)
  if(!north(x,z)&&!south(x,z))return path
  let dx=0,dz=0
  for(let i=3;i<path.length;i+=2){dx+=path[i];dz+=path[i+1]}
  return (north(x,z)?south:north)(x+dx,z+dz)?[flags,x,z,dx,dz]:path
}

// Moltkestraße runs on asphalt through the Kußmaulstraße platforms. OSM tags
// embedded rails on the road sections at both ends, but not in between. The
// same applies to Poststraße, from the square to Ettlinger Straße.
function streetRail(path){
  const inside=(x,z)=>x>-2153.5&&x<-2072&&z>-1546&&z<-1493.5||x>277&&x<424.5&&z>887&&z<951
  const scale=data.scale
  let x=path[1],z=path[2]
  if(!(path[0]&1)||!inside(x/scale,z/scale))return path
  for(let i=3;i<path.length;i+=2){
    x+=path[i];z+=path[i+1]
    if(!inside(x/scale,z/scale))return path
  }
  return [path[0]|16,...path.slice(1)]
}

function project(edge,x,z) {
  const {points,chain}=edge
  let distance=Infinity,s=0,px,pz
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],dx=points[i][0]-a,dz=points[i][1]-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    const u=a+t*dx,v=b+t*dz,d=(x-u)**2+(z-v)**2
    if(d<distance){
      distance=d;px=u;pz=v
      s=chain[i-1]+t*(chain[i]-chain[i-1])
    }
  }
  return {x:px,z:pz,s,distance:Math.sqrt(distance)}
}

// Headings use the simulator convention, clockwise from -z. Always take
// the tangent at the node, even when the edge turns sharply afterwards.
function heading(edge,reverse,atEnd) {
  const p=edge.points
  const i=atEnd!==reverse?p.length-2:0
  const a=p[reverse?i+1:i],b=p[reverse?i:i+1]
  return Math.atan2(b[0]-a[0],a[1]-b[1])
}

export function getRailGraph(){
  if(graph)return graph
  const nodes=new Map(),edges=[],tiles=new Map()
  function attach(id,[x,z],edge){
    if(!nodes.has(id))nodes.set(id,{id,x,z,edges:[]})
    nodes.get(id).edges.push(edge)
  }
  // The graph and the streamed meshes use one spatial index. A span belongs
  // to the tile containing its midpoint. Subdividing only long straight
  // spans bounds the overhang and leaves every surveyed vertex intact.
  function indexRail(path,link,inactive=false){
    const id=inactive?-1:edges.length
    const [from,to,ref='']=link
    path=cityStreetRail(streetRail(friedrichstalRail(path,ref)),data.scale)
    let x=path[1],z=path[2],range
    const points=[[x/data.scale,z/data.scale]],chain=[0]
    const edge={id,from,to,flags:path[0],ref,points,chain,length:0}
    for(let i=3;i<path.length;i+=2){
      const dx=path[i],dz=path[i+1]
      const n=Math.ceil(Math.hypot(dx,dz)/(data.scale*maxSpan))
      for(let j=1;j<=n;j++){
        const k=points.length-1,[a,b]=points[k]
        const u=(x+dx*j/n)/data.scale,v=(z+dz*j/n)/data.scale
        const key=tileKey(tile((u+a)/2),tile((v+b)/2))
        if(!range||range.key!==key){
          if(!tiles.has(key))tiles.set(key,[])
          range={key,edge,first:k,last:k}
          tiles.get(key).push(range)
        }
        range.last=k+1
        edge.length+=Math.hypot(u-a,v-b)
        points.push([u,v]);chain.push(edge.length)
      }
      x+=dx;z+=dz
    }
    if(inactive)return edge
    attach(from,points[0],id)
    if(to!==from)attach(to,points.at(-1),id)
    edges.push(edge)
  }
  for(const path of data.paths)indexRail(path,data.links[edges.length])
  // Visible sidings outside service are excluded from route planning,
  // stationary train placement and the track continuation search.
  for(const [ref,path] of data.inactive||[])indexRail(path,[null,null,ref],true)
  // The mapped loop is absent from the rail graph; retain its surveyed
  // outer curve as scenery without introducing navigable graph edges.
  const loop=hausBethlehemLoop.link.slice(3,-3).map(p=>p.map(v=>Math.round(v*data.scale)))
  const loopEdge=indexRail([9,...loop[0],...loop.slice(1).flatMap((p,i)=>[p[0]-loop[i][0],p[1]-loop[i][1]])],
    [null,null,''],true)
  loopEdge.hausBethlehemLoop=true

  function ranges(ix,iz){return tiles.get(tileKey(ix,iz))}
  function nearby(x,z,radius){
    const reach=radius+maxSpan/2,candidates=new Set()
    for(let i=tile(x-reach);i<=tile(x+reach);i++){
      for(let j=tile(z-reach);j<=tile(z+reach);j++){
        const cell=ranges(i,j)
        if(cell)for(const {edge} of cell)if(edge.id>=0)candidates.add(edge)
      }
    }
    return [...candidates].filter(e=>project(e,x,z).distance<=radius)
  }

  // Edges only meet via explicit OSM connectivity. In particular crossing
  // coordinates alone are never a switch. Exclude moves from one diverging
  // arm straight back up the other arm of a turnout.
  function options(id,reverse=false){
    const edge=edges[id],exit=reverse?edge.from:edge.to
    const incoming=heading(edge,reverse,true),out=[]
    for(const nextId of nodes.get(exit).edges){
      const next=edges[nextId]
      function consider(backwards){
        if(nextId===id && backwards!==reverse)return
        const angle=heading(next,backwards,false)-incoming
        const yaw=Math.atan2(Math.sin(angle),Math.cos(angle))
        if(Math.abs(yaw)<Math.PI/2)out.push({id:nextId,reverse:backwards,yaw})
      }
      if(next.from===exit)consider(false)
      if(next.to===exit)consider(true)
    }
    return out.sort((a,b)=>a.yaw-b.yaw)
  }
  graph={nodes,edges,stops:data.stops,ranges,nearby,project,options}
  return graph
}

const directed=(edge,reverse)=>2*edge.id+Number(reverse)
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])

// Find possible joins on the existing alignment, measured outwards from
// the station in both directions. Keep one well-aligned sample per edge.
// Picking an arbitrary nearest track in a yard can bypass a real switch.
function anchors(g,points,before){
  const found=new Map(),step=before?-1:1
  let d=0,last=0
  for(let i=before?points.length-2:1;i>=0&&i<points.length;i+=step){
    const p=points[i],q=points[i-step],span=distance(p,q)
    d+=span
    if(!span||d<15||d<last+38&&points[i+step])continue
    last=d
    let best
    for(const edge of g.nearby(p[0],p[1],1.65)){
      const proj=g.project(edge,...p)
      let j=1
      while(j<edge.chain.length-1&&edge.chain[j]<proj.s)j++
      const a=edge.points[j-1],b=edge.points[j]
      const dot=((b[0]-a[0])*(p[0]-q[0])+(b[1]-a[1])*(p[1]-q[1]))/(span*distance(a,b))
      if(Math.abs(dot)<.94)continue
      // Prefer joins clear of the neighbouring stop's own approach.
      // A sparse survey may only have a sample at the stop itself.
      const end=points[before?0:points.length-1]
      const score=proj.distance+6*(1-Math.abs(dot))+d*.0006+(distance(p,end)<31?4:0)
      if(!best||score<best.score)best={
        key:directed(edge,dot<0),p,i,d,score,proj,along:dot<0?edge.length-proj.s:proj.s
      }
    }
    if(best&&best.score<(found.get(best.key)?.score??Infinity))found.set(best.key,best)
  }
  return [...found.values()]
}

// Search from one end of the platform. Direction is part of the state.
// Arriving at a turnout from its diverging arm is different from arriving
// along the common approach, even if both traversals reach the same node.
function reachable(g,first,reverse,limit){
  const todo=[{edge:first,reverse,d:0}],seen=new Map()
  while(todo.length){
    const current=todo.pop(),{edge,reverse,d}=current,k=directed(edge,reverse)
    if(seen.has(k))continue
    seen.set(k,current)
    if(d+edge.length>limit)continue
    for(const turn of g.options(edge.id,reverse)){
      if(Math.abs(turn.yaw)>.91)continue
      todo.push({edge:g.edges[turn.id],reverse:turn.reverse,d:d+edge.length,prev:current})
    }
    todo.sort((a,b)=>b.d-a.d)
  }
  return seen
}

function outward(state,anchor){
  const steps=[],points=[]
  for(let s=state;s;s=s.prev)steps.push(s)
  for(const s of steps.reverse()){
    const {edge,reverse}=s
    for(let i=points.length?1:0;i<edge.points.length;i++){
      const j=reverse?edge.points.length-1-i:i
      const d=reverse?edge.length-edge.chain[j]:edge.chain[j]
      if(s===state&&d>anchor.along-.02)break
      points.push(edge.points[j].slice())
    }
  }
  const {p,proj}=anchor,dx=p[0]-proj.x,dz=p[1]-proj.z
  // Absorb the centimetre-scale difference between the smoothed service
  // and the mapped rail at the seam. Never move the station stopping point.
  let gap=0,previous=[proj.x,proj.z]
  for(let i=points.length-1;i>0;i--){
    const point=points[i]
    gap+=distance(previous,point)
    if(gap>=15)break
    const amount=1-gap/15
    previous=point
    points[i]=[point[0]+dx*amount,point[1]+dz*amount]
  }
  if(points.length&&distance(points.at(-1),p)<.02)points.pop()
  points.push(p.slice())
  return points
}

// prev and next are [x,z] samples in travel order, meeting at stationId.
// Keep the same entry and exit for every choice, so selecting a platform
// changes just the section between two real, reachable common tracks.
export function platformPaths(prev,stationId,next){
  const g=getRailGraph(),stops=g.stops[stationId]
  if(!stops||prev.length<2||next.length<2)return []
  const before=anchors(g,prev,true),after=anchors(g,next,false)
  if(!before.length||!after.length)return []
  const limit=Math.max(...before.map(a=>a.d),...after.map(a=>a.d))+180
  const pairs=new Map()
  for(const [id,label] of stops){
    const node=g.nodes.get(id),paths=new Map()
    const ref=label||node.edges.map(i=>g.edges[i].ref).find(Boolean)||''
    const search=(e,reverse)=>{
      const k=directed(e,reverse)
      if(!paths.has(k))paths.set(k,reachable(g,e,reverse,limit))
      return paths.get(k)
    }
    for(const eid of node.edges){
      const edge=g.edges[eid],reverse=edge.to===id
      const back=search(edge,reverse)
      for(const turn of g.options(eid,!reverse)){
        if(Math.abs(turn.yaw)>.91)continue
        const forward=search(g.edges[turn.id],turn.reverse)
        for(const a of before){
          const x=back.get(a.key)
          if(!x||Math.abs(x.d+a.along-a.d)>180)continue
          for(const b of after){
            const y=forward.get(b.key)
            if(!y||Math.abs(y.d+b.along-b.d)>180)continue
            const length=x.d+a.along+y.d+b.along
            if(Math.abs(length-a.d-b.d)>50+.13*(a.d+b.d))continue
            const k=a.i+','+b.i
            if(!pairs.has(k))pairs.set(k,{a,b,choices:new Map()})
            const {choices}=pairs.get(k)
            if(length<(choices.get(ref)?.length??Infinity))choices.set(ref,{ref,x,y,length})
          }
        }
      }
    }
  }
  const compare=(p,q)=>q.choices.size-p.choices.size||p.a.score+p.b.score-q.a.score-q.b.score
  const best=[...pairs.values()].sort(compare)[0]
  if(!best)return []
  const {a,b,choices}=best
  const variants=[]
  for(const {ref,x,y} of choices.values()){
    const points=outward(x,a).reverse(),stopIndex=points.length-1
    points.push(...outward(y,b).slice(1))
    if(stopIndex>0&&stopIndex<points.length-1)variants.push({ref,points,stopIndex,entry:a.i,exit:b.i})
  }
  const offset=v=>distance(v.points[v.stopIndex],prev.at(-1))
  return variants.sort((a,b)=>offset(a)-offset(b))
}
