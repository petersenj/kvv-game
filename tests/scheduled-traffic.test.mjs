import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {departureRows,scheduledDepartures,timetableClock} from '../src/simulation/timetable.js'
import {vehicleMaxSpeed} from '../src/vehicles/vehicle-layout.js'
import {singleTrackWait} from '../src/simulation/scheduled-traffic.js'
import {createCounterTraffic,counterOffset} from '../src/simulation/counter-traffic.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

function at(line,stop){
  const i=lines.findIndex(l=>l.id===line)
  return new Simulation(route(i,false,lines[i].stops.indexOf(stop)))
}

test('Opposing S5 dwells at Durlacher Tor with the platform headsign and departs at 08:14',()=>{
  const sim=at('1','du'),train=createCounterTraffic()
  const [board]=departureRows(sim.service,true,sim.here,'2',sim)
  assert.equal(board.line,'S5')
  assert.equal(board.wait,2)
  sim.time=90
  const inbound=train(sim)
  assert.equal(inbound.destination,board.target)
  assert.equal(inbound.id,board.line)
  const approach=sim.counterDistance,pass=sim.counterOffsets.cycle
  sim.time=109
  train(sim)
  const position=sim.counterDistance
  assert.ok(position<approach)
  sim.time=119
  assert.equal(train(sim).destination,board.target)
  assert.equal(sim.counterDistance,position)
  assert.equal(counterOffset(sim),position)
  assert.equal(sim.counterVelocity,0)
  sim.time=124
  train(sim)
  assert.ok(sim.counterDistance<position)
  assert.equal(sim.counterOffsets.cycle,pass)
  sim.timetableOffset=365*86400
  assert.equal(train(sim),null)
  assert.equal(sim.counterLength,0)
  assert.equal(counterOffset(sim),Infinity)
})

test('S31 and S32 appear on the separate surveyed mainline rail at Untergrombach',()=>{
  const graph=getRailGraph()
  for(const id of ['S31','S32']){
    const sim=at(id,'08215:1854'),train=createCounterTraffic()
    sim.time=231
    const service=train(sim)
    assert.equal(service.id,id)
    assert.equal(service.destination,'Karlsruhe Hauptbahnhof')
    assert.equal(singleTrackWait(sim),0)
    assert.equal(sim.counterVelocity,0)
    for(let d=0;d<sim.counterLength;d+=3){
      const s=sim.s+sim.counterDistance+d
      assert.ok(sim.track.singleAt(s))
      const [x,,z]=sim.counterPath.at(s)
      assert.ok(graph.nearby(x,z,1).some(e=>graph.project(e,x,z).distance<.1))
      for(let j=-80;j<=80;j+=2){
        const [u,,v]=sim.track.at(sim.s+j)
        assert.ok(Math.hypot(u-x,v-z)>3.5)
      }
    }
  }
})

test('A scheduled meet before Sophienstraße holds the driver until the opposing tram clears',()=>{
  const sim=at('4','k40'),train=createCounterTraffic(),initial=sim.s
  const first=sim.schedule[sim.next.index],planned=first.arrival
  sim.auto=true
  while(sim.time<60)sim.step(.1)
  assert.equal(sim.s,initial)
  assert.equal(sim.v,0)
  assert.match(sim.cue,/Gegenverkehr/)
  assert.equal(train(sim).destination,'Waldstadt')
  assert.ok(sim.track.singleAt(sim.s+sim.counterDistance))
  while(sim.time<114)sim.step(.1)
  assert.ok(sim.v>0)
  assert.ok(first.arrival>planned+90)
  while(!sim.results.length&&sim.time<360)sim.step(.1)
  assert.equal(sim.results[0].score,100)
})

test('A driver already in the block is neither stopped nor met on the same rail',()=>{
  const sim=at('4','k40'),train=createCounterTraffic()
  sim.time=60
  sim.s=(sim.here.pos+sim.next.pos)/2
  sim.legTime=10
  assert.equal(singleTrackWait(sim),0)
  assert.equal(train(sim),null)
  sim.setFree(true)
  assert.equal(singleTrackWait(sim),0)
})

test('Rounded one-minute running times allow braking without exceeding the vehicle limit',()=>{
  const [a]=scheduledDepartures('k1210',{next:'08215:1220',legs:true})
  const [b]=scheduledDepartures('08215:1220',{next:'08215:1221',legs:true})
  assert.equal(a.run,b.run)
  assert.equal(a.end,b.start)
  assert.equal(timetableClock(b.start),'08:14')
  const i=lines.findIndex(l=>l.id==='S1')
  const sim=new Simulation(route(i,true,lines[i].back.indexOf('08215:1220')))
  sim.s=(sim.here.pos+sim.next.pos)/2
  sim.time=(a.start+a.end-12)/2
  const service=createCounterTraffic()(sim)
  assert.equal(service.id,a.line)
  assert.ok(sim.counterVelocity>0&&sim.counterVelocity*3.6<=vehicleMaxSpeed(service)+.01)
})

test('The NVBW S3 departs on track 2a and brakes to a stop on the separate track at Untergrombach',()=>{
  const sim=at('S31','08215:1854'),train=createCounterTraffic()
  const [board]=scheduledDepartures(sim.next.id,{next:sim.here.id,ref:'2a',time:360,legs:true})
  assert.equal(board.line,'S3')
  assert.equal(board.start,360)
  assert.equal(board.end,540)
  sim.time=532
  const service=train(sim)
  assert.equal(service.id,board.line)
  assert.equal(service.destination,board.target)
  assert.equal(service.vehicle,'DBRegio')
  assert.equal(sim.counterLength,67)
  assert.ok(sim.counterDistance>30&&sim.counterDistance<40)
  assert.ok(sim.counterVelocity>0)
  sim.time=board.end
  assert.equal(train(sim).id,'S3')
  assert.equal(sim.counterVelocity,0)
  assert.equal(sim.counterDistance,0)
  assert.equal(singleTrackWait(sim),0)
})

test('RB44 keeps its full minute of dwell between linked NVBW legs',()=>{
  const i=lines.findIndex(l=>l.id==='S7'),train=createCounterTraffic()
  const sim=new Simulation(route(i,true,lines[i].back.indexOf('08211:35113')))
  const arrival=(22*60+29-492)*60
  let pass
  for(const elapsed of [0,15,30,45,59,65]){
    sim.time=arrival+elapsed
    assert.equal(train(sim).id,'RB44')
    pass??=sim.counterOffsets.cycle
    assert.equal(sim.counterOffsets.cycle,pass)
    if(elapsed<60)assert.equal(sim.counterVelocity,0)
    else assert.ok(sim.counterDistance<0&&sim.counterVelocity>0)
  }
})
