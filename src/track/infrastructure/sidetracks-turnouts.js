import {railElevation} from '../gradients.js'

// The running track replaces the surveyed rail underneath it. At a switch,
// only the selected arm is a duplicate. Compare the other arms against
// that same physical rail (even when an arm crosses to the opposite one).
const reach=68
function rail(track,s,opposite){
  const f=track.frame(s),offset=opposite?-2*f.offset:0
  return {x:f.x+offset*f.c,z:f.z+offset*f.b,y:f.y-11.5,s,opposite,
    nx:f.c,nz:f.b,level:f.level}
}

// A route around a loop can use the same points twice. Return the closest
// rail of every passage, the nearest passage first.
function runningRails(track,node,y,bins,stride){
  const passages=[]
  for(const start of bins){
    const mid=track.frame(start+stride/2)
    if(Math.hypot(mid.x-node.x,mid.z-node.z)>stride/2+6)continue
    for(let i=start;i<start+stride;i+=2){
      const f=track.frame(i)
      for(const opposite of [false,true]){
        if(opposite&&f.offset<.055)continue
        const a=opposite?-2*f.offset:0
        const dx=node.x-f.x-a*f.c,dz=node.z-f.z-a*f.b
        const along=dx*f.b-dz*f.c
        if(along<-.1||along>2.1)continue
        const p=rail(track,i+along,opposite)
        const gap=Math.hypot(node.x-p.x,node.z-p.z)
        if(gap>=1.85||p.level<11.46||Math.abs(p.y-y)>.8)continue
        const known=passages.find(q=>Math.abs(q.p.s-p.s)<reach)
        if(!known)passages.push({p,gap})
        else if(gap<known.gap)Object.assign(known,{p,gap})
      }
    }
  }
  return passages.sort((a,b)=>a.gap-b.gap).map(q=>q.p)
}

// OSM splits a single curve at crossings and changes of surface. Follow
// those pieces up to the next actual junction, across tile boundaries.
function continuation(g,edge,reverse){
  if(g.nodes.get(reverse?edge.from:edge.to).edges.length!==2)return
  return g.options(edge.id,reverse)[0]
}

// Compare equal lengths on the two arms. The route smooths tight bends,
// so a selected rail can be several metres from its original centreline.
// Measure across the running rail, not along it (the arc lengths differ).
function divergence(g,track,origin,node,arm){
  const gaps=[]
  let distance=0,sign
  while(arm&&distance<40){
    const {id,reverse}=arm,edge=g.edges[id]
    for(let j=1;j<edge.points.length;j++){
      const i=reverse?edge.points.length-1-j:j
      const [x,z]=edge.points[i],[a,b]=edge.points[reverse?i+1:i-1]
      const len=Math.hypot(x-a,z-b)
      sign??=Math.sign((x-node.x)*origin.nz-(z-node.z)*origin.nx)
      while((gaps.length+1)*4<=distance+len){
        const d=(gaps.length+1)*4,t=(d-distance)/len
        const p=rail(track,origin.s+sign*d,origin.opposite)
        gaps.push(Math.abs((a+t*(x-a)-p.x)*p.nx+(b+t*(z-b)-p.z)*p.nz))
        if(d>=40)return gaps
      }
      distance+=len
    }
    arm=continuation(g,edge,reverse)
  }
  return gaps
}

function divergesFrom(branch,other){
  // Back-to-back points can leave less than eight metres of straight
  // rail between them. Give the diverging arm room to separate.
  if(!other.length)return false
  const n=Math.min(branch.length,Math.max(5,other.length))
  let a=0,b=0
  for(let i=0;i<n;i++){
    a=Math.max(a,branch[i])
    b=Math.max(b,other[i]??0)
  }
  return a>1.2&&b<3.6&&a>b*1.35+.3
}

export function turnoutLookup(track,near,stride){
  const cache=new Map()
  function resolve(g,edge,start){
    const node=g.nodes.get(start?edge.from:edge.to)
    if(node.edges.length<3)return
    const stem=g.options(edge.id,start).sort((a,b)=>Math.abs(a.yaw)-Math.abs(b.yaw))[0]
    if(!stem||Math.abs(stem.yaw)>.45)return
    const arms=g.options(stem.id,!stem.reverse)
    if(arms.length<2)return
    const y=railElevation(edge,start?0:edge.length)
    const [p,...others]=runningRails(track,node,y,near(node.x,node.z),stride)
    if(!p)return
    const gap=arm=>divergence(g,track,p,node,arm)
    const branch={id:edge.id,reverse:!start},separation=gap(branch)
    // The route itself returns along this arm.
    if(others.some(q=>{
      const gaps=divergence(g,track,q,node,branch)
      return gaps.length&&Math.max(...gaps)<1.2
    }))return
    if(!arms.some(a=>a.id!==edge.id&&divergesFrom(separation,gap(a))))return
    return {dx:p.x-node.x,dz:p.z-node.z,dy:p.y-y,nx:p.nx,nz:p.nz}
  }
  return (g,edge,start)=>{
    if(!track.frame||edge.id<0)return
    let distance=0
    while(distance<reach){
      const next=continuation(g,edge,start)
      if(!next)break
      edge=g.edges[next.id];start=next.reverse
      distance+=edge.length
    }
    if(distance>=reach)return
    const key=edge.id*2+Number(start)
    if(!cache.has(key))cache.set(key,resolve(g,edge,start))
    const blade=cache.get(key)
    if(blade)return {...blade,offset:distance,run:reach-distance}
  }
}
