import {test} from 'node:test'
import assert from 'node:assert/strict'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {railElevation} from '../src/track/gradients.js'
import {reliefDrop} from '../src/world/terrain/relief.js'
import {lines,route,Track} from '../src/simulation/simulation.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {applyStreetGrade} from '../src/track/street-grades.js'
import {fitRoadProfile} from '../src/world/roads/roads-portals.js'
import {Batch} from '../src/rendering/geometry.js'
import roads from '../src/data/roads-data.json' with {type:'json'}

const graph=getRailGraph()
const ground=(x,z,layer=0)=>-reliefDrop(x,z,layer)
const heightsAt=(x,z,r=3)=>graph.nearby(x,z,r).map(edge=>{
  const p=graph.project(edge,x,z)
  return p.distance<=r?railElevation(edge,p.s):null
}).filter(v=>v!==null).sort((a,b)=>a-b)

test('Bretten West has separate S4 and Westbahn levels in both driving directions',()=>{
  const length=1100
  for(const reverse of [false,true]){
    const svc=route(lines.findIndex(l=>l.id==='S4'),reverse)
    const stop=svc.stops.find(s=>s.id==='08215:1551')
    const track=new Track(svc,undefined,undefined,stop.index)
    const at=stop.pos+(reverse?length:-length)
    const f=track.frame(at)
    assert.ok(Math.hypot(f.x-20498,f.z+3582)<1)
    const [south,north,bridge]=heightsAt(f.x,f.z)
    assert.ok(Math.abs(f.y-11.5-bridge)<.04)
    for(const lower of [north,south]){
      assert.ok(bridge-lower>8&&bridge-lower<8.55)
      assert.ok(Math.abs(ground(f.x,f.z)-lower)<.15)
    }
    const slope=track.grade(at)*(reverse?1:-1)
    assert.ok(slope>.008&&slope<.014)
    assert.ok(f.y-track.height(stop.pos)>2.5)
  }
})

test('Street, railway, river and tunnel occupy their own levels on both sides of Karlsruhe',()=>{
  const examples=[
    [20380,-3668,2,7.25], // B35, two Westbahn tracks beneath
    [20307,-3592,1,-5.5], // Diedelsheimer Straße, road below the running rail
    [20763,-3559,0,-4.75], // Saalbach
    [1126,951,2,7.18] // Wasserwerkstraße
  ]
  for(const [x,z,layer,separation] of examples){
    const rails=heightsAt(x,z)
    assert.ok(rails.length>0)
    for(const h of rails)assert.ok(Math.abs(ground(x,z,layer)-h-separation)<.18,[x,z])
  }
  const [low,mid]=heightsAt(3440,440)
  assert.ok(Math.abs(low-ground(3440,440))<.04)
  assert.ok(mid-low>7&&ground(3440,440,2)-mid>8.5,'A5 over two railway levels')
})

test('All mapped rail continuations share an endpoint elevation',()=>{
  const seen=new Map()
  for(const e of graph.edges)for(const [id,s] of [[e.from,0],[e.to,e.length]]){
    const y=railElevation(e,s)
    assert.ok(Number.isFinite(y))
    if(seen.has(id))assert.ok(Math.abs(seen.get(id)-y)<.001,'node '+id)
    seen.set(id,y)
  }
  assert.ok(seen.size>12000)
})

test('Street bridge ends land on the joining road across tile boundaries',()=>{
  const ends=new Map()
  let transitions=0
  for(const key of Object.keys(roads)){
    const [ix,iz]=key.split(',').map(Number)
    const roadsHere=new Set(deckStreets(ix,iz).map(q=>q.street))
    for(const {path,kind,width,flags} of roadsHere){
      if(![32,33,48,49].includes(kind)||width<2.5)continue
      const raised=kind>=48,points=path.map(p=>p.clone()),code=raised?kind-16:kind
      const ctx={ix,iz,b:new Batch(),drop:(x,z)=>reliefDrop(192*ix+x,192*iz+z)}
      applyStreetGrade(ctx,points,code,raised)
      fitRoadProfile(ctx,points,code,width,flags,raised)
      for(const p of [points[0],points.at(-1)]){
        const id=(192*ix+p.x)+','+(192*iz+p.y)
        const list=ends.get(id)||[]
        for(const q of list)if(q.raised!==raised){
          assert.ok(Math.abs(p.drop-q.drop)<=.15,'deck step at '+id)
          transitions++
        }
        list.push({raised,drop:p.drop})
        ends.set(id,list)
      }
    }
  }
  assert.ok(transitions>900)
})

test('Wildbader Straße carries its footpath alongside the carriageway over the S6',()=>{
  const ix=75,iz=91
  const roads=new Set(deckStreets(ix,iz).map(q=>q.street))
  const find=(x,z)=>{
    const r=[...roads].find(({path})=>Math.hypot(path[0].x+ix*192-x,path[0].y+iz*192-z)<.02)
    assert.ok(r)
    const path=r.path.map(p=>p.clone())
    applyStreetGrade({ix,iz},path,r.kind-16,true)
    return path.map(p=>11.30-p.drop)
  }
  const lane=find(14508.81,17593.12),walk=find(14507.31,17597.56)
  for(const p of [lane,walk]){
    assert.ok(Math.abs(p[0]-231.25)<.4)
    assert.ok(Math.abs(p.at(-1)-228.56)<.5)
  }
  assert.ok(Math.abs(lane.at(-1)-walk.at(-1))<.2)
})

test('City portals respect their three limiting gradients, with level halls and continuous joins',()=>{
  const maxima={go:.032,mu:.0495,au:.035}
  const deep={du:11,kr:13,ka:13,eu:13,et:14,ko:7.1}
  const approaches=new Set()
  for(const code of ['1','2'])for(const reverse of [false,true]){
    const svc=route(lines.findIndex(l=>l.id===code),reverse),track=new Track(svc)
    for(const ramp of svc.ramps){
      const site=ramp.site
      approaches.add(site+(ramp.down?'in':'out'))
      let peak=0
      for(let s=ramp.start-1;s<=ramp.end+1;s+=.5){
        const g=(track.height(s+.5)-track.height(s))*2*(ramp.down?-1:1)
        assert.ok(g>=-.00001&&g<=maxima[site]+.00001,site+' at '+s+' m, '+g)
        peak=Math.max(peak,g)
        assert.ok(Math.abs(track.grade(s+.5)-track.grade(s))<.0005)
        assert.equal(track.height(s),track.frame(s).y)
      }
      assert.ok(Math.abs(peak-maxima[site])<.00001)
      assert.ok(11.3-track.height(ramp.mouth)>5.27)
      assert.ok(track.height(ramp.street)>11.3)
    }
    for(const {pos,id} of svc.stops)if(deep[id]){
      for(let d=-65;d<=41;d++){
        assert.ok(Math.abs(11.30-(track.height(pos+d)+.07)-deep[id])<.002,id+' at '+d)
      }
    }
  }
  assert.equal(approaches.size,6)
})
