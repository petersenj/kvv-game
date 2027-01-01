import { Vector2 } from 'three'
import ground from '../../data/ground-data.json' with {type:'json'}
import roads from '../../data/roads-data.json' with {type:'json'}
import { reliefDrop } from '../terrain/relief.js'
import { elevationNear } from '../../track/gradients.js'
import { applyStreetGrade } from '../../track/street-grades.js'
import { deckStreets, kerbs } from './road-decks-layout.js'
import { crossingTags } from './road-tunnels-tags.js'
import { boreAt,projection } from '../tunnels/line-tunnels-path.js'
import { tunnelGrade } from '../tunnels/line-tunnels-grade.js'
import { hall,hallAt,hallPart,hallPath,hallStation } from './schwarzwald-underpass.js'

const tile=192,key=(ix,iz)=>ix*65536+iz
const bin=x=>Math.floor(x/tile)
const structures=new Map(),edges=new Map(),entrances=new Map(),joints=new Map()
function append(map,id,item){
  let list=map.get(id)
  if(!list)map.set(id,list=[])
  list.push(item)
}

// Keep all parts of one structure in one draw batch. At one station the
// middle of a passage is in a tile without a mapped above-ground street.
function owner(points){
  const [x,z]=points[points.length>>1]
  const ix=bin(x),iz=bin(z)
  if(roads[ix+','+iz])return key(ix,iz)
  let best=Infinity,index
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
    const d=(x-tile*(i+.5))**2+(z-tile*(j+.5))**2
    if(d<best&&roads[i+','+j]){index=key(i,j);best=d}
  }
  return index
}

export const roadTunnels=ground.subways.map(([points,width,flags])=>{
  const tags=crossingTags(points)||{kind:width>=3.4?'service':'path'}
  const motor=!['cycleway','footway','path','pedestrian','steps','track'].includes(tags.kind)
  let [left,right]=kerbs(width,flags),shared=0,field=false
  // The field track at Ubstadt shares a wall with the railway underpass.
  // Its OSM width is inferred. Keep the centre line and narrow just the
  // side facing the railway, including the wall's concrete lining.
  if(tags.kind==='track'){
    const [a,b]=points[0],[u,v]=points.at(-1),d=Math.hypot(u-a,v-b)
    for(const [x,z]of points){
      const q=boreAt(x,z,3.8)
      if(q?.tube.underpass!=='Ubstadt')continue
      field=q.tube
      const f=q.tube.frame(q.s),t=((u-a)*f.b-(v-b)*f.c)/d
      const reach=Math.max(.47,Math.abs(q.cross)-q.tube.half-.53)
      shared=t*q.cross>0?-1:1
      if(shared<0)left=Math.max(left,-reach)
      else right=Math.min(right,reach)
    }
  }
  const row={points,width,flags,left,right,motor,shared,field,hall:hallPart(points),parallel:0,...tags}
  const radius=Math.max(-left,right)+29
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(const [x,z]of points){
    x0=Math.min(x,x0);x1=Math.max(x,x1)
    z0=Math.min(z,z0);z1=Math.max(z,z1)
  }
  Object.assign(row,{x0,x1,z0,z1})
  for(let i=bin(x0-radius);i<=bin(x1+radius);i++)for(let j=bin(z0-radius);j<=bin(z1+radius);j++)
    append(edges,key(i,j),row)
  append(structures,owner(points),row)
  for(const end of [0,1]){
    const [x,z]=points.at(-end)
    if(row.joined&(1<<end)){
      const joint=x+','+z
      append(joints,joint,{row,end})
      continue
    }
    for(let i=bin(x-.09);i<=bin(x+.09);i++)for(let j=bin(z-.09);j<=bin(z+.09);j++)
      append(entrances,key(i,j),{x,z,end,row})
  }
  return row
})
export const tileCrossings=(ix,iz)=>structures.get(key(ix,iz))
export const tileCuttings=(ix,iz)=>edges.get(key(ix,iz))

