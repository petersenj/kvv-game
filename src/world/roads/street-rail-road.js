import {streetNear,stoneWay,railInRoad,junctionRails} from '../../network/street-rails.js'
import {elevationNear} from '../../track/gradients.js'
import {smooth} from '../../shared/math.js'

const size=192
// Paving beside the rails is 4.1 cm above their datum of 11.5 m, the road
// 3.4 cm above 11.3 m. Keep the road a centimetre lower to avoid flicker.
const flush=11.5+.041-.01-(11.3+.034)
// Full width of the street that is level with the rails, and its margin.
const level=4.5,margin=7

// Roads and footpaths beside rails in the street share their height. The
// separate surveys of road, ground and rail differ by up to 15 cm, which
// left the paths and the track standing proud of each other.
export function fitStreetRails({ix,iz},points){
  for(const p of points){
    if(p.fixedDrop)continue
    const x=ix*size+p.x,z=iz*size+p.y,street=streetNear(x,z)
    if(!street||street.distance>=level+margin)continue
    const h=elevationNear(x,z,street.dx,street.dz,level+margin+4,NaN)
    if(!Number.isFinite(h))continue
    p.level=smooth((level+margin-street.distance)/margin)
    p.drop+=(-flush-h-p.drop)*p.level
  }
}

// Rails beside the centre line of an ordinary road lie in its outer lane.
// Widen the road where it would end between them, and ease back after it.
export function widenForRails({ix,iz},points,half){
  const verge=1.5,taper=14
  for(let i=0;i<points.length;i++){
    const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const len=Math.hypot(b.x-a.x,b.y-a.y)
    if(len<.01)continue
    const rail=railInRoad(ix*size+p.x,iz*size+p.y,(b.x-a.x)/len,(b.y-a.y)/len,7,taper)
    if(!rail)continue
    p.half=half
    p.wide=Math.max(0,Math.abs(rail.side)+verge-half)*smooth(1-rail.past/taper)
  }
}

// The stone a street or path is paved with, and whether rails lie in it.
// Undefined for every other surface.
export function stoneStreet({ix,iz},points){
  const n=points.length-1,a=points[0],b=points[n]
  if(Math.hypot(b.x-a.x,b.y-a.y)<.3)return
  // Step inside the way, its ends touch the next street.
  const votes={},samples=[.15,.5,.85]
  let rails=0
  for(const t of samples){
    const k=Math.min(n-1,Math.floor(t*n)),p=points[k],q=points[k+1],f=t*n-k
    const len=Math.hypot(q.x-p.x,q.y-p.y)
    if(len<.01)continue
    const dx=(q.x-p.x)/len,dz=(q.y-p.y)/len
    const x=ix*size+p.x+(q.x-p.x)*f,z=iz*size+p.y+(q.y-p.y)*f
    const street=streetNear(x,z)
    if(street?.sett&&street.distance===0&&Math.abs(dx*street.dx+dz*street.dz)>.8){
      rails++
      votes.sett=(votes.sett||0)+1
      continue
    }
    const surface=stoneWay(x,z,dx,dz)
    if(surface)votes[surface]=(votes[surface]||0)+1
  }
  const surface=Object.keys(votes).find(s=>votes[s]>1)
  return surface&&{surface,rails:rails>1}
}

// The ground between the tracks and lanes of a junction, below all of them.
export function junctionGround({cover,ix,iz},color,surface){
  const half=4.2,y=.0145
  for(const {x,z,dx,dz,len} of junctionRails){
    const p=(s,u)=>[x-ix*size+dx*s-dz*u,y,z-iz*size+dz*s+dx*u]
    const ring=[p(-1,-half),p(-1,half),p(len+1,half),p(len+1,-half)]
    if(ring.every(q=>q[0]<0)||ring.every(q=>q[0]>size)||ring.every(q=>q[2]<0)||ring.every(q=>q[2]>size))continue
    cover.layer(y).quad(...ring,color,surface)
  }
}
