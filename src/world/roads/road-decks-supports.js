import { clampToStart as clamp } from '../../shared/math.js'
import { S } from '../../rendering/geometry.js'

const wall=0x9d9e91,edge=0xbcbeb2,soffit=0x676f6b,shadow=0x444c4b
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
const up=(a,h)=>[a[0],a[1]+h,a[2]]
const ground=(site,p)=>[p[0],Math.min(p[1]-.12,site.ground(p[0],p[2])-.27),p[2]]

// Return walls close the gap between the concrete seat and the sloped
// verge. Stop at a crossing, a sharp turn, or the end of the fill.
function wing(b,site,approach,at,p,origin,offset,u,depth){
  if(!approach)return
  const {path,road,edges}=approach
  const d=Math.sign(u)
  let prev=up(origin,depth+.003),last=ground(site,prev)
  let guard=at(p,u+d*.127,.809)
  let n=0
  for(const q of path){
    if(q.start<=offset+.36)continue
    const w=edges[d<0?0:1]-d*.034
    const top=at(q,w,.007)
    if(!site.open(top[0],top[2],.32,p,road))break
    const bottom=ground(site,top)
    const a=up(prev,-.136),c=up(top,-.136)
    b.quad(a,c,bottom,last,n%4===0?0x999d94:wall,S.concrete)
    b.quad(prev,top,c,a,edge,S.concrete)
    const lip=at(q,w+d*.048,-.142)
    b.bar(up(prev,-.152),lip,.044,edge,S.concrete,4)
    if(q.start<15){
      const rail=at(q,w+d*.14,.81)
      b.bar(up(rail,-.803),rail,.065,shadow,S.steel,4)
      b.quad(guard,rail,up(rail,-.257),up(guard,-.257),0x8c999c,S.steel)
      b.bar(up(guard,-.114),up(rail,-.114),.053,0x687777,S.steel,4)
      guard=rail
    }
    if(n%2)b.bar(up(top,-.18),bottom,.018,soffit,S.concrete,4)
    prev=top;last=bottom;n++
    if(top[1]-bottom[1]<.48)break
  }
}

// Select a cut behind the bridge joint, skewed to the actual railway.
// A square wall on the B35 in Bretten would reach into the curve at
// one corner. Test the full breadth of the wall and both return wings.
function abutment(b,site,p,at,dir,left,right,depth,width){
  if(p.x===0||p.y===0||p.x===192||p.y===192)return
  const side=Math.min(.52,(right-left)*.13)
  const l=left+side,r=right-side
  const n=Math.max(2,Math.ceil((r-l)/.53))
  const length=Math.hypot(p.nx,p.nz)
  const dx=dir*p.nz/length,dz=-dir*p.nx/length
  const point=(u,s)=>{
    const [x,y,z]=at(p,u,-depth)
    return [x+s*dx,y,z+s*dz]
  }
  const cover=point((l+r)*.5,0)
  if(cover[1]-site.ground(cover[0],cover[2])<.37)return
  const approach=site.approach(p,dir,width)
  function fits(u,s){
    for(const d of [s,s+.43,s+.86]){
      const [x,,z]=point(u,d)
      if(!site.open(x,z,.39,p,approach?.road))return false
    }
    return true
  }
  const offset=u=>{
    for(let s=0;s<4.8;s+=.24)if(fits(u,s))return s
    return Infinity
  }
  const a=offset(l),c=offset(r)
  if(!Number.isFinite(a+c))return
  let shift=0
  for(;shift<2.8;shift+=.24){
    let clear=true
    for(let i=0;i<=n;i++)if(!fits(l+(r-l)*i/n,a+(c-a)*i/n+shift)){clear=false;break}
    if(clear)break
  }
  if(shift>=2.8||Math.max(a,c)+shift>5.7)return
  const near=point(l,a+shift),far=point(r,c+shift)
  const back=point(l,a+shift+.86),outer=point(r,c+shift+.86)
  const quad=(a,c,u,v,colour)=>b.quad(a,c,u,v,colour,S.concrete)
  if(a+c+shift>.01){
    // Bridge shoes sit on a projecting seat behind the expansion joint.
    const start=point(l,0),end=point(r,0)
    quad(start,end,far,near,soffit)
    for(const [x,y] of [[start,near],[end,far]])
      quad(x,y,up(y,.18),up(x,.18),wall)
  }
  quad(near,far,outer,back,soffit)
  for(const [a,c] of [[near,back],[far,outer]]){
    quad(a,c,ground(site,c),ground(site,a),wall)
  }
  wing(b,site,approach,at,p,near,a+shift,left,depth)
  wing(b,site,approach,at,p,far,c+shift,right,depth)
  // Following the verge at short intervals keeps the wall grounded on a
  // steep cutting. Slight rebates separate the cast concrete panels.
  for(let i=0;i<n;i++){
    const a=blend(near,far,i/n),c=blend(near,far,(i+1)/n)
    const u=blend(back,outer,i/n),v=blend(back,outer,(i+1)/n)
    const x=ground(site,a),z=ground(site,c)
    quad(a,c,z,x,i%8<4?wall:0x95988e)
    quad(u,v,ground(site,v),ground(site,u),soffit)
    if(i>0&&i%4===0)b.bar(up(a,-.42),x,.018,soffit,S.concrete,4)
  }
  for(const h of [.031,.348]){
    b.bar(up(near,-h),up(far,-h),h<.1?.055:.031,h<.1?edge:shadow,S.concrete,4)
  }
}