// A change of width, feature tags or ownership often splits a single
// passage into a number of OSM ways. Solve the entire chain together.
for(const list of joints.values())for(const item of list){
  if(list.length<2)continue
  const component=item.row.chain??new Set([item.row])
  for(const {row}of list){
    if(row.chain&&row.chain!==component){
      for(const q of row.chain){q.chain=component;component.add(q)}
    }else{
      row.chain=component
      component.add(row)
    }
  }
}

// Several channels under the same embankment can be surveyed as separate
// ways. Never bank up the neighbouring footpath, motorway lane or bore.
// Some pavements are represented by both an OSM sidewalk and a centre line.
for(const row of roadTunnels){
  const [x,z]=row.points[row.points.length>>1],[a,b]=row.points[0],[u,v]=row.points.at(-1)
  const len=Math.hypot(u-a,v-b),dx=(u-a)/len,dz=(v-b)/len
  for(const other of tileCuttings(bin(x),bin(z))){
    if(other===row)continue
    const [q,r]=other.points[0],[e,f]=other.points.at(-1)
    const l=Math.hypot(e-q,f-r),s=(e-q)/l,t=(f-r)/l
    const dot=s*dx+t*dz,along=(x-q)*s+(z-r)*t
    if(Math.abs(dot)<.89||along<-1||along>l+1)continue
    // Measure both sides at the same chainage. Measuring one at a
    // distant end changes the sign near two converging paths.
    const offset=(x-q)*-t+(z-r)*s,side=-offset*Math.sign(dot)
    const inside=side>0?row.right:-row.left
    const neighbor=offset>0?other.right:-other.left
    if(Math.abs(side)>inside+neighbor+3.26)continue
    row.parallel|=side>0?2:1
    other.parallel|=offset>0?2:1
    if(!row.motor&&other.motor){
      if(Math.abs(offset)<neighbor&&neighbor>other.width*.5+.5){
        row.pavementOf=other
      }else if(Math.abs(offset)<neighbor+inside+.5){
        let closest=Math.abs(offset)
        for(let i=1;i<other.points.length;i++){
          const [a,b]=other.points[i-1],[u,v]=other.points[i]
          const len=Math.hypot(u-a,v-b),dx=(u-a)/len,dz=(v-b)/len
          for(const [x,z]of row.points){
            const d=Math.min(len,Math.max(0,(x-a)*dx+(z-b)*dz))
            closest=Math.min(closest,Math.hypot(x-a-d*dx,z-b-d*dz))
          }
        }
        // A separately mapped cycle path has priority over the
        // inferred 1.95 m pavement beside the same carriageway.
        const rim=Math.min(neighbor,Math.max(other.width*.5,closest-1))
        if(offset>0)other.right=rim
        else other.left=-rim
        const space=Math.max(.16,closest-rim-.42)
        if(side>0)row.right=Math.min(row.right,space)
        else row.left=Math.max(row.left,-space)
      }
    }
  }
}

// Keep inferred vegetation off the access ramp. A tree on the hill
// above the tunnel, or on an unrelated street nearby, stays in place.
export function roadTunnelPortalAt(x,z,pad){
  if(hallAt(x,z,pad))return true
  const rows=tileCuttings(bin(x),bin(z))
  if(!rows)return false
  for(const row of rows)for(const end of [0,1]){
    if(row.joined&(1<<end))continue
    const [u,v]=row.points.at(-end),[a,b]=row.points.at(end?-2:1)
    if(Math.abs(x-u)>19||Math.abs(z-v)>19)continue
    const q=Math.hypot(a-u,b-v),dx=(a-u)/q,dz=(b-v)/q
    const s=(x-u)*dx+(z-v)*dz,c=((z-v)*dx-(x-u)*dz)*(end?-1:1)
    if(s>=-14&&s<2.1&&c>=row.left-pad&&c<=row.right+pad&&crossingProfile(row).ends[end])
      return true
  }
  return false
}

