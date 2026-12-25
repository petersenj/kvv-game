import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Track,lines,route} from '../src/simulation/simulation.js'
import {stopTarget} from '../src/simulation/boarding.js'
import {TrafficFlow,pointAt} from '../src/world/traffic/traffic-motion.js'
import {trackSurface} from '../src/world/traffic/street-tracks.js'
import {roadPose} from '../src/world/traffic/traffic-chassis.js'
import {kussmaulMarkings} from '../src/stations/tram/station-kussmaul.js'
import {place} from '../src/rendering/geometry.js'

function approach(reverse){
  const service=route(lines.findIndex(l=>l.id==='2'),reverse),track=new Track(service)
  return {track,stop:service.stops.find(s=>s.id==='k521')}
}
const shared=flow=>[...flow.streams.values()].find(s=>s.lane.shared)

test('Moltkestraße is paved without a gap through Kußmaulstraße in both directions',()=>{
  for(const reverse of [false,true]){
    const {track,stop}=approach(reverse)
    for(let d=-200;d<=130;d++)assert.ok(track.bed[stop.pos+600+d]&16,`${reverse} ballast at ${d}`)
  }
})

test('Cars use only the city-bound track and stand on its paving',()=>{
  const {track,stop}=approach(true),flow=new TrafficFlow()
  flow.update({track,s:stop.pos,v:0,time:0,travel:0})
  const {lane}=shared(flow)
  for(let d=-120;d<=150;d+=5){
    const f=track.frame(stop.pos+d)
    let best=Infinity,heading
    for(let s=1;s<lane.length;s++){
      const p=pointAt(lane,s),r=Math.hypot(p.x-f.x,p.z-f.z)
      if(r<best){best=r;const q=pointAt(lane,s-1);heading=(p.x-q.x)*f.b-(p.z-q.z)*f.c}
    }
    assert.ok(best<.75,`lane is ${best} m from the city-bound rail at ${d}`)
    assert.ok(heading>.9,'cars drive towards the city')
    assert.ok(Math.abs(trackSurface(f.x,f.z,f.b,-f.c)-f.y-.041)<.03,'surface height at '+d)
  }
  const car=shared(flow).cars[0]
  const pose=roadPose({...car,...pointAt(lane,car.s),dx:1,dz:0})
  assert.ok(pose.height>11.5,'wheels are above the lower road mesh')
})

test('Cars queue behind a tram at Kußmaulstraße and clear the track ahead of it',()=>{
  for(const speed of [6,13.9,16.7]){
    const {track,stop}=approach(true),goal=stopTarget(track,stop),flow=new TrafficFlow()
    const sim={track,s:stop.pos-300,v:0,time:0,travel:0}
    let dwell=30,previous=[],queued=0
    for(let t=0;sim.s<stop.pos+200;t+=.1){
      assert.ok(t<250,'tram gets through')
      const wanted=dwell>0?Math.min(speed,Math.sqrt(2.2*Math.max(0,goal-sim.s))):speed
      sim.v+=Math.max(-.13,Math.min(.11,wanted-sim.v))
      if(dwell>0&&goal-sim.s<.3){sim.v=0;dwell-=.1}
      sim.s+=sim.v*.1;sim.travel+=sim.v*.1;sim.time=t
      flow.update(sim)
      const {cars,tram,hi}=shared(flow)
      if(!tram)continue
      // The start may clear cars. Afterwards none may vanish under the tram.
      if(t>1)for(const car of previous)assert.ok(cars.includes(car)||car.s+car.half>hi-3||car.s<0,
        `tram at ${speed} m/s reached a car at ${car.s}`)
      for(const car of cars)assert.ok(car.s-car.half>tram.nose+3||car.s+car.half<tram.tail-2,'clear distance')
      queued=Math.max(queued,cars.filter(car=>car.v<.5&&car.s<tram.tail).length)
      previous=[...cars]
    }
    assert.ok(queued>0,'traffic waits behind the stopped tram')
  }
})

test('An outbound tram does not hold up the city-bound lane',()=>{
  const {track,stop}=approach(false),flow=new TrafficFlow(),seen=new Set()
  for(let i=0;i<900;i++){
    flow.update({track,s:stop.pos,v:0,time:i/10,travel:0})
    assert.equal(shared(flow).tram,undefined)
    for(const car of shared(flow).cars)seen.add(car)
  }
  assert.ok(seen.size-shared(flow).cars.length>4,'cars keep leaving the lane')
})

test('Lane markings face up between the tracks and hatch only the outbound track',()=>{
  const material=new T.MeshBasicMaterial()
  for(const reverse of [false,true]){
    const {track,stop}=approach(reverse),root=place(new T.Group(),track,stop.pos)
    root.rotation.x=0
    kussmaulMarkings(root,track,stop,material)
    root.updateMatrixWorld(true)
    const mesh=root.children[0],{position,normal}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
      assert.ok(normal.getY(i)>.9,'marking faces up')
      let best=Infinity,side
      for(let d=-90;d<=90;d+=.5){
        const f=track.frame(stop.pos+d),x=p.x-f.x+f.offset*f.c,z=p.z-f.z+f.offset*f.b
        if(Math.hypot(x,z)<best){best=Math.hypot(x,z);side=(x*f.c+z*f.b)*(reverse?-1:1)}
      }
      assert.ok(side>-.1&&side<3.2,`marking ${side} m from the middle`)
    }
    mesh.geometry.dispose()
  }
  material.dispose()
})
