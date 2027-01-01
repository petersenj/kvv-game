import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ShaderMaterial} from 'three'
import line from '../src/data/wolfartsweier-line.json' with {type:'json'}
import trees from '../src/data/wolfartsweier-trees.json' with {type:'json'}
import {lines,route} from '../src/network/network.js'
import {surfaceAt,surfaceCuts} from '../src/network/city-street-rails.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {releaseAt,stopBoardSources,stopTarget} from '../src/simulation/boarding.js'
import {doorCentersFor,vehicleLength} from '../src/vehicles/vehicle-layout.js'
import {catenaryCovered,catenaryInventory} from '../src/track/infrastructure/catenary-data.js'
import {catenaryRoute} from '../src/track/infrastructure/catenary-route.js'
import {Track} from '../src/track/track.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {roadDrop} from '../src/world/terrain/relief.js'
import {STREET} from '../src/network/street-rails.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {buildShotTower,shotTowerTile} from '../src/world/buildings/shot-tower.js'
import {suppressTramBuilding} from '../src/stations/station-clearance.js'
import {climbers} from '../src/world/roads/trackside.js'
import {thicket} from '../src/world/roads/thicket.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {Simulation} from '../src/simulation/simulation.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'
import {crossings,crossingSpans,createCrossingControl,armDrop} from '../src/world/crossings/level-crossings-state.js'

const two=reverse=>new Track(route(lines.findIndex(l=>l.id==='2'),reverse))
const north=two(false),south=two(true)
const ids=['k4500','k4492','k4496','k4493','k4494','k4495','k4497','k4499']
const places=Object.entries(line.barriers).flatMap(([key,rows])=>{
  const [ix,iz]=key.split(',').map(Number)
  return rows.map(([kind,height,...p])=>({kind,height,
    points:Array.from({length:p.length/2},(_,i)=>[ix*192+p[2*i]/100,iz*192+p[2*i+1]/100])}))
})

test('trams of line 2 stop at the OSM positions with every door open',()=>{
  for(const track of [north,south]){
    const centers=doorCentersFor(track.route)
    for(const id of ids){
      const stop=track.route.stops.find(s=>s.id===id)
      assert.ok(stopBoardSources(track,stop),id)
      assert.equal(releaseAt(track,stop,stopTarget(track,stop),centers,stop.platformSide??1),2**centers.length-1,id)
    }
  }
  const at=(track,id)=>{const s=track.route.stops.find(s=>s.id===id);return track.frame(stopTarget(track,s))}
  const f=at(north,'k4497'),g=at(south,'k4492')
  assert.ok(Math.hypot(f.x-4637.25,f.z-720.83)<.5)
  assert.ok(Math.hypot(g.x-4559.44,g.z-2359.78)<.5)
})

test('the track lies in grass, in ballast and in roads as in the aerial photo',()=>{
  const kind=s=>{const q=north.bed[s+600];return q&(16|8192)?'paved':q&4096?'grass':'ballast'}
  for(const s of [100,300,450,650,730,930,1000,1200,1330])assert.equal(kind(s),'ballast',s+'')
  for(const s of [520,560,780,870,1420,1520,1650,1800,2000,2270,2380,2500,2640,2800,2930,2980,3025])assert.equal(kind(s),'grass',s+'')
  for(const s of [504,540,1735,1746,2319,2450,2560,2573,2730,2954])assert.equal(kind(s),'paved',s+'')
  // OSM comes first, and other tracks keep their surface.
  const f=north.frame(2000)
  assert.equal(surfaceAt(f.x,f.z,8193),8193)
  assert.equal(surfaceAt(f.x,f.z,8),8)
  const a=north.frame(744),b=north.frame(758)
  assert.equal(surfaceCuts(a,b,1).length,3)
})

test('surveyed supports replace all schematic masts between the two ends',()=>{
  for(const [track,from,to] of [[north,-30,3060],[south,16015,18930]]){
    for(let s=from;s<to;s+=2){const f=track.frame(s);assert.ok(catenaryCovered(f.x,f.z),'support near '+s)}
    const {safe}=catenaryRoute(track),graph=getRailGraph()
    const posts=catenaryInventory().posts.filter(p=>p.source===-1&&p.form===3&&p.height===7.3)
    assert.equal(posts.length,line.masts.length)
    for(const p of posts){
      assert.ok(safe(p),`${p.x},${p.z}`)
      assert.ok(p.links.length)
      assert.equal(graph.nearby(p.x,p.z,2.1).length,0,`${p.x},${p.z}`)
    }
  }
})

