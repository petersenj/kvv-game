import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Track,lines,route} from '../src/simulation/simulation.js'
import {plannedService,shortestPath} from '../src/network/network.js'
import {routeProfile,adjacentStop,locationAt} from '../src/ui/map/route-profile.js'

const index=code=>lines.findIndex(l=>l.id===code)
test('The profile matches the driver at all scheduled calls including after a change of cab',()=>{
  let count=0,max=0
  for(const [i] of lines.entries())for(const reverse of [false,true]){
    const service=route(i,reverse)
    const p=routeProfile(service)
    let t=new Track(service)
    // The approach through a turning loop precedes the passenger trip.
    const first=service.stops[0].pos,base=t.height(first)
    assert.equal(p.length,service.legs.reduce((sum,leg)=>sum+leg.metres,0))
    assert.equal(p.length,service.end-first)
    assert.equal(p.calls[0].s,0)
    assert.deepEqual(p.calls.map(c=>c.id),service.stops.filter(s=>!s.nonstop).map(s=>s.id))
    for(const [i,s] of service.stops.entries()){
      if(i===t.high&&i<service.stops.length-1)t=new Track(service,null,undefined,i)
      const frame=t.frame(s.pos),pt=locationAt(p,s.pos-first)
      if(s.nonstop){
        assert.equal(pt.id,undefined)
        assert.equal(pt.next.id,service.stops.slice(i+1).find(q=>!q.nonstop).id)
        assert.ok(Math.abs(frame.y-base-pt.h)<.001)
        continue
      }
      assert.equal(pt.id,s.id)
      assert.ok(Math.abs(frame.y-base-pt.h)<.001)
      assert.ok(Math.hypot(pt.x-frame.x,pt.z-frame.z)<.001)
    }
    let previous
    for(const q of p.points){
      assert.ok(Number.isFinite(q.h+q.grade+q.x+q.z+q.s))
      if(previous){
        assert.ok(q.s>previous.s)
        max=Math.max(max,Math.abs((q.h-previous.h)/(q.s-previous.s)))
      }
      previous=q
      count++
    }
  }
  assert.ok(count>400000)
  assert.ok(max>.0494&&max<.056,'gradient '+max)
})

test('Station snap, partial service, arbitrary route and cursor limits',()=>{
  const i=index('S4')
  const ids=lines[i].stops
  const p=routeProfile(route(i,false,ids.indexOf('de:08215:1550:1:1')))
  assert.equal(p.calls[0].s,0)
  assert.equal(p.calls[0].h,0)
  const b=adjacentStop(p,0,1)
  assert.equal(b.id,'08215:1551')
  assert.equal(locationAt(p,b.s-5,6),b)
  assert.equal(locationAt(p,b.s-5,4).next,b)
  assert.equal(adjacentStop(p,b.s,-1),p.calls[0])
  assert.equal(adjacentStop(p,b.s-5,-1),p.calls[0])
  assert.equal(adjacentStop(p,b.s-5,1),b)
  assert.equal(locationAt(p,-100),p.calls[0])
  assert.equal(locationAt(p,p.length+1),p.calls.at(-1))
  assert.equal(adjacentStop(p,p.length,1),p.calls.at(-1))
  assert.equal(adjacentStop(p,p.length,-1),p.calls.at(-2))
  const trip=plannedService(shortestPath('du','08215:1551'))
  const custom=routeProfile(trip)
  assert.deepEqual(custom.calls.map(s=>s.id),trip.ids)
  assert.ok(custom.calls.at(-1).h>60)
})
