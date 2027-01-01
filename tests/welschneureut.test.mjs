import test from 'node:test'
import assert from 'node:assert/strict'
import { Track,lines,route } from '../src/simulation/simulation.js'
import { getRailGraph } from '../src/network/sidetracks-graph.js'

const graph=getRailGraph()
const s1=lines.findIndex(l=>l.id==='S1')
// Distance to the mapped rail on the right and on the left of the train.
function beside(f,offset){
  const x=f.x+offset*f.c,z=f.z+offset*f.b
  return Math.min(...graph.nearby(x,z,3).map(e=>graph.project(e,x,z).distance))
}
for(const reverse of [false,true]){
  test(`${reverse?'Northbound':'Southbound'} trams keep to their own rail between Welschneureuter Straße and Haus Bethlehem`,()=>{
    const track=new Track(route(s1,reverse)),pos=id=>track.route.stops.find(q=>q.id===id).pos
    const [from,to]=[pos('k1110'),pos('k1106')].sort((a,b)=>a-b)
    let solo=0,pair=0,changes=0,last
    for(let s=from;s<to;s++){
      const f=track.frame(s)
      if(f.z>-3480||f.z< -4515)continue
      // The other rail is on the left, never on the right.
      assert(beside(f,0)<.6,`${f.z}: ${beside(f,0)} m from the rail`)
      assert(beside(f,-3.5)<1.1,`${f.z}: no second rail`)
      assert(beside(f,3.5)>2.4,`${f.z}: on the wrong rail`)
      const gap=2*f.offset
      if(gap>3)pair++
      else if(Math.abs(gap)<.1)solo++
      else assert.fail(`${f.z}: rails ${gap} m apart`)
      if(last){
        if(Math.abs(gap-last.gap)>1)changes++
        assert(Math.abs(Math.hypot(f.x-last.f.x,f.z-last.f.z)-1)<.08,`${f.z}`)
      }
      last={gap,f}
    }
    assert(solo>350&&pair>450,`${solo} ${pair}`)
    assert.equal(changes,1)
  })
}

test('A new route keeps the rail under a tram beyond the handover',()=>{
  const service=route(s1,false),old=new Track(service)
  const at=service.stops.find(q=>q.id==='k1106').pos-300
  const next=new Track(route(s1,false),old,at)
  for(let s=at-500;s<at+300;s+=1){
    const a=old.frame(s),b=next.frame(s)
    assert(Math.hypot(a.x-b.x,a.z-b.z)<.02,`${s}`)
    assert(Math.abs(a.a-b.a)<.01,`${s}`)
  }
})
