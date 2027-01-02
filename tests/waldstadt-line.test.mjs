import {test} from 'node:test'
import assert from 'node:assert/strict'
import line from '../src/data/waldstadt-line.json' with {type:'json'}
import trees from '../src/data/waldstadt-trees.json' with {type:'json'}
import loops from '../src/data/short-loops.json' with {type:'json'}
import square from '../src/data/karl-wilhelm-platz.json' with {type:'json'}
import {lines,plannedService,route} from '../src/network/network.js'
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
      assert.equal(!!stopBoardSources(track,stop),mapped.includes(id),id)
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
  for(const s of [100,300,480,1170,1250,1400,1700,1925,1972,2200,2515,2700,3042,3300,3800,4090,4135,4190,4300,4600])assert.equal(kind(s),'ballast',s+'')
  for(const s of [500,600,700,760,900,1000,1100,1140])assert.equal(kind(s),'grass',s+'')
  for(const s of [735,981,1201,1338,1504,1601,1677,1868,1956,2002,2459,2544,2960,3067,3557,4030,4117,4230,4458,4720,4800,4950,5040,5300])assert.equal(kind(s),'paved',s+'')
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
  const posts=catenaryInventory().posts.filter(p=>p.x>2350&&p.x<3960&&p.z<-1150&&p.z>-4700&&p.source===-1)
  assert.equal(posts.length,line.masts.length)
  // Cross-spans on the houses between Hauptfriedhof and Durlacher Tor.
  const hung=catenaryInventory().spans.filter(p=>p.mode===4&&p.a.x>1420&&p.a.x<2360&&p.a.z<-640&&p.a.z>-1200).flatMap(p=>[p.a,p.b])
  assert.ok(hung.length>50&&hung.filter(p=>p.form===5).length>hung.length*.85)
  // From Europäische Schule to Durlacher Tor there is no schematic mast left.
  for(const [track,from,to] of [[south,20,halt(south,'k3').pos],[north,halt(north,'k3').pos,13425]]){
    for(let s=from;s<to;s+=2){const f=track.frame(s);assert.ok(catenaryCovered(f.x,f.z),'support near '+s)}
    const {safe}=catenaryRoute(track)
    for(const p of [...posts,...hung])assert.ok(safe(p),`${p.x},${p.z}`)
  }
  assert.equal(posts.filter(p=>p.central).length,23)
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
  const nose=north.frame(stopTarget(north,arrival))
  assert.ok(Math.hypot(nose.x-3609.2,nose.z+4641.18)<.5)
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

test('trams that end at Hirtenweg or Jägerhaus set down, run round the loop and call at track 1',()=>{
  for(const [id,ids,arrivalAt,departureAt,setDown] of [
    ['k403',['k401','k402','k403'],[2990.9,-1532],[2958.5,-1508.6],false],
    ['k409',['k407','k408','k409'],[3643.7,-3718.6],[3575.7,-3696.2],true]]){
    for(const free of [false,true]){
      const service=plannedService(ids),arrival=service.stops.at(-1)
      let sim=new Simulation(service,free)
      assert.deepEqual([exitOnly(arrival),exitOnly(secondPlatform(arrival))],[setDown,false])
      sim.current=1;sim.s=sim.stopTarget(sim.next);sim.doors=0;sim.doorMode='closed';sim.dwell=0
      const near=([x,z])=>{const f=sim.track.frame(sim.s);return Math.hypot(f.x-x,f.z-z)}
      assert.ok(near(arrivalAt)<1,id+' arrival '+near(arrivalAt))
      sim.toggleDoors()
      assert.equal(sim.here.id,id)
      if(free)for(let i=0;i<600&&!sim.boardingLoop;i++)sim.step(.1)
      else{
        const offset=sim.s-sim.here.pos
        sim=new Simulation(plannedService(ids.slice().reverse()),false,arrival.loop,offset)
      }
      assert.ok(sim.boardingLoop,id)
      assert.ok(near(arrivalAt)<1,id+' return '+near(arrivalAt))
      assert.ok(Math.abs(sim.next.pos-sim.s)>150)
      sim.s=sim.stopTarget(sim.next)
      assert.ok(near(departureAt)<1,id+' departure '+near(departureAt))
      sim.doors=0;sim.doorMode='closed'
      assert.ok(sim.inZone)
    }
  }
})

