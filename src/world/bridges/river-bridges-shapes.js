import { Vector2,ShapeUtils } from 'three'
import { Batch,S,tint } from '../../rendering/geometry.js'
import { reliefDrop } from '../terrain/relief.js'
import { bridgeGrade } from './river-bridges-grade.js'

const sides=[-1,1]
export const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
export const lift=([x,y,z],h)=>[x,y+h,z]
const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])

// Cut the surveyed deck at successive cross-sections. Its ends are
// usually skew to the railway, so a plain strip would lose the corners.
function clip(outline,f,side){
  const ring=[]
  const dist=([x,z])=>side*((x-f.x)*f.b-(z-f.z)*f.c)
  let a=outline.at(-1),d=dist(a)
  for(const p of outline){
    const h=dist(p)
    if((d<0)!==(h<0))ring.push(mix(a,p,d/(d-h)))
    if(h>=0)ring.push(p)
    d=h;a=p
  }
  return ring
}

// One coordinate origin and draw call per structure. Build steel boxes with
// flat faces instead of circular rods, including sloped Warren truss members.
export class Structure extends Batch {
  constructor(bridge){
    super()
    this.bridge=bridge
    this.origin=bridge.axis[0]
    this.grade=bridgeGrade(bridge)
    this.base=this.grade.at(0)
    this.heightAt=this.grade.height
  }
  rise(v){
    return this.heightAt(v[0]+this.origin[0],v[2]+this.origin[1])-this.base
  }
  vertex(v,colour,surface){
    super.vertex(lift(v,this.rise(v)),colour,surface)
  }
  drop(x,z,layer=false){
    return reliefDrop(x,z,layer)+this.heightAt(x,z)
  }
  deck(outline,y,thick,colour,path=this.bridge,start=0,end=path.length){
    let remaining=outline
    const n=Math.ceil((end-start)/4.5)
    for(let i=1;i<n&&remaining.length>=3;i++){
      const f=path.frame(start+i*(end-start)/n)
      const ring=clip(remaining,f,-1)
      if(ring.length>=3)this.slab(ring,y,thick,colour)
      remaining=clip(remaining,f,1)
    }
    if(remaining.length>=3)this.slab(remaining,y,thick,colour)
  }
  world(x,y,z){return [x-this.origin[0],y,z-this.origin[1]]}
  at(f,d,h){return this.world(f.x+f.c*d,h,f.z+f.b*d)}
  on(path){return (s,d,h)=>this.at(path.frame(s),d,h)}
  // The mapped deck and the DGM are independent surveys. Check the
  // whole footprint, including the downhill side, in the same triangles
  // as the renderer. Embed each foundation below the lowest sample.
  foundation(s,half,depth,minimum=0){
    const f=this.bridge.frame(s)
    const n=Math.ceil((half+.5)*2),m=Math.ceil(depth+1)
    let drop=minimum
    for(let i=0;i<=n;i++)for(let k=0;k<=m;k++){
      const a=(half+.5)*(2*i/n-1),c=(depth+1)*(k/m-.5)
      drop=Math.max(drop,this.drop(f.x+f.c*a+f.b*c,f.z+f.b*a-f.c*c))
    }
    return -drop-1.11
  }
  member(a,b,w,h,col,surface=S.steel,w1=w,h1=h){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const l=Math.hypot(dx,dy,dz),r=Math.hypot(dx,dz)
    if(l<1e-5)return
    const u=r>1e-6?[-dz/r,0,dx/r]:[1,0,0]
    const v=[-dy*u[2]/l,(dx*u[2]-dz*u[0])/l,dy*u[0]/l]
    const ring=(p,width,height)=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>
      p.map((c,k)=>c+.5*(i*width*u[k]+j*height*v[k])))
    const q=ring(a,w,h),s=ring(b,w1,h1)
    this.quad(...q,col,surface)
    this.quad(...s.slice().reverse(),col,surface)
    const tones=[1.06,.966,.745,.984]
    // Split long railings and beams only where a straight chord would
    // miss the vertical curve. Keep short truss members as single boxes.
    const sides=(p,e)=>{
      for(let i=0;i<4;i++){
        const n=(i+1)%4
        this.quad(p[n],p[i],e[i],e[n],tint(col,tones[i]),surface)
      }
    }
    if(r<=7)return sides(q,s)
    const steps=Math.ceil(r/3.5)
    const hs=Array.from({length:steps+1},(_,i)=>this.rise(mix(a,b,i/steps)))
    const segment=(lo,hi,p,e)=>{
      let err=.014,k=0
      for(let i=lo+1;i<hi;i++){
        const delta=Math.abs(hs[i]-hs[lo]-(hs[hi]-hs[lo])*(i-lo)/(hi-lo))
        if(delta>err){err=delta;k=i}
      }
      if(!k)return sides(p,e)
      const cut=q.map((v,i)=>mix(v,s[i],k/steps))
      segment(lo,k,p,cut)
      segment(k,hi,cut,e)
    }
    segment(0,steps,q,s)
  }
  slab(outline,y,thick,colour,surface=S.concrete){
    const ring=outline.map(([x,z])=>new Vector2(x-this.origin[0],z-this.origin[1]))
    const triangles=ShapeUtils.triangulateShape(ring,[])
    const top=ring.map(p=>[p.x,y,p.y]),low=top.map(p=>lift(p,-thick))
    const lower=tint(colour,.65)
    const offset=this.p.length/3
    for(const p of top)this.vertex(p,colour,surface)
    for(const p of low)this.vertex(p,lower,surface)
    for(const [a,b,c]of triangles){
      this.idx.push(offset+a,offset+c,offset+b)
      this.idx.push(offset+top.length+a,offset+top.length+b,offset+top.length+c)
    }
    for(let i=0,j=top.length-1;i<top.length;j=i++)
      this.quad(top[i],top[j],low[j],low[i],tint(colour,.89),surface)
  }
  mappedPier({outline},top,bottom,col=0x9b9484){
    const n=outline.length
    for(const [x,z]of outline)bottom=Math.min(bottom,-this.drop(x,z)-1.11)
    const cx=outline.reduce((s,p)=>s+p[0],0)/n
    const cz=outline.reduce((s,p)=>s+p[1],0)/n
    const expand=f=>outline.map(([x,z])=>[x+(x-cx)*f,z+(z-cz)*f])
    this.slab(outline,top-.24,top-bottom-.24,col)
    this.slab(expand(.038),top,.395,tint(col,.897))
    for(let y=top-1.42;y>bottom+.48;y-=1.243){
      this.slab(expand(.003),y,.042,tint(col,.785))
    }
  }
  // Capsules give the shared river piers rounded upstream and downstream
  // ends. Rings at the waterline suggest a darker band of stained concrete.
  pier(path,s,half,depth,top,bottom,col=0x9b9484){
    const f=path.frame(s),r=depth*.5
    const ring=(y,dr)=>sides.flatMap(d=>Array.from({length:9},(_,i)=>{
      const a=i*Math.PI/8
      const x=d*(half-r+(r+dr)*Math.sin(a)),z=d*(r+dr)*Math.cos(a)
      return this.world(f.x+f.c*x+f.b*z,y,f.z+f.b*x-f.c*z)
    }))
    const a=ring(top,0),b=ring(bottom,.33)
    this.loft([a,b],col,S.concrete)
    this.fan(a,col,S.concrete)
    const head=ring(top+.29,.133)
    this.loft([head,ring(top-.145,.133)],tint(col,.876),S.concrete)
    this.fan(head,tint(col,1.08),S.concrete)
    for(let y=top-1.11;y>bottom+.4;y-=1.4){
      const offset=(top-y)/(top-bottom)*.33+.014
      this.loft([ring(y,offset),ring(y-.038,offset)],tint(col,.721),S.concrete)
    }
  }
  rails(a,b,colour,options={}){
    const {dense=false,height=1.13,pitch=2.39,bottom=true}=options
    const l=len(a,b)
    if(l<.05)return
    const n=Math.max(1,Math.ceil(l/pitch))
    this.member(lift(a,height),lift(b,height),.063,.062,colour)
    this.member(lift(a,dense?height-.166:.577),lift(b,dense?height-.166:.577),.037,.039,colour)
    if(bottom)this.member(lift(a,.108),lift(b,.108),.055,.141,tint(colour,.82))
    for(let i=0;i<=n;i++){
      const p=mix(a,b,i/n)
      // The deck and top rail already cover the post ends.
      const base=[[.029,.032],[-.029,.032],[-.029,-.032],[.029,-.032]]
        .map(([dx,dz])=>[p[0]+dx,p[1],p[2]+dz])
      this.loft([base,base.map(q=>lift(q,height))],colour,S.steel)
      if(!dense||i===n)continue
      const div=Math.ceil(l/n/.185)
      for(let j=1;j<div;j++){
        const [x,y,z]=mix(a,b,(i+j/div)/n)
        const r=.014
        this.quad([x-r,y,z-r],[x+r,y,z+r],[x+r,y+height-.18,z+r],[x-r,y+height-.18,z-r],0xb0b4b1,S.steel)
      }
    }
  }
}
