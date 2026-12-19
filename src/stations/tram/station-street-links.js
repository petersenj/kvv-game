import { S } from '../../rendering/geometry.js'
import { europahalleLinks } from './station-europahalle.js'
import { lateral } from '../../track/street-junctions.js'

// Lines cut away by the active track pair. Reconstruct only the missing
// rail and the connected switch arms at either end of the stop.
export function streetLinks(track,stop,pair){
  const {plan,outer,loop,running}=pair,p=plan.paths,links=[]
  const clip=(i,a,b)=>[[a,lateral(p[i],a)],...p[i].filter(([u])=>u>a&&u<b),[b,lateral(p[i],b)]]
  function add(points,a,b,crossover=false){
    links.push({points:points.map(([u,v])=>plan.world(u,v)),a,b,crossover})
  }
  if(stop.id==='k605'){
    add(p[3],2,2)
    links[0].flags=p[3].map(([u])=>Math.abs(Math.abs(u)-37.95)<1.85)
    links.push(...europahalleLinks())
  }else if(stop.id==='k58'){
    if(outer){
      add(clip(1,-145.43,85.08),null,3)
      add(clip(2,-144.3,-79.01),null,2)
    }else{
      add(p[3],null,1)
      add(p[4],null,2)
    }
    add(p[5],outer?3:null,outer?null:1,true)
  }else if(stop.id==='08121:1114'){
    const active=outer?3:2
    add(clip(outer?2:3,-69.03,82.58),active,active)
    add(p[4],1,outer?null:2,true)
    add(p[5],outer?null:2,1,true)
    add(p[6],2,1,true)
  }else{
    if(loop){
      add(p[1],null,1)
      if(running===2){
        add(p[4],2,2)
        add(clip(2,-62.36,-22.57),null,2)
      }else{
        add(p[2],null,4)
        add(p[5],4,null)
      }
    }else{
      add(p[4],null,2)
      add(p[5],null,2)
      add([[16.8,-12.53],[20.41,-9.87],[24.11,-8.02],[27.79,-6.84],[32.27,-6.15],[36.65,-6.34],[40.73,-7.12]],null,1)
      add([[-45.1,-16.16],[-43.56,-12.92],[-41.56,-10.08],[-41.38,-9.81]])
    }
  }
  return links
}

export function originFrame(base,frame) {
  return (x,y,z)=>{
    const dx=x-base.x,dz=z-base.z
    return [dx*base.c+dz*base.b,y+(frame?.surfaceAt(x,z)??0),dz*base.c-dx*base.b]
  }
}

function snap(site,[x,z],ref){
  if(!ref)return
  const {track,stop,pair}=site
  const far=ref!==pair.running&&!pair.loop
  let best=Infinity,s=stop.pos
  function at(d){
    const f=track.frame(d),w=far?-2*f.offset:0
    return [f.x+w*f.c,f.z+w*f.b,f]
  }
  for(let d=-248;d<150;d+=5){
    const [u,v]=at(stop.pos+d),cost=(x-u)**2+(z-v)**2
    if(cost<best){best=cost;s=stop.pos+d}
  }
  for(let j=0;j<4;j++){
    const [u,v,f]=at(s)
    s+=(x-u)*f.b-(z-v)*f.c
  }
  const [u,v,f]=at(s)
  if(s<track.begin-.4||s>track.finish+.4||Math.hypot(u-x,v-z)>1.8)return
  return [u-x,v-z,f.y-site.base.y]
}