// Match an OSM end node with the actual ground-level street. Reject a
// coincident but transverse road, a bridge overhead or the wrong branch.
function connectingStreet(row,end){
  if(row.joined&(1<<end))return null
  const [x,z]=row.points.at(-end),[u,v]=row.points.at(end?-2:1)
  const len=Math.hypot(u-x,v-z)
  let best=1.15,chosen
  for(let i=bin(x-.09);i<=bin(x+.09);i++)for(let j=bin(z-.09);j<=bin(z+.09);j++){
    for(const segment of deckStreets(i,j)){
      const {street,raised}=segment,{path,width,kind}=street
      if(raised||kind>38||path.length<2)continue
      for(const reverse of [0,1]){
        const a=path.at(-reverse),b=path.at(reverse?-2:1)
        const dist=Math.hypot(x-a.x-i*tile,z-a.y-j*tile)
        if(dist>.08)continue
        const score=1+((u-x)*(b.x-a.x)+(v-z)*(b.y-a.y))/(len*a.distanceTo(b))
          +dist+.137*Math.abs(width-row.width)+(row.motor!==(kind<=34)?.52:0)
        if(score>=best)continue
        best=score
        chosen={street,reverse}
      }
    }
  }
  if(!chosen)return null
  const {street,reverse}=chosen,{path,ix,iz,kind}=street
  const nodes=path.map(p=>p.clone())
  if(kind<=34)applyStreetGrade(street,nodes,kind,false)
  if(reverse)nodes.reverse()
  const outside=nodes.map(p=>[p.x+ix*tile,p.y+iz*tile])
  const h=11.3-(nodes[0].drop??reliefDrop(...outside[0]))
  return {ix,iz,kind,reverse,outside,h,width:street.width}
}

function frames(points,levels){
  let length=0
  return points.map(([x,z],i)=>{
    const a=points[Math.max(0,i-1)],p=points[Math.min(i+1,points.length-1)]
    const l=Math.hypot(x-a[0],z-a[1]),r=Math.hypot(p[0]-x,p[1]-z)
    const dx=l?(x-a[0])/l:(p[0]-x)/r,dz=l?(z-a[1])/l:(p[1]-z)/r
    const u=r?(p[0]-x)/r:dx,v=r?(p[1]-z)/r:dz
    const d=Math.max(.69,1+dx*u+dz*v)
    length+=l
    return {x,z,y:levels[i],s:length,nx:-(dz+v)/d,nz:(dx+u)/d}
  })
}

// Many OSM paths are split at the lip of the underpass, sometimes less
// than a metre from the portal. Follow the measured continuation across
// the tile seam instead of forcing the entire climb onto this short stub.
function nextPath(link,x,z,u,v){
  const len=Math.hypot(u-x,v-z)
  let score=1.42,best
  for(let i=bin(x-.01);i<=bin(x+.01);i++)for(let j=bin(z-.01);j<=bin(z+.01);j++){
    const seen=new Set()
    for(const {street,raised}of deckStreets(i,j)){
      const {path,kind,width}=street
      if(seen.has(street)||raised||kind>38)continue
      if(link.ramp?kind!==link.kind||Math.abs(width-link.width)>.05:kind<35)continue
      seen.add(street)
      for(const reverse of [0,1]){
        const a=path.at(-reverse),b=path.at(reverse?-2:1)
        if(a.x+i*tile!==x||a.y+j*tile!==z)continue
        const turn=((u-x)*(b.x-a.x)+(v-z)*(b.y-a.y))/(len*a.distanceTo(b))
        const value=1+turn+Math.abs(width-link.width)*.19+(kind===link.kind?0:.19)
        if(value>=score)continue
        const outside=path.map(p=>[p.x+i*tile,p.y+j*tile])
        if(reverse)outside.reverse()
        score=value
        best={ix:i,iz:j,kind,reverse,outside,width}
      }
    }
  }
  return best
}

