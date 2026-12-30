import {streetNear,stoneWay,railInRoad,junctionRails,markedCrossings} from '../../network/street-rails.js'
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
    const h=elevationNear(x,z,0,0,level+margin+4,NaN)
    if(!Number.isFinite(h))continue
    p.level=smooth((level+margin-street.distance)/margin)
    p.drop+=(-flush-h-p.drop)*p.level
  }
}

// A street crossing the rails tilts with their gradient, or one of its edges
// would cover them.
export function streetRailCross({ix,iz},p,half){
  const edge=u=>elevationNear(ix*size+p.x+p.nx*u,iz*size+p.y+p.nz*u,0,0,level+margin+4,NaN)
  const grade=(edge(half)-edge(-half))/(2*half)
  return Number.isFinite(grade)?Math.max(-.08,Math.min(.08,grade)):0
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

// The marked crossings on a road, to draw once all objects of the tile are
// known. The mark lies at the mapped node, across the road drawn there.
export function findCrossings(ctx,points,half){
  const {ix,iz}=ctx,found=ctx.crossings??=new Map()
  for(const mark of markedCrossings){
    const x=mark.x-ix*size,z=mark.z-iz*size
    if(x<0||z<0||x>=size||z>=size)continue
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
      if(len<.01)continue
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.y)*dz)/len**2))
      const distance=Math.hypot(a.x+t*dx-x,a.y+t*dz-z)
      if(distance>=(found.get(mark.id)?.distance??1.2))continue
      const blend=k=>(a[k]||0)*(1-t)+(b[k]||0)*t
      const drop=blend('drop'),cross=blend('cross'),grade=((b.drop||0)-(a.drop||0))/len,ux=dx/len,uz=dz/len
      found.set(mark.id,{distance,x,z,zebra:mark.zebra,width:2*half,
        point:(u,y,v)=>[x+u*ux-v*uz,y-drop-u*grade+v*cross,z+u*uz+v*ux]})
    }
  }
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
