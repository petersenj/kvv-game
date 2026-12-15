import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Sound} from '../src/audio.js'
import {Simulation,lines,route} from '../src/simulation.js'

function from(line,id,reverse=false,free=false){
  const i=lines.findIndex(l=>l.id===line)
  const start=(reverse?lines[i].back:lines[i].stops).indexOf(id)
  assert.ok(start>=0)
  const sim=new Simulation(route(i,reverse,start),free)
  sim.doorMode='closed'
  sim.doors=0
  return sim
}

function approach(sim){
  sim.s=sim.next.pos-130
  sim.v=5
  sim.step(1/60)
  sim.step(1/60)
  const calls=sim.events.splice(0).filter(e=>e.type==='announce')
  assert.equal(calls.length,1)
  return calls[0]
}

function speech(t){
  const words=[]
  const previous=globalThis.window
  t.after(()=>{if(previous===undefined)delete globalThis.window;else globalThis.window=previous})
  globalThis.window={
    speechSynthesis:{
      getVoices:()=>[{lang:'de-DE',localService:true}],
      speak:utterance=>words.push(utterance.text),
      cancel:()=>{}
    },
    SpeechSynthesisUtterance:class{constructor(text){this.text=text}}
  }
  t.mock.timers.enable({apis:['setTimeout']})
  const sound=new Sound()
  sound.ctx={}
  sound.play=()=>{}
  return (...events)=>{
    for(const ev of events)sound.event(ev)
    t.mock.timers.tick(900)
    return words.splice(0)
  }
}

test('Wörth announces the upcoming platform on both approaches, then opens that side',t=>{
  const hear=speech(t)
  for(const [id,reverse,name,side] of [
    ['07334:1735',false,'Bienwaldhalle',-1],['07334:1734',true,'Bürgerpark',1]
  ]){
    const sim=from('S5 Rheinhafen',id,reverse)
    const ev=approach(sim)
    assert.equal(sim.platformSide,-side)
    const exit=side===-1?'Ausstieg links':'Ausstieg rechts'
    assert.deepEqual(hear(ev),['Nächster Halt, Wörth (Rhein) '+name+'. '+exit+'.'])
    assert.equal(ev.exit,exit)
    sim.s=sim.next.pos
    sim.v=0
    sim.toggleDoors()
    assert.equal(sim.doorMode,'opening')
    assert.equal(sim.platformSide,side)
  }
})

test('Bretten follows the selected track and cancels pending speech on a reroute',t=>{
  const hear=speech(t)
  for(const [turn,ref,side] of [[-1,'1','links'],[0,'2','rechts'],[1,'3','links']]){
    const sim=from('S4','de:08215:1550:1:1',false,true)
    if(turn)sim.switch(turn)
    assert.equal(sim.next.railRef,ref)
    const ev=approach(sim)
    assert.deepEqual(hear(ev,{type:'route'}),[])
    assert.deepEqual(hear(ev),['Nächster Halt, Bretten Bahnhof. Ausstieg '+side+'.'])
  }
})

test('A reversing train announces the side seen from the cab that opens the doors',t=>{
  const hear=speech(t)
  for(const [line,start,reverse,name,side] of [
    ['S8','08237:1048',false,'Freudenstadt Hbf',-1],
    ['S8','08237:1913',true,'Freudenstadt Hbf',-1],
    ['S41','08225:8223',false,'Mosbach-Neckarelz',1],
    ['S41','08225:6343',true,'Mosbach-Neckarelz',1]
  ]){
    const sim=from(line,start,reverse)
    assert.ok(sim.next.turnback)
    const ev=approach(sim)
    sim.s=sim.next.pos
    sim.v=0
    sim.toggleDoors()
    assert.equal(sim.track.low,sim.current)
    assert.equal(sim.platformSide,side)
    assert.deepEqual(hear(ev),['Nächster Halt, '+name+'. Ausstieg '+(side<0?'links':'rechts')+'.'])
  }
})

test('A technical stop with locked doors has no exit instruction',t=>{
  const sim=from('5 Wende','mu')
  assert.ok(sim.next.technical)
  const ev=approach(sim)
  assert.deepEqual(speech(t)(ev),['Nächster Halt, Europaplatz (Wende).'])
  assert.ok(!ev.exit)
})

test('Switching to line mode cancels Tierheim and announces the next scheduled stop',t=>{
  const hear=speech(t)
  const sim=from('3','k306',false,true)
  assert.equal(sim.next.id,'k309')
  const optional=approach(sim)
  sim.setFree(false)
  assert.deepEqual(hear(optional,...sim.events.splice(0)),[])
  assert.equal(sim.next.id,'k307')
  assert.deepEqual(hear(approach(sim)),['Nächster Halt, Daxlanden Altrheinbrücke. Ausstieg rechts.'])
})

test('Every scheduled announcement agrees with the doors after arrival in both directions',()=>{
  for(const [i,line] of lines.entries())for(const reverse of [false,true]){
    const sim=new Simulation(route(i,reverse))
    while(sim.next){
      const service=sim.service
      const stop=sim.next
      const where=line.id+' '+stop.name+(reverse?' (return)':'')
      sim.doorMode='closed'
      sim.doors=0
      const ev=approach(sim)
      sim.s=stop.pos
      sim.v=0
      sim.toggleDoors()
      if(sim.service!==service)assert.equal(sim.here.id,stop.id,where)
      else assert.equal(sim.here,stop,where)
      assert.equal(sim.doorMode,stop.technical?'closed':'opening',where)
      const exit=sim.doorMode==='closed'?'':sim.platformSide<0?'Ausstieg links':'Ausstieg rechts'
      assert.equal(ev.exit,exit,where)
    }
  }
})
