import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,Group,MeshBasicMaterial,Raycaster,Vector3 } from 'three'
import { Simulation,Track } from '../src/simulation/simulation.js'
import { makeService } from '../src/network/network.js'
import { returnPath } from '../src/network/terminal-rails.js'
import { marketRoutes,marketSpans } from '../src/stations/tunnel/market-layout.js'
import { buildMarketChamber } from '../src/stations/tunnel/market-chamber.js'
import { baySide,bayDepth,bayEnd,joint,turnout } from '../src/track/pyramid.js'
import { stopTarget,stopBoardSources,releaseAt } from '../src/simulation/boarding.js'
import { doorCentersFor,vehicleLength } from '../src/vehicles/vehicle-layout.js'
import { buildStation } from '../src/stations/station.js'
import { StationBatch } from '../src/stations/station-geometry.js'
import { staircase,lift } from '../src/stations/tunnel/station-tunnel-access.js'
import { stationMotion } from '../src/stations/tunnel/station-tunnel-motion.js'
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

test('Pyramide bay stop target follows the vehicle length when switching to the Sprint',()=>{
  for(const id of ['S12','S1','S52','S7']){
    const sim=new Simulation(makeService(['ko','et','py'],id,1),true)
    sim.current=2;sim.s=stopTarget(sim.track,sim.service.stops[2])
    sim.reverse()
    const {track,here}=sim
    assert.ok(here.bay&&here.index===0,id)
    const target=stopTarget(track,here)
    assert.ok(sim.selectSprint(true))
    assert.equal(sim.track,track)
    const mapped=stopBoardSources(track,here).coupled.offset
    assert.ok(Math.abs(stopTarget(track,here)-here.pos-mapped-20)<.001,id)
    assert.ok(Math.abs(sim.s-stopTarget(track,here))<.01,id)
    sim.doors=0;sim.doorMode='closed'
    sim.toggleDoors()
    assert.equal(sim.doorMode,'opening',id)
    sim.step(5)
    assert.ok(sim.selectSprint(false))
    assert.equal(stopTarget(track,here),target,id)
    assert.ok(track.frame(sim.s-vehicleLength(sim.service)).z>-645.51,id)
  }
})

test('Pyramide bay leaves its platform on the mapped curve towards track 4',()=>{
  // Distance of way 1226629402 from track 4, by metres south of the hall centre.
  for(const [d,gap] of [[30,14.1],[40,14.2],[48,13.4],[57,11.8],[67,9.5],[77,6.9],[87,4.1],[97,1.4]])
    assert.ok(Math.abs(turnout(d)*baySide-gap)<1,d+': '+turnout(d)*baySide)
  let steepest=0
  for(let d=0;d<120;d+=.5){
    const step=(turnout(d)-turnout(d+.5))*2*baySide
    assert.ok(step>=0)
    steepest=Math.max(steepest,step)
  }
  assert.ok(steepest<.31,'Turnout angle '+steepest)
  assert.equal(turnout(bayEnd),1)
  assert.equal(turnout(joint),0)
  const sim=new Simulation(makeService(['ko','et','py'],'S52',1),true)
  sim.current=2;sim.s=stopTarget(sim.track,sim.service.stops[2])
  const at=q=>sim.track.frame(sim.s-q*vehicleLength(sim.service))
  const before=[0,.25,.5,.75,1].map(at)
  sim.reverse()
  for(const [i,q] of [1,.75,.5,.25,0].entries())assert.ok(distance(at(q),before[i])<.05)
})