test('the raised part of platform 1 at Hirtenweg leaves the loop free, and all doors open',()=>{
  const stop=halt(south,'k403'),{active}=stationProfiles(south,stop,false)
  assert.equal(active.ref,'1')
  const loop=loops.k403.link.slice(-12,-2)
  for(let z=active.minZ-active.frontRamp;z<=active.maxZ+active.backRamp;z+=.5){
    const f=south.frame(stop.pos-z)
    for(const x of [active.edge+.2,active.outer])for(const [u,v] of loop)
      assert.ok(Math.hypot(f.x+x*f.c-u,f.z+x*f.b-v)>1.3,`${u},${v}`)
  }
  // A coupled train of line S2 also stands beside the flush part.
  const s2=new Track(route(lines.findIndex(l=>l.id==='S2')))
  const call=s2.route.stops.find(s=>s.id==='k403')
  assert.ok(call)
  const centers=doorCentersFor(s2.route)
  for(const back of [false,true]){
    const track=new Track(route(lines.findIndex(l=>l.id==='S2'),back)),at=track.route.stops.find(s=>s.id==='k403')
    assert.equal(releaseAt(track,at,stopTarget(track,at),centers,1),(1<<centers.length)-1,back+'')
  }
})

test('the gardens of Karl-Wilhelm-Platz keep clear of the rails and roads',()=>{
  const graph=getRailGraph(),[ix,iz]=square.tile
  const at=(row,i)=>[ix*192+row[i]/100,iz*192+row[i+1]/100]
  for(const row of square.lawns)for(let i=0;i<row.length;i+=2)assert.equal(graph.nearby(...at(row,i),6).length,0)
  for(const key of ['lamps','stands','grit','baskets','cabinets','columns'])for(const row of square[key])
    assert.equal(graph.nearby(...at(row,0),3).length,0,key+' '+at(row,0))
  const chestnuts=trees['9,-5'].filter(([x,z])=>Math.hypot(ix*192+x/10-1820,iz*192+z/10+872)<42)
  assert.ok(chestnuts.length>=20,chestnuts.length+' trees')
  assert.ok(chestnuts.every(([,,,,form])=>!(form&4)))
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
  for(let s=173;s<262;s+=5){
    const near=beside(s,1,2)
    assert.ok(near.length,'wall at '+s)
    for(const p of near)assert.ok(p.at-south.frame(s).offset>wall.outer-.1)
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

test('the platforms at Karl-Wilhelm-Platz end before the roadways of the roundabout',()=>{
  const edge=(x,z)=>Math.min(...[-1,0,1].flatMap(i=>[-1,0,1].flatMap(j=>deckStreets(Math.floor(x/192)+i,Math.floor(z/192)+j)))
    .filter(s=>!s.raised&&s.street.kind<=34).map(s=>{
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)-s.street.width/2
    }))
  for(const track of [south,north]){
    const stop=halt(track,'k401'),{active}=stationProfiles(track,stop,false)
    const from=active.minZ-active.frontRamp,to=active.maxZ+active.backRamp
    // The OSM outlines are 46.5 m and 46.1 m long.
    assert.ok(Math.abs(to-from-46.3)<.5,`${to-from}`)
    for(const z of [from,to]){
      const f=track.frame(stop.pos-z),x=active.at(active.edge)
      assert.ok(edge(f.x+x*f.c,f.z+x*f.b)>0,`${z}`)
    }
    const centers=doorCentersFor(track.route)
    assert.equal(releaseAt(track,stop,stopTarget(track,stop),centers,stop.platformSide??1),2**centers.length-1)
  }
})

test('solid panels and chains fence the platforms between Karl-Wilhelm-Platz and Sinsheimer Straße',()=>{
  const at=(track,id)=>{const stop=halt(track,id);return stationProfiles(track,stop,false).platforms}
  const east=new Track(route(lines.findIndex(l=>l.id==='3 Lessingstraße')))
  for(const p of [...at(south,'k401'),...at(south,'k402'),...at(east,'k402s')])
    assert.ok(p.panels&&!p.rail&&p.fences.length===2,p.ref)
  const ref=(id,ref)=>at(north,id).find(p=>p.ref===ref)
  assert.ok(ref('k404','2').panels&&ref('k404','2').fences.length===2)
  assert.ok(!ref('k404','1').panels)
  const chain=ref('k403','2')
  assert.ok(chain.chain&&!chain.rail&&!chain.panels)
  // The chains run along the whole platform, except behind the shelter.
  assert.ok(chain.fences.reduce((n,[a,b])=>n+b-a,0)>68)
  for(const roof of chain.roofs)for(const [a,b] of chain.fences)assert.ok(b<roof.z-roof.length/2+.05||a>roof.z+roof.length/2-.05)
})