// Sample the same subdivisions as roads.js. A second tunnel on the same
// street shares the intermediate ramp, including both endpoint heights.
function approach(link,level,stair,row){
  const {outside,kind}=link,car=kind<=34
  const points=[outside[0]],lengths=[0]
  let length=0
  const parts=link.parts=[]
  const slope=stair?.58:kind===38?.18:.129
  const reach=link.ramp?150:24
  let current=link,target
  while(current&&parts.length<8){
    const {ix,iz,reverse,kind,outside:path}=current
    const start=points.length-1
    for(let i=1;i<path.length&&length<reach;i++){
      const [x,z]=path[i-1],[u,v]=path[i]
      const len=Math.hypot(u-x,v-z),n=Math.ceil(len/2.15)
      for(let j=1;j<=n&&length<reach;j++){
        length+=len/n
        points.push([x+(u-x)*j/n,z+(v-z)*j/n])
        lengths.push(length)
      }
    }
    parts.push({ix,iz,kind,reverse,start,end:points.length-1})
    if(link.ramp){
      const [x,z]=points.at(-1),[u,v]=points.at(-2)
      current=x===-192?nextPath(link,x,z,u,v):null
      continue
    }
    if(car||length>=24)break
    const [x,z]=points.at(-1),[u,v]=points.at(-2)
    const entry=entrances.get(key(bin(x),bin(z)))?.find(e=>e.row!==row&&
      !e.row.motor&&Math.hypot(x-e.x,z-e.z)<.08)
    if(entry){
      target=11.3-reliefDrop(entry.x,entry.z,true)
      break
    }
    if(length>=6&&Math.abs(11.3-reliefDrop(x,z)-level)<=slope*length)break
    current=nextPath(link,x,z,u,v)
    if(points.slice(0,-1).some(q=>q[0]===x&&q[1]===z))break
  }
  let heights
  if(link.ramp){
    // Both turning ramps on Kriegsstraße carry layer=-1 until they
    // rejoin the surface street. One is split at the 192 m tile seam.
    // Ease the grade into the flat upper junction and the tunnel.
    heights=lengths.map(s=>{
      const t=s/length
      return level+(11.30-level)*t*t*(3-2*t)
    })
  }else if(car){
    // For a motor road retain the exact surveyed vertical alignment.
    // The full street length is needed to address the centimetre profile.
    const extra=outside.slice(1).map(([x,z],i)=>Math.hypot(x-outside[i][0],z-outside[i][1]))
    const samples=points.map(([x,z])=>new Vector2(x-link.ix*tile,z-link.iz*tile))
    // Use the entire source way, inserting the sampled section at its head.
    let consumed=0
    for(let i=0;i<extra.length;i++){
      consumed+=extra[i]
      if(consumed<=length+.001)continue
      samples.push(new Vector2(outside[i+1][0]-link.ix*tile,outside[i+1][1]-link.iz*tile))
    }
    if(link.reverse)samples.reverse()
    applyStreetGrade(link,samples,kind,false)
    if(link.reverse)samples.reverse()
    heights=points.map((_,i)=>11.3-samples[i].drop)
  }else{
    // A mapped footpath may climb a bank or a flight of stairs. Reach
    // undisturbed ground before the next junction without changing its end.
    heights=points.map(p=>11.3-reliefDrop(...p))
    let at=1
    while(at<heights.length-1){
      const nextGrade=Math.abs(heights[at+1]-heights[at])/(lengths[at+1]-lengths[at])
      if(lengths[at]>=6&&Math.abs(heights[at]-level)<=lengths[at]*slope&&nextGrade<.21)break
      at++
    }
    if(target!=null){
      at=heights.length-1
      heights[at]=target
    }else if(at===heights.length-1&&length<24){
      const max=lengths[at]*(stair?.65:kind===38?.21:.256)
      heights[at]=Math.max(level-max,Math.min(level+max,heights[at]))
    }
    for(let i=0;i<at;i++)heights[i]=level+(heights[at]-level)*(lengths[i]/lengths[at])
    heights.length=points.length=at+1
  }
  const rows=frames(points,heights)
  link.stair=!!stair
  link.rows=rows
  return rows
}

