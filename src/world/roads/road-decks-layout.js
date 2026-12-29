import { clampToStart as clamp } from '../../shared/math.js'
import { reader } from './roads-reader.js'
import data from '../../data/roads-data.json' with {type:'json'}
import groundSurvey from '../../data/ground-data.json' with {type:'json'}
import { getRailGraph,railTileSize } from '../../network/sidetracks-graph.js'
import { railElevation,elevationNear } from '../../track/gradients.js'
import { reliefDrop } from '../terrain/relief.js'
import { lowBridgeAt } from '../tunnels/nordstadt-cutting.js'
import { applyStreetGrade } from '../../track/street-grades.js'

const tile=192
const cache=new Map()
export const kerbs=(width,flags)=>[-width*.5-(flags&8?1.95:0),width*.5+(flags&16?1.95:0)]

// The load order of neighbouring tiles must not affect pier positions.
// Inspect the original linework, including streets under the bridge and
// separate OSM ways for parallel pavements. Keep only a small local cache.
function streets(ix,iz){
  const key=ix+','+iz
  if(cache.has(key))return cache.get(key)
  const rows=[]
  if(cache.size>=48)cache.delete(cache.keys().next().value)
  cache.set(key,rows)
  const raw=data[key]
  if(!raw)return rows
  const r=reader(raw)
  r.byte()
  while(r.more()){
    const k=r.byte()
    if(k<32){
      const holes=r.count()
      for(let i=0;i<=holes;i++)r.skip(3*r.count())
    }else if(k<64){
      const width=r.byte()/10,flags=r.byte()
      if(k>39&&(k<48||k>54)){r.skip(3*r.count());continue}
      const path=r.path(),raised=k>=48
      const street={ix,iz,path,kind:k,width,flags}
      const [left,right]=kerbs(width,flags)
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i]
        rows.push({...line(ix*tile+a.x,iz*tile+a.y,ix*tile+b.x,iz*tile+b.y),
          street,raised,left,right,reach:Math.max(-left,right)})
      }
    }else if(k===80)r.skip(144)
    else r.skip(k===71||k===72||k===75?4:5)
  }
  return rows
}
export {streets as deckStreets}

function line(x,z,u,v){
  const length=Math.hypot(u-x,v-z)
  return {x,z,dx:(u-x)/length,dz:(v-z)/length,length}
}

function along(s,x,z){
  return clamp((x-s.x)*s.dx+(z-s.z)*s.dz,0,s.length)
}
function distance(s,x,z){
  const d=along(s,x,z)
  return Math.hypot(x-s.x-s.dx*d,z-s.z-s.dz*d)
}

// Covered roads and paths are absent from roads-data. Include the
// surveyed lining and footways in the foundation check, independently
// of the draw order of the upper and lower roads.
const passages=new Map()
for(const [points,width,flags]of groundSurvey.subways){
  const [left,right]=kerbs(width,flags)
  for(let i=1;i<points.length;i++){
    const q=line(...points[i-1],...points[i])
    if(!q.length)continue
    const key=Math.floor(q.x/tile)*65536+Math.floor(q.z/tile)
    if(!passages.has(key))passages.set(key,[])
    passages.get(key).push({...q,left,right})
  }
}

