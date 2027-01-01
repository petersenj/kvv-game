import { Batch } from '../rendering/geometry.js'
import { elevationNear } from '../track/gradients.js'

// A rigid carriage can swing out on a tight corner. Recess just the edge
// and its tactile paving through the swept door area, leaving the back of
// the platform and the waiting area on their surveyed alignment.
export function platformRecess(track,stop,edge,doorOffsets) {
  const radii=[]
  const angle=track.frame(stop.pos).a
  const offset=track.railOffset?.(stop.pos)??1.875
  for(let d=-88;d<=8;d+=4){
    // At a merge the track can move sideways even on a straight alignment.
    const shift=(track.railOffset?.(stop.pos+d)??1.875)-offset
    if(Math.abs(shift)<.035&&Math.cos(track.frame(stop.pos+d).a-angle)>.9998)continue
    for(const delta of [-15,-11,-7,-4,0,4,7]){
      for(const door of doorOffsets(track,stop.pos+delta)){
        const margin=1.285+door.x+.046-edge
        if(margin>.005)radii.push({z:door.z-delta,extra:Math.min(.62,margin)})
      }
    }
    break
  }
  if(!radii.length)return null
  return (x,z)=>{
    if(x<edge-.035||x>edge+1.89)return 0
    let widen=0
    for(const {z:mid,extra} of radii){
      const t=Math.max(0,Math.min(1,(7.75-Math.abs(z-mid))*.2))
      widen=Math.max(widen,extra*t*t*(3-2*t))
    }
    return widen*Math.min(1,(edge+1.89-x)/1.8)
  }
}

// The station origin is the driver's stopping point. A positive local Z lies
// behind the cab. Sample the same metre chain and tangents as the rails, then
// express the frames relative to the stop so Float32 vertices stay precise.
export function stationFrame(track,stop,height=()=>0,recess=null,separation=0,fit=null,base=track.frame(stop.pos)) {
  const start=-160,end=stop.id==='k4494'?208:180
  const frames=[]
  for(let z=start;z<=end;z++){
    const f=track.frame(stop.pos-z)
    const offset=track.railOffset?.(stop.pos-z)??1.875
    const dx=f.x-base.x-offset*f.c,dz=f.z-base.z-offset*f.b
    const a=f.a-base.a
    const previous=frames.at(-1)
    if(previous)previous.turn=Math.atan2(Math.sin(a-previous.a),Math.cos(a-previous.a))
    frames.push({x:dx*base.c+dz*base.b,z:dz*base.c-dx*base.b,y:f.y-base.y,a,offset})
  }
  // Heading interpolation has to follow Track.frame even for a fractional
  // position across the -π / +π boundary. Reuse a sample for coplanar faces.
  let lastZ=NaN,u,v,level,pitch,s,c,yaw,offset
  function sample(z){
    if(z===lastZ)return
    lastZ=z
    const index=Math.max(start,Math.min(end-1,Math.floor(z))),t=z-index
    const a=frames[index-start],b=frames[index-start+1]
    u=a.x+(b.x-a.x)*t
    v=a.z+(b.z-a.z)*t
    level=a.y+(b.y-a.y)*t
    pitch=-Math.atan(b.y-a.y)
    offset=a.offset===b.offset?a.offset:track.railOffset(stop.pos-z)
    yaw=a.a+a.turn*t
    c=Math.cos(yaw);s=Math.sin(yaw)
  }
  // The left platform is built relative to the other rail at the stop.
  // Follow that rail as the space between tracks widens or tapers out.
  const lateral=x=>separation&&x<-separation*.5?x+separation-offset:x+offset
  const along=fit?.along
  function project(x,z,rotation=0,y=0) {
    const nominal=z
    if(along)z=along(x,z)
    sample(z)
    const width=lateral(fit?fit(x,z):x)
    return {x:u+width*c,z:v+width*s,y:level+height(x,nominal,y),rise:level,pitch,
      yaw:rotation-yaw+(Math.abs(Math.sin(rotation))>.5?fit?.turn?.(x,z)??0:0)}
  }
  // Surveyed objects outside the main deck already have world X/Z. Project
  // them onto the same smoothed centreline without moving them sideways.
  // Where a branch leaves the stop, blend onto its own railway gradient.
  function surfaceAt(x,z,dx=0,dz=0){
    if(base.level==null)return 0
    const east=x-base.x,south=z-base.z
    const w=east*base.c+south*base.b,d=south*base.c-east*base.b
    let best=Infinity,at=0
    for(let i=0;i<frames.length;i+=9){
      const f=frames[i],r=(w-f.x)**2+(d-f.z)**2
      if(r<best){best=r;at=i}
    }
    let h=frames[at].y,tangent=frames[at]
    const until=Math.min(frames.length-1,at+10)
    for(let i=Math.max(0,at-10);i<until;i++){
      const a=frames[i],b=frames[i+1],m=b.x-a.x,n=b.z-a.z
      const t=Math.max(0,Math.min(1,((w-a.x)*m+(d-a.z)*n)/Math.max(.001,m*m+n*n)))
      const r=(w-a.x-t*m)**2+(d-a.z-t*n)**2
      if(r>=best)continue
      best=r;h=a.y+t*(b.y-a.y);tangent=a
    }
    const distance=Math.sqrt(best)
    let weight=(distance-6)/9
    if(dx||dz){
      // Outside the common formation a diverging rail can already be
      // climbing, even a few metres from the main line (Lameyplatz).
      const a=base.a+tangent.a
      const cross=Math.abs(dx*Math.cos(a)+dz*Math.sin(a))
      weight=Math.max(weight,(distance-tangent.offset-.25)*cross)
    }
    if(weight<=0)return h
    const anchor=base.y-base.level
    const remote=elevationNear(x,z,dx,dz,10,anchor+h)-anchor
    const t=Math.min(1,weight)
    return h+(remote-h)*t*t*(3-2*t)
  }
  // Apply once to the static batches before normals are computed. Signs and
  // people are rigid, so they use the frame at their anchor instead.
  function bend(vertices,heightAt=height){
    for(let i=0;i<vertices.length;i+=3) {
      const x=vertices[i],nominal=vertices[i+2]
      const z=along?along(x,nominal):nominal
      sample(z)
      const width=lateral(fit?fit(x,z):x)+(recess?recess(x,z):0)
      vertices[i]=u+width*c
      vertices[i+1]+=level+heightAt(x,nominal,vertices[i+1])
      vertices[i+2]=v+width*s
    }
  }
  return {project,bend,surfaceAt}
}

