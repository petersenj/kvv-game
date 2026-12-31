import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {junctionRails,STREET} from '../src/network/street-rails.js'
import {railElevation} from '../src/track/gradients.js'
import {junctionDistance} from '../src/track/junction-level.js'
import {reliefDrop,roadDrop} from '../src/world/terrain/relief.js'
import {lines,makeService} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {catenaryInventory} from '../src/track/infrastructure/catenary-data.js'

const stachus=junctionRails.filter(s=>s.x<5000)

test('rails, road and terrain share one height at Durlacher Stachus',()=>{
  let count=0
  for(const edge of getRailGraph().edges){
    if(!(edge.flags&1))continue
    edge.points.forEach(([x,z],i)=>{
      if(x>5000||junctionDistance(x,z)>.05)return
      const paving=11.541+railElevation(edge,edge.chain[i])
      // The road runs a centimetre below the paving of the rails.
      for(const drop of [reliefDrop,roadDrop])
        assert.ok(Math.abs(paving-(11.334-drop(x,z))-.01)<.006,`${x},${z}`)
      count++
    })
  }
  assert.ok(count>100,`${count}`)
})

test('the levelled ground has no steps around the junction',()=>{
  const bend=(x,z)=>Math.abs(reliefDrop(x-2,z)+reliefDrop(x+2,z)-2*reliefDrop(x,z))
  for(let x=4806;x<4910;x+=2)for(let z=366;z<440;z+=2)
    if(junctionDistance(x,z)<8)assert.ok(bend(x,z)<.02,`${x},${z} ${bend(x,z)}`)
})

test('every line runs over asphalt through the whole junction',()=>{
  let checked=0
  for(const line of lines)for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
    const i=ids.indexOf('k11')
    if(i<0||/ /.test(line.id))continue
    const service=makeService(ids,line.id,0,reverse),track=new Track(service),stop=service.stops[i].pos
    for(let s=stop-200;s<=stop+200;s++){
      const f=track.frame(s)
      if(f.x>5000||junctionDistance(f.x,f.z)>2.5)continue
      assert.ok(track.bed[s+600]&STREET,`${line.id} ${f.x},${f.z}`)
      checked++
    }
  }
  assert.ok(stachus.length&&checked>150,`${checked}`)
})

test('the stored junction gaps match roads and tracks',()=>{
  execFileSync(process.execPath,['scripts/build-junction-areas.mjs','--check'])
})

test('masts stand clear of every track at Durlacher Stachus',()=>{
  const masts=catenaryInventory().spans.filter(s=>s.mode===4).flatMap(s=>[s.a,s.b])
    .filter(p=>p.x>4810&&p.x<4920&&p.z>360&&p.z<430)
  assert.ok(masts.length>=4)
  for(const p of masts)assert.ok(junctionDistance(p.x,p.z)>3,`${p.x},${p.z}`)
})
