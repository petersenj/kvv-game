import {test} from 'node:test'
import assert from 'node:assert/strict'
import {nearestService,toLatLon} from '../src/world/survey-camera.js'
import {linePath,lines,route,stations} from '../src/network/network.js'
import {Track} from '../src/track/track.js'

test('survey coordinates match the surveyed stops',()=>{
  const service=route(lines.findIndex(l=>l.id==='1')),track=new Track(service)
  for(const id of ['k11','k16']){
    const f=track.frame(service.stops.find(s=>s.id===id).pos),[lat,lon]=toLatLon(f.x,f.z)
    const d=Math.hypot((lat-stations[id].lat)*111200,(lon-stations[id].lon)*73000)
    assert.ok(d<60,`${id} ${d}`)
  }
})

test('a survey of Durlacher Stachus starts at a neighbouring stop',()=>{
  const {index,first,d}=nearestService(4870,395)
  assert.ok(d<.4)
  assert.ok(!stations[linePath(lines[index])[first]].technical)
  assert.ok(first<linePath(lines[index]).length-1)
})
