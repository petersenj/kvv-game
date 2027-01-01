import { sharedDeck } from '../tunnels/walled-cuttings.js'
import { clampToStart as clamp } from '../../shared/math.js'
import { S } from '../../rendering/geometry.js'
import { deckSite,kerbs } from './road-decks-layout.js'
import { deckSupports } from './road-decks-supports.js'
import { bridgePath,riverBridges } from '../bridges/river-bridges-data.js'

// These decks are already engineered as part of the railway bridge
// or as the upper landing of a regional station's pedestrian crossing.
const rhine=riverBridges.find(q=>q.road)
const special=[
  [bridgePath(rhine.road.axis),24,185,20],
  [riverBridges.find(q=>q.quay),9,3,3],
  [bridgePath([[20437.44,12291.43],[20447.73,12317.07],[20452.36,12330.69],[20462.73,12359.70],[20469.29,12376.53]]),6.4,1,1],
  [bridgePath([[14599.79,-14780.51],[14656.88,-14727.48],[14676.63,-14705.23],[14692.57,-14686.71],[14710.25,-14663.69],[14751.55,-14597.55]]),10,1,1]
]
function existing(x,z){
  return special.some(([path,width,before,after])=>{
    const {s,cross}=path.project(x,z)
    return Math.abs(cross)<width&&s>=-before&&s<=path.length+after
  })
}

const pale=0xbcbeb3,fascia=0x9d9f95,shadow=0x4c5556,soffit=0x737871
const metal=0x748688,trim=0x536568
const lerp=(p,q,t)=>p.map((x,i)=>x+t*(q[i]-x))

// Individual posts follow the local incline. Span the short panels with
// rails, then subdivide their infill without building thousands of tubes.
function railing(b,a,c,at,u,walk,start,end){
  const pt=(t,h)=>lerp(at(a,u,h),at(c,u,h),t)
  const length=Math.hypot(c.x-a.x,c.y-a.y)
  const height=walk?1.363:1.215,base=.118
  if(length<.025)return
  const post=t=>{
    b.bar(pt(t,base),pt(t,height),.059,trim,S.steel,4)
    b.bar(pt(t,base-.009),pt(t,base+.051),.102,metal,S.steel,4)
  }
  if(start)post(0)
  if(end||length>.97)post(1)
  b.bar(pt(0,height),pt(1,height),.052,metal,S.steel,5)
  for(const h of [.274,height-.167])b.quad(pt(0,h),pt(1,h),pt(1,h+.052),pt(0,h+.052),trim,S.steel)
  const n=Math.max(1,Math.round(length/.158))
  for(let i=1;i<n;i++){
    const t=i/n,w=.012/length
    b.quad(pt(t-w,.296),pt(t+w,.296),pt(t+w,height-.138),pt(t-w,height-.138),trim,S.steel)
  }
}

function edgeBeam(b,a,c,at,side,u,walk,start,end){
  const edge=u+side*.225,lip=u+side*.052
  const line=(x,h,v,y,colour,m=S.concrete)=>
    b.quad(at(a.p,x,h),at(c.p,x,h),at(c.p,v,y),at(a.p,v,y),colour,m)
  const curb=walk?.093:.143
  line(u,.013,u,curb-.03,fascia)
  line(u,curb-.03,lip,curb,pale)
  line(lip,curb,edge,.15,pale)
  line(edge,.15,edge,.027,fascia)
  line(edge,.027,edge-side*.025,.001,shadow)
  const end0=at(a.p,edge-side*.025,-a.slab*.78),end1=at(c.p,edge-side*.025,-c.slab*.78)
  b.quad(at(a.p,edge-side*.025,.001),at(c.p,edge-side*.025,.001),end1,end0,fascia,S.concrete)
  b.quad(end0,end1,at(c.p,u,-c.slab),at(a.p,u,-a.slab),soffit,S.concrete)
  railing(b,a.p,c.p,at,u+side*.127,walk,start,end)
  if(!walk){
    // Galvanised paired corrugations on the inside of a road parapet.
    const rib=u+side*.035
    for(const [h,y,w] of [[.557,.639,1],[.639,.708,-1],[.708,.791,1],[.791,.853,-1]])
      line(rib+side*.042*w,h,rib-side*.042*w,y,w>0?0x87908f:0x667576,S.steel)
  }
}

