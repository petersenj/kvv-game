import { S,tint } from '../../rendering/geometry.js'
import { reliefDrop } from '../terrain/relief.js'
import { elevationNear } from '../../track/gradients.js'

// Schwarzwaldstraße passes beneath the main railway next to the Alb valley
// tracks. The carriageway, both paths and the two tracks share one opening.
// OSM maps every one of them as a separate tunnel way. s runs south from the
// northern portal, c points west from the centre of the carriageway.
const origin=[-121.54,1214.24],b=.44284,c=.8966
export const hall={length:65.06,east:-5.5,west:14.5,ledge:3.4,roof:16.2,deck:16.84,approach:12}
const tracks=6.9
export const hallPoint=(s,d)=>[origin[0]+s*b-d*c,origin[1]+s*c+d*b]
export function hallStation(x,z){
  const u=x-origin[0],v=z-origin[1]
  return {s:u*b+v*c,c:v*b-u*c}
}

// The outer pavement has no side of its own to line. It is part of the floor.
export function hallPart(points){
  const [x,z]=points[points.length>>1]
  if(Math.abs(x+107)>12||Math.abs(z-1243)>12)return
  const q=hallStation(x,z)
  if(Math.abs(q.s-hall.length*.5)>2)return
  return q.c<-2?'pavement':q.c>2?'path':'road'
}
export function hallAt(x,z,pad=0){
  const q=hallStation(x,z)
  return q.s>-hall.approach-pad&&q.s<hall.length+hall.approach+pad&&q.c>hall.east-pad&&q.c<hall.west+pad
}

// The road stays at street level while the path and the tracks are lower.
const upper=11.24
const path=s=>10.05+.0015*s
const rail=s=>9.88+.27*((s-34)/34)**2
const ballast=s=>rail(s)-.26
export const hallPath=path
export const hallFloor=(s,d)=>d<hall.ledge?upper:d<tracks?path(s)-.04:ballast(s)

// Clear every terrain triangle between the floor and the roof. The ground
// above the roof and the level approaches stay as measured.
export function hallCut(grid,origin,n,cut){
  if(origin.x!==-192||origin.z!==1152)return cut
  const {approach,length,east,west,roof}=hall
  for(let z=16;z<80;z++)for(let x=16;x<n-1;x++){
    const i=z*n+x
    const at=(j,k)=>{
      const q=hallStation(origin.x+2*(x+j),origin.z+2*(z+k))
      q.y=origin.y-grid[i+j+k*n]*.05
      return q
    }
    const p=at(1,0),q=at(0,1)
    for(let j=0;j<2;j++){
      const t=[at(j,j),p,q],s=t.map(v=>v.s),d=t.map(v=>v.c)
      if(Math.max(...s)<-approach||Math.min(...s)>length+approach)continue
      if(Math.max(...d)<east||Math.min(...d)>west)continue
      // The slab itself covers the ground at either portal.
      if(Math.min(...t.map(v=>v.y))>roof&&Math.min(...s)>.4&&Math.max(...s)<length-.4)continue
      if(t.every(v=>v.y<hallFloor(v.s,v.c)+.16))continue
      // Leave the ground directly below a track bed in place.
      const [x0,z0,y]=[0,1,2].map(k=>t.reduce((v,q)=>v+(k<2?hallPoint(q.s,q.c)[k]:q.y),0)/3)
      if(Math.abs(11.5+elevationNear(x0,z0,0,0,1.56,Infinity)-y)<.42)continue
      cut??=new Uint8Array((n-1)*n*2)
      cut[2*i+j]=1
    }
  }
  return cut
}

