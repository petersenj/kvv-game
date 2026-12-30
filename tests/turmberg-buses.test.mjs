import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {tramPlatformSpans} from '../src/stations/tram/station-profile.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'
import {body} from '../src/world/traffic/traffic-vehicles.js'
import {roadPose} from '../src/world/traffic/traffic-chassis.js'

test('four buses wait at Durlach Turmberg with their line and destination',()=>{
  const track=new Track(route(lines.findIndex(l=>l.id==='1'),true))
  const stop=track.route.stops.find(s=>s.id==='k18'),flow=new TrafficFlow()
  const start=stop.pos-60
  flow.update({track,s:start,v:0,time:0,travel:0})
  const buses=flow.cars.filter(c=>flow.buses.includes(c))
  assert.deepEqual(buses.map(b=>b.spec.sign.join(' ')),
    ['21 GRÖTZINGEN NORD','27 WALDBRONN','23 STUPFERICH','22 GRÖTZINGEN BAHNHOF'])
  const outside=(bus,x,z,margin)=>{
    const u=(x-bus.x)*bus.dx+(z-bus.z)*bus.dz,v=(z-bus.z)*bus.dx-(x-bus.x)*bus.dz
    return Math.abs(u)>bus.half+margin||Math.abs(v)>bus.spec.width/2+margin
  }
  assert.ok(tramPlatformSpans(track,stop).length>0)
  for(const bus of buses){
    assert.doesNotThrow(()=>body(bus.spec,0xffffff,2))
    const pose=roadPose(bus)
    assert.ok(Number.isFinite(pose.height)&&Math.abs(pose.slope)<.08,`slope ${pose.slope}`)
    // Clear of both tracks and of the platforms beside them.
    for(let s=stop.pos-90;s<stop.pos+20&&s<=track.finish;s+=.5){
      const f=track.frame(s)
      assert.ok(outside(bus,f.x,f.z,1.6),`tram ${bus.spec.sign}`)
    }
    for(const other of buses)if(other!==bus)for(const u of [-1,-.5,0,.5,1])
      assert.ok(outside(bus,other.x+u*other.half*other.dx,other.z+u*other.half*other.dz,2))
  }
  // Cars pass the bus lane without touching a bus.
  for(let t=.1;t<60;t+=.1){
    flow.update({track,s:start,v:0,time:t,travel:0})
    for(const car of flow.cars)if(!flow.buses.includes(car))for(const bus of buses)
      for(const u of [-1,-.5,0,.5,1])for(const v of [-.5,.5])
        assert.ok(outside(bus,car.x+u*car.half*car.dx-v*car.spec.width*car.dz,
          car.z+u*car.half*car.dz+v*car.spec.width*car.dx,.1),`${bus.spec.sign} ${car.spec.kind}`)
  }
})
