import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {counterServices} from '../src/network/network.js'
import {Simulation,route,lines} from '../src/simulation/simulation.js'
import {createCounterSignal,createGreeting,counterSpeed} from '../src/simulation/counter-traffic.js'
import {bendAt,junctionTurns,hazard} from '../src/simulation/turn-signals.js'
import {sidePositions} from '../src/vehicles/train-lamps.js'
import {lamps as dualLamps} from '../src/vehicles/models/gt8-100c-2s.js'
import {lamps as localLamps} from '../src/vehicles/models/net-2012.js'
import {lamps as regionalLamps} from '../src/vehicles/models/et-2010.js'
import {makeTrain} from '../src/vehicles/train.js'
import {createSprint} from '../src/vehicles/sprint/sprint.js'

const drive=(sim,seconds,input={})=>{for(let i=0;i<seconds*60;i++)sim.step(1/60,input)}
const started=(id='1')=>{
  const sim=new Simulation(route(lines.findIndex(line=>line.id===id)))
  sim.toggleDoors();drive(sim,3)
  return sim
}

test('Brake lamps follow the driver, the emergency brake and the autopilot, but not rolling',()=>{
  const sim=started()
  assert.ok(sim.braking,'held at the platform')
  sim.assist=false
  drive(sim,6,{power:true})
  assert.equal(sim.braking,false)
  drive(sim,1)
  assert.equal(sim.braking,false,'rolling')
  drive(sim,.1,{brake:true})
  assert.equal(sim.braking,true)
  drive(sim,.1)
  assert.equal(sim.braking,false)
  sim.activateEmergency();drive(sim,.1)
  assert.equal(sim.braking,true)

  const auto=started()
  auto.auto=true
  let changes=0,last,seen=false
  while(!auto.results.length&&auto.time<300){
    auto.step(1/60)
    if(auto.v>1&&auto.acc<-.5)seen||=auto.braking
    if(auto.braking!==last){changes++;last=auto.braking}
  }
  assert.ok(auto.results.length&&seen)
  assert.ok(changes<14,'flickering: '+changes)
})

test('The indicator switch flashes one side, changes over and cancels',()=>{
  const sim=started()
  sim.indicate(-1)
  const lit=new Set()
  for(let i=0;i<90;i++){sim.step(1/60);lit.add(sim.turnLit)}
  assert.deepEqual([...lit].sort(),[-1,0])
  sim.indicate(1);assert.equal(sim.turnSignal,1)
  sim.indicate(1);assert.equal(sim.turnSignal,0)
  assert.equal(sim.turnLit,0)
  sim.indicate(hazard);assert.equal(sim.turnLit,hazard)
  sim.auto=true;drive(sim,1);assert.equal(sim.turnSignal,hazard,'not replaced by the autopilot')
  sim.indicate(hazard);assert.equal(sim.indicator,0)
})

test('The autopilot indicates towards each bend at a junction and stays dark elsewhere',()=>{
  for(const id of ['2','4','S4']){
    const sim=started(id)
    sim.auto=true
    let runs=0,previous=0,dark=0
    while(!sim.finished&&runs<4&&sim.time<2400){
      sim.step(1/30)
      if(sim.turnSignal&&sim.turnSignal!==previous){
        runs++
        const next=junctionTurns(sim.track,sim.s).find(t=>t.end+12>sim.s)
        assert.equal(next.side,sim.turnSignal,id)
        assert.equal(bendAt(sim.track,sim.s,next.end+4).side,sim.turnSignal,id)
      }
      if(!sim.turnSignal)dark++
      previous=sim.turnSignal
    }
    assert.equal(runs,4,id)
    assert.ok(dark>sim.time*15,id)
  }
  const manual=started('2')
  manual.assist=false
  for(let i=0;i<3000;i++){manual.step(1/30,{power:manual.speed<30});assert.equal(manual.turnSignal,0)}
})

test('An oncoming driver greets once per pass with two to four flashes on the near side',()=>{
  for(const [offset,expected] of [[-3,-1],[3,1]])for(const [draw,count] of [[0,2],[.33,2],[.34,3],[.66,3],[.67,4],[.99,4]]){
    const track={frame:()=>({c:1,b:0}),at:()=>[0,0,0],opposite:{at:()=>[offset,0,0]}}
    const sim={track,s:0,v:10,time:0,counterOffsets:{cycle:1},counterDistance:212}
    const draws=[0,draw],greet=createGreeting(()=>draws.shift())
    const starts=[]
    let flashes=0,last=0
    for(;sim.counterDistance>-150;sim.time+=1/60,sim.counterDistance-=20.4/60){
      const side=greet(sim)
      if(side){
        assert.equal(side,expected)
        if(!last){flashes++;starts.push(sim.counterDistance)}
      }
      last=side
    }
    assert.equal(flashes,count)
    assert.ok(starts[0]>10&&starts[0]<25,'just before the cabs meet: '+starts[0])
    assert.ok(starts.at(-1)<10&&starts.at(-1)>-25,'while the side is still passing: '+starts.at(-1))
  }
})

