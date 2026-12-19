import { deckStreets } from './road-decks-layout.js'
import { applyStreetGrade } from '../../track/street-grades.js'
import { elevationNear } from '../../track/gradients.js'
import { reliefDrop } from '../terrain/relief.js'
import { S } from '../../rendering/geometry.js'
import { crossingProfile,tileCuttings } from './road-tunnels-profile.js'

// The terrain records the lower road in some cells and the deck in
// others. Upper paths are separate OSM ways. Where these touch a bridge
// use the measured height of its endpoint, including across tile seams.
const nodes=new Map()
const key=(x,z)=>Math.round(x*16)*4194304+Math.round(z*16)
function bridgeEnds(ix,iz){
  const index=ix*65536+iz
  if(nodes.has(index))return nodes.get(index)
  const heights=new Map(),seen=new Set(),links=new Map(),roads=new Set()
  for(const {street,raised}of deckStreets(ix,iz)){
    if(seen.has(street))continue
    seen.add(street)
    if(!raised){
      const {path,kind}=street
      if(kind>38)continue
      let length=0
      for(let j=1;j<path.length;j++)length+=path[j].distanceTo(path[j-1])
      for(const [a,b]of [[path[0],path.at(-1)],[path.at(-1),path[0]]]){
        const id=key(ix*192+a.x,iz*192+a.y)
        if(kind<=34)roads.add(id)
        else if(length<36){
          if(!links.has(id))links.set(id,[])
          links.get(id).push({x:ix*192+b.x,z:iz*192+b.y,length})
        }
      }
      continue
    }
    const path=street.path.map(p=>p.clone())
    applyStreetGrade(street,path,street.kind-16,true)
    for(const p of [path[0],path.at(-1)])
      heights.set(key(ix*192+p.x,iz*192+p.y),11.30-p.drop)
  }
  const tile={heights,links,roads}
  nodes.set(index,tile)
  return tile
}

function bridgeEnd(x,z,ground){
  const id=key(x,z)
  const nearby=[]
  let street=false
  for(let i=Math.floor((x-.01)/192);i<=Math.floor(x/192);i++){
    for(let j=Math.floor((z-.01)/192);j<=Math.floor(z/192);j++){
      const {heights,links,roads}=bridgeEnds(i,j),y=heights.get(id)
      if(y!=null)return y
      if(roads.has(id))street=true
      if(ground!=null&&links.has(id))nearby.push(...links.get(id))
    }
  }
  // Continue across the short stub between an abutment and a tile
  // boundary. Do not shift a junction shared with a motor road.
  if(street)return
  let best=Infinity,level
  for(const p of nearby){
    if(p.length>=best)continue
    const h=bridgeEnd(p.x,p.z)
    if(h==null||Math.abs(h-ground)<.186*p.length)continue
    level=h+Math.sign(ground-h)*p.length*.186
    best=p.length
  }
  return level
}

