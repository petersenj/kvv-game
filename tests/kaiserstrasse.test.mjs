import test from 'node:test'
import assert from 'node:assert/strict'
import {Track,lines,route} from '../src/simulation/simulation.js'
import {TrafficFlow,pointAt} from '../src/world/traffic/traffic-motion.js'
import {projectLane,streetTrackLanes,waitingBus} from '../src/world/traffic/street-tracks.js'
import {body,vehicles} from '../src/world/traffic/traffic-vehicles.js'
import {Batch} from '../src/rendering/geometry.js'
import {Details} from '../src/world/scenery-atlas.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {parkTrees} from '../src/world/roads/roads-objects.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {treeSurvey} from '../src/world/terrain/entenfang-woods.js'
import register from '../src/data/inner-city-trees.json' with {type:'json'}
import nordstadt from '../src/data/nordstadt-trees.json' with {type:'json'}
import roads from '../src/data/roads-data.json' with {type:'json'}
import {kaiserstrasseCars,kaiserstrasseHeight,kaiserstrasseTrees,onKaiserstrasse} from '../src/world/roads/kaiserstrasse.js'

function approach(reverse){
  const service=route(lines.findIndex(l=>l.id==='3'),reverse),track=new Track(service)
  return {track,stop:service.stops.find(s=>s.id==='k37w')}
}
const [east,west]=streetTrackLanes.slice(1)
const onStreet=flow=>[...flow.streams.values()].filter(s=>s.lane.shared&&s.lane.slope)

test('cars drive on the rails of Kaiserstraße in both directions',()=>{
  for(const [reverse,shape] of [[false,west],[true,east]]){
    const {track,stop}=approach(reverse),flow=new TrafficFlow(),sign=reverse?-1:1
    flow.update({track,s:stop.pos+sign*120,v:0,time:0,travel:0})
    const lane=onStreet(flow).map(s=>s.lane).find(l=>Math.hypot(l.points[0]-shape.points[0][0],l.points[1]-shape.points[0][1])<1)
    assert.ok(lane,'the lane is part of the traffic')
    let checked=0
    for(let d=0;d<=320;d+=5){
      const f=track.frame(stop.pos+sign*d)
      if(f.x<-606||f.x>(reverse?-372:-485))continue
      checked++
      const q=projectLane(lane,f.x,f.z)
      const p=pointAt(lane,q.s),n=pointAt(lane,q.s+1)
      assert.ok(Math.hypot(p.x-f.x,p.z-f.z)<.75,`${reverse} ${d}: ${Math.hypot(p.x-f.x,p.z-f.z)}`)
      assert.ok((n.x-p.x)*f.b-(n.z-p.z)*f.c>.9,'cars drive the way of the trams at '+d)
    }
    assert.ok(checked>20)
  }
})

test('cars keep flowing on both tracks and never overlap the tram',()=>{
  for(const reverse of [false,true]){
    const {track,stop}=approach(reverse),flow=new TrafficFlow(),seen=[new Set(),new Set()],start=stop.pos-(reverse?260:0)
    for(let t=0;t<90;t+=.1){
      flow.update({track,s:start+t*7,v:7,time:t,travel:t*7})
      for(const {lane,cars,tram} of onStreet(flow)){
        for(const car of cars){
          seen[lane.points[0]<-600?0:1].add(car)
          if(tram&&t>1)assert.ok(car.s-car.half>tram.nose||car.s+car.half<tram.tail,'a car stands in the tram')
        }
      }
    }
    assert.ok(seen[0].size>1&&seen[1].size>1,`${seen[0].size} and ${seen[1].size} cars`)
  }
})

test('the bus waits at Europaplatz (Sparkasse) clear of trams, cars and trees',()=>{
  const {track,stop}=approach(false),flow=new TrafficFlow()
  flow.update({track,s:stop.pos,v:0,time:0,travel:0})
  const buses=flow.cars.filter(c=>c===flow.bus)
  assert.equal(buses.length,1)
  assert.equal(buses[0].spec.sign.join(' '),'73 NEUREUT- KIRCHFELD')
  // The lettering must fit the model's glyphs, and no other bus may carry it.
  assert.doesNotThrow(()=>body(buses[0].spec,0xffffff,2))
  assert.ok(vehicles.every(v=>!v.sign))
  const [bus]=buses,{dx,dz,spec}=bus
  assert.ok(Math.hypot(bus.x+bus.half*dx-waitingBus.front[0],bus.z+bus.half*dz-waitingBus.front[1])<.01)
  const inside=(x,z,margin)=>{
    const u=(x-bus.x)*dx+(z-bus.z)*dz,v=(z-bus.z)*dx-(x-bus.x)*dz
    return Math.abs(u)<bus.half+margin&&Math.abs(v)<spec.width/2+margin
  }
  for(const reverse of [false,true]){
    const {track,stop}=approach(reverse)
    for(let d=-120;d<=120;d+=.5){const f=track.frame(stop.pos+d);assert.ok(!inside(f.x,f.z,1.425),`tram at ${d}`)}
  }
  for(const [x,z] of kaiserstrasseTrees)assert.ok(!inside(x,z,.35),`tree ${x} ${z}`)
  // Far away it is not drawn.
  flow.update({track,s:stop.pos+1500,v:0,time:1,travel:1500})
  assert.ok(!flow.cars.includes(flow.bus))
})

test('parked cars leave the carriageway free and the street meets the roads at its ends',()=>{
  const cars=kaiserstrasseCars()
  assert.ok(cars.length>20)
  for(const [i,a] of cars.entries()){
    assert.ok(Math.abs(a.v)-1>5.9,'behind the kerb')
    for(const b of cars.slice(i+1))assert.ok(a.side!==b.side||Math.abs(a.u-b.u)>5)
  }
  for(const v of [0,4,7,12])assert.ok(Math.abs(kaiserstrasseHeight(0,v)-.034)<1e-9)
  // The track paving is .241 above the street datum.
  assert.ok(Math.abs(kaiserstrasseHeight(120,0)-.241)<.01)
})

test('the registered inner-city trees clear rails, roads, each other and older trees',()=>{
  const graph=getRailGraph(),seen=[],{tiles,kaiserstrasse}=register
  assert.ok(kaiserstrasse.length>=26)
  // They stand in the paved strip between the kerb and the pavement.
  for(const [x,z] of kaiserstrasse)assert.ok(onKaiserstrasse(x,z))
  for(const [key,points] of Object.entries(tiles)){
    assert.ok(!nordstadt[key]&&roads[key])
    const [ix,iz]=key.split(',').map(Number),d=new Details()
    parkTrees({ix,iz,d,b:new Batch(),r:()=>assert.fail('Changed the road tile random sequence')})
    assert.equal(d.crowns.length,7*points.length)
    const older=[],streets=[]
    for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){older.push(...treeSurvey(i,j).trees);streets.push(...deckStreets(i,j))}
    for(const [u,v] of points){
      const x=ix*192+u/10,z=iz*192+v/10
      const rail=Math.min(99,...graph.nearby(x,z,20).filter(e=>e.flags&1).map(e=>graph.project(e,x,z).distance))
      assert.ok(rail>3.3,`rail ${rail} at ${x},${z}`)
      assert.ok([...older,...seen].every(([a,b])=>Math.hypot(a-x,b-z)>2.9),`tree at ${x},${z}`)
      for(const s of streets)if(s.reach>2){
        const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
        assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>s.reach+.1,`road at ${x},${z}`)
      }
      seen.push([x,z])
    }
  }
  assert.ok(seen.length>130)
})
