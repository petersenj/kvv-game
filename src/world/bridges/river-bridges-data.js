import { clampToStart as clamp } from '../../shared/math.js'
import survey from '../../data/river-bridges-data.json' with {type:'json'}

// Independent of route index and direction, including when a switch
// directs the train onto a neighbouring track using the same structure.
const grid=new Map()
const cell=x=>Math.floor(x/128)
const key=(x,z)=>cell(x)*65536+cell(z)

export function bridgePath(points){
  const chain=[0]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1]
    chain.push(chain.at(-1)+Math.hypot(points[i][0]-x,points[i][1]-z))
  }
  const length=chain.at(-1)
  function sample(s){
    let j=1
    while(j<chain.length-1&&chain[j]<s)j++
    const a=points[j-1],v=points[j],t=(s-chain[j-1])/(chain[j]-chain[j-1])
    return [a[0]+t*(v[0]-a[0]),a[1]+t*(v[1]-a[1])]
  }
  function frame(s){
    const [x,z]=sample(s),a=sample(s-2),b=sample(s+2)
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
    return {s,x,z,b:dx/l,c:-dz/l}
  }
  function project(x,z){
    let best=Infinity,s=0,cross=0
    for(let i=1;i<chain.length;i++){
      const [u,v]=points[i-1],dx=points[i][0]-u,dz=points[i][1]-v
      const t=((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)
      const k=clamp(t,0,1)
      const dist=(x-u-dx*k)**2+(z-v-dz*k)**2
      if(dist>=best)continue
      best=dist
      const len=chain[i]-chain[i-1]
      s=chain[i-1]+((i===1&&t<0||i===chain.length-1&&t>1)?t:k)*len
      cross=((z-v)*dx-(x-u)*dz)/len
    }
    return {s,cross,depth:Math.min(s,length-s),distance:Math.sqrt(best)}
  }
  return {length,sample,frame,project}
}

function prepare(row){
  const span={...row,...bridgePath(row.axis)}
  // Daxlanden Altrheinbrücke. The OSM rails have no deck polygon.
  // Leave the northern platform and the metre-wide walk beside it
  // inside the railing. Do not widen the separate southern road.
  if(row.ways[0]===162990538&&!row.decks){
    span.northPath=true
    span.outline=row.outline.map(([x,z])=>{
      const {s,cross}=span.project(x,z)
      const f=span.frame(s)
      return cross<0?[x-1.5*f.c,z-1.5*f.b]:[x,z]
    })
  }
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity,width=row.half
  for(const [x,z]of span.outline){
    x0=Math.min(x,x0);x1=Math.max(x,x1)
    z0=Math.min(z,z0);z1=Math.max(z,z1)
    width=Math.max(width,Math.abs(span.project(x,z).cross))
  }
  Object.assign(span,{x0,x1,z0,z1,width})
  for(let i=cell(x0-80);i<=cell(x1+80);i++)for(let j=cell(z0-80);j<=cell(z1+80);j++){
    const k=i*65536+j
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(span)
  }
  return span
}

export const riverBridges=survey.bridges.map(prepare)

// Inclusion in the actual (possibly skew) deck polygon, optionally expanded
// or inset by a distance in metres. Include the border at zero margin.
function contains(span,x,z,margin){
  const {x0,x1,z0,z1,outline}=span
  if(x<x0-margin||x>x1+margin||z<z0-margin||z>z1+margin)return false
  let inside=false
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const [a,b]=outline[j],[u,v]=outline[i],dx=u-a,dz=v-b
    if((b>z)!==(v>z)&&x<a+dx*(z-b)/dz)inside=!inside
    const l=dx*dx+dz*dz
    const t=l?clamp(((x-a)*dx+(z-b)*dz)/l,0,1):0
    if((x-a-t*dx)**2+(z-b-t*dz)**2<=margin*margin+1e-10)return margin>=0
  }
  return inside
}

export function riverBridgeAt(x,z,margin=0){
  const spans=margin>80?riverBridges:grid.get(key(x,z))
  if(spans)for(const span of spans)if(contains(span,x,z,margin))return true
  return false
}

// Signed longitudinal distance to an abutment. Negative for up to 64 m
// along an approaching track, -Infinity outside the bridge corridor.
export function riverBridgeDepth(x,z){
  const spans=grid.get(key(x,z))
  let depth=-Infinity
  if(spans)for(const span of spans){
    const q=span.project(x,z)
    if(q.depth< -64||Math.abs(q.cross)>span.width+Math.max(0,-q.depth)*.05)continue
    if(q.depth>=0&&!contains(span,x,z,.17))continue
    depth=Math.max(depth,q.depth)
  }
  return depth
}
