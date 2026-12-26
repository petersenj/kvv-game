import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {Batch} from '../src/rendering/geometry.js'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {stopTarget,stopBoardSources} from '../src/simulation/boarding.js'
import {vehicleLength} from '../src/vehicles/vehicle-layout.js'
import {roadTunnels,crossingProfile} from '../src/world/roads/road-tunnels-profile.js'
import {addEbertStairs,ebertOpenings,ebertStairsCut,fitEbertRoad,flatEbertStairs} from '../src/world/roads/ebert-stairs.js'

const services=lines.flatMap((_,i)=>[false,true].map(reverse=>route(i,reverse)))
  .filter(r=>r.stops.some(s=>s.id==='k91'))
  .map(r=>({r,track:new Track(r),stop:r.stops.find(s=>s.id==='k91')}))
const world=(track,stop,z)=>{const f=track.frame(stop.pos-z);return [f.x-f.offset*f.c,f.z-f.offset*f.b]}

test('Ebertstraße has separate tram and lower bus platforms on both sides of the crossing',()=>{
  assert.ok(services.length>5)
  for(const {track,stop} of services){
    const {platforms}=stationProfiles(track,stop,false)
    assert.deepEqual(platforms.map(p=>p.ref+p.bus?.ref).sort(),['1A','2B'])
    for(const p of platforms){
      const xs=[p.minZ,p.maxZ].map(z=>world(track,stop,z)[0]).sort((a,b)=>a-b)
      const bus=[p.bus.minZ,p.bus.maxZ].map(z=>world(track,stop,z)[0]).sort((a,b)=>a-b)
      assert.ok(xs[0]>-333&&xs[0]<-327&&xs[1]>-249&&xs[1]<-246,xs.join())
      assert.ok(bus[0]>-240&&bus[0]<-237&&bus[1]>-217&&bus[1]<-213,bus.join())
      const level=[p,p.bus].map(q=>p.height((q.minZ+q.maxZ)/2))
      assert.ok(Math.abs(level[0]-.41)<.001&&Math.abs(level[1]-.25)<.001)
      assert.ok(p.height((p.walk[0]+p.walk[1])/2)<.06)
      // The ramps meet the crossing without a step.
      for(let z=Math.min(p.minZ,p.bus.minZ);z<Math.max(p.maxZ,p.bus.maxZ);z+=.1)
        assert.ok(Math.abs(p.height(z+.1)-p.height(z))<.0125)
    }
  }
})

test('trams stop at their markings, clear of the crossing',()=>{
  for(const {r,track,stop} of services){
    const target=stopTarget(track,stop),nose=track.frame(target)
    const {active}=stationProfiles(track,stop,false),east=active.ref==='2'
    assert.ok(Math.abs(nose.x-(east?-249.55:-287.26))<.4,nose.x)
    const tail=track.frame(target-vehicleLength(r))
    assert.ok(tail.x<-246&&nose.x<-246,'on the tram platform')
    const marks=stopBoardSources(track,stop).ground
    assert.deepEqual(marks.map(m=>m.text).sort(),['Bus','Bus','H','H'])
    for(const m of marks)assert.ok([0,-2*track.frame(stop.pos+m.offset).offset].some(v=>Math.abs(v-m.lateral)<.01))
  }
})

test('the stairs are open from above and lead into the passage',()=>{
  const n=97,cut=ebertStairsCut({x:-384,z:960},n,null)
  const open=(x,z)=>{
    const u=(x+384)/2,v=(z-960)/2,j=Math.floor(u),k=Math.floor(v)
    return !!cut[2*(k*n+j)+(u-j+v-k>1?1:0)]
  }
  for(const t of [.1,.3,.5,.7,.9])for(const d of [-.8,0,.8]){
    assert.ok(open(-214.6+10.2*t,974.4+1.3*t+d))
    assert.ok(open(-215.8+10.1*t,982.75+1.3*t+d))
  }
  assert.equal(ebertStairsCut({x:0,z:0},n,null),null)
  const row=roadTunnels.find(({points:[[x,z]]})=>Math.hypot(x+201.15,z-1002.04)<.1)
  const openings=ebertOpenings(row),rows=openings.split(crossingProfile(row).rows)
  let width=0
  for(let i=1;i<rows.length;i++){
    const [a,b]=[rows[i-1],rows[i]]
    assert.ok(b.s>a.s)
    const west=[-1,1].filter(side=>openings.at(a,b,side))
    assert.ok(west.length<2)
    if(west.length){
      width+=Math.abs(b.z-a.z)
      assert.ok(Math.abs(a.y-7.73)<.03)
    }
  }
  assert.ok(Math.abs(width-2*1.84)<.01,width)
})

test('paving or stairs replace every terrain cell removed at the stairs',()=>{
  const n=97,cut=ebertStairsCut({x:-384,z:960},n,null),b=new Batch()
  addEbertStairs({ix:-2,iz:5,b})
  const group=new Group();b.mesh(new MeshBasicMaterial({side:DoubleSide}),group)
  group.updateMatrixWorld(true)
  const ray=new Raycaster(),down=new Vector3(0,-1,0)
  let cells=0
  for(let i=0;i<cut.length;i++){
    if(!cut[i])continue
    cells++
    const j=(i>>1)%n,k=Math.floor((i>>1)/n)
    for(const [u,v] of [[.02,.02],[.94,.02],[.02,.94],[.33,.33],[.48,.48]]){
      const x=2*(j+(i&1?1-u:u)),z=2*(k+(i&1?1-v:v))
      ray.set(new Vector3(x,5,z),down)
      assert.ok(ray.intersectObject(group,true).length,`Gap at ${x-384},${z+960}`)
    }
  }
  assert.ok(cells>30)
})

test('no carriageway or footpath covers the stairs',()=>{
  const ctx={ix:-2,iz:5},local=(x,z)=>({x:x+384,y:z-960})
  assert.ok(flatEbertStairs(ctx,36,[local(-214.6,973.6),local(-204.4,974.9)]))
  assert.ok(!flatEbertStairs(ctx,36,[local(-243.2,983.4),local(-243,981.1)]))
  const path=[local(-217.7,986.8),local(-198.3,989.2)],fit=fitEbertRoad(ctx,32,12,path)
  const moved=path.map(p=>({...p}));fit.shift(moved)
  // Northern kerb at both ends, and south of the outer stair wall between.
  for(const [i,p] of moved.entries())assert.ok(p.y+960-fit.width/2>[983.7,985][i],p.y)
})