function structure(b,a,c,at,left,right,walk){
  const w=right-left
  const shell=(u,y,v,h,colour,m=S.concrete)=>
    b.quad(at(a.p,u,-a[y]),at(c.p,u,-c[y]),at(c.p,v,-c[h]),at(a.p,v,-a[h]),colour,m)
  const ledge=clamp(w*.124,.15,1.52)
  const l=left+ledge,r=right-ledge
  // The cantilever is shallow at the coping. Thickened haunches carry
  // it into a deeper box girder without covering the overhead line.
  shell(left,'slab',l,'knee',soffit)
  shell(l,'knee',r,'knee',shadow)
  shell(r,'knee',right,'slab',soffit)
  const count=walk?1:Math.max(1,Math.round((r-l)/3.48))
  for(let i=0;i<count;i++){
    const x=l+(r-l)*(i+.5)/count
    const width=(r-l)/count
    const top=width*.436,foot=width*(walk?.354:.319)
    shell(x-top,'knee',x-foot,'depth',walk?0x536068:0x83877e,walk?S.steel:S.concrete)
    shell(x-foot,'depth',x+foot,'depth',walk?0x485564:0x656c66,walk?S.steel:S.concrete)
    shell(x+foot,'depth',x+top,'knee',walk?0x596a70:0x777e78,walk?S.steel:S.concrete)
    if(i===0||i===count-1){
      const offset=x+(i?1:-1)*foot
      b.bar(at(a.p,offset,-a.depth+.025),at(c.p,offset,-c.depth+.025),.03,trim,S.steel,4)
    }
  }
}

function endFace(b,p,at,left,right,depth){
  const n=Math.max(1,Math.ceil((right-left)/2.5))
  for(let i=0;i<n;i++){
    const a=left+(right-left)*i/n,c=left+(right-left)*(i+1)/n
    b.quad(at(p,a,.018),at(p,c,.018),at(p,c,-depth),at(p,a,-depth),soffit,S.concrete)
  }
}

// The same tile-local frames as the asphalt surface, including its
// corner mitres and any imposed crossfall. No extra scene nodes.
export function addRoadDeck(ctx,kind,width,flags,points,at){
  if(points.length<2||width<=0||kind<32||kind>38||sharedDeck(ctx,points))return
  const {b,ix,iz}=ctx
  const [left,right]=kerbs(width,flags)
  const walk=kind>34
  const enabled=points.map(p=>!existing(ix*192+p.x,iz*192+p.y))
  if(!enabled.some(Boolean))return
  const site=deckSite(ctx,points,left,right)
  const nominal=walk?.483:clamp(.52+(right-left)*.038,.62,1.14)
  const profiles=points.map((p,i)=>{
    const clearance=site.clearance(p,left-.23,right+.23)
    return {p,...clearance,enabled:enabled[i]&&clearance.limit>.074}
  })
  for(let i=0;i<profiles.length;i++){
    const q=profiles[i]
    if(!q.enabled)continue
    const limit=Math.min(q.limit,profiles[i-1]?.limit??Infinity,profiles[i+1]?.limit??Infinity)
    const depth=q.depth=clamp(limit-.031,.043,nominal)
    q.slab=Math.min(depth*.49,walk?.169:.265)
    q.knee=q.slab+(depth-q.slab)*.31
  }
  const spans=profiles.map((a,i)=>{
    const c=profiles[i+1]
    if(!a.enabled||!c?.enabled)return null
    const p={x:(a.p.x+c.p.x)*.5,y:(a.p.y+c.p.y)*.5,nx:(a.p.nx+c.p.nx)*.5,nz:(a.p.nz+c.p.nz)*.5}
    return [a.left&&c.left&&site.outer(p,left,-1),a.right&&c.right&&site.outer(p,right,1)]
  })
  for(let i=0;i<spans.length;i++){
    const edges=spans[i]
    if(!edges)continue
    const a=profiles[i],c=profiles[i+1]
    structure(b,a,c,at,left,right,walk)
    if(!spans[i-1])endFace(b,a.p,at,left,right,a.depth)
    if(!spans[i+1])endFace(b,c.p,at,left,right,c.depth)
    for(let k=0;k<2;k++){
      const side=k===0?-1:1,u=k===0?left:right
      const pavement=walk||!!(flags&(k===0?8:16))
      if(edges[k])edgeBeam(b,a,c,at,side,u,pavement,!spans[i-1]?.[k],!spans[i+1]?.[k])
      else b.quad(at(a.p,u,.014),at(c.p,u,.014),at(c.p,u,-c.slab),at(a.p,u,-a.slab),fascia,S.concrete)
    }
  }
  deckSupports(b,site,profiles,at,left,right,width)
}
