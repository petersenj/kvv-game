import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chooseBranch,makeService,plannedService} from '../src/network/network.js'
import {Simulation,Track,lines,route} from '../src/simulation/simulation.js'
import {railChoice,railDirections} from '../src/network/rail-drive.js'
import {previewSwitch} from '../src/network/switch-choices.js'
import {hasRegionalPlatforms,platformSide} from '../src/stations/regional/regional-platforms-data.js'

const s4=lines.findIndex(l=>l.id==='S4')
const start='de:08215:1550:1:1'
const initial=()=>new Simulation(route(s4,false,lines[s4].stops.indexOf(start)),true)

test('Bretten previews the actual exit side on each approach without changing the route',()=>{
  const sim=initial(),{service,track,s}=sim,b=sim.switchInfo
  const rows=b.options.map((_,i)=>previewSwitch(sim,b,i))
  assert.deepEqual(rows.map(r=>r.name),['Gleis 1','Gleis 2','Gleis 3'])
  assert.deepEqual(rows.map(r=>r.side),['links','rechts','links'])
  assert.deepEqual(rows.map(r=>r.height),[55,55,55])
  assert.equal(sim.s,s)
  assert.equal(sim.track,track)
  assert.equal(sim.service,service)
  assert.equal(sim.switchInfo.index,1)
  assert.deepEqual(sim.events,[])
  for(const [i,row] of rows.entries()){
    const train=initial()
    train.switch(i-b.index)
    assert.equal('Gleis '+train.next.railRef,row.name)
    assert.equal(platformSide(train.track,train.next)<0?'links':'rechts',row.side)
  }
})

test('The city junction shows the train destination after taking each branch',()=>{
  const i=lines.findIndex(l=>l.id==='5 Einrückfahrt')
  const b=route(i).branches.find(b=>b.title==='Rüppurrer Tor'&&!b.kind)
  assert.equal(b.options.length,6)
  for(const [j,opt] of b.options.entries()){
    const sim=new Simulation(route(i,false,b.stationIndex),true)
    sim.s=b.pos-18
    const row=previewSwitch(sim,b,j)
    if(j!==b.index)sim.switch(j-b.index)
    assert.equal(row.name,opt.name)
    assert.equal(row.code,sim.service.id)
    assert.equal(row.description,sim.service.destination)
  }
})

test('Free driving can extend an endpoint and shorten a through trip at Yorckstraße',()=>{
  const end=makeService(['mu','k41'],'2')
  const sim=new Simulation(end,true)
  sim.s=250
  let choice=sim.switchInfo
  assert.equal(choice.kind,'extension')
  assert.deepEqual(choice.options.map(o=>o.id),['end','k44','k1101'])
  assert.equal(previewSwitch(sim,choice,1).description,
    chooseBranch(sim.service,choice,1).destination)
  sim.s=choice.pos-3
  sim.switch(1)
  assert.equal(sim.service.ids[2],'k44')
  assert.equal(sim.switchInfo.index,1)
  assert.ok(sim.service.branches.every(b=>b.kind!=='extension'))
  sim.setFree(false)
  assert.notEqual(sim.switchInfo?.kind,'extension')
  sim.setFree(true)
  assert.equal(sim.switchInfo.kind,'extension')
  sim.switch(-1)
  assert.deepEqual(sim.service.ids,['mu','k41'])
  sim.s=choice.pos+3
  assert.notEqual(sim.switchInfo?.title,'Yorckstraße')

  const service=route(lines.findIndex(l=>l.id==='2'))
  const branch=service.branches.find(b=>service.ids[b.stationIndex]==='k41'&&!b.kind)
  const train=new Simulation(service,true)
  train.current=branch.stationIndex-1
  train.s=branch.pos-3
  choice=train.switchInfo
  const stop=choice.options.findIndex(o=>o.id==='end')
  assert.ok(stop>=0)
  train.switch(stop-choice.index)
  assert.equal(train.service.ids.at(-1),'k41')
  train.switch(choice.index-stop)
  assert.deepEqual(train.service.ids,service.ids)

  const scheduled=new Simulation(end,false)
  scheduled.s=250
  assert.notEqual(scheduled.switchInfo?.kind,'extension')

  const custom=new Simulation(plannedService(['k1105','k1106']),true)
  custom.switch(1)
  assert.equal(custom.service.custom,true)
})

test('Rail mode distinguishes the siding buffer from the through route to Bretten',()=>{
  const dir=railDirections(start).find(d=>d.name==='Bretten Bahnhof')||railDirections(start)[0]
  const sim=new Simulation(railChoice(dir,undefined,'S4').service)
  const b=sim.switchInfo
  assert.ok(b&&b.kind==='rail')
  const next=b.options.map((_,i)=>previewSwitch(sim,b,i).description)
  assert.ok(next.includes('Bretten Bahnhof'))
  assert.ok(next.includes('Prellbock'))
})

test('regional destination switches remain on the common rail until the decision point',()=>{
  const seen=new Set()
  for(const [i,line] of lines.entries())for(const reverse of [false,true]){
    const service=route(i,reverse)
    for(const b of service.branches){
      const stop=service.stops[b.stationIndex],prev=service.stops[b.stationIndex-1]
      if(b.kind||!prev||!hasRegionalPlatforms(stop))continue
      const key=[prev.id,stop.id,b.target].join('/')
      if(seen.has(key))continue
      seen.add(key)
      const before=new Track(service)
      for(const [j,option] of b.options.entries()){
        if(j===b.index)continue
        const after=new Track(chooseBranch(service,b,j-b.index))
        // Include the nose of a train that changes route at the last moment.
        for(let d=-10;d<=5;d++){
          const a=before.frame(b.pos+d),c=after.frame(b.pos+d)
          const shift=Math.hypot(a.x-c.x,a.z-c.z)
          assert.ok(shift<.6,`${line.id} ${stop.name} → ${option.name}: ${shift} m`)
        }
      }
    }
  }
  assert.ok(seen.size>0)
})
