import {Raycaster,Vector3} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Track,lines,route} from '../src/simulation/simulation.js'
import {TrafficFlow,pointAt} from '../src/world/traffic/traffic-motion.js'
import {laneSurface,projectLane,streetTrackLanes,waitingBus} from '../src/world/traffic/street-tracks.js'
import {body,vehicles} from '../src/world/traffic/traffic-vehicles.js'
import {Batch} from '../src/rendering/geometry.js'
import {Details} from '../src/world/scenery-atlas.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {parkTrees} from '../src/world/roads/roads-objects.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {onRueppurrer,rueppurrerCars,rueppurrerLift,rueppurrerTrees} from '../src/world/roads/rueppurrer-strasse.js'
import {onBoulevard} from '../src/world/roads/boulevard.js'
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
    let encounters=0
    for(let t=0;t<90;t+=.1){
      flow.update({track,s:start+t*7,v:7,time:t,travel:t*7})
      for(const {lane,cars,tram} of onStreet(flow)){
        for(const car of cars){
          seen[lane.points[0]<-600?0:1].add(car)
          if(tram&&t>1){
            encounters++
            assert.ok(car.s-car.half>tram.nose||car.s+car.half<tram.tail,'a car stands in the tram')
          }
        }
      }
    }
    assert.ok(encounters>0)
    assert.ok(seen[0].size>1&&seen[1].size>1,`${seen[0].size} and ${seen[1].size} cars`)
  }
})

test('the bus waits at Europaplatz (Sparkasse) clear of trams, cars and trees',()=>{
  const {track,stop}=approach(false),flow=new TrafficFlow()
  flow.update({track,s:stop.pos,v:0,time:0,travel:0})
  const buses=flow.cars.filter(c=>flow.buses.includes(c))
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
  assert.ok(!flow.cars.some(c=>flow.buses.includes(c)))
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

test('cars share the rails of Rüppurrer Straße and Ettlinger Straße with the trams',()=>{
  const lanes=streetTrackLanes.slice(3)
  assert.equal(lanes.length,4)
  for(const reverse of [false,true]){
    const service=route(lines.findIndex(l=>l.id==='3'),reverse),track=new Track(service),flow=new TrafficFlow(),seen=new Set()
    const pos=id=>service.stops.find(s=>s.id===id).pos,[from,to]=reverse?['k84','k85']:['k85','k84']
    const found=shape=>[...flow.streams.values()].map(s=>s.lane).find(l=>l.shared&&Math.hypot(l.points[0]-shape.points[0][0],l.points[1]-shape.points[0][1])<1)
    let s=pos(from)+110
    flow.update({track,s,v:0,time:0,travel:0})
    // Both directions follow their rail where the street is shared.
    for(const shape of lanes.slice(0,2)){
      const lane=found(shape)
      assert.ok(lane)
      if((shape===lanes[1])!==reverse)continue
      for(let d=pos(from);d<pos(to);d+=5){
        const f=track.frame(d)
        if(f.z<6||f.z>615)continue
        const q=projectLane(lane,f.x,f.z),p=pointAt(lane,q.s),n=pointAt(lane,q.s+1)
        assert.ok(q.distance<.75,`${d}: ${q.distance}`)
        assert.ok((n.x-p.x)*f.b-(n.z-p.z)*f.c>.9)
      }
    }
    for(let t=0;t<90;t+=.1){
      flow.update({track,s:s+t*8,v:8,time:t,travel:t*8})
      for(const {cars,tram} of onStreet(flow))for(const car of cars){
        seen.add(car)
        if(tram&&t>1)assert.ok(car.s-car.half>tram.nose||car.s+car.half<tram.tail,'a car stands in the tram')
      }
    }
    assert.ok(seen.size>3,`${seen.size} cars`)
  }
})

test('Rüppurrer Straße has room for its parked cars, trees and crossing traffic',()=>{
  const cars=rueppurrerCars(),ray=new Raycaster(),down=new Vector3(0,-1,0)
  assert.ok(cars.length>40&&cars.length<90)
  const city=[-1,0,1,2,3].map(iz=>buildCityTile(4,iz,{uniforms:{},shared:new Set()}))
  city.forEach(tile=>tile.updateMatrixWorld())
  const built=(x,z)=>{ray.set(new Vector3(x,200,z),down);return ray.intersectObjects(city,true).length>0}
  const place=[]
  for(const {part,u,v,right} of cars){
    const [along,across]=right?[.95,2.35]:[2.35,.95]
    assert.ok(Math.abs(v)-across>5.75,'behind the kerb')
    for(const a of [-along,0,along])for(const c of [-across,0,across])
      assert.ok(!built(...part.world(u+a,v+c)),`car in a house at ${part.world(u,v)}`)
    for(const [x,z] of rueppurrerTrees){
      const p=part.local(x,z)
      assert.ok(Math.abs(p.u-u)>along+.2||Math.abs(p.v-v)>across+.2||onRueppurrer(x,z).part!==part,`tree at ${x},${z}`)
    }
    assert.ok(place.every(o=>o.part!==part||o.v*v<0||Math.abs(o.u-u)>along+o.along))
    place.push({part,u,v,along})
  }
  assert.ok(rueppurrerTrees.length>45)
  for(const [x,z] of rueppurrerTrees)assert.ok(Math.abs(onRueppurrer(x,z).v)>6,`tree on the road at ${x},${z}`)
  assert.equal(rueppurrerLift(700,100),0)
  assert.ok(Math.abs(rueppurrerLift(882.6,106.7)-.202)<.01)
  // The carriageway starts level with the ordinary road.
  assert.ok(rueppurrerLift(881.1,4.1)<.01)
})

test('the registered inner-city trees clear rails, roads, each other and older trees',()=>{
  const graph=getRailGraph(),seen=[],{tiles,kaiserstrasse,moved}=register
  assert.ok(kaiserstrasse.length>=26)
  // They stand in the paved strip between the kerb and the pavement.
  for(const [x,z] of kaiserstrasse)assert.ok(onKaiserstrasse(x,z))
  for(const [key,points] of Object.entries(tiles)){
    assert.ok(!nordstadt[key]&&roads[key])
    const [ix,iz]=key.split(',').map(Number),d=new Details()
    parkTrees({ix,iz,d,b:new Batch(),r:()=>assert.fail('Changed the road tile random sequence')})
    assert.equal(d.crowns.length,7*points.length)
    const older=[],streets=[]
    for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
      // Older trees stand where the register has them, or not at all where
      // Rüppurrer Straße and the boulevard have their own.
      older.push(...treeSurvey(i,j).trees.filter(([a,b])=>!onRueppurrer(a,b)&&!onBoulevard(a,b)).map(([a,b])=>{
        const row=moved[i+','+j]?.find(([c,d])=>Math.hypot(i*192+c/10-a,j*192+d/10-b)<.1)
        return row?[i*192+row[2]/10,j*192+row[3]/10]:[a,b]
      }))
      streets.push(...deckStreets(i,j))}
    for(const [u,v,form] of points){
      const x=ix*192+u/10,z=iz*192+v/10
      const rail=Math.min(99,...graph.nearby(x,z,20).filter(e=>e.flags&1).map(e=>graph.project(e,x,z).distance))
      assert.equal(!!(form&8),onBoulevard(x,z))
      // Young trees have crowns up to 2.4 m wide, clear of a 2.65 m tram.
      assert.ok(rail>(form&8?2.45:3.3),`rail ${rail} at ${x},${z}`)
      assert.ok([...older,...seen].every(([a,b])=>Math.hypot(a-x,b-z)>2.9),`tree at ${x},${z}`)
      // Trees with a pit stand on asphalt which is drawn too wide.
      if(!(form&4))for(const s of streets)if(s.reach>2){
        const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
        assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>s.reach+.1,`road at ${x},${z}`)
      }
      seen.push([x,z])
    }
  }
  assert.ok(seen.length>500)
  for(const [key,rows] of Object.entries(moved)){
    const [ix,iz]=key.split(',').map(Number),{trees}=treeSurvey(ix,iz)
    for(const [a,b,c,d] of rows){
      assert.ok(trees.some(([x,z])=>Math.hypot(ix*192+a/10-x,iz*192+b/10-z)<.1),`no tree at ${key} ${a} ${b}`)
      assert.ok(Math.hypot(c-a,d-b)<85)
    }
  }
})

