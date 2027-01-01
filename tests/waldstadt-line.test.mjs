import {test} from 'node:test'
import assert from 'node:assert/strict'
import line from '../src/data/waldstadt-line.json' with {type:'json'}
import trees from '../src/data/waldstadt-trees.json' with {type:'json'}
import {lines,route} from '../src/network/network.js'
import {surfaceAt} from '../src/network/city-street-rails.js'
import {waldstadtCuts} from '../src/network/waldstadt-line.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {platformSignalZ,releaseAt,stopBoardLead,stopBoardOffset,stopBoardSources,stopTarget} from '../src/simulation/boarding.js'
import {couplerGap,doorCentersFor,unitLength} from '../src/vehicles/vehicle-layout.js'
import {catenaryCovered,catenaryInventory} from '../src/track/infrastructure/catenary-data.js'
import {catenaryRoute} from '../src/track/infrastructure/catenary-route.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {Track} from '../src/track/track.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {ShaderMaterial} from 'three'
import {Simulation} from '../src/simulation/simulation.js'
import {exitOnly,secondPlatform} from '../src/network/terminal-rails.js'
import {crowd} from '../src/passengers/passengers.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'

const four=reverse=>new Track(route(lines.findIndex(l=>l.id==='4'),reverse))
const south=four(false),north=four(true)
const mapped=['k3012','k411','k3017','k409'],rebuilt=['k408','k407','k406','k405']
const halt=(track,id)=>track.route.stops.find(s=>s.id===id)
const span=(track,id)=>{
  const stop=halt(track,id)
  return stationProfiles(track,stop,false).platforms.map(p=>
    [stop.pos-p.maxZ-p.backRamp,stop.pos-p.minZ+p.frontRamp])
}

test('trams of line 4 stop in Waldstadt with every door open',()=>{
  for(const track of [south,north]){
    const centers=doorCentersFor(track.route)
    for(const id of [...mapped,...rebuilt]){
      const stop=halt(track,id)
      // OSM still has the former platforms of the rebuilt stops.
      assert.equal(!!stopBoardSources(track,stop),mapped.includes(id)&&!(track===north&&id==='k3012'),id)
      assert.notEqual(stopBoardOffset(track,stop),null,id)
      assert.equal(releaseAt(track,stop,stopTarget(track,stop),centers,stop.platformSide??1),2**centers.length-1,id)
      // The rebuilt platforms are long enough for the doors of two units.
      if(!rebuilt.includes(id))continue
      const shift=unitLength(track.route)+couplerGap,two=[...centers,...centers.map(d=>d+shift)].slice(0,8)
      assert.equal(releaseAt(track,stop,stopTarget(track,stop),two,stop.platformSide??1),255,id)
    }
  }
  const s=halt(south,'k409'),f=south.frame(stopTarget(south,s))
  assert.ok(Math.hypot(f.x-3575.69,f.z+3696.17)<.5)
})

test('the stop sign at Waldstadt Zentrum stands where trams stop, not in the bus bay',()=>{
  const stop=halt(north,'k408'),{active}=stationProfiles(north,stop,false),end=active.centre-33
  assert.ok(Math.abs(stopBoardOffset(north,stop)+stopBoardLead+platformSignalZ(active))<.01)
  for(const z of [active.signalZ,active.stopEnd]){
    assert.ok(z>end&&z<end+4)
    // The platform is widened in the bay only, which would stretch the signs.
    for(const x of [active.at(active.edge+.3),active.at(active.outer-.3)])
      assert.ok(Math.abs(active.fit(x,z)-x)<.01)
  }
  const back=stationProfiles(south,halt(south,'k408'),false).platforms.find(p=>p.extra)
  assert.ok(Math.abs(back.stopEnd-back.centre)<33)
})

test('platform ramps end before the streets and crossings',()=>{
  const paved=[]
  for(let s=-50;s<3080;s++)if(south.bed[s+600]&(16|8192))paved.push(s)
  for(const id of rebuilt)for(const [from,to] of span(south,id))
    assert.deepEqual(paved.filter(s=>s>=from+.5&&s<=to-.5&&!(id==='k405'&&s<2990)),[],id)
  // The ramps at Fächerbad stay out of the junction with Am Sportpark.
  for(const [from] of span(south,'k405'))assert.ok(from>2985)
  for(const id of ['k409','k411'])for(const [from,to] of span(south,id))assert.ok(to-from<102)
})

test('every new footpath leads to a street or another path',()=>{
  const gap=(x,z)=>Math.min(...[-1,0,1].flatMap(i=>[-1,0,1].flatMap(j=>deckStreets(Math.floor(x/192)+i,Math.floor(z/192)+j)))
    .map(s=>{
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)-s.street.width/2
    }))
  for(const [,x,z,u,v] of line.paths){
    // One short piece ends at the start of the next path.
    const joined=line.paths.some(([w,a,b])=>(a!==x||b!==z)&&Math.hypot(a-u,b-v)<w/2)
    assert.ok(joined||gap(u,v)<.3,`${u},${v}`)
  }
})