function pier(b,site,p,at,left,right,depth){
  const mid=(left+right)*.5,w=right-left
  const base=at(p,mid,-depth)
  if(base[1]-site.ground(base[0],base[2])<2.1)return false
  const cap=clamp(w*.338,.62,5.18),radius=clamp(w*.086,.34,.86)
  // Include the cap in the clearance check. Even when the column fits,
  // a projecting corner could obstruct a trolley wire or the road below.
  const count=Math.ceil(cap*2/.54)
  for(let i=0;i<=count;i++){
    const [x,,z]=at(p,mid-cap+2*cap*i/count,0)
    if(!site.open(x,z,.72))return false
  }
  const stems=w>9.2?[mid-w*.208,mid+w*.208]:[mid]
  for(const offset of stems){
    const [x,,z]=at(p,offset,0)
    if(!site.open(x,z,radius+.18))return false
  }
  for(const offset of stems){
    const h=at(p,offset,-depth-.67)
    const foot=ground(site,h)
    if(h[1]-foot[1]<.41)return false
  }
  for(const offset of stems){
    const h=at(p,offset,-depth-.67)
    const foot=ground(site,h)
    b.bar(foot,h,radius,wall,S.concrete,10,radius*.92)
    b.bar(foot,up(foot,.49),radius+.13,soffit,S.concrete,10)
    b.bar(up(h,-.42),h,radius*.935,edge,S.concrete,10,radius*1.28)
    b.bar(up(h,-.493),up(h,-.418),radius*.961,soffit,S.concrete,10)
  }
  const len=Math.hypot(p.nx,p.nz)
  const corner=(x,h,d)=>{
    const q=at(p,mid+x,-depth-h)
    q[0]+=d*p.nz/len;q[2]-=d*p.nx/len
    return q
  }
  for(const d of [-1,1]){
    const a=corner(-cap,.075,d*.63),c=corner(cap,.075,d*.63)
    const u=corner(-cap*.87,.692,d*.54),v=corner(cap*.87,.692,d*.54)
    b.quad(a,c,v,u,edge,S.concrete)
    if(d===1)b.quad(a,corner(-cap,.075,-d*.63),corner(-cap*.87,.692,-d*.54),u,wall,S.concrete)
    for(const x of [cap*.79,-cap*.79])b.bar(corner(x,.096,d*.37),corner(x,-.012,d*.37),.138,shadow,S.rubber,6)
  }
  for(const [h,w,r] of [[.692,cap*.87,.54],[.075,cap,.63]])
    b.quad(corner(-w,h,-r),corner(w,h,-r),corner(w,h,r),corner(-w,h,r),soffit,S.concrete)
  b.quad(corner(cap,.075,-.63),corner(cap,.075,.63),corner(cap*.87,.692,.54),corner(cap*.87,.692,-.54),wall,S.concrete)
  return true
}

export function deckSupports(b,site,profiles,at,left,right,width){
  if(profiles.length<2)return
  const a=profiles[0],c=profiles.at(-1),length=c.p.start
  if(length<3.6)return
  if(a.enabled&&profiles[1].enabled)abutment(b,site,a.p,at,-1,left,right,a.depth,width)
  if(c.enabled&&profiles.at(-2).enabled)abutment(b,site,c.p,at,1,left,right,c.depth,width)
  if(length<24)return
  const bays=Math.ceil(length/32)
  let last=0
  for(let j=1;j<bays;j++){
    const s=length*j/bays
    const choices=profiles.filter(q=>q.enabled&&q.p.start>last+9&&q.p.start<length-9&&Math.abs(q.p.start-s)<10)
    choices.sort((a,b)=>Math.abs(a.p.start-s)-Math.abs(b.p.start-s))
    for(const {p,depth} of choices)if(pier(b,site,p,at,left,right,depth)){last=p.start;break}
  }
}