// The footpath below Ebertstraße. The two stairs from the bus stops have 24
// and 25 steps, the northern exit has 16: the passage lies lower in the
// middle than at its portals. A straight floor between them would leave its
// roof standing above both carriageways.
// © OpenStreetMap contributors, 2026-12-25, ODbL 1.0 (step counts).
const sunken=[{x:-201.15,z:1002.04,floor:7.72,slope:.112,roof:10.95}]

function profile(row){
  const {points,stairs,kind,motor}=row
  const ends=[0,1].map(end=>connectingStreet(row,end))
  const ground=points.map(([x,z])=>11.3-reliefDrop(x,z,true))
  const levels=ends.map((link,end)=>{
    const base=ground.at(-end)
    if(!link)return base
    if(kind==='primary_link'&&Math.abs(points.at(-end)[0]+(end?210.45:166.10))<.04&&
      Math.abs(points.at(-end)[1]+(end?229.44:251.74))<.04){
      link.ramp=true
      return 6.04
    }
    // At Ubstadt all three lower channels run parallel. Their shared
    // headwall contaminates the raster's first two cells. Continue the
    // field track at the level measured six metres outside the portal.
    if(row.field){
      const [[x,z],[u,v]]=link.outside
      const t=6/Math.hypot(u-x,v-z)
      return 11.3-reliefDrop(x+t*(u-x),z+t*(v-z))
    }
    // Schwarzwaldstraße: the raster smears the embankment into the first
    // cells. The western path lies level with the tracks beside it.
    if(row.hall==='path')return hallPath(hallStation(...points.at(-end)).s)
    if(link.kind<=34||Math.abs(link.h-base)<.17)return link.h
    return base
  })
  const low=Math.min(...levels)
  const headroom=row.limit?row.limit+.31:row.hall?4.88:motor?4.47:kind==='track'?3.04:2.55
  const cover=points.map(([x,z])=>11.3-reliefDrop(x,z))
  const peak=Math.max(...cover)
  // Very long access passages entirely beneath buildings may have neither
  // an outside road nor a lower height in the raster. Do not cut the track
  // or put a false at-grade entrance through the building in that case.
  const enclosed=!ends[0]&&!ends[1]
  // A passage that continues inside a building has no open portal
  // at this end. Leave the forecourt or service road overhead intact.
  if(!motor&&!enclosed)for(const end of [0,1]){
    if(!ends[end]&&!(row.joined&(1<<end)))
      levels[end]=Math.min(levels[end],cover.at(-end)-headroom-.43)
  }
  if(row.pavementOf){
    const other=crossingProfile(row.pavementOf)
    for(const end of [0,1]){
      const [x,z]=points.at(-end)
      const near=p=>Math.hypot(p.x-x,p.z-z)
      levels[end]=(near(other.rows[0])<near(other.rows.at(-1))?other.rows[0]:other.rows.at(-1)).y
    }
  }
  if(enclosed&&peak-low<1.6)for(const end of [0,1])levels[end]-=headroom+.76
  // A short underground emergency connector crosses two independently
  // surveyed road layers. Do not join the upper carriageway by a ramp.
  if(!ends[0]&&!ends[1]&&Math.abs(levels[0]-levels[1])>points.length*.24)
    levels.fill(low)
  const heights=points.map((p,i)=>{
    const t=i/(points.length-1)
    const y=levels[0]+t*(levels[1]-levels[0])
    return enclosed?Math.min(y,cover[i]-headroom-.82):y
  })
  const rows=frames(points,heights)
  const length=rows.at(-1).s
  const approaches=ends.map((link,end)=>link?approach(link,levels[end],stairs&(1<<end),row):[])
  for(const [end,link]of ends.entries()){
    if(!link||motor)continue
    const p=rows.at(-end),q=link.rows[0],dir=end?1:-1
    if(dir*(p.nx*q.nx+p.nz*q.nz)>.55)continue
    // At right-angle staircases the OSM node is the centre of a
    // landing. The lining ends a half stair width before that point.
    const turn=Math.sign(p.nx*q.nz-p.nz*q.nx)*dir
    const inside=Math.min(link.width*.5,length*.24)
    const reach=Math.min(turn*dir>0?row.right:-row.left,link.rows.at(-1).s*.39)
    link.landing={turn,inside,reach}
  }
  let height=headroom
  for(const p of rows){
    p.limit=Infinity
    for(const d of [0,row.left,row.right,row.left-.52,row.right+.52]){
      const x=p.x+p.nx*d,z=p.z+p.nz*d
      const rail=11.5+elevationNear(x,z,0,0,3.2,NaN)
      if(!Number.isFinite(rail)||rail<p.y+(row.field?1:-.4))continue
      p.limit=Math.min(p.limit,rail-.84)
    }
    // The tracks beside the path are no obstacle above it.
    if(row.hall)p.limit=hall.roof
    if(row.field){
      const q=projection(row.field,p.x,p.z)
      p.spandrel=11.5+tunnelGrade(row.field)(q.s)+row.field.height+.73-p.y
      p.sharedRim=row.shared*(Math.abs(q.cross)-row.field.half-.27)
    }
  }
  // Numeric OSM limits are authoritative. Where the raster smears the
  // embankment into the road, ease down between the two approach grades.
  const required=row.limit||enclosed?headroom:motor?3.84:2.07
  for(const p of rows)p.y=Math.min(p.y,p.limit-required)
  const ease=(a,b)=>{b.y=Math.min(b.y,a.y+Math.abs(a.s-b.s)*.115)}
  for(let i=1;i<rows.length;i++)ease(rows[i-1],rows[i])
  for(let i=rows.length-2;i>=0;i--)ease(rows[i+1],rows[i])
  const dip=sunken.find(q=>Math.hypot(q.x-points[0][0],q.z-points[0][1])<.1)
  if(dip)for(const p of rows){
    p.y=Math.min(p.y,Math.max(dip.floor,Math.max(rows[0].y-p.s*dip.slope,rows.at(-1).y-(length-p.s)*dip.slope)))
  }
  for(const end of [0,1]){
    const delta=rows.at(-end).y-levels[end]
    const outer=approaches[end]
    if(delta<0&&outer.length)
      for(const p of outer)p.y+=delta*(1-p.s/outer.at(-1).s)
  }
  for(const p of rows)height=Math.min(height,p.limit-p.y)
  // Keep the slab of a sunken passage below the street above it.
  if(dip)for(const p of rows)p.spandrel=Math.max(height+.26,dip.roof-p.y)
  return {rows,ends,approaches,length,height,enclosed}
}
export function crossingProfile(row){
  if(row.profile)return row.profile
  if(!row.chain)return row.profile=profile(row)
  for(const part of row.chain)part.profile=profile(part)
  // Where a ramp forks off the main bore, the surveyed axes overlap
  // until they stand a full lane apart. Give them one level landing
  // and start the central partition at the actual point of separation.
  for(const part of row.chain)for(const end of [0,1]){
    if(!(part.joined&(1<<end)))continue
    const {rows,length}=part.profile,start=rows.at(-end)
    const group=joints.get(start.x+','+start.z)
    if(group.length!==2||group[0].row!==part)continue
    const {row:other,end:back}=group[1],second=other.profile.rows,opp=second.at(-back)
    const dot=(start.nx*opp.nx+start.nz*opp.nz)*(end===back?1:-1)
    if(dot<-.2)continue
    const common=Math.min(length,other.profile.length)
    const extent=.5*(part.width+other.width)+.34
    let reach=0,base=Infinity
    for(let i=0;i<Math.min(rows.length,second.length);i++){
      const a=rows.at(end?-1-i:i),b=second.at(back?-1-i:i)
      if(Math.hypot(a.x-b.x,a.z-b.z)>extent||Math.abs(a.s-start.s)>common*.53)break
      reach=Math.abs(a.s-start.s)
      base=Math.min(base,a.y,b.y)
    }
    for(const {row:q,end:e}of group){
      const p=q.profile.rows.at(-e)
      const branch=q===part?opp:start
      const side=Math.sign((p.nx*branch.nz-p.nz*branch.nx)*(q===part?(back?-1:1):(end?-1:1)))
      const stop=reach+.54
      q.branch={side,end:e,stop}
      for(const r of q.profile.rows)r.y=Math.min(r.y,base+.115*Math.max(0,Math.abs(r.s-p.s)-stop))
    }
  }
  // Select the lower of adjacent floors, then propagate a bounded
  // longitudinal gradient. This cannot lift any surface into the rails.
  for(let n=0;n<row.chain.size;n++){
    let unchanged=true
    for(const part of row.chain)for(const end of [0,1]){
      if(!(part.joined&(1<<end)))continue
      const {rows}=part.profile,start=rows.at(-end)
      const group=joints.get(start.x+','+start.z)
      if(group.length<2)continue
      const y=Math.min(...group.map(q=>q.row.profile.rows.at(-q.end).y))
      if(y>=start.y-.00001)continue
      unchanged=false
      for(const p of rows)p.y=Math.min(p.y,y+.115*Math.abs(p.s-start.s))
    }
    if(unchanged)break
  }
  return row.profile
}