const concrete=0xaba9a0,coping=0xc2c0b6,metal=0x4c575a
export function buildHall(ctx,ambient){
  const {b:batch,ix,iz}=ctx,{length,east,west,ledge,roof,deck,approach}=hall
  const at=(s,d,y)=>{
    const [x,z]=hallPoint(s,d)
    return [x-ix*192,y-11.3,z-iz*192]
  }
  const ground=(s,d)=>11.3-reliefDrop(...hallPoint(s,d))
  const shade=s=>s<=0||s>=length?1:ambient(s)
  // One strip along the hall between two edges given as [offset,height].
  function strip(s,t,edges,color,material){
    const k=batch.p.length/3,one=tint(color,shade(s)),two=tint(color,shade(t))
    for(const [d,y]of edges(s))batch.vertex(at(s,d,y),one,material)
    for(const [d,y]of edges(t))batch.vertex(at(t,d,y),two,material)
    batch.idx.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  const stations=[]
  const steps=[[-approach-3,0,8],[0,length,30],[length,length+approach+3,8]]
  for(const [from,to,count]of steps)for(let i=0;i<count;i++)
    stations.push([from+(to-from)*i/count,from+(to-from)*(i+1)/count])
  for(const [i,[s,t]]of stations.entries()){
    const inside=s>=0&&t<=length+.001
    const low=(s,d)=>hallFloor(s,d)-(s<-approach||s>length+approach?.12:0)
    strip(s,t,s=>[[east,low(s,0)],[ledge,low(s,0)]],0x77766f,S.asphalt)
    strip(s,t,s=>[[ledge,low(s,ledge)],[tracks-.4,low(s,ledge)]],0x8d897f,S.asphalt)
    strip(s,t,s=>[[tracks-.4,low(s,ledge)],[tracks,low(s,tracks)]],0x7b756a,S.ballast)
    strip(s,t,s=>[[tracks,low(s,tracks)],[west,low(s,tracks)]],0x7b756a,S.ballast)
    // A low wall holds the road above the path and the tracks.
    if(s>=-approach-.01&&t<=length+approach+.01){
      const cap=upper+.24
      strip(s,t,s=>[[ledge+.14,low(s,ledge)-.1],[ledge+.14,cap]],0x9c9a91,S.concrete)
      strip(s,t,()=>[[ledge-.14,upper],[ledge-.14,cap]],0x9c9a91,S.concrete)
      strip(s,t,()=>[[ledge-.14,cap],[ledge+.14,cap]],coping,S.concrete)
      for(const h of [.5,.95])batch.bar(at(s,ledge,cap+h),at(t,ledge,cap+h),.026,metal,S.steel,5)
      batch.bar(at(s,ledge,cap),at(s,ledge,cap+.95),.03,metal,S.steel,5)
    }
    if(inside){
      strip(s,t,()=>[[east,upper+.06],[-3.27,upper+.06]],0xbbb5a9,S.pavers)
      strip(s,t,()=>[[-3.45,upper+.067],[-3.27,upper+.067]],0xd1cdc0,S.concrete)
      for(const [d,floor]of [[east,upper-.1],[west,ballast(s)-.1]]){
        strip(s,t,()=>[[d,floor],[d,roof]],i%4?0xbab9b1:0xb3b1a7,S.concrete)
        if(i%4===0)batch.bar(at(s,d-Math.sign(d)*.01,floor),at(s,d-Math.sign(d)*.01,roof),.014,metal,S.concrete,4)
      }
      strip(s,t,()=>[[east,roof],[west,roof]],0x7d7f7b,S.concrete)
      strip(s,t,()=>[[east-.4,deck],[west+.4,deck]],0x9a8f80,S.ballast)
      if(i%5===0)strip(s,s+.12,()=>[[east,roof-.012],[west,roof-.012]],0x3e4241,S.concrete)
      continue
    }
    // Wing walls follow the embankment down to the level approach.
    for(const side of [-1,1]){
      const d=side<0?east:west
      const foot=s=>low(s,d)-.25
      const rim=s=>Math.min(roof+.9,Math.max(ground(s,d+side*.9)+.14,foot(s)+.2))
      strip(s,t,s=>[[d,foot(s)],[d,rim(s)]],concrete,S.concrete)
      strip(s,t,s=>[[d,rim(s)],[d+side*.32,rim(s)]],coping,S.concrete)
      strip(s,t,s=>[[d+side*.32,rim(s)],[d+side*3.4,ground(s,d+side*3.4)-.04]],0x808d5b,S.lawn)
    }
  }
  for(const [s,dir]of [[0,-1],[length,1]]){
    const l=east-.6,r=west+.6,top=deck+.5
    const face=(a,q,y,h,color,t=0)=>batch.quad(at(s+dir*t,a,y),at(s+dir*t,q,y),at(s+dir*t,q,h),at(s+dir*t,a,h),color,S.concrete)
    face(l,r,roof-.05,top,concrete,.3)
    face(l-.04,r+.04,top-.14,top+.04,coping,.34)
    batch.quad(at(s,l,roof-.05),at(s,r,roof-.05),at(s+dir*.3,r,roof-.05),at(s+dir*.3,l,roof-.05),0x6d6f6b,S.concrete)
    batch.quad(at(s-dir*.1,l,top+.04),at(s-dir*.1,r,top+.04),at(s+dir*.34,r,top+.04),at(s+dir*.34,l,top+.04),coping,S.concrete)
    batch.quad(at(s-dir*.1,l,deck-.1),at(s-dir*.1,r,deck-.1),at(s-dir*.1,r,top+.04),at(s-dir*.1,l,top+.04),concrete,S.concrete)
    const posts=11
    for(let i=0;i<=posts;i++){
      const d=l+(r-l)*i/posts
      batch.bar(at(s+dir*.12,d,top),at(s+dir*.12,d,top+1.02),.03,metal,S.steel,5)
    }
    for(const h of [.54,1.02])batch.bar(at(s+dir*.12,l,top+h),at(s+dir*.12,r,top+h),.028,metal,S.steel,5)
  }
}
