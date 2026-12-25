import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lines,route,makeService} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {toPlan} from '../src/stations/hbf/plaza-survey.js'
import {stopTarget,stopBoardSources,releaseAt,stopBoardLead} from '../src/simulation/boarding.js'
import {signalAlignment,signalTiles} from '../src/track/infrastructure/rail-signals-route.js'
import {doorCentersFor} from '../src/vehicles/train.js'
import {coupledVehicle} from '../src/vehicles/vehicle-layout.js'
import {roadTunnels,crossingProfile} from '../src/world/roads/road-tunnels-profile.js'
import {reliefDrop} from '../src/world/terrain/relief.js'

const g=getRailGraph(),ids=['k98','k89','k91','k1201']
const deviation=(x,z)=>Math.min(9,...g.nearby(x,z,4).map(e=>g.project(e,x,z).distance))
// One service for each combination of neighbours, platform and train length.
const services=[]
{
  const seen=new Set()
  for(const i of lines.keys())for(const reverse of [false,true]){
    const service=route(i,reverse),stops=service.stops.filter(s=>ids.includes(s.id))
    if(!stops.length)continue
    const key=[...service.ids.slice(Math.max(0,stops[0].index-1),stops.at(-1).index+2),
      ...stops.map(s=>s.railRef),coupledVehicle(service),service.vehicle].join()
    if(seen.has(key))continue
    seen.add(key)
    services.push({name:lines[i].id+(reverse?' back':''),track:new Track(service),stops})
  }
}
// Both running rails, except for the opposite one between the points of the
// square, where every track is on its own.
function check(track,first,last,name){
  let seen=0
  for(let s=Math.max(0,first);s<=Math.min(track.route.end,last);s+=2){
    const f=track.frame(s),[u]=toPlan([f.x,f.z])
    if(f.x<-420||f.x>425||f.z<865||f.z>1100)continue
    seen++
    const points=[[f.x,f.z]]
    if(u<-116||u>89)points.push([f.x-2*f.offset*f.c,f.z-2*f.offset*f.b])
    for(const [x,z] of points){
      const gap=deviation(x,z)
      assert.ok(gap<.35,name+' at '+[s,x,z,gap].join(' '))
    }
  }
  return seen
}

test('All lines follow both mapped rails from Poststraße to Ebertstraße and Albtalbahnhof',()=>{
  assert.ok(services.length>=20)
  for(const {name,track,stops} of services)
    assert.ok(check(track,stops[0].pos-60,stops.at(-1).pos+60,name)>25,name)
})

test('A late change of route keeps the train in place and returns to the mapped rails',()=>{
  const old=new Track(makeService(['k98','k89','k91','k5003'],'2'))
  const {pos}=old.route.stops[1]
  for(const from of [pos+30,pos+120]){
    const track=new Track(makeService(['k98','k89','k1201','k1206'],'S1'),old,from)
    for(let s=from-70;s<=from;s+=5){
      const a=old.frame(s),b=track.frame(s)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.05,from+' moved at '+s)
    }
    for(let s=from;s<from+140;s++){
      const a=track.frame(s),b=track.frame(s+1)
      assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-1)<.35,from+' jump at '+s)
    }
    assert.ok(check(track,pos+200,pos+330,'changed at '+from)>40)
  }
})

test('Trains stop at the mapped boards, stop positions and platform ends',()=>{
  const boards={21:[655291808],22:[655291807],23:[11256026271],24:[3506003053]}
  const ebert={1:[25033878],2:[660327501]}
  const albtal={1:[3476862570,3476862567],2:[13026610780],3:[4573739629,13026610778],4:[13026610779]}
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  const used=new Set()
  for(const {name,track,stops} of services)for(const stop of stops){
    const target=stopTarget(track,stop),sources=stopBoardSources(track,stop)
    const nose=track.frame(target),centers=doorCentersFor(track.route)
    const expected=stop.id==='k89'?boards[stop.railRef]:stop.id==='k1201'?albtal[stop.platformCode]:
      stop.id==='k91'?ebert[stop.platformCode]:null
    const mask=releaseAt(track,stop,target,centers,1)
    // At the board for two units on track 1, the last door of a coupled
    // ET 2010 stands beyond the mapped northern end of the platform.
    const missing=stop.id==='k1201'&&stop.platformCode==='1'&&centers.length===8?1:0
    assert.equal(mask,2**(centers.length-missing)-1,name+' doors at '+stop.id)
    if(!expected){
      assert.equal(sources,null)
      assert.ok(target>stop.pos+12,name+' '+stop.id)
      continue
    }
    const source=coupledVehicle(track.route)?sources.coupled:sources.single
    assert.equal(source.id,coupledVehicle(track.route)?expected.at(-1):expected[0],name+' '+stop.id)
    used.add(source.id)
    if(source.kind==='position')continue
    const site=sites.get(source.id)
    const ahead=(site.axisX-nose.x)*nose.b-(site.axisZ-nose.z)*nose.c
    assert.ok(Math.abs(ahead-stopBoardLead)<.1,name+' '+ahead)
    assert.ok(signalAlignment(track)(site),name+' board hidden: '+source.id)
  }
  assert.equal(used.size,12)
})

test('The footpath below Ebertstraße leaves the carriageways and the tram tracks level',()=>{
  const row=roadTunnels.find(({points:[[x,z]]})=>Math.hypot(x+201.15,z-1002.04)<.1)
  const {rows,height}=crossingProfile(row)
  assert.ok(height>2.4)
  for(const p of rows){
    // Between the outer edges of the two carriageways, including the slab.
    if(p.z<966||p.z>995)continue
    const roof=p.y+Math.max(height+.26,p.spandrel),street=11.3-reliefDrop(p.x,p.z)
    assert.ok(roof<street-.1,'Roof '+roof+' above street '+street+' at '+p.z)
  }
})
