import test from 'node:test'
import assert from 'node:assert/strict'
import {lines,makeService} from '../src/network/network.js'
import {returnPath} from '../src/network/terminal-rails.js'
import {buildSection} from '../src/track/track-mesh.js'
import {Track} from '../src/track/track.js'
import {doorCentersFor} from '../src/vehicles/vehicle-layout.js'
import {platformSide} from '../src/stations/regional/regional-platforms-data.js'
import {releaseAt,stopTarget} from '../src/simulation/boarding.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

const theater='08121:31002',kunsthalle='08121:23',hafenmarkt='08121:24'
const hans='08121:31004',kaufland='08121:31501'

test('S41 and S42 use the correct side of the Allee on all six workings and returns',()=>{
  const routes=lines.filter(line=>line.stops.includes(theater))
  assert.equal(routes.length,6)
  for(const line of routes){
    assert.deepEqual(returnPath(line.back,line.id),line.stops)
    for(const ids of [line.stops,line.back]){
      const north=ids.indexOf(theater)<ids.indexOf(hans)
      const i=ids.indexOf(theater)+(north?-1:1)
      assert.equal(ids[i],north?kunsthalle:hafenmarkt,line.id)
      const service=makeService(ids,line.id,0,ids===line.back)
      const track=new Track(service),stop=service.stops[i]
      assert.equal(stop.platformSide,1)
      // The tracks flank the Allee, about 22 m apart at this latitude.
      const [x,,z]=track.at(stop.pos+(north?1:-1)*Math.abs(-15487-track.frame(stop.pos).z)/.986)
      assert.ok(Math.abs(z+15487)<1)
      assert.ok(Math.abs(x-(north?60266:60244))<1,line.id)
    }
  }
})

test('Heilbronn trams stay on the paired street tracks beside the freight yard',()=>{
  const graph=getRailGraph()
  for(const line of lines.filter(l=>['S41','S42'].includes(l.id))){
    for(const ids of [line.stops,line.back]){
      const service=makeService(ids,line.id,0,ids===line.back)
      const track=new Track(service)
      const [first,last]=service.stops.filter(s=>[theater,kaufland].includes(s.id))
      for(let d=first.pos;d<=last.pos;d++)assert.ok(!track.singleAt(d),line.id+' at '+d)
      const [a,b]=service.stops.filter(s=>[hans,kaufland].includes(s.id))
      for(let d=a.pos;d<=b.pos;d++){
        if(d%5)continue
        const {x,z,b:sin,c}=track.frame(d)
        const rails=graph.nearby(x,z,16).filter(e=>e.flags&1)
        for(const offset of [0,-2*track.railOffset(d)]){
          const error=Math.min(...rails.map(e=>graph.project(e,x+c*offset,z+sin*offset).distance))
          assert.ok(error<1.6,`${a.name} + ${d-a.pos} m, error ${error}`)
        }
      }
    }
  }
})

test('Rails meet at both switches on the single track between Schillerstraße and Sophienstraße',()=>{
  const line=lines.find(l=>l.id==='4')
  for(const ids of [line.stops,line.back]){
    const service=makeService(ids,line.id,0,ids===line.back),track=new Track(service)
    service.branches=[] // Skip canvas signs in this geometry-only test.
    const [a,b]=service.stops.filter(s=>['k40','k602'].includes(s.id))
    assert.ok(track.singleAt((a.pos+b.pos)/2))
    for(const stop of [a,b])assert.ok(!track.singleAt(stop.pos))
    for(let start=Math.floor(a.pos/48)*48;start<b.pos;start+=48){
      const section=buildSection(track,start,{})
      const geometry=section.children[0].geometry,p=geometry.getAttribute('position')
      // The top face is 42 mm wide, 755 mm either side of the centre.
      const frames=Array.from({length:49},(_,i)=>track.frame(start+i))
      for(let j=0;j<p.count;j++){
        const x=p.getX(j)+section.position.x,z=p.getZ(j)+section.position.z
        const y=p.getY(j)+section.position.y
        if(Math.abs(y-11.57)>.003)continue
        assert.ok(frames.some(f=>{
          const u=(x-f.x)*f.c+(z-f.z)*f.b,v=(x-f.x)*f.b-(z-f.z)*f.c
          return Math.abs(v)<.05&&[u,u+2*f.offset].some(d=>Math.abs(Math.abs(d)-.755)<.03)
        }),`Stray rail at ${x}, ${z}`)
      }
      geometry.dispose()
    }
  }
})

test('Kaufland connects to the correct side of the Neckarsulm Süd island across the network boundary',()=>{
  const graph=getRailGraph(),south='08125:31502'
  for(const line of lines.filter(l=>l.stops.includes(theater))){
    for(const ids of [line.stops,line.back]){
      const service=makeService(ids,line.id,0,ids===line.back),track=new Track(service)
      const [a,b]=service.stops.filter(s=>[kaufland,south].includes(s.id))
      const north=a.id===kaufland
      assert.equal((north?b:a).railRef,north?'1':'2')
      const doors=doorCentersFor(service)
      for(const stop of [a,b]){
        const side=platformSide(track,stop)
        assert.equal(side,-1)
        assert.equal(releaseAt(track,stop,stopTarget(track,stop),doors,side),(1<<doors.length)-1)
      }
      // The tram pair continues as 40.1 / 50.1 beside the main line.
      const rail=north?'40.1':'50.1'
      for(let d=a.pos;d<=b.pos;d+=4){
        const {x,z}=track.frame(d)
        const edges=graph.nearby(x,z,.85)
        assert.ok(edges.length,`${a.name} + ${d-a.pos} m off rail`)
        if(z< -19100&&z> -19280)assert.ok(edges.some(e=>e.ref===rail),rail)
      }
    }
  }
})
