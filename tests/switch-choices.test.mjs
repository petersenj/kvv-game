import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Simulation,lines,route} from '../src/simulation.js'
import {railChoice,railDirections} from '../src/rail-drive.js'
import {previewSwitch} from '../src/switch-choices.js'
import {platformSide} from '../src/regional-platforms-data.js'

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

test('Rail mode distinguishes the siding buffer from the through route to Bretten',()=>{
  const dir=railDirections(start).find(d=>d.name==='Bretten Bahnhof')||railDirections(start)[0]
  const sim=new Simulation(railChoice(dir,undefined,'S4').service)
  const b=sim.switchInfo
  assert.ok(b&&b.kind==='rail')
  const next=b.options.map((_,i)=>previewSwitch(sim,b,i).description)
  assert.ok(next.includes('Bretten Bahnhof'))
  assert.ok(next.includes('Prellbock'))
})
