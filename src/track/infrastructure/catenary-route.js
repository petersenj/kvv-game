import { catenaryTile as size,gridKey } from './catenary-data.js'
import { stopTarget } from '../../simulation/boarding.js'

const tile=x=>Math.floor(x/size)
function point(f,other){
  const offset=other?-2*f.offset:0
  return {x:f.x+offset*f.c,z:f.z+offset*f.b}
}

// A smoothed switch can move the player's wire off the mapped centreline.
// Preserve the surveyed footing and register the hanger with the actual
// running rail. Suppress the complete support if the base is no longer clear.
export function catenaryRoute(track){
  const bins=new Map(),valid=new Map(),stride=12
  const stops=track.route.stops.filter(s=>s.surface&&!s.technical&&s.index>=track.low&&s.index<=track.high)
  const furniture=track.route.branches.map(q=>track.at(q.pos-9,1.835))
  // buildSection includes the entire segment abutting either route end.
  // Include its last metre when projecting the final hanger as well.
  const first=track.begin-1,last=track.finish+1
  for(let from=first;from<last;from+=stride){
    const f=track.frame(Math.min(from+stride/2,last))
    if((f.level??f.y)<4)continue
    for(let i=tile(f.x-21);i<=tile(f.x+21);i++)for(let j=tile(f.z-21);j<=tile(f.z+21);j++){
      const key=gridKey(i,j)
      let bin=bins.get(key)
      if(!bin)bins.set(key,bin=[])
      bin.push({from,x:f.x,z:f.z})
    }
  }
  function refine(range){
    if(range.parts)return range.parts
    const parts=range.parts=[]
    let a=track.frame(range.from)
    for(let s=range.from;s<Math.min(last,range.from+stride);s++){
      const b=track.frame(Math.min(last,s+1))
      for(const other of [false,true]){
        if(other&&a.offset<.055&&b.offset<.055)continue
        const p=point(a,other),q=point(b,other),dx=q.x-p.x,dz=q.z-p.z
        const length=Math.hypot(dx,dz)
        if(length>.005)parts.push({s,x:p.x,z:p.z,dx,dz,length,inv:1/(length*length)})
      }
      a=b
    }
    return parts
  }
  function nearest(x,z){
    const bin=bins.get(gridKey(tile(x),tile(z)))
    let best=Infinity,at=0,part
    if(bin)for(const range of bin){
      if((x-range.x)**2+(z-range.z)**2>21*21)continue
      for(const p of refine(range)){
        const u=x-p.x,v=z-p.z
        const t=Math.max(0,Math.min(1,(u*p.dx+v*p.dz)*p.inv))
        const dist=(u-t*p.dx)**2+(v-t*p.dz)**2
        if(dist<best){best=dist;part=p;at=p.s+t}
      }
    }
    return {dist:Math.sqrt(best),part,at}
  }
  function safe(post){
    if(!post.links)return true
    if(valid.has(post.id))return valid.get(post.id)
    const {x,z}=post
    const {dist,at}=nearest(x,z)
    // A mast between the two tracks has less room, and no platform beside it.
    let ok=dist>=(post.central?1.55:2.09)
    if(ok&&post.central)ok=(track.level?.(at)??track.height(at))>=11.38
    else if(ok&&dist<7){
      if((track.level?.(at)??track.height(at))<11.38)ok=false
      if(stops.some(s=>Math.abs(at-stopTarget(track,s)-2.21)<1.07&&dist<3.12))ok=false
      if(furniture.some(([u,,v])=>(x-u)**2+(z-v)**2<1.275))ok=false
    }
    valid.set(post.id,ok)
    return ok
  }
  const enabled=link=>safe(link.a)&&safe(link.b)
  function register(link,p){
    const {dist,part,at}=nearest(p.x,p.z)
    // A transverse cable beyond the end of the driving track still
    // belongs to the mapped yard wire. Do not bend it to the terminus.
    if(dist>1.68||!part||at<=first||at>=last||(track.level?.(at)??track.height(at))<11.38)return p
    const {dx,dz}=link
    const div=part.dx*dz-part.dz*dx
    if(Math.abs(div)<part.length*.74)return p
    const delta=((part.z-p.z)*part.dx-(part.x-p.x)*part.dz)/div
    const d=p.d+delta
    if(d<1.81||link.mode!==0&&d>link.length-1.81)return p
    return {d,x:p.x+delta*dx,z:p.z+delta*dz,high:false}
  }
  return {nearest,enabled,safe,register}
}
