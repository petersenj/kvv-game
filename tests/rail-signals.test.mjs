import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {buildRailSignals} from '../src/track/infrastructure/rail-signals.js'
import {signalTiles,signalTileSize} from '../src/track/infrastructure/rail-signals-route.js'
import {dispose} from '../src/rendering/geometry.js'

test('Gochsheim holds only the S32 departure signal at red until the single line clears',t=>{
  const before=globalThis.document
  t.after(()=>{if(before===undefined)delete globalThis.document;else globalThis.document=before})
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})}
  const i=lines.findIndex(l=>l.id==='S32')
  const sim=new Simulation(route(i,false,lines[i].stops.indexOf('08215:32007')))
  sim.setClock('08:20')
  sim.auto=true
  const mat={main:new T.MeshBasicMaterial(),flare:new T.Texture()}
  mat.shared=new Set([mat.main,mat.flare])
  const signals=buildRailSignals(mat)
  const sites=[...signalTiles().values()].flat(),frame=sim.track.frame(sim.s)
  function aspect(ref){
    const site=sites.find(s=>s.ref===ref&&Math.hypot(s.x-frame.x,s.z-frame.z)<320)
    const origin=q=>Math.floor(q/signalTileSize)*signalTileSize
    const tile=signals.children.find(q=>q.position.x===origin(site.x)&&q.position.z===origin(site.z))
    const halo=tile.children.find(q=>q.material.map===mat.flare)
    const {color,position}=halo.geometry.attributes
    for(let i=0;i<position.count;i+=4){
      const x=tile.position.x+(position.getX(i)+position.getX(i+2))/2
      const z=tile.position.z+(position.getZ(i)+position.getZ(i+2))/2
      if(Math.hypot(x-site.x,z-site.z)<.5)return {tile,red:color.getX(i)>color.getY(i)}
    }
    assert.fail('No visible aspect for '+ref)
  }
  const update=()=>signals.userData.update(sim)
  for(let n=0;n<6;n++)update()
  const held=aspect('37N2'),behind=aspect('37ZR2')
  assert.ok(sim.counterWait>0)
  assert.equal(held.red,true)
  assert.equal(behind.red,false)
  while(sim.time<289)sim.step(.1)
  update()
  assert.equal(aspect('37N2').tile,held.tile)
  assert.equal(aspect('37N2').red,true)
  while(sim.time<292)sim.step(.1)
  update()
  assert.equal(sim.counterWait,0)
  assert.equal(aspect('37N2').red,false)
  assert.equal(aspect('37ZR2').tile,behind.tile)
  dispose(signals)
})
