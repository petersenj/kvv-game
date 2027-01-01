import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lines,route } from '../src/network/network.js'
import { Track } from '../src/track/track.js'
import { TrafficFlow } from '../src/world/traffic/traffic-motion.js'
import { body } from '../src/world/traffic/traffic-vehicles.js'
import { roadPose } from '../src/world/traffic/traffic-chassis.js'
import { regionalSurvey } from '../src/stations/regional/regional-platforms-data.js'

test('four buses wait at Ettlingen Stadtbahnhof with their line and destination',()=>{
  const track=new Track(route(lines.findIndex(l=>l.id==='S1')))
  const stop=track.route.stops.find(s=>s.id==='08215:1231'),flow=new TrafficFlow()
  flow.update({track,s:stop.pos,v:0,time:0,travel:0})
  const buses=flow.cars.filter(c=>flow.buses.includes(c))
  assert.deepEqual(buses.map(b=>b.spec.sign.join(' ')),
    ['101 VÖLKERS- BACH','102 SCHÖLL- BRONN','106 NEUBURG- WEIER','107 DURLACH'])
  const {origin,platforms}=regionalSurvey(stop)
  const local=(b,x,z)=>[(x-b.x)*b.dx+(z-b.z)*b.dz,(z-b.z)*b.dx-(x-b.x)*b.dz]
  for(const bus of buses){
    assert.doesNotThrow(()=>body(bus.spec,0xffffff,2))
    const pose=roadPose(bus)
    assert.ok(Number.isFinite(pose.height)&&Math.abs(pose.slope)<.08,`slope ${pose.slope}`)
    const outside=(x,z,margin)=>{
      const [u,v]=local(bus,x,z)
      return Math.abs(u)>bus.half+margin||Math.abs(v)>bus.spec.width/2+margin
    }
    for(const {outline} of platforms)for(const [i,[a,b]] of outline.entries()){
      const [c,d]=outline[(i+1)%outline.length]
      for(let t=0;t<1;t+=.02)assert.ok(outside(origin[0]+a+t*(c-a),origin[1]+b+t*(d-b),.2),'bus on a platform')
    }
    for(const other of flow.cars)if(other!==bus)
      for(const u of [-1,-.5,0,.5,1])for(const v of [-.5,.5])
        assert.ok(outside(other.x+u*other.half*other.dx-v*other.spec.width*other.dz,
          other.z+u*other.half*other.dz+v*other.spec.width*other.dx,.3),'vehicles overlap')
  }
})