export function fitUpperWalk(ctx,path,width,wall=false){
  const group=tileCuttings(ctx.ix,ctx.iz)
  if(!group||path.some(p=>p.tunnelDistance!=null))return
  const x0=ctx.ix*192,z0=ctx.iz*192
  const targets=[]
  const pad=width*.5+.35
  for(const [i,p]of path.entries()){
    const x=x0+p.x,z=z0+p.y,current=11.30-p.drop
    let target=-Infinity,endpoint
    for(const t of group){
      if(t.pavementOf||x<t.x0-14||x>t.x1+14||z<t.z0-14||z>t.z1+14)continue
      if(!wall&&(i===0||i===path.length-1))endpoint??=bridgeEnd(x,z,current)
      const {rows,height}=crossingProfile(t)
      for(let j=1;j<rows.length;j++){
        const a=rows[j-1],b=rows[j],l=b.s-a.s
        const u=(b.x-a.x)/l,v=(b.z-a.z)/l
        const s=(x-a.x)*u+(z-a.z)*v
        if(s<-.13||s>l+.13)continue
        const d=(z-a.z)*u-(x-a.x)*v
        if(d<t.left-pad||d>t.right+pad)continue
        const base=a.y+s*(b.y-a.y)/l
        if(wall||current>base+.47)target=Math.max(target,base+height+.18)
      }
    }
    if(endpoint!=null)target=endpoint
    else if(target<current+.02)continue
    const rail=11.30+elevationNear(x,z,0,0,pad+2.18,Infinity)
    // Leave the original grade of a level crossing intact.
    if(target>rail+.04&&current<=rail+.22)continue
    targets.push({i,y:target,deck:endpoint!=null})
  }
  if(!targets.length)return
  // Hold common nodes exactly. Blend into the existing paving, or use
  // the full distance if the next junction is already closer.
  const anchors=new Map(targets.map(({i,y})=>[i,y]))
  const levels=path.map(p=>11.30-p.drop)
  const stations=[0]
  for(let i=1;i<path.length;i++)stations.push(stations[i-1]+path[i].distanceTo(path[i-1]))
  if(!anchors.has(0))targets.unshift({i:0,y:levels[0]})
  if(!anchors.has(path.length-1))targets.push({i:path.length-1,y:levels.at(-1)})
  for(let j=1;j<targets.length;j++){
    const a=targets[j-1],b=targets[j],length=stations[b.i]-stations[a.i]
    const span=Math.max(9,Math.min(42,Math.abs(a.y-levels[a.i])*6),Math.min(42,Math.abs(b.y-levels[b.i])*6))
    for(let k=a.i+1;k<b.i;k++){
      const s=stations[k]-stations[a.i],t=s/length
      const fade=length<span*1.6?1:Math.max(0,1-Math.min(s,length-s)/span)
      levels[k]+=fade*(a.y+t*(b.y-a.y)-levels[k])
    }
  }
  for(let i=0;i<path.length;i++){
    const y=anchors.get(i)??levels[i]
    if(Math.abs(y-11.30+path[i].drop)<.001)continue
    const p=path[i]
    if(!anchors.has(i)&&y>11.30+elevationNear(x0+p.x,z0+p.y,0,0,pad+2.18,Infinity))continue
    p.drop=11.30-y
    p.fixedDrop=true
  }
  if(ctx.b&&targets.some(t=>t.deck))supportWalk(ctx,path,width,group)
}

// Hold up the edge of a raised landing. The side cheeks stop at the
// roof of the channel below, even if the DGM reports its lower floor.
function supportWalk(ctx,path,width,group){
  const {b,ix,iz}=ctx
  let prev
  for(let i=0;i<path.length;i++){
    const p=path[i],a=path[i-1]||p,c=path[i+1]||p
    const scale=width*.5/Math.max(.001,a.distanceTo(c))
    const edges=[-1,1].map(side=>{
      const u=p.x+(a.y-c.y)*side*scale,v=p.y+(c.x-a.x)*side*scale
      const x=ix*192+u,z=iz*192+v,top=.013-p.drop
      let foot=Math.min(top-.09,-reliefDrop(x,z)-.06)
      for(const q of group){
        const pad=Math.max(-q.left,q.right)+1
        if(x<q.x0-pad||x>q.x1+pad||z<q.z0-pad||z>q.z1+pad)continue
        const {rows,height}=crossingProfile(q)
        for(const r of rows)if((x-r.x)**2+(z-r.z)**2<pad*pad)
          foot=Math.max(foot,Math.min(top-.06,r.y-11.30+height+.044))
      }
      return [[u,top,v],[u,foot,v]]
    })
    if(prev&&(p.fixedDrop||a.fixedDrop)){
      for(let j=0;j<2;j++)b.quad(prev[j][0],prev[j][1],edges[j][1],edges[j][0],0x98968e,S.concrete)
    }
    prev=edges
  }
}