test('Four in five oncoming drivers greet, decided once per pass',()=>{
  const track={frame:()=>({c:1,b:0}),at:()=>[0,0,0],opposite:{at:()=>[-3,0,0]}}
  const sim={track,s:0,v:10,time:0,counterOffsets:{cycle:0},counterDistance:212}
  let draws=0,greeted=0
  // Each pass draws whether to greet, then the number of flashes.
  const greet=createGreeting(()=>draws++%2?.5:(draws>>1)%10/10)
  for(let cycle=0;cycle<20;cycle++){
    sim.counterOffsets={cycle}
    let lit=false
    for(sim.counterDistance=212;sim.counterDistance>-150;sim.time+=1/60,sim.counterDistance-=20.4/60)lit=!!greet(sim)||lit
    assert.equal(draws,(cycle+1)*2)
    assert.equal(lit,cycle%10<8)
    greeted+=lit
  }
  assert.equal(greeted,16)
})

test('An oncoming train indicates its own junction turns, which win over a greeting',()=>{
  const matches=(q,o)=>q.id===o.id&&q.destination===o.destination
  let turns=0,diverging=0
  for(const id of ['2','4','S4']){
    const {track}=started(id)
    const all=track.route.branches.flatMap(b=>junctionTurns(track,b.pos,0,-1))
    for(const turn of new Set(all)){
      assert.ok(turn.start>turn.end)
      // The heading changes the other way round for the oncoming driver.
      const a=track.frame(turn.start).a,b=track.frame(turn.end).a
      assert.equal(Math.sign(Math.sin(b-a)),turn.side,id)
      const taking=counterServices(track.route,turn.end).services
      const other=counterServices(track.route,turn.start+counterSpeed*4).services.find(q=>!taking.some(o=>matches(q,o)))
      const run=service=>{
        const lit=new Set(),signal=createCounterSignal(()=>-turn.side)
        const sim={track,s:0,v:0,time:0}
        for(let front=turn.start;front>turn.end;front-=counterSpeed/60,sim.time+=1/60){
          sim.counterDistance=front
          lit.add(signal(sim,service))
        }
        return lit
      }
      if(taking.length){
        turns++
        const lit=run(taking[0])
        assert.ok(lit.has(turn.side)&&!lit.has(-turn.side),id+' at '+turn.start)
      }
      if(other){diverging++;assert.deepEqual([...run(other)],[-turn.side],'only greets')}
    }
  }
  assert.ok(turns>5,'turns: '+turns)
  assert.ok(diverging>0,'diverging: '+diverging)
  // Away from junctions and without a train the greeting is unchanged.
  const {track}=started('2'),signal=createCounterSignal(()=>1)
  assert.equal(signal({track,s:0,v:0,time:0,counterDistance:Infinity},null),1)
})

test('Side indicators match the number on each prototype, including coupled units',()=>{
  const count=(side,cars)=>cars.reduce((n,[car,len,plain])=>n+sidePositions(side,car,len,plain).length,0)
  assert.equal(count(dualLamps.side,[[0,13.77],[1,9.47],[2,13.77]]),4)
  assert.equal(count(localLamps.side,[[0,12.9],[1,10.66],[2,12.9]]),4)
  assert.equal(count(regionalLamps.side,[[0,12.69],[1,10.6,true],[2,12.69]]),4)
  // Mirrored about the middle of the vehicle.
  assert.equal(sidePositions(dualLamps.side,2,13.77)[0].z,13.77-sidePositions(dualLamps.side,0,13.77)[0].z)
})

test('Every vehicle lights brake lamps at the rear and indicators on the correct side',()=>{
  const previous=globalThis.document
  globalThis.document={createElement(){
    const canvas={getContext:()=>new Proxy({canvas},{get:(target,key)=>target[key]??(key==='createLinearGradient'||key==='createRadialGradient'?()=>({addColorStop(){}}):key==='measureText'?()=>({width:10}):()=>{}),set:()=>true})}
    return canvas
  }}
  try{
    const mat=()=>({main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()})
    const service=id=>({id,destination:'Karlsruhe'})
    const fleet=[...['1','2','5','S4','S31'].flatMap(id=>[false,true].map(traffic=>[id+traffic,makeTrain(mat(),service(id),traffic)])),
      ['Sprint',createSprint(mat(),{...service('1'),sprint:true})]]
    for(const [name,train] of fleet){
      const at=kind=>{
        const points=[]
        train.group.updateMatrixWorld(true)
        train.group.traverse(o=>{
          if(o.name!==kind||!o.visible)return
          points.push(new T.Box3().setFromObject(o.children.length?o.children[0]:o).getCenter(new T.Vector3()))
        })
        return points
      }
      assert.equal(at('Bremslicht').length+at('Blinker').length,0,name)
      train.signal(true,0)
      assert.ok(at('Bremslicht').length>=2,name)
      assert.equal(at('Blinker').length,0,name)
      for(const side of [-1,1]){
        train.signal(false,side)
        assert.equal(at('Bremslicht').length,0,name)
        const points=at('Blinker')
        assert.ok(points.length>=2,name)
        for(const p of points)assert.equal(Math.sign(p.x),side,name)
      }
      train.signal(false,hazard)
      assert.deepEqual([...new Set(at('Blinker').map(p=>Math.sign(p.x)))].sort(),[-1,1],name)
      train.signal(false,0)
      assert.equal(at('Blinker').length,0,name)
    }
  }finally{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  }
})
