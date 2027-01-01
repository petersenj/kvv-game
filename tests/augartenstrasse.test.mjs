import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {releaseAt,stopBoardSources,stopTarget} from '../src/simulation/boarding.js'
import {doorCentersFor,regionalVehicle} from '../src/vehicles/vehicle-layout.js'

// Mapped stop positions: low-floor, then light rail.
const nodes={1:[[385.62,542.30],[388.94,554.82]],2:[[374.79,489.51],[371.68,477.82]]}

test('trams and light rail stop at their own positions at Augartenstraße',()=>{
  const seen=new Set()
  for(const [i,line] of lines.entries())for(const reverse of [false,true]){
    const service=route(i,reverse),stop=service.stops.find(s=>s.id==='au')
    if(!stop)continue
    const track=new Track(service),target=stopTarget(track,stop),nose=track.frame(target)
    const high=+regionalVehicle(service),[x,z]=nodes[stop.platformCode][high]
    const name=`${line.id} ${stop.platformCode}`
    // Along the track; the northbound track lies about a metre beside its nodes.
    assert.ok(Math.abs((x-nose.x)*nose.b-(z-nose.z)*nose.c)<.2,name)
    const doors=doorCentersFor(service)
    assert.equal(releaseAt(track,stop,target,doors,1),2**doors.length-1,name)
    assert.equal(stopBoardSources(track,stop).ground.length,4,name)
    seen.add(stop.platformCode+high)
  }
  assert.equal(seen.size,4)
})