test('the track lies in grass, in ballast and in crossings as in the aerial photo',()=>{
  const kind=s=>{const q=south.bed[s+600];return q&(16|8192)?'paved':q&4096?'grass':'ballast'}
  for(const s of [100,300,480,1170,1250,1400,1700,1925,1972,2200,2515,2700,3042])assert.equal(kind(s),'ballast',s+'')
  for(const s of [500,600,700,760,900,1000,1100,1140])assert.equal(kind(s),'grass',s+'')
  for(const s of [735,981,1201,1338,1504,1601,1677,1868,1956,2002,2459,2544,2960,3067])assert.equal(kind(s),'paved',s+'')
  const a=south.frame(740),b=south.frame(725)
  assert.equal(waldstadtCuts({x:0,z:0},{x:9,z:0},1),undefined)
  assert.equal(waldstadtCuts(a,b,1).length,2)
  const c=south.frame(1500),d=south.frame(1503.5)
  assert.equal(waldstadtCuts(c,d,1).length,3)
  assert.equal(surfaceAt(a.x,a.z,8),8)
  assert.ok(surfaceAt(a.x,a.z,8193)&8192)
})

test('masts stand as in the aerial photo and off the platforms',()=>{
  const graph=getRailGraph()
  const posts=catenaryInventory().posts.filter(p=>p.x>3150&&p.x<3960&&p.z<-2300&&p.z>-4700&&p.source===-1)
  assert.equal(posts.length,line.masts.length)
  for(const [track,from,to] of [[south,20,3110],[north,10380,13425]]){
    for(let s=from;s<to;s+=2){const f=track.frame(s);assert.ok(catenaryCovered(f.x,f.z),'support near '+s)}
    const {safe}=catenaryRoute(track)
    for(const p of posts)assert.ok(safe(p),`${p.x},${p.z}`)
  }
  assert.equal(posts.filter(p=>p.central).length,15)
  for(const p of posts){
    assert.equal(graph.nearby(p.x,p.z,p.central?1.5:2.1).length,0,`${p.x},${p.z}`)
    if(p.central)assert.equal(p.links.length,2)
  }
})

