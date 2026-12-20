import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,MeshBasicMaterial,Raycaster,Vector3 } from 'three'
import { Simulation,Track } from '../src/simulation/simulation.js'
import { makeService } from '../src/network/network.js'
import { marketRoutes,marketSpans } from '../src/stations/tunnel/market-layout.js'
import { buildMarketChamber } from '../src/stations/tunnel/market-chamber.js'
import { baySide,bayDepth } from '../src/track/pyramid.js'
import { stopTarget,stopBoardSources,releaseAt } from '../src/simulation/boarding.js'
import { doorCentersFor,vehicleLength } from '../src/vehicles/vehicle-layout.js'
import { buildStation } from '../src/stations/station.js'
import { dispose } from '../src/rendering/geometry.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)
const neighbor={ka:'eu',py:'et',kr:'du'}
test('Both running rails meet the same physical track in all six directions at Marktplatz',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide})
  const chamber=buildMarketChamber({main:material})
  chamber.updateMatrixWorld()
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1.1)
  try {
    for(const {a,b,metres,points} of marketRoutes)for(const rev of [false,true]){
      const ids=[neighbor[a],a,b,neighbor[b]]
      if(rev)ids.reverse()
      const track=new Track(makeService(ids,'2',1))
      const [span]=marketSpans(track)
      assert.equal(span.end-span.start,metres)
      for(let d=0;d<=metres;d++){
        const s=span.start+d
        const axis=track.at(s,-1.875)
        const [x,z]=points[rev?metres-d:d]
        assert.ok(Math.hypot(axis[0]-x,axis[2]-z)<.001)
        if(!d||d===metres)continue
        for(const lateral of [-.755,.755]){
          ray.ray.origin.set(...track.at(s,lateral,1))
          const hits=ray.intersectObject(chamber)
          assert.ok(hits.some(h=>Math.abs(h.point.y-(11.30-13))<.008),
            ids.join('/')+' missing railhead at '+d+' m')
        }
      }
    }
  } finally {
    chamber.traverse(o=>o.geometry?.dispose())
    material.dispose()
  }
})

test('The bay and through route share the approach and retain the correct platform when the cab changes',()=>{
  const sim=new Simulation(makeService(['ko','et','py','ka','eu'],'S1',1),true)
  const b=sim.switchInfo
  assert.equal(b.kind,'bay')
  sim.s=b.pos-3
  const original=sim.service
  const points=[0,12,25,37].map(d=>sim.track.frame(sim.s-d))
  sim.switch(1)
  assert.equal(sim.next.railRef,'5')
  assert.equal(sim.service.ids.at(-1),'py')
  for(const [j,d] of [0,12,25,37].entries())assert.ok(distance(points[j],sim.track.frame(sim.s-d))<.001)
  sim.switch(-1)
  assert.equal(sim.service,original)
  assert.equal(sim.next.platformCode,'4')
  const s52=new Simulation(makeService(['ko','et','py'],'S52',1),true)
  s52.current=2;s52.s=s52.service.end
  const front=s52.track.frame(s52.s),rear=s52.track.frame(s52.s-37)
  assert.equal(s52.platformSide,-1)
  assert.ok(Math.abs(front.y-(11.30-13-.07+bayDepth))<.001)
  const regular=s52.track.bayMain.frame(s52.s+6.5)
  assert.ok(Math.abs(Math.hypot(front.x-regular.x,front.z-regular.z)-baySide)<.01)
  s52.reverse()
  assert.equal(s52.here.railRef,'5')
  assert.equal(s52.platformSide,1)
  assert.ok(distance(rear,s52.track.frame(s52.s))<.02)
  assert.ok(distance(front,s52.track.frame(s52.s-37))<.02)
})

test('Pyramide bay uses its mapped regional stop and keeps the stopping offset on reversal',()=>{
  const sim=new Simulation(makeService(['ko','et','py'],'S52',1),true)
  const stop=sim.service.stops.at(-1),source=stopBoardSources(sim.track,stop)
  assert.equal(source.coupled.id,9332104959)
  assert.equal(source.single,null)
  sim.current=stop.index
  sim.s=stopTarget(sim.track,stop)
  const front=sim.track.frame(sim.s),rear=sim.track.frame(sim.s-vehicleLength(sim.service))
  assert.ok(Math.hypot(front.x-411.91,front.z+609.08)<.6)
  const doors=doorCentersFor(sim.service)
  assert.equal(releaseAt(sim.track,stop,sim.s,doors,sim.platformSide),(1<<doors.length)-1)
  sim.reverse()
  assert.equal(sim.here.railRef,'5')
  assert.ok(Math.abs(sim.s-stopTarget(sim.track,sim.here))<.01)
  assert.ok(distance(sim.track.frame(sim.s),rear)<.6)
})

test('Pyramide bay renders its regional marker at the mapped position',()=>{
  const previousDocument=globalThis.document
  const context=new Proxy({},{
    get:(target,key)=>key in target?target[key]:
      key==='measureText'?()=>({width:80}):
      key==='createLinearGradient'||key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{},
    set:(target,key,value)=>(target[key]=value,true)
  })
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const material=new MeshBasicMaterial()
  let station
  try {
    const sim=new Simulation(makeService(['ko','et','py'],'S52',1),true)
    const stop=sim.service.stops.at(-1)
    station=buildStation(sim.track.bayMain,stop,{
      main:material,tunnel:material,glazing:material,shadow:null,flare:null
    },sim.track)
    station.updateMatrixWorld(true)
    const markers=station.userData.marker.children
    assert.equal(markers.length,1)
    assert.equal(markers[0].name,'2S')
    assert.equal(markers[0].userData.sourceId,9332104959)
    const position=markers[0].getWorldPosition(new Vector3())
    assert.ok(Math.hypot(position.x-411.91,position.z+609.08)<.6)
  } finally {
    if(station)dispose(station,new Set([material]))
    material.dispose()
    if(previousDocument===undefined)delete globalThis.document
    else globalThis.document=previousDocument
  }
})

test('Pyramide bay overrun is clamped relative to its mapped target',()=>{
  const sim=new Simulation(makeService(['ko','et','py'],'S52',1))
  const target=stopTarget(sim.track,sim.next)
  sim.doorMode='closed'
  sim.auto=false
  sim.s=target+16.1
  sim.step(.01)
  assert.ok(Math.abs(sim.s-(target+16))<.001)
  assert.equal(sim.v,0)
})
