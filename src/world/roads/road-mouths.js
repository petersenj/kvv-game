import {deckStreets} from './road-decks-layout.js'
import {railWidening} from './street-rail-road.js'

// OSM leads a side street to the middle of the road it joins. Its pavements
// and kerbs, and the paths crossing a road, end at that carriageway instead.
// Each road tilts with its own slope, so they would show through the asphalt.
const size=192,cell=16,reach=12,last=34
const inset=.3,crossing=.8

// The carriageways in and around a tile, in cells of 16 m.
function carriageways(ctx){
  if(ctx.carriageways)return ctx.carriageways
  const {ix,iz}=ctx,cells=ctx.carriageways=new Map()
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++)for(const s of deckStreets(i,j)){
    if(s.raised||s.street.kind>last||!(s.length>.01))continue
    const x=s.x-ix*size,z=s.z-iz*size,u=x+s.dx*s.length,v=z+s.dz*s.length
    if(Math.max(x,u)<-reach||Math.max(z,v)<-reach||Math.min(x,u)>size+reach||Math.min(z,v)>size+reach)continue
    const road={x,z,dx:s.dx,dz:s.dz,length:s.length,half:s.street.width/2}
    for(let a=Math.floor((Math.min(x,u)-reach)/cell);a<=(Math.max(x,u)+reach)/cell;a++)
      for(let b=Math.floor((Math.min(z,v)-reach)/cell);b<=(Math.max(z,v)+reach)/cell;b++){
        const key=a*65536+b
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(road)
      }
  }
  return cells
}
function onCarriageway(ctx,x,z,dx,dz,limit){
  for(const s of carriageways(ctx).get(Math.floor(x/cell)*65536+Math.floor(z/cell))||[]){
    if(Math.abs(dx*s.dx+dz*s.dz)>limit)continue
    const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz)),u=s.x+t*s.dx,v=s.z+t*s.dz
    const d=Math.hypot(x-u,z-v)-s.half+inset
    if(d<0||d<5&&d<(railWidening(ctx.ix*size+u,ctx.iz*size+v,s.dx,s.dz,s.half)||0))return true
  }
  return false
}

const between=(a,b,t)=>{
  const p=a.clone().lerp(b,t)
  for(const k of ['nx','nz','cross','drop','wide','level','start'])
    if(a[k]!==undefined||b[k]!==undefined)p[k]=(a[k]||0)*(1-t)+(b[k]||0)*t
  p.half=a.half??b.half
  if(a.edgeLimit!==undefined||b.edgeLimit!==undefined)p.edgeLimit=Math.min(a.edgeLimit??Infinity,b.edgeLimit??Infinity)
  return p
}
// Parts of a strip between two offsets outside all other carriageways. A strip
// beside another road stays as long as its middle is clear of that road.
export function outsideRoads(ctx,points,left,right){
  const place=(p,o)=>{
    if(p.wide)o+=Math.sign(o)*Math.min(1,Math.abs(o)/p.half)*p.wide
    return [p.x+p.nx*o,p.y+p.nz*o]
  }
  const covered=p=>!p.fixedDrop&&(onCarriageway(ctx,...place(p,(left+right)/2),p.nz,-p.nx,2)||
    right>left&&[left,right].some(o=>onCarriageway(ctx,...place(p,o),p.nz,-p.nx,crossing)))
  const runs=[]
  let run=[],before,cut=false
  for(const p of points){
    const inside=covered(p)
    if(before&&inside!==before.inside){
      // Find the edge of the road between the two points.
      let lo=0,hi=1
      for(let i=0;i<6;i++){
        const t=(lo+hi)/2
        if(covered(between(before.p,p,t))===before.inside)lo=t
        else hi=t
      }
      run.push(between(before.p,p,before.inside?hi:lo))
      cut=true
    }
    if(inside){
      if(run.length>1)runs.push(run)
      run=[]
    }else run.push(p)
    before={p,inside}
  }
  if(run.length>1)runs.push(run)
  if(!cut)return runs
  // The cut pieces need their own lengths. The road keeps its points.
  return runs.map(q=>q.map((p,i)=>{
    const c=between(p,p,0),next=q[i+1]
    c.lengthToNext=next?Math.hypot(next.x-p.x,next.y-p.y):0
    return c
  })).filter(q=>q.reduce((sum,p)=>sum+p.lengthToNext,0)>.4)
}
