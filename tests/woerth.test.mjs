import {test} from 'node:test'
import assert from 'node:assert/strict'
import {railDirections,railChoice} from '../src/network/rail-drive.js'
import {lines,makeService,route} from '../src/network/network.js'
import {Track,Simulation} from '../src/simulation/simulation.js'
import {boardingEdge,doorRelease} from '../src/stations/regional/regional-platforms-data.js'
import {unitDoorCentersFor as doorCentersFor} from '../src/vehicles/vehicle-layout.js'
import {scheduledDepartures} from '../src/simulation/timetable.js'

const town=['1736','1735','1734','1714','1731','1723'].map(id=>'07334:'+id)
const [rathaus,park,halle,meisterei,bahnhof,west]=town

// Independent waypoints on OSM S5 relations 2083867 and 4292645. Include
// the single approach, intermediate rails and both station throats.
const shared=[[-10782.81,-5405.09],[-10542.65,-5379.38]]
const east=[[-10517.11,-5375.71],[-10471.09,-5372.46],[-10247.84,-5350.06],
  [-10007.74,-5249.13],[-9851.02,-5209.15],[-9592.17,-5107.85],[-9463.24,-5013.68],
  [-9149.57,-4787.67],[-8849.62,-4596.17],[-8537.69,-4387.2]]
const westbound=[[-10470.36,-5376.18],[-10247.02,-5352.66],[-10000.23,-5253.01],
  [-9850.62,-5212.93],[-9599.95,-5123.23],[-9564.4,-5098.6],[-9239.18,-4868.39],
  [-9141.95,-4801.85],[-8895.08,-4637.5],[-8535.88,-4390.39]]

function checkRoute(service,toPark){
  const track=new Track(service)
  const stop=id=>service.stops.find(s=>s.id===id)
  const [a,b]=[stop(rathaus).pos,stop(west).pos].sort((a,b)=>a-b)
  const positions=[]
  for(let m=a;m<=b;m+=.5)positions.push(track.frame(m))
  for(const [x,z] of [...shared,...(toPark?westbound:east)]){
    assert.ok(positions.some(p=>Math.hypot(p.x-x,p.z-z)<.7),
      service.key+' to '+service.destination+' missed '+[x,z])
  }
  const doors=doorCentersFor(service)
  for(const [id,side] of [[park,1],[halle,-1],[meisterei,-1],[bahnhof,toPark?1:-1]]){
    const s=stop(id),edge=boardingEdge(track,s)
    const ref=id===bahnhof?(toPark?'3':'5'):(toPark?'1':'2')
    assert.equal(s.railRef,ref,s.name)
    assert.equal(s.platformCode,ref,s.name)
    assert.equal(edge.side,side,s.name)
    assert.equal(doorRelease(track,s,s.pos,doors,side),(1<<doors.length)-1,s.name)
  }
}

for(const key of ['S5 Rheinhafen','S5','S53']){
  test(key+' follows both directional tracks through Wörth',()=>{
    const index=lines.findIndex(l=>l.id===key)
    for(const reverse of [false,true]){
      const service=route(index,reverse)
      checkRoute(service,service.ids.indexOf(park)>service.ids.indexOf(bahnhof))
    }
  })
}

test('Wörth platform choices also work on short trips starting or ending in town',()=>{
  for(const [i,id] of town.entries()){
    if(!i||i===town.length-1)continue
    for(const toPark of [true,false]){
      const pair=toPark?[town[i+1],id]:[id,town[i+1]]
      const s=makeService(pair,'S5 Rheinhafen').stops.find(s=>s.id===id)
      const ref=id===bahnhof?(toPark?'3':'5'):(toPark?'1':'2')
      assert.equal(s.railRef,ref,s.name)
      const rows=scheduledDepartures(id,{ref,limit:10})
      assert.ok(rows.some(r=>r.line==='S5'),s.name+' track '+ref)
      assert.ok(rows.every(r=>r.next===town[i+(toPark?-1:1)]),s.name+' direction')
    }
  }
})

test('S51 uses track 4 towards Söllingen and track 2 towards Germersheim per the KVV station plan',()=>{
  for(const reverse of [false,true]){
    const service=route(lines.findIndex(l=>l.id==='S51'),reverse)
    const stop=service.stops.find(s=>s.id===bahnhof)
    assert.equal(stop.railRef,reverse?'2':'4')
    assert.equal(stop.platformCode,stop.railRef)
  }
})

test('Choosing the other destination at Wörth takes the actual fork before the platforms',()=>{
  for(const key of ['S5','S51']){
    const service=route(lines.findIndex(l=>l.id===key),true)
    const sim=new Simulation(service,true)
    const b=service.branches.find(b=>!b.kind&&service.ids[b.stationIndex]===bahnhof)
    sim.current=b.stationIndex-1
    sim.s=b.pos-3
    assert.equal(sim.switchInfo.pos,b.pos)
    const before=sim.track.frame(sim.s)
    sim.switch(1)
    const after=sim.track.frame(sim.s)
    assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<.01)
    const direct=new Track(sim.service)
    for(let d=0;d<80;d++){
      const a=sim.track.frame(b.pos+d),p=direct.frame(b.pos+d)
      assert.ok(Math.hypot(a.x-p.x,a.z-p.z)<.1,key+' deviated at '+d)
    }
  }
})

test('Wörth settles the destination before any optional track choice',()=>{
  const service=route(lines.findIndex(l=>l.id==='S51'),true)
  const stop=service.stops.find(s=>s.id===bahnhof)
  const [destination,platform]=service.branches.filter(b=>b.stationIndex===stop.index)
  assert.equal(destination.kind,undefined)
  assert.equal(platform.kind,'platform')
  for(const [i,option] of platform.options.entries()){
    const sim=new Simulation(service,true)
    sim.current=stop.index-1
    sim.s=platform.pos-10
    assert.equal(sim.switchInfo.kind,'platform')
    sim.switch(i-platform.index)
    assert.equal(sim.next.railRef,option.id)
    sim.s=platform.pos+10
    assert.notEqual(sim.switchInfo?.stationIndex,stop.index)
  }
})

test('Free rail departures in Wörth default to through tracks without locking the manual choice',()=>{
  for(const direction of railDirections(bahnhof)){
    const east=direction.name==='Südosten'
    for(const [key,ref,next] of [['S5',east?'5':'3',east?west:meisterei],
      ['S51',east?'4':'2',east?west:'07334:1741']]){
      const trip=railChoice(direction,undefined,key)
      assert.equal(trip.selected,ref,key+' '+direction.name)
      assert.equal(trip.service.stops[1].id,next)
      assert.equal(railChoice(direction,'1',key).selected,'1')
    }
  }
})
