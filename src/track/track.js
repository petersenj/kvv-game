import { clamp } from '../shared/math.js'
import { corridor, rampLevel } from './alignment.js'
import { cityProfile } from './tunnel-grade.js'
import { trackElevation } from './gradients.js'
import { assignBay } from './pyramid.js'
import { SpeedProfile } from '../simulation/speeds.js'
import { railGrid } from '../network/rail-drive.js'
import { handOver } from './welschneureut.js'

// Trains and structures use the same metre-indexed projected alignment.
export class Track {
  constructor(service,old,from,active=service.first) {
    this.route=service
    this.tube=cityProfile(service)
    // A new route continues the smooth curves, without the exact handover.
    const before=old?.smooth??old
    Object.assign(this,service.rail?railGrid(service,before,from):corridor(service,before,from,active))
    handOver(this)
    const bay=service.stops.find(s=>s.bay)
    if(bay)assignBay(this,bay)
    this.opposite={at:s=>this.at(s,-2*this.railOffset(s))}
    this.speeds=new SpeedProfile(this)
  }
  leg(s){
    const stops=this.route.stops
    let lo=0,hi=stops.length-1
    while(hi-lo>1){
      const m=(lo+hi)>>1
      if(stops[m].pos<=s)lo=m
      else hi=m
    }
    return lo
  }
  railOffset(s){
    const k=clamp(s+600,0,this.spacing.length-1.001),i=Math.floor(k)
    return .5*(this.spacing[i]+(this.spacing[i+1]-this.spacing[i])*(k-i))
  }
  // The two directions can use separate rails while their centre still parts.
  oneWayAt(s){return !!this.oneWay?.some(([a,b])=>s>=a&&s<=b)}
  // Only the running rail is part of the service here, although the second
  // track beside it is in its true position.
  soloAt(s){return !!this.solo?.[Math.floor(s)+600]}
  singleAt(s){return this.soloAt(s)||this.oneWayAt(s)||this.railOffset(s)<1.307}
  // Normalised portal position for lighting, culling and the tunnel shell.
  // Use height() or frame().y for the physical position.
  level(s){
    for(const ramp of this.route.ramps){
      if(s<=ramp.start)return ramp.down?11.5:0
      if(s<ramp.end)return rampLevel(ramp,s)
    }
    return this.route.stops.at(-1).surface?11.5:0
  }
  height(s){
    return this.tube?.(s)??(11.5+trackElevation(this,s))
  }
  grade(s){return (this.height(s+1)-this.height(s-1))*.5}
  frame(s) {
    const k=clamp(s+600,0,this.yaw.length-1.001), i=Math.floor(k),t=k-i
    const read=arr=>arr[i]+(arr[i+1]-arr[i])*t
    const delta=this.yaw[i+1]-this.yaw[i]
    const a=this.yaw[i]+Math.atan2(Math.sin(delta),Math.cos(delta))*t
    const c=Math.cos(a),b=Math.sin(a)
    const offset=this.railOffset(s),level=this.level(s)
    const y=this.height(s)
    return {x:read(this.east)+offset*c,z:read(this.north)+offset*b,y,level,a,c,b,offset}
  }
  at(s,x=0,y=0) {
    const f=this.frame(s)
    return [f.x+x*f.c,f.y+y,f.z+x*f.b]
  }
}
