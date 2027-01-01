import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {createCounterTraffic} from '../src/simulation/counter-traffic.js'
import {yardClearance,yardPlan} from '../src/vehicles/yard-trains-path.js'

test('Durlach keeps track 5 free for scheduled S3 and S31 trains in both directions',()=>{
  const line=lines.findIndex(l=>l.id==='S31')
  for(const [back,minutes,id] of [[true,13,'S3'],[false,14,'S31']]){
    const ids=back?lines[line].back:lines[line].stops
    const sim=new Simulation(route(line,back,ids.indexOf('k801')))
    // Plan the scene before the opposing train comes into view. An earlier
    // assignment on 5 must not survive a change of route either.
    const previous=[{stop:'k801',ref:'5',code:'S3'}]
    const plan=yardPlan(sim.track,sim.here,yardClearance(sim.track),previous)
    assert.ok(plan.some(q=>q.code==='RE45'))
    assert.ok(!plan.some(q=>q.ref==='5'))
    sim.time=minutes*60
    const train=createCounterTraffic()(sim)
    assert.equal(train?.id,id)
    for(let d=0;d<sim.counterLength;d+=2){
      const [x,,z]=sim.counterPath.at(sim.s+sim.counterDistance+d)
      for(const q of plan)for(const [u,v] of q.samples)assert.ok(Math.hypot(u-x,v-z)>3,q.code+' '+q.ref)
    }
  }
})

test('Decorative services avoid the surveyed opposing rails at Wörth and Baden-Baden',()=>{
  for(const [id,back,stop,ref] of [['S5',true,'07334:1731','5'],['S7',false,'08211:1847','1']]){
    const line=lines.findIndex(l=>l.id===id)
    const ids=back?lines[line].back:lines[line].stops
    const sim=new Simulation(route(line,back,ids.indexOf(stop)))
    const plan=yardPlan(sim.track,sim.here,yardClearance(sim.track))
    assert.ok(!plan.some(q=>q.ref===ref),sim.here.name)
  }
})
