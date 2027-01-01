import {streetNear,stoneWay,railInRoad,junctionRails,markedCrossings} from '../../network/street-rails.js'
import {streetGround} from '../../track/gradients.js'
import {junctionDistance} from '../../track/junction-level.js'
import areas from '../../data/junction-areas.json' with {type:'json'}
import {smooth} from '../../shared/math.js'

const size=192

// Roads and footpaths beside rails in the street share their height. The
// separate surveys of road, ground and rail differ by up to 15 cm, which
// left the paths and the track standing proud of each other.
export function fitStreetRails({ix,iz},points,terrainBacked=false){
  for(const p of points){
    if(p.fixedDrop)continue
    const ground=streetGround(ix*size+p.x,iz*size+p.y)
    if(!ground)continue
    p.level=ground.share
    if(!terrainBacked)p.drop+=(ground.drop-p.drop)*p.level
  }
}

// A street crossing the rails tilts with their gradient, or one of its edges
// would cover them.
export function streetRailCross({ix,iz},p,half){
  const edge=u=>-(streetGround(ix*size+p.x+p.nx*u,iz*size+p.y+p.nz*u)?.drop??NaN)
  const grade=(edge(half)-edge(-half))/(2*half)
  return Number.isFinite(grade)?Math.max(-.08,Math.min(.08,grade)):0
}

// Rails beside the centre line of an ordinary road lie in its outer lane.
// Widen the road where it would end between them, and ease back after it.
const verge=1.5,taper=14
// How far each edge of the road moves outwards at a place in the world.
export function railWidening(x,z,dx,dz,half){
  const rail=railInRoad(x,z,dx,dz,7,taper)
  return rail&&Math.max(0,Math.abs(rail.side)+verge-half)*smooth(1-rail.past/taper)
}
export function widenForRails({ix,iz},points,half){
  for(let i=0;i<points.length;i++){
    const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const len=Math.hypot(b.x-a.x,b.y-a.y)
    if(len<.01)continue
    const wide=railWidening(ix*size+p.x,iz*size+p.y,(b.x-a.x)/len,(b.y-a.y)/len,half)
    if(wide===undefined)continue
    p.half=half
    p.wide=wide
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

// A side street or path in another surface ends at the frontage of a street
// with rails in setts. Its mapped line runs on to the middle of that street
// and would lie across the setts as a strip. Returns the part to draw.
const frontage=5
export function endAtFrontage({ix,iz},points){
  const inside=(p,q)=>{
    const x=ix*size+p.x,z=iz*size+p.y,street=streetNear(x,z),len=Math.hypot(q.x-p.x,q.y-p.y)
    return street?.sett&&street.distance<frontage&&junctionDistance(x,z)>7&&
      Math.abs(((q.x-p.x)*street.dx+(q.y-p.y)*street.dz)/len)<.7
  }
  let a=0,b=points.length-1
  while(a<b&&inside(points[a],points[a+1]))a++
  while(b>a&&inside(points[b],points[b-1]))b--
  if(!a&&b===points.length-1)return points
  const part=points.slice(a,b+1)
  if(a&&part.length)part[0].square=true
  if(b<points.length-1&&part.length)part.at(-1).square=true
  return part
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

// The carriageway carries on between the tracks and lanes of a junction.
// Beside the rails it follows them, scripts/build-junction-areas.mjs finds
// the gaps enclosed by tracks and roads. It lies on the levelled terrain in
// the colour of the road, just below it and above mapped paths and islands.
const cells=new Map()
for(const [x,z,width,depth] of areas.rects){
  const x0=x*areas.scale,z0=z*areas.scale,x1=x0+width*areas.scale,z1=z0+depth*areas.scale
  for(let a=Math.floor(x0/size);a*size<x1;a++)for(let b=Math.floor(z0/size);b*size<z1;b++){
    const key=a+','+b
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push([Math.max(x0-a*size,0),Math.max(z0-b*size,0),Math.min(x1-a*size,size),Math.min(z1-b*size,size)])
  }
}
const corridor=3.6,layer=.030
export function junctionGround({b,cover,drop,ix,iz},color,surface){
  const at=(x,z)=>[x,layer-(drop?.(x,z)||0),z]
  const put=(p,q,r,s)=>{
    cover.layer(.0145).quad(...[p,q,r,s].map(([x,z])=>[x,.0145,z]),color,surface)
    b.quad(at(...p),at(...q),at(...r),at(...s),color,surface)
  }
  for(const {x,z,dx,dz,len} of junctionRails){
    const p=(s,u)=>[x-ix*size+dx*s-dz*u,z-iz*size+dz*s+dx*u]
    // The tile that holds the middle draws the whole piece.
    const n=Math.max(1,Math.ceil((len+1)/2))
    for(let i=0;i<n;i++){
      const from=-.5+(len+1)*i/n,to=-.5+(len+1)*(i+1)/n,[mx,mz]=p((from+to)/2,0)
      if(mx<0||mz<0||mx>=size||mz>=size)continue
      for(let u=-corridor;u<corridor-.01;u+=corridor/2)
        put(p(from,u),p(from,u+corridor/2),p(to,u+corridor/2),p(to,u))
    }
  }
  for(const [x0,z0,x1,z1] of cells.get(ix+','+iz)||[]){
    const n=Math.ceil((x1-x0)/2),m=Math.ceil((z1-z0)/2)
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const a=x0+(x1-x0)*i/n,c=x0+(x1-x0)*(i+1)/n,d=z0+(z1-z0)*j/m,e=z0+(z1-z0)*(j+1)/m
      put([a,d],[a,e],[c,e],[c,d])
    }
  }
}
// Cycle lanes and kerbs end where they enter a junction with rails, lane
// markings only at the rails themselves.
export const insideJunction=({ix,iz},x,z,reach=7)=>junctionDistance(ix*size+x,iz*size+z)<reach
