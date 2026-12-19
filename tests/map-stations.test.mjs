import {test} from 'node:test'
import assert from 'node:assert/strict'
import {boardingChoice,departures} from '../src/ui/visits.js'
import {stationDiagram,nearbyRails} from '../src/ui/map/map-station.js'
import {focusAccess,hitStation,stationView,transferView} from '../src/ui/map/map-station-draw.js'
import {localZ,toPlan} from '../src/stations/hbf/plaza-survey.js'

function choose(id,key,ref){
  const trip=departures(id).find(t=>(!key||t.key===key)&&(!ref||boardingChoice(t).refs.includes(ref)))
  assert.ok(trip,id+' '+key+' '+ref)
  return stationDiagram(id,boardingChoice(trip,ref))
}
const refs=p=>[...new Set(p.tracks.map(t=>t.ref))].sort()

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
