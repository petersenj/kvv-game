import { tileCuttings,crossingProfile } from './road-tunnels-profile.js'
import { ebertStairsCut } from './ebert-stairs.js'
import { elevationNear } from '../../track/gradients.js'
import { hallCut } from './schwarzwald-underpass.js'

// Cut only the DGM triangles that intersect the open volume of a passage.
// An upper railway and the earth over an intact ceiling remain in place.
// Work in the road's own frame so a diagonal portal need not clear an
// entire grid square beyond either end of the opening.
export function roadTunnelCut(grid,origin,n,cut){
  cut=ebertStairsCut(origin,n,cut)
  const crossings=tileCuttings(origin.x/192,origin.z/192)
  if(!crossings)return cut
  function section(a,b,left,right,clearance,begin=0){
    const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)
    if(l<.01)return
    const u=dx/l,v=dz/l,grade=(b.y-a.y)/l
    const margin=Math.max(-left,right)+begin+.12
    const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-margin-origin.x)/2))
    const z0=Math.max(0,Math.floor((Math.min(a.z,b.z)-margin-origin.z)/2))
    const x1=Math.min(n-2,Math.floor((Math.max(a.x,b.x)+margin-origin.x)/2))
    const z1=Math.min(n-2,Math.floor((Math.max(a.z,b.z)+margin-origin.z)/2))
    const base=origin.y-a.y
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const i=z*n+x
      const p=origin.x+2*x-a.x,q=origin.z+2*z-a.z
      const s=p*u+q*v,c=q*u-p*v
      const su=s+2*u,sv=s+2*v,cu=c-2*v,cv=c+2*u
      const h1=base-grid[i+1]*.05-su*grade,h2=base-grid[i+n]*.05-sv*grade
      for(let j=0;j<2;j++){
        const d=s+j*2*(u+v),side=c+j*2*(u-v)
        if(Math.max(d,su,sv)<-begin-.012||Math.min(d,su,sv)>l+.012)continue
        if(Math.max(side,cu,cv)<left||Math.min(side,cu,cv)>right)continue
        const h=base-grid[i+j*(n+1)]*.05-d*grade
        if(Math.max(h,h1,h2)<.004||Math.min(h,h1,h2)>clearance)continue
        if(cut?.[2*i+j])continue
        // A 2 m DGM cell can straddle the stairwell and the track
        // beside it. Preserve an intact track bed at the upper level.
        const offset=j?4/3:2/3
        const surface=origin.y-(grid[i+1]+grid[i+n]+grid[i+j*(n+1)])/60
        const rail=11.50+elevationNear(origin.x+2*x+offset,origin.z+2*z+offset,0,0,1.56,Infinity)
        if(Math.abs(rail-surface)<.42)continue
        if(!cut)cut=new Uint8Array((n-1)*n*2)
        cut[2*i+j]=1
      }
    }
  }
  for(const record of crossings){
    const {rows,approaches,height,enclosed,ends}=crossingProfile(record)
    if(enclosed||record.pavementOf||record.hall)continue
    for(let i=1;i<rows.length;i++)
      section(rows[i-1],rows[i],record.left,record.right,height+.016)
    for(const [end,path]of approaches.entries()){
      // The approach normal points away from the tunnel at either end.
      const left=end?record.left:-record.right,right=end?record.right:-record.left
      const landing=ends[end]?.landing,ramp=ends[end]?.ramp
      for(let i=1;i<path.length;i++){
        if(!ramp&&path[i-1].s>13.5&&!(record.stairs&(1<<end)))break
        const stair=landing||record.stairs&(1<<end)
        section(path[i-1],path[i],left,right,ramp?6.2:stair?height+2.42:height+.52,i===1?landing?.reach:0)
      }
    }
  }
  return hallCut(grid,origin,n,cut)
}