// Equal chain spacing gives the switch its own sleepers. Blend the last
// ten metres onto the smoothed main line and taper the two point blades.
function railSections(site,link,local,frame){
  const {points,a,b}=link
  const start=snap(site,points[0],a),end=snap(site,points.at(-1),b)
  const chain=[0]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i],p=points[i-1]
    chain.push(chain.at(-1)+Math.hypot(x-p[0],z-p[1]))
  }
  const length=chain.at(-1),count=Math.ceil(length/.667),centers=[]
  const weight=d=>{const t=Math.max(0,1-d/10);return t*t*(3-2*t)}
  let j=1
  for(let i=0;i<=count;i++){
    const d=i*length/count
    while(j<chain.length-1&&chain[j]<d)j++
    const t=(d-chain[j-1])/(chain[j]-chain[j-1])
    const [x,z]=points[j-1],[u,v]=points[j]
    const adjust=k=>(start?start[k]*weight(d):0)+(end?end[k]*weight(length-d):0)
    centers.push([x+(u-x)*t+adjust(0),z+(v-z)*t+adjust(1),link.flags?.[j-1]])
  }
  const sections=centers.map(([x,z,surface],i)=>{
    const l=centers[i-1]||centers[i],r=centers[i+1]||centers[i]
    const dx=r[0]-l[0],dz=r[1]-l[1],size=Math.hypot(dx,dz)
    const d=i*length/count
    let height=frame.surfaceAt(x,z,dx/size,dz/size)
    if(start)height+=(start[2]-height)*weight(d)
    if(end)height+=(end[2]-height)*weight(length-d)
    const [u]=site.plan?.local(x,z)||[0]
    const paved=surface??site.paved??(site.stop.id==='08121:1114'?Math.abs(u)<52:
      site.stop.id==='k58'?Math.abs(Math.abs(u)-44)<3.6:Math.abs(Math.abs(u)-20.5)<1.9)
    return {x,z,dx:dx/size,dz:dz/size,height,paved,run:Math.min(a?i:count,b?count-i:count)*length/count}
  })
  // Two close OSM ways can alternate in a turnout. Smooth the grade along
  // that link, retaining the exact height at both switch blades.
  return sections.map(({x,z,dx,dz,paved,run},i)=>{
    const n=Math.min(8,i,count-i)
    let h=0
    for(let k=-n;k<=n;k++)h+=sections[i+k].height*(n+1-Math.abs(k))
    const y=h/((n+1)*(n+1))
    return {point:(w,h)=>local(x-w*dz,h+y,z+w*dx),paved,run}
  })
}

export function drawStreetRails(batch,site){
  const b=batch.rigid(),local=originFrame(site.base)
  for(const [index,link] of site.links.entries()){
    const sections=railSections(site,link,local,batch.frame)
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1].point,{point:c,paved,run}=sections[i]
      const strip=(x,w,y,color,m=S.steel)=>b.quad(a(x-w,y),a(x+w,y),c(x+w,y),c(x-w,y),color,m)
      const reach=Math.min(1,run*.1)
      if(!link.crossover){
        strip(0,1.458,paved?.039:-.134,0x646565,paved?S.asphalt:S.ballast)
        if(!paved&&reach>.82){
          const p=(w,k)=>{
            const q=c(w,-.039)
            return a(w,-.039).map((v,j)=>v+(q[j]-v)*k)
          }
          b.quad(p(-1.25,.33),p(1.25,.33),p(1.25,.67),p(-1.25,.67),0x6a6865,S.concrete)
        }
      }
      const y=.068+index*.0007
      for(const sign of [-1,1]){
        const x=sign*.755,head=.039*Math.min(1,.17+run*.24)
        if(paved)strip(x,.103,.049,0x302e2b,S.rubber)
        else{
          strip(x,.071,-.014,0x5d4c40)
          for(const d of [-.033,.033])b.quad(a(x+d,-.038),a(x+d,.061),c(x+d,.061),c(x+d,-.038),0x614d43,S.steel)
        }
        strip(x,head,y,0xa7aeb1)
        strip(x,head*.55,y+.003,0xc0c6c6)
      }
    }
    for(let i=0;i<sections.length-1;i+=9){
      const a=sections[i].point,c=sections[Math.min(i+9,sections.length-1)].point
      b.bar(a(0,4.76),c(0,4.76),.013,0x735945,S.steel,5)
      if(!link.crossover)b.bar(a(0,5.092),c(0,5.092),.009,0x4c4946,S.steel,5)
    }
  }
}