test('fences and trees stand clear of the rails and stay cheap to draw',()=>{
  const graph=getRailGraph()
  // The running track cuts the curve of the loop at Europäische Schule.
  const loop=[],end=halt(north,'k3012').pos
  for(let d=0;d<220;d+=.5)loop.push(north.frame(end+d))
  let count=0
  for(const [key,rows] of Object.entries(line.barriers)){
    const [ix,iz]=key.split(',').map(Number)
    for(const [,height,...p] of rows)for(let i=0;i<p.length;i+=2){
      const x=ix*192+p[i]/100,z=iz*192+p[i+1]/100
      // The low noise wall stands between the two tracks.
      assert.equal(graph.nearby(x,z,height<50?1.4:1.9).length,0,`${x},${z}`)
      assert.ok(loop.every(f=>Math.hypot(f.x-x,f.z-z)>2.5),`${x},${z} beside the loop`)
      count++
    }
  }
  assert.ok(count>80)
  const rows=Object.entries(trees).flatMap(([key,list])=>{
    const [ix,iz]=key.split(',').map(Number)
    return list.map(([x,z,,,form])=>[ix*192+x/10,iz*192+z/10,form])
  })
  assert.ok(rows.length>1000)
  for(const [x,z] of rows)assert.equal(graph.nearby(x,z,3.4).length,0,`${x},${z}`)
  assert.ok(rows.filter(r=>r[2]&2).length<rows.length/5)
  const plain=new ShaderMaterial(),mat=new Proxy({main:plain,shared:new Set(),uniforms:{}},{get:(o,k)=>o[k]??plain})
  for(const key of Object.keys(trees)){
    let triangles=0
    buildRoadTile(...key.split(',').map(Number),mat).traverse(o=>{if(o.geometry)triangles+=(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3})
    assert.ok(triangles<95000,key+': '+triangles)
  }
})

test('trams set down at Europäische Schule, run round the loop and call again for boarding',()=>{
  const arrival=halt(north,'k3012'),departure=halt(south,'k3012')
  const {active}=stationProfiles(north,arrival,false)
  // In the aerial photo a tram stands with its front near the end of the platform.
  const nose=north.frame(stopTarget(north,arrival))
  assert.ok(Math.hypot(nose.x-3609,nose.z+4641)<3)
  assert.ok(Math.abs(stopBoardOffset(north,arrival)+stopBoardLead+platformSignalZ(active))<.01)
  assert.deepEqual([arrival,secondPlatform(arrival),departure,secondPlatform(departure)].map(exitOnly),[true,false,false,true])
  assert.ok(!exitOnly(halt(north,'k411')))

  const service=north.route,sim=new Simulation(service,true)
  sim.current=service.stops.length-2
  sim.s=sim.stopTarget(sim.next)
  sim.doors=0;sim.doorMode='closed';sim.dwell=0
  sim.cruise=true
  sim.toggleDoors()
  const calls=[]
  let mode=''
  for(let i=0;i<9000&&calls.length<2;i++){
    sim.step(.1,{power:sim.free&&!sim.v&&sim.remaining>20?1:sim.v<7&&sim.remaining>40?1:0,
      brake:sim.remaining<sim.v**2/1.6+1?.8:0})
    if(sim.doorMode==='closed'&&!sim.v&&sim.inZone)sim.toggleDoors()
    if(sim.doorMode==='opening'&&mode!=='opening')calls.push([sim.here.id,Math.sign(sim.s),sim.travel])
    mode=sim.doorMode
  }
  assert.deepEqual(calls.map(c=>c[0]),['k3012','k3012'])
  assert.equal(sim.next.id,'k411')
  assert.ok(calls[1][2]-calls[0][2]>150)
})

test('high hedges line the track, and Osteroder Straße has a wall and a panel fence',()=>{
  const points=Object.entries(line.barriers).flatMap(([key,rows])=>{
    const [ix,iz]=key.split(',').map(Number)
    return rows.flatMap(([kind,height,...p])=>Array.from({length:p.length/2},(_,i)=>
      ({kind,height:height/100,x:ix*192+p[2*i]/100,z:iz*192+p[2*i+1]/100})))
  })
  const beside=(s,side,kind)=>{
    const f=south.frame(s)
    return points.filter(p=>p.kind===kind&&Math.abs((p.x-f.x)*f.b-(p.z-f.z)*f.c)<3.1).map(p=>({...p,
      at:side*((p.x-f.x)*f.c+(p.z-f.z)*f.b+f.offset)})).filter(p=>p.at>0&&p.at<12)
  }
  // OSM way 667949648 on the south side, then both photo readings.
  for(const [from,to,side,height] of [[270,488,1,3.2],[2034,2450,-1,3.1],[2551,2920,-1,2.3],[2552,2922,1,2.6]])
    for(let s=from;s<to;s+=6){
      const near=beside(s,side,7)
      assert.ok(near.length,`${s} ${side}`)
      // The body reaches 1.2 m towards a tram that needs 1.4 m from its rail.
      for(const p of near)assert.ok(p.height===height&&p.at-south.frame(s).offset>2.9,`${s}: ${p.at}`)
    }
  for(const [from,to] of [[2456,2462],[2541,2546],[2943,2990]])for(let s=from;s<to;s++)
    assert.ok(points.every(p=>p.kind!==7||Math.hypot(p.x-south.frame(s).x,p.z-south.frame(s).z)>1.5),'crossing '+s)
  const stop=halt(south,'k411'),{platforms}=stationProfiles(south,stop,false)
  const [wall,fence]=[1,-1].map(dir=>platforms.find(p=>p.dir===dir))
  assert.ok(fence.panels&&!fence.rail&&fence.fences.length===2)
  assert.equal(wall.fences.length,0)
  for(let s=180;s<262;s+=5){
    const near=beside(s,1,2)
    assert.ok(near.length,'wall at '+s)
    for(const p of near)assert.ok(p.at-south.frame(s).offset>wall.outer)
  }
})

test('nobody waits at the set-down platform',()=>{
  const people=layout=>{
    const root={add(){},userData:{}},mat=new Proxy({},{get:()=>new ShaderMaterial()})
    let extra=0
    const benches={*[Symbol.iterator](){extra++}}
    try{crowd(root,mat,halt(north,'k3012'),[2,8],benches,layout)}catch(error){if(!extra)throw error}
    return extra
  }
  assert.equal(people({exitOnly:true}),0)
  assert.equal(people({}),1)
})

test('the bus of line 31 to Durlach Bahnhof stands in the bay beside the platform',()=>{
  const bus=new TrafficFlow().buses.find(b=>b.spec.sign[0]==='31')
  assert.deepEqual(bus.spec.sign,['31','DURLACH','BAHNHOF'])
  for(const along of [-bus.half,0,bus.half]){
    const x=bus.x+along*bus.dx,z=bus.z+along*bus.dz
    let best=null,distance=Infinity
    for(let s=1480;s<1540;s+=.25){
      const f=south.frame(s),d=Math.hypot(f.x-x,f.z-z)
      if(d<distance){distance=d;best=f}
    }
    const lateral=(x-best.x)*best.c+(z-best.z)*best.b+best.offset
    // Edge of the platform at 5.4 m, far side of the bay at 9.
    assert.ok(lateral<-6.7&&lateral>-7.9,lateral+'')
    // It faces the trams towards Waldstadt.
    assert.ok(best.b*bus.dx-best.c*bus.dz>.99)
  }
})
