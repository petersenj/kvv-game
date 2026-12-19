import { clampToStart as clamp } from '../../shared/math.js'
import { S } from '../../rendering/geometry.js'

const axis=z=>-539.13-.067*(z-0)
const rise=z=>6.8*clamp(Math.min((z+100)/115,(250-z)/146),0,1)
const junction=rise(144.5)

// The city has no terrain survey here. Match the mapped Hirschstraße and
// the two Roonstraße approaches, not the streets passing under the bridge.
export function fitHirschstrasse(ctx,points,kind){
  if(kind!==33||ctx.ix< -4||ctx.ix> -3||ctx.iz< -1||ctx.iz>1)return
  const world=p=>[ctx.ix*192+p.x,ctx.iz*192+p.y]
  const [x,z]=world(points[0]),[u,v]=world(points.at(-1))
  const hirsch=Math.abs(x-axis(z))<3&&Math.abs(u-axis(v))<3&&Math.abs(v-z)>Math.abs(u-x)*3
  const roonWest=Math.abs(z-(144.5+.075*(x+548.13)))<3&&
    Math.abs(v-(144.5+.075*(u+548.13)))<3&&Math.max(x,u)>=-577&&Math.min(x,u)< -548
  const roonEast=Math.hypot(x+548.13,z-144.5)<.2||Math.hypot(u+548.13,v-144.5)<.2
  if(!hirsch&&!roonWest&&!roonEast)return
  for(const p of points){
    const [a,b]=world(p)
    const h=hirsch?rise(b):junction*clamp(1-Math.abs(a+548.13)/72,0,1)
    if(h>0){p.drop=-h;p.fixedDrop=true}
  }
}

export function isHirschBridge(ctx,points,kind,elevated){
  if(!elevated||kind!==33||ctx.ix!==-3||ctx.iz!==0)return false
  const a=points[0],b=points.at(-1)
  return Math.abs(a.x-35.81)<.1&&Math.abs(a.y-15.5)<.1&&
    Math.abs(b.x-30.75)<.1&&Math.abs(b.y-104.06)<.1
}

// Iron deck, balustrades and cast-iron columns, rather than the generic
// concrete bridge kit. The two column rows avoid the tram and both roads.
export function addHirschBridge(ctx,points,width,at){
  const {b}=ctx,edge=width*.5+1.95
  const iron=0x536762,light=0x84948a,dark=0x3f504e,stone=0xa87e6d
  for(let i=1;i<points.length;i++){
    const a=points[i-1],c=points[i]
    b.quad(at(a,-edge,-.35),at(c,-edge,-.35),at(c,edge,-.35),at(a,edge,-.35),dark,S.steel)
    for(const side of [-1,1]){
      const u=side*edge
      b.quad(at(a,u,-.35),at(c,u,-.35),at(c,u,.08),at(a,u,.08),iron,S.steel)
      b.bar(at(a,u,1.08),at(c,u,1.08),.035,light,S.steel,5)
      b.bar(at(a,u,.18),at(c,u,.18),.025,iron,S.steel,4)
      const n=Math.max(1,Math.ceil(a.distanceTo(c)/.3))
      for(let j=0;j<n;j++){
        const t=j/n,p=a.clone().lerp(c,t)
        p.nx=a.nx+(c.nx-a.nx)*t;p.nz=a.nz+(c.nz-a.nz)*t
        p.drop=a.drop+(c.drop-a.drop)*t;p.cross=0
        b.bar(at(p,u,.18),at(p,u,1.08),.014,iron,S.steel,4)
      }
    }
    for(const u of [-edge*.72,0,edge*.72])
      b.bar(at(a,u,-.39),at(c,u,-.39),.11,iron,S.steel,4)
    if(i%3===0)b.bar(at(a,-edge,-.39),at(a,edge,-.39),.1,iron,S.steel,4)
  }
  for(const z of [38,83]){
    const p=points.reduce((best,q)=>Math.abs(q.y-z)<Math.abs(best.y-z)?q:best)
    for(const u of [-edge+.4,edge-.4]){
      const top=at(p,u,-.4),foot=[top[0],-.04,top[2]]
      b.bar(foot,top,.18,iron,S.steel,10)
      b.bar(foot,[foot[0],.48,foot[2]],.27,dark,S.steel,8)
      b.bar([top[0],top[1]-.38,top[2]],top,.28,light,S.steel,8)
    }
  }
  for(const p of [points[0],points.at(-1)])for(const side of [-1,1]){
    const q=at(p,side*edge,0)
    b.box(q[0],-p.drop*.5,q[2],.85,-p.drop,.85,stone,S.concrete)
    b.box(q[0],.04-p.drop+.5,q[2],.72,1,.72,stone,S.concrete)
  }
}

// Extend the raised pavement to the frontages and retain the fill below it.
export function addHirschApproach(ctx,points,width,flags,kind,elevated,at){
  if(elevated||kind!==33||ctx.ix!==-3||ctx.iz< -1||ctx.iz>1)return
  const a=points[0],c=points.at(-1)
  const onAxis=p=>Math.abs(ctx.ix*192+p.x-axis(ctx.iz*192+p.y))<3
  if(!onAxis(a)||!onAxis(c))return
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i]
    if(!(p.fixedDrop||q.fixedDrop))continue
    for(const side of [-1,1]){
      const rim=width*.5+((flags&(side<0?8:16))?1.95:0)
      const inner=side*rim,outer=side*(rim+3)
      ctx.b.quad(at(p,inner,.02),at(q,inner,.02),at(q,outer,.02),at(p,outer,.02),0xbcb7ae,S.concrete)
      const top=at(p,outer,.02),next=at(q,outer,.02)
      ctx.b.quad(top,next,[next[0],-.03,next[2]],[top[0],-.03,top[2]],0x9b8c7e,S.concrete)
    }
  }
}
