import {roadPoint} from './traffic-roads.js'
import {wheelOffset} from './traffic-vehicles.js'
import {laneSurface} from './street-tracks.js'
import {rueppurrerLift} from '../roads/rueppurrer-strasse.js'

const limit=(v,m)=>Math.min(m,Math.max(-m,v))
const left={},right={},middle={}

// Find the two contact patches independently. Unlike a fitted tangent at
// the vehicle centre this also follows a crest between the axles of a bus.
function axleContact(car,z,out){
  const {x,z:worldZ,dx,dz,spec}=car
  const u=x-z*dx,v=worldZ-z*dz
  if(car.lane?.shared){
    out.height=laneSurface(car.lane,u,v,dx,dz,roadPoint(u,v,dx,dz,out).height)
    out.bank=0
    return
  }
  roadPoint(u,v,dx,dz,out)
  if(car.dist<93||!out.mapped){
    const r=wheelOffset(spec)
    roadPoint(u+r*dz,v-r*dx,dx,dz,left)
    roadPoint(u-r*dz,v+r*dx,dx,dz,right)
    // At a skew junction an outer tyre can extend beyond the pavement.
    // Keep that axle on the current span instead of picking up the road
    // beneath it, or a discontinuity at the edge of a terrain tile.
    if((!out.mapped||left.mapped&&right.mapped)&&
       Math.abs(left.height-out.height)<.21&&Math.abs(right.height-out.height)<.21){
      out.height=(left.height+right.height)*.5
      out.bank=(right.height-left.height)/(2*r)
    }
  }
  out.bank=limit(out.bank,.135)
  out.height+=rueppurrerLift(u,v)
}

export function roadPose(car){
  const pose=car.chassis??={front:{},rear:{}}
  const {front,rear}=pose
  const [a,b]=car.spec.axles
  axleContact(car,a,front)
  axleContact(car,b,rear)
  let slope=(rear.height-front.height)/(b-a)
  let height=front.height-a*slope
  if(Math.abs(slope)>.27){
    // Two different traffic levels can meet in the plan at a tile seam.
    // A real vehicle cannot balance its front and rear on different roads.
    roadPoint(car.x,car.z,car.dx,car.dz,middle)
    slope=limit(-middle.slope,.27)
    height=middle.height
    front.height=height+a*slope
    rear.height=height+b*slope
    front.bank=rear.bank=limit(middle.bank,.135)
  }
  pose.height=height
  pose.pitch=-Math.atan(slope)
  pose.slope=slope
  pose.bank=(front.bank+rear.bank)*.5
  const cosine=Math.cos(pose.pitch)
  pose.roll=Math.atan(cosine*pose.bank)
  front.roll=Math.atan(cosine*front.bank)-pose.roll
  rear.roll=Math.atan(cosine*rear.bank)-pose.roll
  return pose
}