test('each track has its own masts from Killisfeldstraße to Gritznerstraße',()=>{
  const sides={'-1':0,1:0}
  for(const p of catenaryInventory().posts.filter(p=>p.source===-1&&p.form===3&&p.height===7.3)){
    let best=Infinity,lateral
    for(let s=2740;s<3050;s+=.5){
      const f=north.frame(s),x=p.x-f.x+f.offset*f.c,z=p.z-f.z+f.offset*f.b,d=Math.hypot(x,z)
      if(d<best){best=d;lateral=x*f.c+z*f.b}
    }
    if(best>9||Math.abs(Math.abs(lateral)-best)>.5)continue
    sides[Math.sign(lateral)]++
    assert.equal(p.links.length,1,`${p.x},${p.z}`)
    assert.ok(p.links[0].length<5)
  }
  assert.deepEqual(sides,{'-1':12,1:12})
})

test('fences, the noise wall and hedges stand clear of the rails',()=>{
  const graph=getRailGraph(),count=kind=>places.filter(p=>p.kind===kind).length
  for(const {points} of places)for(const [x,z] of points)assert.equal(graph.nearby(x,z,1.85).length,0,`${x},${z}`)
  const near=(s,side,kind)=>{
    const f=north.frame(s),x=f.x-f.offset*f.c,z=f.z-f.offset*f.b
    return places.some(p=>p.kind===kind&&p.points.some(([u,v])=>{
      const lateral=(u-x)*f.c+(v-z)*f.b,along=(u-x)*f.b-(v-z)*f.c
      return Math.abs(along)<4&&lateral*side>2.5&&lateral*side<7
    }))
  }
  // Both sides between Ostmarkstraße and Ellmendinger Straße.
  for(const s of [1920,1960,2000,2040])for(const side of [-1,1])assert.ok(near(s,side,1),`fence at ${s}`)
  // The noise wall is beside the northbound track only.
  for(const s of [1020,1060,1100]){assert.ok(near(s,1,4),`wall at ${s}`);assert.ok(!near(s,-1,4))}
  for(const s of [820,860,900])assert.ok(near(s,-1,3),`hedge at ${s}`)
  // High hedges between Wolfartsweier Nord and Zündhütle.
  for(const s of [115,128,138,146,155,200,250,300,316])assert.ok(near(s,1,7),`high hedge at ${s}`)
  for(const s of [195,230,268])assert.ok(near(s,-1,7),`high hedge at ${s}`)
  for(const p of places)if(p.kind===7)assert.equal(p.height,310)
  // Killisfeldstraße: the wall beside the northbound track, and panels behind
  // the southbound platform.
  for(const s of [2760,2800,2840,2900])assert.ok(near(s,1,2),`wall at ${s}`)
  const platform=stationProfiles(north,north.route.stops.find(s=>s.id==='k4497'),false).platforms.find(p=>p.dir<0)
  assert.ok(platform.panels&&!platform.rail)
  assert.deepEqual(platform.fences,[[platform.minZ,platform.maxZ]])
  // On the ground only between the two stations.
  for(const s of [2755,2785,2815,2965,2990])assert.ok(!near(s,-1,6),`panels at ${s}`)
  for(const s of [2833,2860,2890,2930]){assert.ok(near(s,-1,6),`panels at ${s}`);assert.ok(!near(s,1,6))}
  assert.ok(count(1)>15&&count(3)>5)
})

test('register trees leave the track free and stay cheap to draw',()=>{
  const graph=getRailGraph(),rows=Object.entries(trees).flatMap(([key,list])=>{
    const [ix,iz]=key.split(',').map(Number)
    return list.map(([x,z,,,form])=>[ix*192+x/10,iz*192+z/10,form])
  })
  assert.ok(rows.length>700)
  for(const [x,z] of rows)assert.equal(graph.nearby(x,z,3.4).length,0,`${x},${z}`)
  assert.ok(rows.filter(r=>r[2]&2).length<rows.length/3)
  const plain=new ShaderMaterial(),mat={main:plain,shared:new Set(),uniforms:{}}
  const proxy=new Proxy(mat,{get:(o,k)=>o[k]??plain})
  let triangles=0
  buildRoadTile(21,6,proxy).traverse(o=>{if(o.geometry?.index)triangles+=o.geometry.index.count/3})
  assert.ok(triangles>0&&triangles<45000,triangles+'')
})

