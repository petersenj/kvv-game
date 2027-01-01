import test from 'node:test'
import assert from 'node:assert/strict'
import { lines,route } from '../src/network/network.js'
import { getRailGraph } from '../src/network/sidetracks-graph.js'
import { Simulation } from '../src/simulation/simulation.js'
import { stopTarget } from '../src/simulation/boarding.js'
import { vehicleLength } from '../src/vehicles/vehicle-layout.js'
import { TrafficFlow } from '../src/world/traffic/traffic-motion.js'
import { crossings,crossingSpans,createCrossingControl,armDrop,warning,lowering } from '../src/world/crossings/level-crossings-state.js'
import { crossingModel } from '../src/world/crossings/level-crossings.js'
import data from '../src/data/level-crossings.json' with {type:'json'}

const service=(reverse,first)=>route(lines.findIndex(l=>l.id==='S1'),reverse,first)
const site=name=>crossings.find(c=>c.name===name).index
const mat={main:undefined,shared:new Set()}

test('masts, arms and railings of the level crossings stay clear of every track',()=>{
  const graph=getRailGraph()
  const gap=([x,z])=>Math.min(20,...graph.nearby(x,z,20).map(e=>graph.project(e,x,z).distance))
  assert.equal(crossings.length,19)
  for(const c of crossings){
    for(const m of c.masts)assert.ok(gap(m.at)>2.7,c.name)
    for(const a of c.arms)for(let u=0;u<=a.length;u+=.25)
      assert.ok(gap([a.at[0]+a.side*u*Math.cos(a.angle),a.at[1]+a.side*u*Math.sin(a.angle)])>2.7,c.name)
    for(const r of c.railings)for(const p of r)assert.ok(gap(p)>2.2,c.name)
  }
  assert.ok(data.signs.some(s=>s[7]==='7,0'))
})

test('S1 runs over all crossings near Ettlingen in both directions, S2 over none',()=>{
  for(const reverse of [false,true])
    assert.deepEqual(crossingSpans(new Simulation(service(reverse)).track).map(q=>q.site).sort((a,b)=>a-b),crossings.slice(0,11).map(c=>c.index))
  assert.deepEqual(crossingSpans(new Simulation(route(lines.findIndex(l=>l.id==='S2'))).track),[])
})

test('barriers are down before the train arrives and open again behind it, and no car is on the tracks',()=>{
  for(const [reverse,from,to] of [[false,'k1210','08215:1231'],[true,'08215:1231','k1210']]){
    const start=service(reverse).stops.findIndex(s=>s.id===from),sim=new Simulation(service(reverse,start))
    const control=createCrossingControl(),flow=new TrafficFlow(),spans=crossingSpans(sim.track)
    const end=sim.service.stops.find(s=>s.id===to).pos,length=vehicleLength(sim.service),passed=new Set(),opened=new Set()
    let waiting=0
    for(let k=0;k<30000&&sim.s<end;k++){
      sim.auto=true;sim.step(.05);sim.events.length=0
      const clocks=control(sim)
      if(k%2)continue
      flow.update(sim)
      for(const span of spans){
        const c=crossings[span.site]
        if(sim.s<span.from||span.from<sim.service.stops[start].pos)continue
        if(sim.s-length<span.to){
          passed.add(c.name)
          assert.equal(armDrop(clocks[c.index]),1,`${c.name} ${reverse}`)
          for(const car of flow.cars)for(const [x,z] of c.nodes)
            assert.ok(Math.hypot(car.x-x,car.z-z)>3,`${c.name} ${reverse} lane ${car.lane.id}`)
          waiting=Math.max(waiting,flow.cars.filter(car=>!car.v&&Math.hypot(car.x-c.x,car.z-c.z)<30).length)
        }else if(sim.s-length>span.to+140){
          opened.add(c.name)
          assert.equal(clocks[c.index],0,`${c.name} ${reverse}`)
        }
      }
    }
    assert.ok(passed.size>=9&&opened.size>=8,`${passed.size} ${opened.size}`)
    assert.ok(waiting>0)
  }
})

test('a crossing behind a stop stays open until the departure is near',()=>{
  // Neuwiesenreben lies 40 m behind the northbound stop.
  const trip=service(true),index=trip.stops.findIndex(s=>s.id==='08215:1220')
  const sim=new Simulation(service(true,index)),control=createCrossingControl(),here=site('Neuwiesenreben')
  sim.setFree(true);sim.dwell=60;sim.s=stopTarget(sim.track,sim.here)
  sim.planStart=null;sim.plan=null
  assert.equal(control(sim)[here],0)
  sim.dwell=0
  for(let i=0;i<120;i++){sim.time+=.1;control(sim)}
  assert.equal(sim.levelCrossings[here],warning+lowering)
})

test('an oncoming train keeps a crossing closed behind the own one',()=>{
  const sim=new Simulation(service(false)),control=createCrossingControl()
  const span=crossingSpans(sim.track).find(q=>q.site===site('Hermann-Löns-Weg'))
  sim.s=span.to+vehicleLength(sim.service)+20;sim.v=15
  sim.counterDistance=Infinity;sim.counterLength=0
  assert.equal(control(sim)[span.site],0)
  sim.counterLength=40;sim.counterDistance=20
  for(let i=0;i<130;i++){sim.time+=.1;control(sim)}
  assert.equal(sim.levelCrossings[span.site],warning+lowering)
  sim.counterDistance=span.from-sim.s-60
  for(let i=0;i<130;i++){sim.time+=.1;control(sim)}
  assert.equal(sim.levelCrossings[span.site],0)
})

test('the arms point upwards when open and lie level when closed',()=>{
  const model=crossingModel(crossings[site('Rheinstraße')],mat)
  const tips=()=>{
    model.updateMatrixWorld(true)
    return model.children.filter(c=>c.children[0]?.children[0]&&c.rotation.y).map(c=>{
      const mesh=c.children[0].children[0];mesh.geometry.computeBoundingBox()
      return mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).max.y-c.position.y
    })
  }
  model.userData.show(0)
  assert.equal(tips().length,crossings[site('Rheinstraße')].arms.length)
  assert.ok(tips().every(h=>h>1.8))
  model.userData.show(warning+lowering)
  assert.ok(tips().every(h=>h<.2))
})

test('A free drive past a stop closes the crossing in time and the bell ends with lowering',()=>{
  const sim=new Simulation(service(true),true),control=createCrossingControl()
  const span=crossingSpans(sim.track).find(q=>q.site===site('Neuwiesenreben'))
  sim.current=sim.service.ids.indexOf('08215:1220')-1
  sim.s=span.from-500;sim.v=5;sim.doors=0;sim.doorMode='closed'
  let rang=false
  for(;sim.s<=span.from;sim.s+=.5){
    sim.time+=.1
    control(sim)
    rang||=control.closing.has(span.site)
  }
  assert.ok(rang)
  assert.equal(armDrop(sim.levelCrossings[span.site]),1)
  assert.ok(!control.closing.has(span.site))
  sim.s=span.to+vehicleLength(sim.service)+1
  sim.time+=.1
  assert.ok(armDrop(control(sim)[span.site])<1)
  assert.ok(!control.closing.has(span.site))
})
