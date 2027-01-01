import { clampToStart as clamp } from '../../shared/math.js'
import { S,tint } from '../../rendering/geometry.js'
import { reliefDrop } from '../terrain/relief.js'
import { elevationNear } from '../../track/gradients.js'
import { registerRoad } from '../traffic/traffic-roads.js'
import { addEbertStairs,ebertOpenings } from './ebert-stairs.js'
import { tileCrossings,crossingProfile } from './road-tunnels-profile.js'
import { buildHall } from './schwarzwald-underpass.js'
import { wallOpenings } from './underpass-stairs-layout.js'
import { addStairwell } from './underpass-stairs.js'

const soil=0x808d5b,concrete=0xaba9a0,steel=0x535f60
const surfaceLimit=(p,d)=>11.135+elevationNear(p.x+p.nx*d,p.z+p.nz*d,0,0,3.9,Infinity)-p.y
const adjacent=(row,side)=>row.shared===side||row.parallel&(side<0?1:2)
const terrain=(p,d)=>Math.min(surfaceLimit(p,d),11.3-reliefDrop(p.x+p.nx*d,p.z+p.nz*d)-p.y)
const wallTop=(p,h)=>Math.max(h+.26,Math.min(p.spandrel??h+.78,p.limit-p.y+.41))

function section(ctx,p){
  const x=p.x-ctx.ix*192,z=p.z-ctx.iz*192,y=p.y-11.3
  return (d,lift,s=0)=>[x+p.nx*d+p.nz*s,y+lift,z+p.nz*d-p.nx*s]
}

// Shorten only the rendered lining. The original surveyed point and the
// common street grade remain at the centre of the landing.
function trim(path,end,distance){
  if(!distance)return path
  const rows=end?[...path].reverse():path
  let i=1
  while(i<rows.length-1&&Math.abs(rows[i].s-rows[0].s)<=distance)i++
  const a=rows[i-1],q=rows[i]
  const t=(distance-Math.abs(a.s-rows[0].s))/Math.abs(q.s-a.s)
  const p={...a}
  for(const key of ['x','z','s','y','nx','nz'])p[key]=a[key]+(q[key]-a[key])*t
  const cut=[p,...rows.slice(i)]
  return end?cut.reverse():cut
}

// Add a cross section where an opening in the wall begins and ends.
function split(rows,s){
  const i=rows.findIndex(p=>p.s>s+.01)
  if(i<1||Math.abs(rows[i-1].s-s)<.01)return rows
  const a=rows[i-1],q=rows[i],t=(s-a.s)/(q.s-a.s),p={...a}
  for(const key of ['x','z','s','y','nx','nz'])p[key]=a[key]+(q[key]-a[key])*t
  p.limit=Math.min(a.limit,q.limit)
  return [...rows.slice(0,i),p,...rows.slice(i)]
}

// A painted height restriction is only drawn when OSM has a numeric
// maxheight tag. Keep the comma and the metre symbol legible close up.
function clearanceSign(b,at,height,limit,dir,depth){
  const r=Math.min(.323,(depth-.075)*.49)
  if(r<.166)return
  const centre=height+depth*.5
  const pos=(u,v,t)=>at(dir*u*r,centre+v*r,-dir*t)
  for(const [size,y,col]of [[1,.081,0x982c29],[.795,.087,0xeee9d9]]){
    const face=[]
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12
      face.push(pos(size*Math.sin(a),size*Math.cos(a),y))
    }
    b.fan(face,col,S.paint)
  }
  const glyph=limit.toFixed(Number.isInteger(limit*10)?1:2).replace('.',',')+'m'
  const step=Math.min(.438,1.31/(glyph.length-.42)),k=step/.42
  const strip=(x,y,w,h)=>b.quad(pos(x,y,.094),pos(x+w,y,.094),
    pos(x+w,y+h,.094),pos(x,y+h,.094),0x1c2429,S.paint)
  const digits=[119,36,93,109,46,107,123,37,127,111]
  for(let i=0;i<glyph.length;i++){
    const c=glyph[i],x=(i-(glyph.length-1)*.5)*step-.136*k
    if(c===','){strip(x+.068*k,-.295*k,.086*k,.131*k);continue}
    if(c==='m'){
      for(let j=0;j<3;j++)strip(x+j*.121*k,-.202*k,.048*k,.21*k)
      strip(x,.008*k,.29*k,.053*k)
      continue
    }
    for(let j=0;j<7;j++)if(digits[+c]&(1<<j)){
      const flat=j%3===0
      strip(x+(flat||j%3===1?0:.208*k),(.182-(j/3|0)*.216-(flat?0:.176))*k,
        k*(flat?.269:.061),k*(flat?.064:.198))
    }
  }
  for(const s of [-1,1])b.fan([pos(-.145,s*.642,.093),pos(.145,s*.642,.093),pos(0,s*.422,.093)],0x1c2429)
}

