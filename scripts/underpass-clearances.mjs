// Sweep the upper street's actual deck thickness across the openings
// below it. All positions are in world metres. Relative knot indices
// are inclusive and correspond to the solver in street_profiles.py.
import {roadTunnels,crossingProfile,tileCuttings}from '../src/world/roads/road-tunnels-profile.js'
import {kerbs}from '../src/world/roads/road-decks-layout.js'
import {applyStreetGrade}from '../src/track/street-grades.js'
import {Vector2}from 'three'
import {writeFileSync}from 'node:fs'
import {execFileSync}from 'node:child_process'
const axes=JSON.parse(execFileSync(process.execPath,['scripts/street-axes.mjs'],{maxBuffer:256*1024*1024}))
const round=v=>Math.round(v*1000)/1000
const result=[]

for(const [id,t]of roadTunnels.entries()){
 t.id=id
 const {rows}=crossingProfile(t)
 if(t.pavementOf)continue
 t.frame=rows.slice(1).map((b,i)=>{
  const a=rows[i],l=b.s-a.s
  return {a,b,l,u:(b.x-a.x)/l,v:(b.z-a.z)/l,h:(b.y-a.y)/l,s:a.s,end:rows.at(-1).s-a.s}
 })
}
for(const [index,[ix,iz,kind,wm,flags,points]]of axes.entries()){
 const elevated=kind>=48,deck=kind>50
 const group=tileCuttings(ix,iz)
 if(!group)continue
 const width=wm*.1
 const [left,right]=kerbs(width,flags)
 const depth=elevated?(deck?.483:Math.max(.62,Math.min(1.14,.52+(right-left)*.038))):.155
 // Use the subdivisions used in road() so that a straight road can still
 // change grade between two widely spaced map vertices.
 const path=[]
 for(const [x,z] of points){
  const q=new Vector2(x-ix*192,z-iz*192),p=path.at(-1)
  if(p){
   const n=Math.ceil(p.distanceTo(q)/2.15)
   for(let j=1;j<n;j++)path.push(p.clone().lerp(q,j/n))
  }
  path.push(q)
 }
 const potential=[]
 for(const row of group){
  if(!row.frame)continue
  if(!elevated){
   // Never raise continuations of a lower road or a nearby connecting branch.
   if([points[0],points.at(-1)].some(([x,z])=>[row.points[0],row.points.at(-1)].some(([u,v])=>Math.hypot(u-x,v-z)<.15)))continue
   if(row.motor&&[points[0],points.at(-1)].some(([x,z])=>roadTunnels.some(t=>t.motor&&[t.points[0],t.points.at(-1)].some(([u,v])=>Math.hypot(u-x,v-z)<.15)&&t!==row)))continue
  }
  const pad=Math.max(-left,right)+Math.max(-row.left,row.right)+1.2
  for(const f of row.frame){
   if(points.every(([x])=>x<f.a.x-pad-2)||points.every(([x])=>x>f.a.x+pad+2)||points.every(([,z])=>z<f.a.z-pad-2)||points.every(([,z])=>z>f.a.z+pad+2))continue
   potential.push([row,f])
  }
 }
 if(!potential.length)continue
 applyStreetGrade({ix,iz},path,elevated?kind-16:kind,elevated)
 const len=path.at(-1).start,n=Math.max(1,Math.ceil(len/6))
 const spans=new Map()
 for(let j=1;j<path.length;j++){
  const a=path[j-1],b=path[j],segment=b.start-a.start
  if(segment<.001)continue
  const dx=(b.x-a.x)/segment,dz=(b.y-a.y)/segment
  for(const [row,f]of potential){
   if(Math.abs(dx*f.u+dz*f.v)>.959)continue
   const x0=ix*192+a.x-f.a.x,z0=iz*192+a.y-f.a.z
   const dd=dx*f.u+dz*f.v,tt=-dz*f.u+dx*f.v
   const face=Math.ceil((right-left+.8)/.45)
   const slots=elevated?face:0
   for(let j=0;j<=slots;j++){
    const d=elevated?left-.4+(right-left+.8)*j/slots:0
    const dist=x0*f.u+z0*f.v+d*tt,cross=z0*f.u-x0*f.v+d*dd
    let lo=0,hi=segment
    const clip=(v,r,L,H)=>{
      if(Math.abs(r)<1e-8){if(v<L||v>H)hi=-Infinity;return}
      let p=(L-v)/r,q=(H-v)/r
      if(p>q)[p,q]=[q,p]
      lo=Math.max(lo,p);hi=Math.min(hi,q)
    }
    const margin=elevated?-.28:Math.min(4.5,row.profile.length*.27)
    clip(dist,dd,Math.max(-.1,margin-f.s),Math.min(f.l+.1,f.end-margin))
    clip(cross,-tt,elevated?row.left-.166:-.26,elevated?row.right+.166:.26)
    if(hi<lo)continue
    for(const delta of [lo,hi]){
     const Y=f.a.y+f.h*(dist+dd*delta)+row.profile.height+depth+.125
     const s=a.start+delta,x=ix*192+a.x+dx*delta,z=iz*192+a.y+dz*delta
     const current=11.3-a.drop-(b.drop-a.drop)*delta/segment
     if(!spans.has(row.id))spans.set(row.id,{underpass:row.id,s0:Infinity,s1:0,minY:-Infinity,gap:Infinity})
     const r=spans.get(row.id)
     r.s0=Math.min(r.s0,s);r.s1=Math.max(r.s1,s)
     r.minY=Math.max(r.minY,Y)
     if(current-Y<r.gap){
      r.gap=current-Y;r.x=x;r.z=z;r.coverY=current
      r.underX=x-dz*d;r.underZ=z+dx*d
     }
    }
   }
  }
 }
 for(const r of spans.values()){
  const start=Math.floor(n*r.s0/len+1e-5),end=Math.ceil(n*r.s1/len-1e-5)
  for(const k of Object.keys(r))r[k]=round(r[k])
  const data={index,ix,iz,kind,width,flags,points,...r,start,end,n}
  result.push(data)
 }
}
result.sort((a,b)=>a.gap-b.gap)
const low=result.filter(r=>r.gap<0)
console.log(axes.length,'road sections,',result.length,'underpass crossings,',low.length,'below target')
for(const r of low)console.log(r.underpass,r.index,r.kind,r.x,r.z,r.minY,r.gap,'range',r.start,r.end,r.n)
if(process.argv[2]==='--check'){
 if(low.some(r=>r.gap<-.02))process.exitCode=1
}else if(process.argv[2]){
 // Freeze the required heights before changing the roads above the tunnels.
 // Re-evaluate the exact vertical gaps after the terrain pass with --check.
 const limits=low.map(({index,kind,points,n,start,end,minY})=>
  JSON.stringify({index,kind,first:points[0],n,start,end,minY}))
 writeFileSync(process.argv[2],'[\n'+limits.join(',\n')+'\n]\n')
}
