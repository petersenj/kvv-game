import {test} from 'node:test'
import assert from 'node:assert/strict'
import {boardingChoice,departures} from '../src/ui/visits.js'
import {stationDiagram,nearbyRails} from '../src/ui/map/map-station.js'
import {focusAccess,hitStation,stationView,transferView} from '../src/ui/map/map-station-draw.js'
import {localZ,toPlan} from '../src/stations/hbf/plaza-survey.js'
import {Track} from '../src/simulation/simulation.js'
import {stopTarget} from '../src/simulation/boarding.js'
import {vehicleLength} from '../src/vehicles/vehicle-layout.js'

function choose(id,key,ref){
  const trip=departures(id).find(t=>(!key||t.key===key)&&(!ref||boardingChoice(t).refs.includes(ref)))
  assert.ok(trip,id+' '+key+' '+ref)
  return stationDiagram(id,boardingChoice(trip,ref))
}
const refs=p=>[...new Set(p.tracks.map(t=>t.ref))].sort()

test('Station diagrams place each train and its departure path at the selected stop target',()=>{
  for(const [id,key,vehicles] of [
    ['k206','S2',['S2','5']],
    ['08215:1124','S1',['S1','S12']],
    ['08215:1122','S11',['S11','S12']],
    ['08215:1131','S1',['S1','S12']],
    ['k1115','S1',['S1','S12']],
    ['go','1',['5','2','S12','6','ET2010']],
    ['du','1',['1','2','6','ET2010']],
    ['k3','3',['3','6']],
    ['k1101','S1',['S1']]
  ])for(const reverse of [false,true])for(const vehicle of vehicles){
    const trip=departures(id).find(t=>t.key===key&&t.reverse===reverse)
    assert.ok(trip,id+' '+key+' '+reverse)
    const choice=boardingChoice(trip)
    choice.service.vehicle=vehicle
    const {service}=choice,stop=service.stops[service.first],track=new Track(service)
    const target=stopTarget(track,stop),frame=track.frame(target)
    const plan=stationDiagram(id,choice)
    assert.ok(Math.hypot(plan.nose[0]-frame.x,plan.nose[1]-frame.z)<.001,id)
    assert.deepEqual(plan.train.at(-1),plan.nose)
    assert.deepEqual(plan.route[0],plan.nose)
    const rear=track.frame(target-vehicleLength(service))
    assert.ok(Math.hypot(plan.train[0][0]-rear.x,plan.train[0][1]-rear.z)<.001,id)
    if(id!=='k1101')assert.ok(Math.abs(target-stop.pos)>.1,id+' uses a revised target')
  }
  for(const [id,key,reverse,minDistance] of [
    ['08215:1124','S1',false,10],['08215:1122','S11',true,10],
    ['08215:1131','S1',false,6],['08215:1131','S1',true,6],['k1115','S1',true,4]
  ]){
    const trip=departures(id).find(t=>t.key===key&&t.reverse===reverse)
    const choice=boardingChoice(trip),coupled=stationDiagram(id,choice)
    choice.service.vehicle='S12'
    const single=stationDiagram(id,choice)
    assert.ok(Math.hypot(single.nose[0]-coupled.nose[0],single.nose[1]-coupled.nose[1])>minDistance,id)
  }
  for(const id of ['go','du'])for(const reverse of [false,true]){
    const trip=departures(id).find(t=>t.key==='1'&&t.reverse===reverse)
    const choice=boardingChoice(trip)
    choice.service.vehicle='2'
    const low=stationDiagram(id,choice)
    choice.service.vehicle='6'
    const regional=stationDiagram(id,choice)
    assert.ok(Math.hypot(low.nose[0]-regional.nose[0],low.nose[1]-regional.nose[1])>15)
  }
})

test('The two Marktplatz halls retain all five tracks, the wye and the bay buffer',()=>{
  const plan=choose('py','S52')
  assert.deepEqual(refs(plan),['1','2','3','4','5'])
  assert.deepEqual(refs(choose('ka')),refs(plan))
  assert.equal(plan.selected,'5')
  assert.equal(plan.platforms.filter(p=>p.active).length,1)
  assert.deepEqual(plan.platforms.find(p=>p.active).edges.map(e=>e.ref),['4','5'])
  assert.equal(plan.buffers.length,1)
  assert.ok(plan.switches.length>=6)
  assert.deepEqual(plan.train.at(-1),plan.route[0])
  const gate=choose('du')
  assert.equal(gate.lifts.length,4)
  assert.ok(gate.stairs.length>0)
})