test('A coupled train fits the Pyramide bay between the buffer and the entrance board',()=>{
  const sim=new Simulation(makeService(['ko','et','py','ka','eu'],'S7',1),true)
  sim.s=sim.switchInfo.pos-3
  sim.switch(1)
  const stop=sim.service.stops.at(-1),length=vehicleLength(sim.service)
  assert.equal(stop.railRef,'5')
  assert.ok(length>70)
  // Running on must not take the train through the buffer.
  sim.current=stop.index-1
  sim.doors=0;sim.doorMode='closed'
  sim.s=stopTarget(sim.track,stop)+1.4;sim.v=5
  sim.step(.1)
  assert.equal(sim.s,stopTarget(sim.track,stop)+1.5)
  assert.equal(sim.v,0)
  assert.ok(sim.track.frame(sim.s).z>-645.2)
  sim.v=sim.acc=0
  sim.current=stop.index
  sim.s=stopTarget(sim.track,stop)
  const all=2**doorCentersFor(sim.service).length-1
  const front=sim.track.frame(sim.s),rear=sim.track.frame(sim.s-length)
  // Mapped buffer at z -645.51 and southern end of the platform at -567.6.
  assert.ok(front.z>-644.6&&rear.z<-567.6,front.z+' '+rear.z)
  assert.equal(releaseAt(sim.track,stop,sim.s,doorCentersFor(sim.service),sim.platformSide),all)
  sim.reverse()
  assert.equal(sim.here.railRef,'5')
  assert.ok(Math.abs(sim.s-stopTarget(sim.track,sim.here))<.1)
  assert.ok(distance(sim.track.frame(sim.s),rear)<.1)
  assert.equal(sim.doorMask===-1||sim.doorMask===all,true)
  assert.equal(releaseAt(sim.track,sim.here,sim.s,doorCentersFor(sim.service),sim.platformSide),all)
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
    const shell=station.children.find(child=>child.geometry?.getAttribute('room'))
    assert.ok(shell)
    assert.equal(shell.geometry.getAttribute('room').count,shell.geometry.getAttribute('position').count)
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

test('Underground stairs and lifts meet a raised landing without bending their machinery',()=>{
  const rise=z=>.245*Math.max(0,1-Math.abs(z)/6)
  const frame={bend(vertices,height=(x,z,y)=>y>1.8?0:rise(z)){
    for(let i=0;i<vertices.length;i+=3)vertices[i+1]+=height(vertices[i],vertices[i+2],vertices[i+1])
  }}
  const plan={z:d=>d,forward:1,height:9.5},side={
    at:x=>x,wall:7,edge:1.382,bay:false,location:1,
    profile:{height:z=>.375+rise(z)}
  }
  const material=new MeshBasicMaterial()
  try{
    const stairs=new StationBatch(frame),panes=new StationBatch(frame)
    const motion=stationMotion(frame),root=new Group()
    staircase(stairs,panes,plan,side,{d:0,rise:1,lanes:'e',inside:5.5,run:12,drift:0},()=>{},motion)
    const plate=stairs.fixed.p
    assert.ok(Math.abs(plate[1]-(.375+.245+.015))<1e-8,'lower comb plate meets landing')
    assert.ok(Math.abs(plate[25]-(.375+6.19+.019))<1e-8,'upper comb plate stays at the upper hall')
    motion.finish({main:material,tunnelMotion:material},root)
    const moving=root.children[0].geometry
    assert.ok(Math.abs(moving.attributes.position.array[1]-(.375+.245))<1e-6,
      'moving treads start at the same raised landing')
    dispose(root,new Set([material]))

    const shaft=new StationBatch(frame),glass=new StationBatch(frame),carMotion=stationMotion(frame),cars=new Group()
    lift(shaft,glass,plan,side,[0,6,1],()=>{},carMotion)
    const vertices=shaft.fixed.p
    assert.ok(Math.abs(vertices[1]-(.439-.103/2+.245))<1e-8,'lift base meets landing')
    assert.ok(Math.abs(vertices[4]-vertices[1]-.103)<1e-8,'lift base remains rigid')
    assert.ok(Math.abs(Math.max(...vertices.filter((_,i)=>i%3===1))-9.5)<.01,'lift roof stays at ceiling')
    carMotion.finish({main:material,tunnelMotion:material},cars)
    const car=cars.children[0].geometry
    assert.ok(Math.abs(car.attributes.position.array[1]-(.375+.245-.001))<1e-6)
    assert.ok(Math.abs(car.attributes.motion.array[1]-(9.5-.375-.245-2.344-.335))<1e-6)
    dispose(cars,new Set([material]))
  }finally{material.dispose()}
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

test('Every bidirectional train from the south that terminates at Pyramide uses track 5',()=>{
  for(const id of ['S53','S52','S4','S7','S1','6']){
    const sim=new Simulation(makeService(['ko','et','py'],id,1),true)
    const stop=sim.service.stops.at(-1),length=vehicleLength(sim.service),doors=doorCentersFor(sim.service)
    assert.equal(stop.platformCode,'5',id)
    sim.current=stop.index
    sim.s=stopTarget(sim.track,stop)
    assert.equal(releaseAt(sim.track,stop,sim.s,doors,sim.platformSide),2**doors.length-1,id)
    const rear=sim.track.frame(sim.s-length)
    // The return trip offered in the menu after arrival.
    const back=new Simulation(makeService(returnPath(sim.service.ids,sim.service.key),sim.service.key,0,!sim.service.reverse))
    assert.equal(back.here.platformCode,'5',id)
    assert.ok(distance(back.track.frame(back.s),rear)<.1,id)
    sim.reverse()
    assert.equal(sim.here.platformCode,'5',id)
    assert.ok(distance(sim.track.frame(sim.s),rear)<.1,id)
    assert.ok(Math.abs(sim.s-stopTarget(sim.track,sim.here))<.1,id)
    assert.equal(releaseAt(sim.track,sim.here,sim.s,doors,sim.platformSide),2**doors.length-1,id)
  }
  // A through train keeps track 4, and so does one that ends beyond.
  assert.equal(makeService(['ko','et','py','ka'],'S7',1).stops[2].platformCode,'4')
  assert.equal(makeService(['ka','py','et'],'S7',0).stops[1].platformCode,'3')
})

test('Trams with doors on one side end on track 4 at Pyramide and start again from track 3',()=>{
  for(const id of ['1','2','5','S2']){
    const sim=new Simulation(makeService(['ko','et','py'],id,1),true)
    const stop=sim.service.stops.at(-1),all=2**doorCentersFor(sim.service).length-1
    assert.ok(!stop.bay,id)
    assert.equal(stop.platformCode,'4',id)
    assert.ok(!sim.service.branches.some(b=>b.kind==='bay'),id)
    sim.current=stop.index
    sim.s=stopTarget(sim.track,stop)
    assert.equal(sim.platformSide,1,id)
    assert.equal(sim.doorMask,all,id)
    sim.reverse()
    assert.equal(sim.here.id,'py',id)
    assert.equal(sim.here.platformCode,'3',id)
    assert.equal(sim.platformSide,1,id)
    assert.equal(sim.doorMask,all,id)
  }
  // Without the option for track 5, a through tram still keeps track 4.
  const through=makeService(['ko','et','py','ka','eu'],'2',1)
  assert.equal(through.stops[2].platformCode,'4')
  assert.ok(!through.branches.some(b=>b.kind==='bay'))
})

test('The vehicle and not the line decides on the terminal track at Pyramide',()=>{
  const ends=(key,vehicle)=>[['ko','et','py'],['py','et','ko']]
    .map((ids,i)=>makeService(ids,key,0,!!i,{},[],vehicle).stops[i?0:2].platformCode)
  assert.deepEqual(ends('2','S1'),['5','5'])
  assert.deepEqual(ends('S1','2'),['4','3'])
  assert.deepEqual(ends('S52','1'),['4','3'])
  // Reversing keeps the vehicle.
  const sim=new Simulation(makeService(['ko','et','py'],'S1',1,false,{},[],'2'),true)
  sim.current=2
  sim.s=stopTarget(sim.track,sim.service.stops[2])
  sim.reverse()
  assert.equal(sim.service.vehicle,'2')
  assert.equal(sim.here.platformCode,'3')
})