test('a young tree in the asphalt keeps its pit',()=>{
  const [key,points]=Object.entries(register.tiles).find(([,list])=>list.some(p=>p[2]===12))
  const [ix,iz]=key.split(',').map(Number),b=new Batch(),pits=[],bar=b.bar
  b.bar=function(a,c,r,...rest){if(r===.75)pits.push([a[0],a[2]]);return bar.call(this,a,c,r,...rest)}
  parkTrees({ix,iz,d:new Details(),b,r:()=>0})
  assert.deepEqual(pits,points.filter(p=>p[2]&4).map(([x,z])=>[x/10,z/10]))
})

test('cars climb to the rails of Rüppurrer Straße only where the paving begins and ends',()=>{
  const flow=new TrafficFlow(),service=route(lines.findIndex(l=>l.id==='3')),track=new Track(service)
  flow.update({track,s:service.stops.find(s=>s.id==='k85').pos+110,v:0,time:0,travel:0})
  const road=11.334,rails=11.541
  for(const [index,low,high] of [[3,[0,4,-54,-30,-5],[16,60,300,-62]],[4,[0,20,45,-4],[68,100,400,-13,-30]]]){
    const [x,z]=streetTrackLanes[index].points[0]
    const lane=[...flow.streams.values()].map(s=>s.lane).find(l=>l.shared&&Math.hypot(l.points[0]-x,l.points[1]-z)<1)
    assert.ok(lane)
    const height=d=>{const s=d<0?lane.length+d:d,p=pointAt(lane,s);return laneSurface(lane,p.x,p.z,p.dx,p.dz,road)}
    for(const d of low)assert.ok(Math.abs(height(d)-road)<.005,`${index} floats at ${d}: ${height(d)}`)
    for(const d of high)assert.ok(Math.abs(height(d)-rails)<.005,`${index} sinks at ${d}: ${height(d)}`)
  }
})