test('the plants on the noise wall stay out of the clearance of the trams',()=>{
  const graph=getRailGraph()
  let leaves=0
  for(const [key,rows] of Object.entries(line.barriers))for(const [kind,height,...p] of rows){
    if(kind!==4)continue
    const [ix,iz]=key.split(',').map(Number),points=[]
    for(let i=0;i<p.length;i+=2)points.push({x:p[i]/100,y:p[i+1]/100,drop:0})
    points.forEach((a,i)=>{const b=points[i+1];if(b)a.lengthToNext=Math.hypot(b.x-a.x,b.y-a.y)})
    const d={stamp(tile,...rest){
      leaves++
      for(const [x,y,z] of rest.slice(0,4)){
        assert.equal(graph.nearby(ix*192+x,iz*192+z,1.6).length,0)
        assert.ok(y<3.2)
      }
    }}
    climbers({d,ix,iz},height/100,points)
  }
  assert.ok(leaves>250&&leaves<900,leaves+'')
})

test('the high hedges stay out of the clearance of the trams',()=>{
  const graph=getRailGraph()
  let top=0
  for(const [key,rows] of Object.entries(line.barriers))for(const [kind,height,...p] of rows){
    if(kind!==7)continue
    const [ix,iz]=key.split(',').map(Number),points=[]
    for(let i=0;i<p.length;i+=2)points.push({x:p[i]/100,y:p[i+1]/100,drop:0})
    points.forEach((a,i)=>{
      const b=points[i+1]??a,c=points[i+1]?a:points[i-1],length=Math.hypot(b.x-c.x,b.y-c.y)
      a.lengthToNext=length;a.nx=-(b.y-c.y)/length;a.nz=(b.x-c.x)/length
    })
    const d={p:[],stamp(tile,...rest){
      for(const [x,y,z] of rest.slice(0,4)){
        assert.equal(graph.nearby(ix*192+x,iz*192+z,1.5).length,0,`${ix*192+x},${iz*192+z}`)
        top=Math.max(top,y)
      }
    }}
    thicket({d,ix,iz},height/100,points,.85)
  }
  assert.ok(top>2.6&&top<4,top+'')
})

test('the sloping platform ends stop short of the crossing streets',()=>{
  // Chainage of the mapped outlines. The street or footway begins behind them.
  for(const [id,from,to] of [['k4492',407.5,493.5],['k4496',918,1004.5]]){
    const stop=north.route.stops.find(s=>s.id===id),p=stationProfiles(north,stop,false).active
    assert.ok(stop.pos-p.maxZ-p.backRamp>from-.3,id)
    assert.ok(stop.pos-p.minZ+p.frontRamp<to+.3,id)
  }
})

test('the crossings beside Zündhütle close for line 2 and wait for its departure',()=>{
  const names=['Südtangente','Zufahrt Zündhütle','Weg nördlich der Südtangente']
  const here=names.map(name=>crossings.find(c=>c.name===name))
  for(const c of here)assert.ok(c.masts.length===2&&c.masts.every(m=>m.light&&m.cross),c.name)
  assert.deepEqual(here.map(c=>c.arms.length),[2,0,0])
  const index=lines.findIndex(l=>l.id==='2')
  for(const reverse of [false,true]){
    const whole=route(index,reverse),at=whole.stops.findIndex(s=>s.id==='k4492')
    const sim=new Simulation(route(index,reverse,at-1)),control=createCrossingControl(),flow=new TrafficFlow()
    const spans=crossingSpans(sim.track).filter(q=>here.some(c=>c.index===q.site))
    assert.ok(here.every(c=>spans.some(q=>q.site===c.index)))
    const halt=stopTarget(sim.track,sim.track.route.stops.find(s=>s.id==='k4492'))
    const length=vehicleLength(sim.service),last=Math.max(...spans.map(q=>q.to))
    let held=false,open=false
    for(let k=0;k<12000&&sim.s<last+length+150;k++){
      sim.auto=true;sim.step(.05);sim.events.length=0
      const clocks=control(sim)
      if(k%2)continue
      flow.update(sim)
      // Northbound the platform comes first. Braking for it keeps the road open.
      if(!reverse&&sim.s>halt-60&&sim.s<halt-3){
        open=true
        for(const q of spans)assert.equal(clocks[q.site],0)
      }
      for(const q of spans)if(sim.s>q.from&&sim.s-length<q.to){
        assert.equal(armDrop(clocks[q.site]),1,crossings[q.site].name+' '+reverse)
        for(const car of flow.cars)for(const [x,z] of crossings[q.site].nodes)
          assert.ok(Math.hypot(car.x-x,car.z-z)>2.5,crossings[q.site].name+' '+reverse)
        held||=flow.cars.some(car=>!car.v&&Math.hypot(car.x-here[0].x,car.z-here[0].z)<40)
      }
    }
    assert.ok(sim.s>last+length)
    assert.ok(held,'a car waits at the barrier '+reverse)
    assert.ok(reverse||open)
    for(const q of spans)assert.equal(sim.levelCrossings[q.site],0)
  }
})

