// The eastbound carriageway beside Poststraße platform 2. West of the fence
// the platform is no more than its kerb: the asphalt climbs gently to the
// boarding height and then runs on almost level with it, so the rear doors
// of a coupled train open onto the street. The height survey is flat here.
// Kerb and street axis © OpenStreetMap contributors, 2026-12-25, ODbL 1.0
// (ways 150386191, 236852540, 134585272 and 128632586). The gradients at
// both ends are estimated from street-level views.
import {smooth} from '../../shared/math.js'

const axis=[[303.5,942.8],[352.9,924.9],[369.7,919.9],[384,914.6],[399.3,908.9],[418.7,901.5]]
// Boarding edge, west to east.
export const kerb=[[330.1,930.5],[407.2,901]]
// Depth of the paving behind the boarding edge, by x.
export const narrow=.3
const full={from:350,to:360}
export const platformDepth=(x,width)=>narrow+(width-narrow)*Math.max(0,Math.min(1,(x-full.from)/(full.to-full.from)))
export const wideFrom=full.to

// From the usual street level up to 4 cm below the platform at 11.91 m.
const rise=.536
export const poststrasseRise=x=>rise*smooth((x-304)/28)*smooth((408-x)/26)

// Metres to the right of the axis, seen in the direction of travel.
function lateral(x,z){
  let best=Infinity,side=0
  for(let i=1;i<axis.length;i++){
    const [a,b]=axis[i-1],dx=axis[i][0]-a,dz=axis[i][1]-b,l=Math.hypot(dx,dz)
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(l*l)))
    const d=Math.hypot(x-a-t*dx,z-b-t*dz)
    if(d<best){best=d;side=((z-b)*dx-(x-a)*dz)/l}
  }
  return Math.abs(side)<best-.01?Math.sign(side)*best:side
}
const inside=(x,z)=>x>304&&x<408&&z>890&&z<965

// Both tiles share the carriageway. It meets their seam at the same height.
export function fitPoststrasse({ix,iz},points,kind){
  if(iz!==4||ix<1||ix>2||kind!==33)return
  for(const p of points){
    const x=ix*192+p.x,z=iz*192+p.y
    if(!inside(x,z)||Math.abs(lateral(x,z))>1)continue
    p.drop-=poststrasseRise(x)
    p.fixedDrop=true
    p.poststrasse=true
  }
}

// Raise the pavement and the plots behind it with the street. The tracks on
// the other side keep their level. A little below the asphalt, the coarse
// ground cannot show through it.
export function poststrasseGround(grid,ix,iz,n){
  if(iz!==4||ix<1||ix>2)return
  const plane=n*n
  for(let k=0;k<n;k++)for(let j=0;j<n;j++){
    const x=ix*192+2*j,z=iz*192+2*k
    if(!inside(x,z))continue
    const h=poststrasseRise(x)
    if(h<.02)continue
    const v=lateral(x,z),south=smooth((15-v)/10)
    grid[k*n+j]-=Math.floor(h*south*smooth((v+2.4)/2.4)/.05)
    if(grid.length>plane)grid[plane+k*n+j]-=Math.round(h*south*smooth((v+4.4)/1.8)/.05)
  }
}

// Asphalt between the lane and the platform, and the kerb down to the rails
// where the street stands above them.
export function poststrasseEdge({b,ix,iz},points,r,at,y,color,surface){
  const [[a,c],[u,v]]=kerb,l=Math.hypot(u-a,v-c),dx=(u-a)/l,dz=(v-c)/l
  let prev
  for(const p of points){
    if(!p.poststrasse){prev=null;continue}
    const x=ix*192+p.x,z=iz*192+p.y
    const along=(x-a)*dx+(z-c)*dz,back=(z-c)*dx-(x-a)*dz
    // Continue the narrow kerb line down to the foot of the ramp.
    const reach=Math.max(r,back-platformDepth(a+along*dx,1.8)+.05)
    const lane=at(p,-r,y),edge=at(p,along>l?-r:-Math.min(reach,r+1.6),y)
    const row={lane,edge,foot:[edge[0],-.09,edge[2]]}
    if(prev){
      if(prev.edge!==prev.lane)b.quad(prev.edge,prev.lane,row.lane,row.edge,color,surface)
      b.quad(prev.foot,prev.edge,row.edge,row.foot,0x9c9d98,surface)
    }
    prev=row
  }
}