const transitionTiles=new Map()
function transitions(index){
  const rows=edges.get(index)
  if(!rows)return null
  if(transitionTiles.has(index))return transitionTiles.get(index)
  const parts=[]
  for(const row of rows){
    const {ends}=crossingProfile(row)
    for(const link of ends)if(link)for(const part of link.parts)
      if(key(part.ix,part.iz)===index&&part.start<link.rows.length-1)
        parts.push({row,link,part})
  }
  transitionTiles.set(index,parts)
  return parts
}

export function fitRoadEntrance(ctx,path,kind,width,stairFlight){
  if(kind>38||path.length<2)return
  const candidates=transitions(key(ctx.ix,ctx.iz))
  if(!candidates)return
  for(const {row,link,part}of candidates){
    if(kind!==part.kind)continue
    const {start,end,reverse}=part
    const same=(j,q)=>q&&Math.hypot(link.rows[j].x-q.x-tile*ctx.ix,link.rows[j].z-q.y-tile*ctx.iz)<.044
    if(!same(start,path.at(-reverse))||!same(start+1,path.at(reverse?-2:1)))continue
    for(let i=start;i<=end&&i<link.rows.length;i++){
      const j=i-start,p=link.rows[i]
      const q=reverse?path.at(-j-1):path[j]
      if(!same(i,q))break
      if(q.tunnelDistance<p.s)continue
      q.tunnelDistance=p.s
      q.drop=11.3-p.y
      q.fixedDrop=true
      if(!i)q.roadTunnelEnd=true
      if(row.shared>0&&row.right<row.width*.5)
        q.edgeLimit=row.right+Math.min(1,p.s/8)*(row.width*.5-row.right)
    }
    if(link.stair&&!(row.stairs&4)&&!start&&stairFlight){
      const count=Math.min(end+1,link.rows.length)
      const steps=reverse?path.slice(-count):path.slice(0,count)
      if(reverse)steps.reverse()
      if(link.landing&&steps.length>1){
        // Keep the handrails and their posts out of the landing.
        const skip=link.landing.reach+.067
        let i=1
        while(i<steps.length-1&&link.rows[i].s<=skip)i++
        const p=steps[i-1],q=steps[i]
        const t=Math.min(.99,(skip-link.rows[i-1].s)/(link.rows[i].s-link.rows[i-1].s))
        const head=p.clone().lerp(q,t)
        head.drop=p.drop+(q.drop-p.drop)*t
        steps.splice(0,i,head)
      }
      // Some side entrances are mapped closer than the surveyed rail
      // gauge. Keep the below-grade path but omit above-ground handrails
      // where there is no clear space next to the active track.
      if(steps.some(p=>11.30-p.drop+1.23>11.5+elevationNear(
        p.x+ctx.ix*tile,p.y+ctx.iz*tile,0,0,width*.5+2.17,Infinity)))continue
      if(Math.abs(steps[0].drop-steps.at(-1).drop)>.24)stairFlight(ctx,steps,width)
    }
  }
}