test('line 2 runs over all mapped crossings with lights and crosses, whose masts stand clear',()=>{
  const names=['Südtangente','Zufahrt Zündhütle','Weg nördlich der Südtangente','Feldweg südlich Schindweg','Schindweg',
    'Steiermärker Straße','Killisfeldstraße','Gritznerstraße']
  for(const track of [north,south])
    assert.deepEqual(crossingSpans(track).map(q=>crossings[q.site].name).sort(),[...names].sort())
  const posts=catenaryInventory().posts
  for(const c of crossings.filter(c=>names.includes(c.name)))for(const {at:[x,z]} of c.masts){
    assert.ok(posts.every(p=>Math.hypot(p.x-x,p.z-z)>.9),c.name)
    for(const stop of north.route.stops.filter(s=>ids.includes(s.id)))for(const p of stationProfiles(north,stop,false).platforms)
      for(let d=p.minZ-p.frontRamp;d<=p.maxZ+p.backRamp;d+=.5){
        const f=north.frame(stop.pos-d),u=p.dir*((x-f.x)*f.c+(z-f.z)*f.b+(p.dir<0?2*f.offset:0))
        assert.ok(Math.abs((x-f.x)*f.b-(z-f.z)*f.c)>.3||u<Math.min(p.edge,p.outer)||u>Math.max(p.edge,p.outer),c.name)
      }
  }
})

test('the rails lie level with the B 3 at Zündhütle, from edge to edge',()=>{
  for(const track of [north,south]){
    const spots=[]
    for(let s=track.begin;s<track.finish;s++){
      const f=track.frame(s),x=f.x-f.offset*f.c,z=f.z-f.offset*f.b
      if(Math.hypot(x-4461.8,z-2276.8)<18)spots.push([s,f,x,z])
    }
    const paved=spots.filter(([s])=>track.bed[s+600]&STREET)
    assert.ok(paved.length>=24&&paved.length<=30,paved.length+'')
    assert.equal(paved.at(-1)[0]-paved[0][0],paved.length-1)
    for(const [s,f] of paved)for(const u of [-1.4,0,1.4]){
      // Paving is 4.1 cm above the rail datum, the road 3.4 cm above 11.3 m.
      const gap=f.y+.041-(11.334-roadDrop(f.x+u*f.c,f.z+u*f.b))
      assert.ok(gap>-.005&&gap<.04,`${s}: ${gap}`)
    }
  }
})

test('two buses wait at Zündhütle in lanes that no car uses',()=>{
  const sim=new Simulation(route(lines.findIndex(l=>l.id==='2'),false)),flow=new TrafficFlow()
  const buses=flow.buses.filter(b=>Math.hypot(b.x-4520,b.z-2305)<40)
  assert.deepEqual(buses.map(b=>b.spec.sign[0]).sort(),['24','47'])
  sim.s=440
  for(let k=0;k<900;k++){
    sim.time+=.1
    flow.update(sim)
    for(const car of flow.cars)for(const bus of buses){
      if(flow.buses.includes(car))continue
      const u=car.x-bus.x,v=car.z-bus.z
      if(Math.abs(u*bus.dx+v*bus.dz)<bus.half+car.half)assert.ok(Math.abs(u*bus.dz-v*bus.dx)>2.3)
    }
  }
})

test('the shot tower is round and replaces the prism of the city model',()=>{
  const plain=new ShaderMaterial(),mat=new Proxy({main:plain,shared:new Set(),uniforms:{}},{get:(o,k)=>o[k]??plain})
  assert.ok(shotTowerTile(24,12)&&!shotTowerTile(24,11))
  const old=[]
  buildCityTile(24,12,mat,o=>{if(suppressTramBuilding(o))old.push(o);return false})
  assert.equal(old.length,1)
  const tower=buildShotTower(mat)
  let top=-Infinity,wide=0,foot=0
  tower.traverse(o=>{
    const p=o.geometry?.attributes.position
    for(let i=0;i<(p?.count??0);i++){
      const r=Math.hypot(p.getX(i)+tower.position.x-4647.55,p.getZ(i)+tower.position.z-2451.21)
      top=Math.max(top,p.getY(i));wide=Math.max(wide,r)
      if(p.getY(i)<2)foot=Math.max(foot,r)
    }
  })
  assert.ok(top>40&&top<43&&wide<3.5&&foot<2.7)
})
