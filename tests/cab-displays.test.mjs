import test from 'node:test'
import assert from 'node:assert/strict'
import {createRefresh,displayIntervals,slowdown} from '../src/vehicles/cab/cab-refresh.js'
import {driverView,routeView,statusView} from '../src/vehicles/cab/cab-instruments.js'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {drivingState} from '../src/ui/ui.js'
import {initialRoute} from '../src/network/network.js'

// Everything on the displays changes in every frame of a 60 Hz picture.
function drive(scale,seconds=20){
  const refresh=createRefresh(displayIntervals),count=[0,0,0]
  for(let i=0;i<seconds*60;i++){
    const due=refresh([0,1,2].map(()=>({value:i,urgent:''})),i*1000/60,scale,i===0)
    if(i){assert(due.length<=1);for(const k of due)count[k]++}
  }
  return count.map(n=>n/seconds)
}

test('Displays refresh at their own rate and one at a time',()=>{
  const [driver,route,status]=drive(1)
  assert(driver>6.8&&driver<=8,driver)
  assert(route>3.4&&route<=4,route)
  assert(status>.85&&status<=1,status)
})

test('A reduced dynamic resolution also slows the displays',()=>{
  assert.deepEqual([1,.85,.7,.6,.5].map(slowdown),[1,2,2,4,4])
  const near=(rates,wanted)=>rates.forEach((rate,i)=>assert(rate>wanted[i]*.85&&rate<=wanted[i],rates.join()))
  near(drive(.7),[4,2,.5])
  near(drive(.5),[2,1,.5])
})

test('An unchanged display is not drawn again and a warning does not wait',()=>{
  const refresh=createRefresh([[1000,2000]]),view=(value,urgent)=>[{value,urgent}]
  assert.deepEqual(refresh(view(1,'a'),0),[0])
  assert.deepEqual(refresh(view(1,'a'),5000),[])
  assert.deepEqual(refresh(view(2,'a'),5010),[0])
  assert.deepEqual(refresh(view(3,'a'),5200),[])
  assert.deepEqual(refresh(view(3,'b'),5200),[0])
  assert.deepEqual(refresh(view(3,'b'),5200,1,true),[0])
})

test('The views follow speed, doors and emergency braking',()=>{
  const sim=new Simulation(initialRoute())
  const before=[driverView(sim),statusView(sim),routeView(sim,null)]
  assert.equal(before[0].speed,0)
  assert.equal(before[2].stops[0],sim.here.name)
  sim.v=10
  assert.equal(driverView(sim).speed,36)
  sim.emergency=true
  assert.equal(driverView(sim).label,'Notbremsung')
  assert.notEqual(driverView(sim).urgent,before[0].urgent)
  assert.notEqual(statusView(sim).urgent,before[1].urgent)
})

test('HUD and cab explain the S32 hold at Gochsheim with and without autopilot',()=>{
  const line=lines.findIndex(l=>l.id==='S32')
  for(const auto of [false,true]){
    const sim=new Simulation(route(line,false,lines[line].stops.indexOf('08215:32007')))
    sim.setClock('08:20')
    sim.auto=auto
    const input=auto?{}:{power:true}
    if(!auto)sim.toggleDoors()
    while(sim.time<289)sim.step(.25,input)
    assert.equal(sim.counterWait,2)
    assert.equal(drivingState(sim,input),'Gegenverkehr')
    assert.equal(driverView(sim).label,'Gegenverkehr')
    assert.deepEqual(routeView(sim,null).event,{departing:true,late:false,clock:'08:24:51',text:'Warten 0:02'})
    assert.equal(sim.scheduledEvent.departure,289)
    while(sim.time<292)sim.step(.25,input)
    assert.equal(drivingState(sim,input),auto?'Autopilot':'Beschleunigen')
    assert.notEqual(driverView(sim).label,'Gegenverkehr')
    assert.equal(routeView(sim,null).event.departing,false)
  }
})