// Split longitudinal faces at a common spacing. Using shared endpoints on
// platform, edging and tactile stripes avoids openings on the inside of a bend.
export class StationBatch extends Batch {
  constructor(frame){super();this.frame=frame}
  // An intersecting street or a siding has a separate alignment. Join its
  // surveyed local vertices to the station after bending the platform faces.
  rigid(){
    return this.fixed??=new Batch()
  }
  // Neighbouring curved platforms can have their own sampling frame.
  // Bake each once and append them to the shared station draw call.
  appendTo(target){
    this.frame.bend(this.p)
    const b=target.rigid(),offset=b.p.length/3
    for(const n of this.p)b.p.push(n)
    for(const n of this.attr)b.attr.push(n)
    for(const index of this.idx)b.idx.push(index+offset)
  }
  quad(a,b,c,d,color,material=0) {
    const span=c[2]-a[2]
    if(Math.abs(span)<=2.01)return super.quad(a,b,c,d,color,material)
    if(a[2]===d[2]&&b[2]===c[2])return this.quad(d,a,b,c,color,material)
    if(a[2]!==b[2]||c[2]!==d[2])return super.quad(a,b,c,d,color,material)
    const count=Math.ceil(Math.abs(span)/2)
    const lerp=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t]
    let p=a,q=b
    for(let i=1;i<=count;i++){
      const r=lerp(b,c,i/count),s=lerp(a,d,i/count)
      super.quad(p,q,r,s,color,material)
      p=s;q=r
    }
  }
  *meshSteps(material,parent) {
    this.frame.bend(this.p)
    yield
    if(this.fixed){
      const base=this.p.length/3
      for(const value of this.fixed.p)this.p.push(value)
      for(const value of this.fixed.attr)this.attr.push(value)
      for(const index of this.fixed.idx)this.idx.push(index+base)
    }
    return yield* super.meshSteps(material,parent)
  }
}
