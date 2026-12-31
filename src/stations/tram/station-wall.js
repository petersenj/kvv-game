import { walls } from '../../world/track-walls-data.js'

// A platform in front of a wall between two railways ends at that wall. Its
// mapped rectangle does not follow the bends and recesses of the wall.
const step=.25,reach=3.2,tail=.66
// From the axis of the wall to its face, and to the posts standing out of it.
const face=.1,clearance=.24

// Distance from the platform edge to the wall, in steps along the platform.
export function platformWall(track,stop,dir,single,edge,width,minZ,maxZ,limit){
  const start=minZ-9,count=Math.ceil((maxZ-minZ+18)/step)+1
  const near=walls.filter(({points})=>points.some(([x,z])=>{
    const f=track.frame(stop.pos)
    return Math.hypot(x-f.x,z-f.z)<250
  }))
  if(!near.length)return null
  const wall=new Float64Array(count).fill(Infinity)
  for(let i=0;i<count;i++){
    const s=stop.pos-start-i*step,f=track.frame(s)
    const gap=dir===1||single?0:2*(f.offset??track.railOffset(s))
    for(const {points}of near)for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],dx=points[j][0]-x,dz=points[j][1]-z,den=dx*f.b-dz*f.c
      if(Math.abs(den)<.001)continue
      const t=((z-f.z)*f.c-(x-f.x)*f.b)/den
      if(t<0||t>1)continue
      const lateral=((x+t*dx-f.x)*f.c+(z+t*dz-f.z)*f.b+gap)*dir-edge
      if(lateral>1.3&&lateral<width+reach)wall[i]=Math.min(wall[i],lateral)
    }
  }
  if(!wall.some(Number.isFinite))return null
  // Everything on the platform keeps in front of the wall. Around a recess
  // the furniture changes over gradually, while the paving fills the corner.
  const room=Float64Array.from(wall,(d,i)=>{
    // The end of a wall is as thick as the wall and reaches past its corner.
    const near=Math.min(d,wall[i-1]??d,wall[i+1]??d)
    const free=Number.isFinite(near)?near-clearance:width,most=limit?.(start+i*step)??width
    return most<width-.01?Math.min(free,most):free
  })
  for(let i=1;i<count;i++)room[i]=Math.min(room[i],room[i-1]+1.5*step)
  for(let i=count-2;i>=0;i--)room[i]=Math.min(room[i],room[i+1]+1.5*step)
  const at=z=>{
    const f=Math.max(0,Math.min(count-1.0001,(z-start)/step)),i=Math.floor(f)
    return room[i]+(room[i+1]-room[i])*(f-i)
  }
  return {
    // True if the wall runs straight on behind a sign of this half width.
    level(z,half){
      const w=at(z)
      for(let d=-half;d<=half;d+=step)if(Math.abs(at(z+d)-w)>.15)return false
      return true
    },
    // Keep the kerb and the guidance strip, and shift the rear with the wall.
    // Only the plain paving between them is stretched or compressed.
    fit(local,z){
      const u=local-edge,w=at(z)
      if(u<=0)return local
      const front=Math.max(.2,Math.min(1.1,w-tail,width-tail-.2)),back=width-tail
      if(u<=front)return local
      if(u>=back)return edge+u-width+w
      return edge+front+(u-front)*(w-tail-front)/(back-front)
    },
    // Paving left between the shifted rear edge and the face of the wall.
    strips(from,to){
      const list=[]
      for(let i=1;i<count;i++){
        const a=start+(i-1)*step,c=a+step
        if(a<from||c>to||!Number.isFinite(wall[i-1])||!Number.isFinite(wall[i]))continue
        list.push({a,c,first:wall[i-1]-face-room[i-1],last:wall[i]-face-room[i]})
      }
      return list
    }
  }
}
