import { S } from '../../rendering/geometry.js'
import { deckStreets } from '../roads/road-decks-layout.js'
import { getRailGraph } from '../../network/sidetracks-graph.js'
import { roadTunnelPortalAt } from '../roads/road-tunnels-profile.js'

// Two nearby streets on different levels can leave only one DGM cell
// between them. Follow the lower kerb with a retaining face, instead of
// letting the diagonal of each raster cell show through the bank.
function section(ctx,p,side,rim){
  if(p.fixedDrop||p.roadTunnelEnd)return
  const dx=p.nx*side,dz=p.nz*side,x=p.x+rim*dx,z=p.y+rim*dz
  const h=.025-p.drop+p.cross*side*rim
  if(h+ctx.drop(x+4*dx,z+4*dz)<1.9)return
  const X=x+ctx.ix*192,Z=z+ctx.iz*192
  let gap=Infinity,low
  for(const s of deckStreets(ctx.ix,ctx.iz)){
    if(s.raised||s.street.kind>34)continue
    const u=s.x-X,v=s.z-Z
    const t=-u*s.dx-v*s.dz
    if(t<-.5||t>s.length+.5)continue
    const parallel=dz*s.dx-dx*s.dz
    if(Math.abs(parallel)<.91)continue
    const d=(v*s.dx-u*s.dz)/parallel
    if(d<=0||d>14)continue
    const g=d+(parallel>0?s.left:s.right)/parallel
    if(g>=gap)continue
    gap=g
    low=-ctx.drop(x+d*dx,z+d*dz)
  }
  if(gap<1.6||gap>8||h-low<2||h-low>9) return
  const w=Math.min(gap-1,4.7)
  const a=X+w*dx,b=Z+w*dz
  if(roadTunnelPortalAt(a,b,3)||getRailGraph().nearby(a,b,4).length)return
  const point=(d,y)=>[x+d*dx,y,z+d*dz]
  return {inner:point(0,h),top:point(w,h),base:point(w,low-.35),cap:point(w,h+.095),
    back:point(w-.35,h+.095),post:point(.3,h),rail:point(.3,h+.8)}
}

export function retainingWalls(ctx,points,radius,flags){
  for(const side of [-1,1]){
    const rim=radius+((flags&(side<0?8:16))?1.95:.064)
    let prev,span=0
    const {b}=ctx
    for(const p of points){
      const cur=section(ctx,p,side,rim)
      if(prev&&cur&&Math.hypot(cur.top[0]-prev.top[0],cur.top[2]-prev.top[2])<3.6){
        const face=(a,c,color)=>b.quad(prev[a],prev[c],cur[c],cur[a],color,S.concrete)
        face('inner','top',0x979387)
        face('base','cap',0x827c73)
        face('cap','back',0xc6beb1)
        b.bar(prev.rail,cur.rail,.06,0x939597,S.steel,5)
        if(!span)b.bar(prev.post,prev.rail,.051,0x636869,S.steel,5)
        b.bar(cur.post,cur.rail,.051,0x636869,S.steel,5)
        span++
      }else span=0
      prev=cur
    }
  }
}