function portal(ctx,row,p,height,end){
  const {b}=ctx,{left,right,limit}=row
  const at=section(ctx,p),dir=end?-1:1,top=wallTop(p,height)
  const face=(x1,y1,x2,y2,c,offset=0)=>b.quad(at(x1,y1,-dir*offset),at(x1,y2,-dir*offset),
    at(x2,y2,-dir*offset),at(x2,y1,-dir*offset),c,S.concrete)
  const l=Math.min(left-(adjacent(row,-1)?.204:.42),p.sharedRim??0)
  const r=Math.max(right+(adjacent(row,1)?.204:.42),p.sharedRim??0)
  face(l,height,r,top,concrete)
  face(l-.018,top-.096,r+.018,top+.018,0xc0beb4,.035)
  face(l,height,r,height+.068,0x535854,.018)
  for(const side of [-1,1]){
    const d=side<0?left:right,out=side<0?l:r
    face(d,-.141,out,height,0x9b9b93)
    face(d,.034,d+side*.13,height,0xc4c1b6,.018)
    face(d,-.023,out,.214,0x6a6b63,.02)
    if(limit&&row.motor)for(let k=0;k<4;k++){
      const u=d+side*.04,v=d+side*.29,y=.48+k*.28
      b.quad(at(u,y,-dir*.026),at(u,y+.143,-dir*.026),at(v,y+.26,-dir*.026),at(v,y+.118,-dir*.026),
        k%2?0xa54034:0xe9e6d9,S.paint)
    }
  }
  if(limit)clearanceSign(b,at,height,limit,dir,top-height)
}

function shoulders(ctx,row,profile,end,mouth){
  const {b}=ctx,{height,approaches}=profile
  const landing=profile.ends[end]?.landing
  const ramp=profile.ends[end]?.ramp
  const path=trim(approaches[end],false,landing?.reach)
  if(path.length<2)return
  const left=end?row.left:-row.right,right=end?row.right:-row.left
  const reach=clamp(row.width+3.8,5.6,12.5)
  const dir=end?1:-1,start=section(ctx,mouth),next=section(ctx,path[0])
  const bend=landing||path.some(p=>Math.hypot(p.nx,p.nz)>1.12)
  if(landing){
    const {turn,inside}=landing
    const from=turn>0?left:right,to=turn>0?right:left
    const a=start(dir*from,.018),q=start(dir*to,.018)
    const outer=next(-turn*inside,.018),inner=next(turn*inside,.018)
    const corner=start(dir*from,.018,dir*inside*2)
    b.fan([a,q,inner,outer,corner],0xb0aea4,S.concrete)
    const retain=(p,q)=>{
      const raised=v=>{
        const x=ctx.ix*192+v[0],z=ctx.iz*192+v[2]
        const rail=11.135+elevationNear(x,z,0,0,2.52,Infinity)
        const h=Math.min(rail,Math.max(11.48-reliefDrop(x,z),mouth.y+height+.18))
        return [v[0],h-11.3,v[2]]
      }
      const p1=raised(p),q1=raised(q)
      b.quad(p,q,q1,p1,concrete,S.concrete)
      b.bar(p1,q1,.076,0xc0bfb4,S.concrete,5)
    }
    retain(a,corner)
    retain(corner,outer)
    if(Math.hypot(inner[0]-q[0],inner[2]-q[2])>.015)retain(q,inner)
  }else{
    // At a bend a rotational difference of a few degrees opens a
    // noticeable triangular slit in the footway at the portal seam.
    b.quad(start(dir*left,.017),start(dir*right,.017),next(right,.017),next(left,.017),
      row.motor?0x707274:0xbab9af,S.asphalt)
  }
  let prev
  for(let i=0;i<path.length;i++){
    const p=path[i],at=section(ctx,p)
    const sides=[-1,1].map(side=>{
      const d=side<0?left:right
      const t=clamp(p.s/reach,0,1)
      const shared=adjacent(row,end?side:-side)
      const outer=d+side*(ramp?.267:bend?.189:shared?.293:.42+.82*t)
      const slope=d+side*(ramp?1.38:bend?.63:3.23)
      const land=terrain(p,slope)
      const cap=Math.max(.014,Math.min(height+.78,Math.max(terrain(p,outer),.045)))
      const safe=shared&&row.field?Infinity:Math.min(surfaceLimit(p,d),surfaceLimit(p,outer))
      const top=ramp?Math.max(.019,Math.min(safe,11.44-p.y)):
        Math.max(.014,Math.min(safe,Math.max(cap+.042,(height+.72)*(1-t))))
      return {rim:at(d,.005),low:at(d,Math.min(-.136,land-.14)),
        high:at(d,top),outside:at(outer,top-.009),edge:at(slope,land-.025)}
    })
    if(prev){
      b.quad(prev[0].rim,prev[1].rim,sides[1].rim,sides[0].rim,row.motor?0x65645f:0x958f83,S.asphalt)
      for(let j=0;j<2;j++){
        const a=prev[j],v=sides[j]
        b.quad(a.low,a.high,v.high,v.low,concrete,S.concrete)
        b.quad(a.high,a.outside,v.outside,v.high,0xc0bfb4,S.concrete)
        if(ramp)b.quad(a.outside,a.edge,v.edge,v.outside,0x93938c,S.concrete)
        else if(!adjacent(row,end?2*j-1:1-2*j)&&!(landing&&i===1))
          b.quad(a.outside,a.edge,v.edge,v.outside,soil,S.lawn)
      }
    }
    prev=sides
    if(!ramp&&p.s>13.5&&!(row.stairs&(1<<end)))break
  }
}