export function deckSite(ctx,points,left,right){
  const x0=tile*ctx.ix,z0=tile*ctx.iz
  const centre=points[Math.floor(points.length/2)]
  const x=x0+centre.x,z=z0+centre.y
  let radius=0
  for(const p of points)radius=Math.max(radius,Math.hypot(p.x-centre.x,p.y-centre.y))
  // Return walls can follow the approach for a further 24 metres.
  radius+=Math.max(-left,right)*1.5+29
  const rails=[],upper=[],lower=[],covered=[]
  const graph=getRailGraph()
  const cell=n=>Math.floor(n/railTileSize)
  const pad=radius+17
  // The graph also contains rendered yard tracks with no scheduled service.
  for(let i=cell(x-pad);i<=cell(x+pad);i++)for(let j=cell(z-pad);j<=cell(z+pad);j++){
    for(const {edge,first,last} of graph.ranges(i,j)||[]){
      for(let k=first;k<last;k++){
        const rail=line(...edge.points[k],...edge.points[k+1])
        if(!rail.length||distance(rail,x,z)>radius)continue
        rails.push({...rail,edge,start:edge.chain[k]})
      }
    }
  }
  const span=radius+16
  for(let i=Math.floor((x-span)/tile);i<=Math.floor((x+span)/tile);i++)
    for(let j=Math.floor((z-span)/tile);j<=Math.floor((z+span)/tile);j++){
      for(const q of passages.get(i*65536+j)||[]){
        if(distance(q,x,z)<radius+Math.max(-q.left,q.right)+1)covered.push(q)
      }
      for(const row of streets(i,j)){
        if(distance(row,x,z)>radius+row.reach)continue
        if(row.raised)upper.push(row)
        else lower.push(row)
      }
    }
  const ground=(x,z)=>ctx.drop? -ctx.drop(x,z) : -reliefDrop(x+x0,z+z0)

  function railGap(a,b){
    let gap=Infinity
    for(const rail of rails)gap=Math.min(gap,distance(rail,a+x0,b+z0))
    return gap
  }

  // Check a circular envelope around the entire column, not just its base
  // centre. At an abutment the continuation of its own street is overhead.
  function open(a,b,r,approach,own){
    const x=a+x0,z=b+z0
    if(railGap(a,b)<r+3.45)return false
    for(const q of covered){
      const cross=(z-q.z)*q.dx-(x-q.x)*q.dz
      const d=(x-q.x)*q.dx+(z-q.z)*q.dz
      if(Math.hypot(d-clamp(d,0,q.length),cross-clamp(cross,q.left,q.right))<r+.51)return false
    }
    for(const q of lower){
      if(q.street===own||distance(q,x,z)>q.reach+r+.62)continue
      if(approach&&distance(q,x0+approach.x,z0+approach.y)<.13&&
        Math.abs(q.dx*approach.nz-q.dz*approach.nx)>.76)continue
      return false
    }
    return true
  }

  // Follow the *actual* approach after an OSM bridge ends. The road can
  // already be turning here, and the railway cutting often extends a
  // dozen metres past the joint. Locate the continuation independent of
  // the direction in which either OSM way was recorded.
  function approach(p,dir,width){
    let best=.78,chosen
    for(const q of lower){
      const road=q.street
      if(road.kind>34||Math.abs(width-road.width)>2.1)continue
      const dot=dir*(q.dx*p.nz-q.dz*p.nx)
      const reverse=dot<0
      if(Math.abs(dot)<=best)continue
      const e=reverse?road.path.at(-1):road.path[0]
      if(Math.hypot(road.ix*tile+e.x-x0-p.x,road.iz*tile+e.y-z0-p.y)>.13)continue
      const d=reverse?q.length:0
      if(Math.hypot(q.x+d*q.dx-x0-p.x,q.z+d*q.dz-z0-p.y)>.13)continue
      best=Math.abs(dot);chosen={road,reverse}
    }
    if(!chosen)return null
    const {road,reverse}=chosen
    const path=[]
    for(let i=0;i<road.path.length;i++){
      const a=road.path[i],b=road.path[i+1]
      path.push(a.clone())
      if(!b)break
      const count=Math.ceil(a.distanceTo(b)/2.15)
      for(let j=1;j<count;j++)path.push(a.clone().lerp(b,j/count))
    }
    applyStreetGrade(road,path,road.kind,false)
    if(reverse)path.reverse()
    if(Math.abs(path[0].drop-p.drop)>.25)return null
    const origin=path[0].start,offX=road.ix*tile-x0,offZ=road.iz*tile-z0
    for(const a of path){a.x+=offX;a.y+=offZ}
    const approach=[]
    for(let i=0;i<path.length;i++){
      const a=path[i],next=path[i+1]||a,prev=path[i-1]||a
      const len=Math.hypot(next.x-prev.x,next.y-prev.y)
      if(len<.01||Math.abs(a.start-origin)>24)break
      a.nx=dir*(prev.y-next.y)/len
      a.nz=dir*(next.x-prev.x)/len
      if(p.nx*a.nx+p.nz*a.nz<.72)break
      const drop=d=>ctx.drop?.(a.x+d*a.nx,a.y+d*a.nz,true)??0
      a.cross=clamp((drop(-width*.5)-drop(width*.5))/width,-.057,.057)
      a.start=Math.abs(a.start-origin)
      approach.push(a)
    }
    const [l,r]=kerbs(road.width,road.flags)
    const edges=dir*(reverse?-1:1)>0?[l,r]:[-r,-l]
    return {path:approach,road,edges}
  }

  // A footway on a separate line may be part of this deck. Do not put
  // a barrier down the walking strip or across an elevated junction.
  function outer(p,edge,side){
    const x=p.x+x0,z=p.y+z0,a=x+p.nx*edge,b=z+p.nz*edge
    for(const q of upper){
      if(distance(q,a,b)>q.reach+.56||distance(q,x,z)<.06)continue
      const d=along(q,a,b)
      const u=q.x+d*q.dx,v=q.z+d*q.dz
      if(((u-x)*p.nx+(v-z)*p.nz)*side<.15)continue
      const cross=(b-q.z)*q.dx-(a-q.x)*q.dz
      if(cross>=q.left-.53&&cross<=q.right+.53)return false
    }
    return true
  }

  // Inspect the entire mitred cross-section. Travelled elevation is measured
  // above the 11.30 m road datum, rail ordinates above the 11.50 m datum.
  function clearance(p,edgeL,edgeR){
    let limit=Infinity,left=true,right=true
    for(const q of rails){
      const x=p.x+x0,z=p.y+z0
      if(distance(q,x,z)>Math.max(-edgeL,edgeR)*1.5+4.4)continue
      const sine=p.nx*q.dz-p.nz*q.dx
      const offset=clamp(Math.abs(sine)<1e-5?0:((q.x-x)*q.dz-(q.z-z)*q.dx)/sine,edgeL,edgeR)
      const samples=[offset,edgeL,edgeR]
      // A rail can end part way through a wide deck at a switch node.
      for(const s of [0,q.length]){
        const w=((q.x+q.dx*s-x)*p.nx+(q.z+q.dz*s-z)*p.nz)/(p.nx*p.nx+p.nz*p.nz)
        if(w>edgeL&&w<edgeR)samples.push(w)
      }
      for(const w of samples){
        const u=x+p.nx*w,v=z+p.nz*w
        const gap=distance(q,u,v)
        if(gap>3.65)continue
        const rise=q.edge.id<0?elevationNear(u,v,q.dx,q.dz,6):
          railElevation(q.edge,q.start+along(q,u,v))
        const space=-(p.drop||0)+w*(p.cross||0)-rise-.20
        // Some OSM bridges carry a tramway at the same level. Keep the
        // outside girder but leave the rail side of a shared deck open.
        // A raised centre or a path crossing the track cannot carry a
        // deck here unless its surveyed height clears the train.
        if(space<1.6){
          if(space> -1.58&&gap<2.1){
            if(w===edgeL)left=false
            if(w===edgeR)right=false
            if(space>.05)limit=-Infinity
          }
          continue
        }
        const wire=(q.edge.flags&8)!==0
        limit=Math.min(limit,space-(lowBridgeAt(u,v)?4.9:wire?6.14:5.27))
      }
    }
    return {limit,left,right}
  }
  return {ground,railGap,open,outer,clearance,approach}
}
