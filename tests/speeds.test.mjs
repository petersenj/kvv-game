import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lines, route, Simulation} from '../src/simulation/simulation.js'
import {railChoice,railDirections} from '../src/network/rail-drive.js'

const rinklingen='de:08215:1550:1:1'
function start(line,stop,free=false,reverse=false){
  const i=lines.findIndex(l=>l.id===line)
  const first=(reverse?lines[i].back:lines[i].stops).indexOf(stop)
  assert.ok(first>=0)
  return new Simulation(route(i,reverse,first),free)
}

test('S4 follows the posted 100, 70, 80 profile from Rinklingen to Bretten',()=>{
  const sim=start('S4',rinklingen)
  assert.equal(sim.next.id,'08215:1551')
  for(const [delta,limit] of [[320,100],[720,70],[1080,80]]){
    sim.s=sim.here.pos+delta
    assert.equal(sim.limit,limit)
    assert.equal(sim.limitEstimated,false)
  }
  assert.equal(sim.maxSpeed,100)
  sim.s=sim.here.pos+405
  assert.equal(sim.nextLimit.limit,70)
  assert.ok(Math.abs(sim.nextLimit.start-sim.s-237)<2)
  // The short untagged link inside the station is surrounded by 70s.
  sim.s=sim.here.pos+912
  assert.equal(sim.limitEstimated,true)
  assert.equal(sim.limit,70)
  assert.equal(sim.nextLimit.limit,80)
})

test('The selected track at Yorckstraße determines the limit beyond the platform',()=>{
  const sim=start('2','mu',true)
  for(let s=sim.s;s<sim.next.pos;s++){
    sim.s=s
    assert.equal(sim.limit,40)
  }
  sim.s=sim.here.pos+240
  const before=sim.switchInfo.pos-3
  for(const [turn,limit] of [[0,20],[-1,50],[1,20]]){
    sim.s=before
    if(turn)sim.switch(turn)
    sim.s=sim.next.pos+85
    assert.equal(sim.limit,limit)
    assert.equal(sim.limitEstimated,false)
    if(limit===50){
      // The slow branch crosses the smoothed alignment at this turnout.
      for(let d=90;d<120;d++){
        sim.s=sim.next.pos+d
        assert.equal(sim.limit,50)
      }
    }
  }
})

test('Direction on the same S8 track follows the OSM way, not the line order',()=>{
  // OSM 4281270 has maxspeed:forward=60 and maxspeed:backward=50.
  const out=start('S8','08237:1201'),back=start('S8','08237:1221',false,true)
  out.s+=328
  back.s+=2184
  const a=out.track.frame(out.s),b=back.track.frame(back.s)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<3)
  assert.equal(out.limit,60)
  assert.equal(back.limit,50)
  assert.ok(!out.limitEstimated&&!back.limitEstimated)
})

test('The city tunnel ignores crossing surface trams and marks missing values',()=>{
  for(const id of ['du','kr','ka']){
    const sim=start('1',id)
    for(;sim.s<sim.next.pos;sim.s++)assert.equal(sim.limit,60,id)
  }
  const opposite=start('1','ka',false,true)
  opposite.s+=70
  assert.equal(opposite.limit,30)
  const gap=start('1','du',false,true)
  gap.s+=120
  assert.equal(gap.limitEstimated,true)
  assert.equal(gap.limit,50)
})

test('Bretten tracks 5 and 6 have separate speeds in Gleisfahrt',()=>{
  for(const dir of railDirections('08215:1551')){
    for(const [ref,limit] of [['5',80],['6',60]]){
      const sim=new Simulation(railChoice(dir,ref,'S4').service)
      assert.equal(sim.limit,limit)
      assert.ok(!sim.limitEstimated)
      sim.reverse()
      assert.equal(sim.limit,limit)
    }
  }
})

test('Assisted manual driving and the autopilot brake before the S4 restriction',()=>{
  for(const auto of [false,true]){
    const sim=start('S4',rinklingen)
    sim.auto=auto
    sim.assist=!auto
    if(!auto)sim.toggleDoors()
    const controls=auto?{}:{power:true}
    let early=false,peak=0
    while(sim.s-sim.here.pos<645&&sim.time<100){
      sim.step(1/60,controls)
      peak=Math.max(peak,sim.speed)
      if(sim.limit===100&&sim.speed<77&&sim.acc<-.4&&sim.cue==='Bremsassistent')early=true
    }
    assert.ok(peak>90&&peak<=100.01)
    assert.ok(early)
    assert.equal(sim.limit,70)
    assert.ok(sim.speed>=69&&sim.speed<70.1)
  }
})

test('Manual free driving and cruise power do not enforce a speed restriction',()=>{
  for(const sprint of [false,true]){
    const sim=start('S4',rinklingen,true)
    if(sprint)assert.ok(sim.selectSprint(true))
    sim.toggleDoors()
    while(sim.s-sim.here.pos<745&&sim.time<60)sim.step(.05,{power:true})
    assert.equal(sim.limit,70)
    assert.ok(sim.speed>150)
    assert.equal(sim.penalty,0)
    assert.equal(sim.cue,'')
  }
})

test('Line scoring allows enough time for lower limits, including several close reductions',()=>{
  const sim=start('2','k41')
  sim.auto=true
  while(!sim.results.length&&sim.time<120){
    sim.step(.05)
    assert.ok(sim.speed<=sim.limit+.1)
  }
  assert.equal(sim.here.id,'k1101')
  assert.ok(sim.results[0].delay<=4)
  assert.ok(sim.results[0].score>=95)
})