// The carriageway is independent of the embankment above it. Keep the
// pavement, kerbs, stairs, lamps and return walls in the existing road
// batch, with no extra materials or per-frame updates.
function roadTunnel(ctx,row){
  if(row.pavementOf||row.hall==='pavement')return
  const {b}=ctx
  const {motor,width,left,right,flags,paving,lit}=row
  const profile=crossingProfile(row)
  const {height:h,length,ends,enclosed}=profile
  let rows=profile.rows
  for(const end of [0,1])rows=trim(rows,end,ends[end]?.landing?.inside)
  const ebert=ebertOpenings(row)
  if(ebert)rows=ebert.split(rows)
  const openings=enclosed?[]:wallOpenings(row,rows)
  for(const {from,to}of openings)rows=split(split(rows,from),to)
  // Between the stairs of an underpass the street and the track bed run on
  // above the lining. Only the portals show.
  const roof=p=>{
    const top=wallTop(p,h)
    if(!openings.length||p.s<2||p.s>length-2)return top
    return Math.max(h+.05,Math.min(top,terrain(p,left)-.12,terrain(p,0)-.12,terrain(p,right)-.12))
  }
  const surface=motor?.034:.023
  const street=motor?0x707274:row.kind==='track'?0xbba780:row.kind==='cycleway'?0xa66c57:0xbeb9ac
  const material=paving==='paving_stones'||paving==='tiles'?S.pavers:S.asphalt
  const l=Math.max(-width*.5,left),r=Math.min(width*.5,right),lanes=flags&7
  const outer=side=>side<0?left-(adjacent(row,side)?.204:.42):right+(adjacent(row,side)?.204:.42)
  if(motor&&ctx.root){
    const path=rows.map(({x,z,y,nx,nz})=>({x:x-ctx.ix*192,y:z-ctx.iz*192,nx,nz,drop:11.3-y}))
    registerRoad(ctx.root,ctx.ix,ctx.iz,33,path,width,false)
  }
  const ambient=p=>{
    const d=Math.min(ends[0]?p.s:21,ends[1]?length-p.s:21)
    const base=lit===1?.557+.052*Math.cos(p.s*.86):.313
    return base+(1-base)*Math.exp(-d/4.2)
  }
  if(row.hall==='road')buildHall(ctx,s=>ambient({s}))
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],p=rows[i],start=section(ctx,a),finish=section(ctx,p)
    const early=ambient(a),late=ambient(p),reach=p.s-a.s
    const strip=(u,y,v,w,c,m=S.concrete)=>{
      const k=b.p.length/3,one=tint(c,early),two=tint(c,late)
      b.vertex(start(u,y),one,m);b.vertex(start(v,w),one,m)
      b.vertex(finish(u,y),two,m);b.vertex(finish(v,w),two,m)
      b.idx.push(k,k+1,k+2,k+2,k+1,k+3)
    }
    strip(l,surface,r,surface,street,material)
    for(const side of [-1,1]){
      const d=side<0?left:right,edge=side<0?l:r
      if(Math.abs(d-edge)>.08){
        strip(edge,surface,d,surface,0xbbb5a9,S.pavers)
        strip(edge,surface+.007,edge+.173*side,surface+.007,0xd1cdc0)
      }
      if(motor&&flags&(side<0?32:64)){
        strip(edge,surface+.005,edge-1.42*side,surface+.005,0xb06a5a,S.asphalt)
        strip(edge-1.44*side,surface+.009,edge-1.53*side,surface+.009,0xe6e1d3,S.paint)
      }
      if(row.hall)continue
      const branch=row.branch
      if(branch?.side===side&&(branch.end?length-p.s:a.s)<branch.stop)continue
      if(ebert?.at(a,p,side))continue
      if(openings.some(o=>o.side===side&&a.s>o.from-.02&&p.s<o.to+.02))continue
      strip(d,-.054,d,.238,0x5d6260)
      strip(d,.238,d,h-.163,i%4===0?0xb5b3a9:0xbab9b1)
      strip(d,h-.163,d-side*.145,h,0x8e8f88)
      strip(d-side*.127,surface+.017,d,surface+.017,0x858780)
      if(i%4===0)b.bar(start(d-side*.009,.228),start(d-side*.009,h-.158),.014,0x474b48,S.concrete,4)
      if(!enclosed){
        const x=outer(side),out=d+side*3.13
        b.quad(start(x,roof(a)),start(x,Math.min(-.34,terrain(a,x)-.15)),
          finish(x,Math.min(-.34,terrain(p,x)-.15)),finish(x,roof(p)),0x85837d,S.concrete)
        if(!adjacent(row,side)&&!(i===1&&ends[0]?.landing||i===rows.length-1&&ends[1]?.landing))
          b.quad(start(x,roof(a)),start(out,terrain(a,out)-.043),finish(out,terrain(p,out)-.043),
            finish(x,roof(p)),soil,S.lawn)
      }
    }
    if(!row.hall){
      strip(left+.143,h,right-.143,h,0x686b68)
      b.quad(start(outer(-1),roof(a)),start(outer(1),roof(a)),finish(outer(1),roof(p)),
        finish(outer(-1),roof(p)),0x86867e,S.concrete)
    }
    for(let lane=1;lane<lanes;lane++){
      const centre=l+(r-l)*lane/lanes
      if(a.s%6<3)strip(centre-.067,surface+.007,centre+.067,surface+.007,0xe4e1d9,S.paint)
    }
    if(lit===1&&Math.floor((p.s+3.35)/7.2)>Math.floor((a.s+3.35)/7.2)){
      const half=Math.min(.528,reach*.45)
      const light=(d,y,s)=>finish(d,h-y+s*(p.y-a.y)/reach,s)
      for(const d of right-left>6?[left+1.52,right-1.52]:[(left+right)*.5]){
        const face=(w,y,len,c,m)=>b.quad(light(d-w,y,-len),light(d+w,y,-len),
          light(d+w,y,len),light(d-w,y,len),c,m)
        face(.158,.04,half+.071,steel,S.steel)
        face(.097,.052,half,0xffefce,S.light)
      }
    }
  }
  for(const opening of openings)addStairwell(ctx,row,opening,h)
  if(!enclosed&&!row.hall)for(const end of [0,1]){
    if(row.joined&(1<<end))continue
    const p=rows.at(-end)
    if(!ends[end]&&terrain(p,0)>h-.08)continue
    if(!ends[end]?.landing)portal(ctx,row,p,h,end)
    shoulders(ctx,row,profile,end,p)
  }
}

export function addRoadTunnels(ctx){
  addEbertStairs(ctx)
  const list=tileCrossings(ctx.ix,ctx.iz)
  if(list)for(const row of list)roadTunnel(ctx,row)
}