test('Street entrances and lifts can be located independently of the direction of travel',()=>{
  const all=new Set()
  for(const [id,count,lifts] of [['du',8,4],['kr',7,2],['ka',7,2],['py',4,1],['eu',6,2],['et',7,3],['ko',6,2]]){
    const plan=choose(id)
    assert.equal(plan.access.length,count,id)
    assert.equal(plan.access.filter(item=>item.kind===2).length,lifts,id)
    assert.equal(new Set(plan.access.map(item=>item.title+item.kind)).size,count,id)
    for(const item of plan.access){
      all.add(item.osm)
      assert.ok(item.name&&item.title,id)
      assert.equal(item.ring.length,4)
      for(const north of [true,false]){
        const view=stationView(plan,250,188,north,true)
        const zoom=focusAccess(plan,view,item,250,188)
        assert.ok(view.access&&zoom.access&&zoom.z>=view.z)
        const dx=item.anchor[0]-plan.origin[0],dz=item.anchor[1]-plan.origin[1]
        for(const v of [view,zoom]){
          const c=Math.cos(v.angle),s=Math.sin(v.angle)
          const x=125+(c*dx+s*dz-v.x)*v.z,y=94+(c*dz-s*dx-v.y)*v.z
          assert.ok(x>0&&x<250&&y>0&&y<188,id+' '+item.name)
        }
      }
    }
  }
  assert.equal(all.size,45)
  assert.deepEqual(choose('k89').access,[])
})

test('The forecourt uses its four surveyed tracks, including on an E service without a previous stop',()=>{
  for(const plan of [choose('k89','E'),choose('k89','S4','21'),choose('k89','2','23'),choose('k89','S4','24')]){
    assert.deepEqual(refs(plan),['21','22','23','24'])
    assert.equal(plan.rails.length,4)
    assert.equal(plan.platforms.length,4)
    for(const pt of plan.train){
      const [x,z]=toPlan(pt)
      assert.ok(Math.abs(localZ(plan.selected,x)-z)<.001)
    }
  }
})

test('Heilbronn selects the nearest side of the island, and keeps the view when switching tracks',()=>{
  const p=choose('08121:1114','S4','2'),q=choose('08121:1114','S4','3')
  assert.deepEqual(p.refs,['2','3'])
  const island=p.platforms.find(b=>b.active)
  assert.deepEqual(island.edges.map(e=>e.ref),['2','3'])
  assert.deepEqual(q.platforms.find(b=>b.active).edges.map(e=>e.ref),['3','2'])
  const display={labels:[],hits:[],platforms:[{ring:island.ring,edges:island.edges.map(e=>({...e,item:{ref:e.ref,available:p.refs.includes(e.ref)}}))}]}
  const mid=island.ring.reduce(([x,z],[a,b])=>[x+a/island.ring.length,z+b/island.ring.length],[0,0])
  for(const ref of p.refs){
    const points=island.edges.find(e=>e.ref===ref).points
    const [x,y]=points[Math.floor(points.length/2)].map((a,i)=>.9*a+.1*mid[i])
    assert.equal(hitStation(display,{x,y},true)?.ref,ref)
  }
  const v=stationView(p,250,188)
  const roundTrip=transferView(q,p,transferView(p,q,v))
  assert.ok(Math.hypot(roundTrip.x-v.x,roundTrip.y-v.y)<.001)
  assert.equal(roundTrip.z,v.z)
})

test('New surface stops and mainline islands show all available tracks and surveyed switches',()=>{
  for(const [id,numbers] of [['k58',['1','2','3']],['k501',['1','2','4']],['08215:1551',['1','2','3']],['08237:9604',['1','2']],['k90',['1','14']]]){
    const plan=choose(id)
    const ids=refs(plan)
    for(const ref of [...numbers,...plan.refs])assert.ok(ids.includes(ref),id+' / '+ref)
    assert.ok(plan.platforms.some(p=>p.active),id)
    assert.ok(nearbyRails(...plan.origin,210,210).switches.length,id)
    for(const north of [true,false]){
      const v=stationView(plan,250,188,north)
      assert.ok(v.z>0&&Number.isFinite(v.z))
      if(north)assert.equal(v.angle,0)
    }
  }
})
