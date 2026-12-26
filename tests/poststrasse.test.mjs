import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {lines,route} from '../src/network/network.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {Track} from '../src/track/track.js'
import {coupledVehicle} from '../src/vehicles/vehicle-layout.js'
import {doorCentersFor} from '../src/vehicles/train.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {releaseAt,stopTarget} from '../src/simulation/boarding.js'
import {applyStreetGrade} from '../src/track/street-grades.js'
import {reliefDrop} from '../src/world/terrain/relief.js'

const services=lines.flatMap((_,i)=>[false,true].map(reverse=>route(i,reverse)))
  .filter(r=>r.stops.some(s=>s.id==='k98'))
  .map(r=>({r,track:new Track(r),stop:r.stops.find(s=>s.id==='k98')}))
const edgeAt=(p,track,stop,z)=>{
  const f=track.frame(stop.pos-z),x=p.dir===1?p.edge:-2*f.offset-p.edge
  return [f.x+x*f.c,f.z+x*f.b]
}

test('platform 2 at Poststraße narrows to its kerb west of the fence',()=>{
  const seen=new Set()
  for(const {track,stop} of services){
    const p=stationProfiles(track,stop,false).platforms.find(p=>p.ref==='2')
    if(seen.has(p.active))continue
    seen.add(p.active)
    let wide=0,narrow=0
    for(let z=p.minZ+.5;z<p.maxZ-.4;z+=.5){
      const [x]=edgeAt(p,track,stop,z)
      if(x>360.5){wide++;assert.ok(Math.abs(p.depth(z)-p.width)<.01)}
      if(x<349.5){narrow++;assert.ok(p.depth(z)<.35)}
      if(x<359.5)assert.ok(!p.clear(z),'No furniture on the kerb')
    }
    assert.ok(wide>85&&narrow>35)
    for(const [a,b] of p.fences)for(const z of [a,b])assert.ok(edgeAt(p,track,stop,z)[0]>357)
  }
  assert.equal(seen.size,2)
})

test('coupled trains open every door along the kerb at Poststraße',()=>{
  let pairs=0
  for(const {r,track,stop} of services){
    if(!coupledVehicle(r))continue
    const doors=doorCentersFor(r),target=stopTarget(track,stop)
    assert.equal(releaseAt(track,stop,target,doors,1),2**doors.length-1)
    const {active}=stationProfiles(track,stop,false)
    if(active.ref==='2'&&doors.some(d=>active.depth(d+stop.pos-target)<.35))pairs++
  }
  assert.ok(pairs>0,'Rear doors stand at the narrow part')
})

test('the street climbs gently and runs level with platform 2',()=>{
  const points=[[303.5,942.8],[352.9,924.9],[369.7,919.9],[384,914.6]]
  const path=[]
  for(let i=1;i<points.length;i++)for(let k=0;k<20;k++){
    const t=k/20,[a,b]=points[i-1],[c,d]=points[i]
    path.push(new T.Vector2(a+(c-a)*t-192,b+(d-b)*t-768))
  }
  path.push(new T.Vector2(192,146.6))
  applyStreetGrade({ix:1,iz:4},path,33,false)
  const {track,stop}=services[0]
  const deck=track.frame(stop.pos).y+stationProfiles(track,stop,false).platforms[0].base
  for(const [i,p] of path.entries()){
    const x=p.x+192,top=11.334-p.drop
    if(x>333)assert.ok(deck-top>.02&&deck-top<.06,`${deck-top} at ${x}`)
    if(i)assert.ok(Math.abs(p.drop-path[i-1].drop)/p.distanceTo(path[i-1])<.035)
    // The coarse ground may not come through the asphalt.
    assert.ok(11.3-reliefDrop(x,p.y+768)<top-.01)
  }
  assert.ok(Math.abs(path[0].drop)<.001)
  // The tracks and the northern carriageway keep their level.
  for(const [x,z] of [[350,919.4],[350,922.4],[370,903.7]])assert.ok(Math.abs(reliefDrop(x,z))<.06)
})

test('both tracks in Poststraße lie in asphalt',()=>{
  const graph=getRailGraph()
  for(let x=332;x<404;x+=4)for(const z of [925.4-(x-330.7)*.384,929.4-(x-329.8)*.386]){
    const edge=graph.nearby(x,z,.6)[0]
    assert.ok(edge&&edge.flags&16,`${x},${z}`)
  }
  for(const {track,stop} of services)for(let d=-30;d<=45;d++){
    assert.ok(track.bed[600+Math.round(stop.pos+d)]&(16|8192))
  }
})

test('the departure signal stands just ahead of the cab at Poststraße',()=>{
  for(const {r,track,stop} of services){
    const {active}=stationProfiles(track,stop,false)
    const ahead=-active.signalZ-(stopTarget(track,stop)-stop.pos)
    assert.ok(ahead>.8&&ahead<2.5,`${r.name} ${active.ref}: ${ahead}`)
  }
})
