import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,MeshBasicMaterial,Raycaster,ShaderMaterial,Vector3} from 'three'
import {tramWallBoard,wallBracket} from '../src/data/tram-stop-boards.js'
import {elevationNear} from '../src/track/gradients.js'
import {signalTiles} from '../src/track/infrastructure/rail-signals-route.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {lines,makeService} from '../src/network/network.js'
import {streetSurface,streetDrop,streetRailLanes,squareSurface,SETT} from '../src/network/street-rails.js'
import {route} from '../src/simulation/simulation.js'
import {doorCentersFor,regionalVehicle} from '../src/vehicles/vehicle-layout.js'
import {releaseAt,stopBoardSources,stopTarget} from '../src/simulation/boarding.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {Track} from '../src/track/track.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'
import {projectLane} from '../src/world/traffic/street-tracks.js'
import {S} from '../src/rendering/geometry.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {roadPoint} from '../src/world/traffic/traffic-roads.js'

const one=reverse=>new Track(route(lines.findIndex(l=>l.id==='1'),reverse))
const stopOf=(track,id)=>track.route.stops.find(s=>s.id===id)

test('the rails run in asphalt up to Seboldstraße and in setts from there',()=>{
  for(const track of [one(false),one(true)]){
    const seen={asphalt:0,sett:0}
    const ends=['k11','k17'].map(id=>stopOf(track,id).pos).sort((a,b)=>a-b)
    for(let s=ends[0];s<ends[1];s+=2){
      const f=track.frame(s)
      if(!f||f.x<4930||f.x>5660||f.z>520||f.z<430)continue
      const surface=streetSurface(f.x,f.z)
      if(surface===undefined)continue
      const sett=!!(surface&SETT)
      if(f.x<5050){assert.ok(!sett,`asphalt at ${f.x}`);seen.asphalt++}
      if(f.x>5085){assert.ok(sett,`setts at ${f.x}`);seen.sett++}
      assert.ok(Math.abs(streetDrop(f.x,f.z)-.2)<1e-9)
    }
    assert.ok(seen.asphalt>30&&seen.sett>150,JSON.stringify(seen))
  }
})

test('trams stop at the OSM positions between Tullastraße and Turmberg with every door open',()=>{
  for(const reverse of [false,true]){
    const track=one(reverse),centers=doorCentersFor(track.route)
    for(const id of ['k9','k10','k11','k16','k17','k18','k19']){
      const stop=stopOf(track,id)
      if(!stop||stop.index===track.route.stops.length-1)continue
      assert.ok(stopBoardSources(track,stop),id)
      const mask=releaseAt(track,stop,stopTarget(track,stop),centers,stop.platformSide??1)
      assert.equal(mask,2**centers.length-1,`${id} ${reverse}`)
    }
  }
})

test('Friedrichschule is a kerbside stop level with the lowered street',()=>{
  for(const reverse of [false,true]){
    const track=one(reverse),stop=stopOf(track,'k16')
    const {active,at}=stationProfiles(track,stop,regionalVehicle(track.route))
    // Nobody waits inside the car body.
    for(const x of [1.5,2.6,2.95,4])assert.ok(Math.abs(at(x,1))>1.62,`${at(x,1)}`)
    assert.ok(active.signOnly)
    assert.ok(Math.abs(active.sidewalk)<.06,`${active.sidewalk}`)
  }
  // Separate boards for one and two units stand towards Turmberg only.
  const board=reverse=>{const t=one(reverse),s=stopBoardSources(t,stopOf(t,'k16'));return [s.single.id,s.coupled.id]}
  assert.deepEqual(board(true),[13723285687,13723285686])
  assert.deepEqual(board(false),[1717702175,1717702175])
})

test('the running rails to Turmberg cross the return track without a jump',()=>{
  const track=new Track(makeService(['k16','k17','k18'],'1'))
  let last
  for(let s=0;s<stopOf(track,'k18').pos;s+=1){
    const f=track.frame(s)
    if(last)assert.ok(f.b*last.b+f.c*last.c>.99,`bend at ${f.x},${f.z}`)
    last=f
  }
})

test('cars share the rails between Auer Straße and the living street',()=>{
  assert.equal(streetRailLanes.length,2)
  for(const reverse of [false,true]){
    const track=one(reverse),stop=stopOf(track,'k16'),flow=new TrafficFlow(),seen=new Set()
    const from=stop.pos-(reverse?330:-40)
    for(let t=0;t<90;t+=.1){
      flow.update({track,s:from+t*3,v:3,time:t,travel:t*3})
      for(const stream of flow.streams.values()){
        if(!streetRailLanes.some(l=>projectLane(stream.lane,...l.points[0]).distance<.1&&projectLane(stream.lane,...l.points.at(-1)).distance<.1))continue
        for(const car of stream.cars)seen.add(car)
      }
    }
    assert.ok(seen.size>0,`${reverse}`)
  }
})

test('the boards at Friedrichschule towards Turmberg hang on the house wall',()=>{
  const sites=[...signalTiles().values()].flat(),walls=[]
  for(const ix of [26,27]){
    const mesh=buildCityTile(ix,2,{main:new ShaderMaterial(),shared:new Set(),uniforms:{}}).children[0]
    mesh.material=new MeshBasicMaterial({side:DoubleSide})
    mesh.position.set(ix*192,.2,2*192)
    mesh.updateMatrixWorld()
    walls.push(mesh)
  }
  for(const id of [13723285687,13723285686]){
    const {x,z,c,b,base,flags,axisX,axisZ}=sites.find(s=>s.id===id)
    assert.ok(flags&tramWallBoard)
    const from=new Vector3(x,base+2.2+elevationNear(axisX,axisZ),z)
    const [hit]=new Raycaster(from,new Vector3(c,0,b)).intersectObjects(walls)
    assert.ok(Math.abs(hit?.distance-wallBracket/100)<.05,`${id} ${hit?.distance}`)
  }
})

test('Schlossplatz is level with the street and the square meets the platform towards Turmberg',()=>{
  for(const reverse of [false,true]){
    const track=one(reverse),stop=stopOf(track,'k17')
    const {active,platforms}=stationProfiles(track,stop,regionalVehicle(track.route))
    // Low platforms have no hand rails on their ramps.
    for(const p of platforms)assert.ok(p.low&&p.height(p.centre)<.15)
    assert.equal(!!active.squareAt,reverse)
    if(!reverse)continue
    assert.deepEqual(active.access,[])
    for(let z=active.minZ;z<active.maxZ;z+=5){
      const rise=active.height(z)-active.squareAt(active.outer+3,z)
      assert.ok(rise>-.03&&rise<.24,`${z} ${rise}`)
    }
  }
})

test('on the B3 the rails lie flush in the right lane, and cars stay behind the tram',()=>{
  const mat={main:new ShaderMaterial(),shared:new Set(),uniforms:{}}
  for(const [ix,iz] of [[30,2],[30,3]])buildRoadTile(ix,iz,mat)
  const track=one(false),flow=new TrafficFlow()
  let checked=0
  for(let s=85;s<205;s+=5){
    const f=track.frame(s),right=k=>roadPoint(f.x+f.c*k,f.z+f.b*k,f.b,-f.c)
    // Asphalt under both rails and on towards the middle of the road.
    for(const k of [-3,-1,0,1]){
      const p=right(k)
      assert.ok(p.mapped,`${s} ${k}`)
      const gap=11.541-11.5+f.y-p.height
      assert.ok(gap>0&&gap<.06,`${s} ${k} ${gap}`)
    }
    // The kerb follows on the right, except where Hauckstraße joins.
    if(!right(2.4).mapped)checked++
  }
  assert.ok(checked>18,`${checked} of 24`)
  let followed=0
  for(let t=0;t<60;t+=.1){
    const s=80+t*3
    flow.update({track,s,v:3,time:t,travel:t*3})
    for(const {lane,cars} of flow.streams.values())if(lane.follows)for(const car of cars){
      followed++
      for(let k=2;k<60;k+=4){
        const f=track.frame(s-k),u=car.x-f.x,v=car.z-f.z
        if(Math.abs(u*f.b-v*f.c)<2)assert.ok(Math.abs(u*f.c+v*f.b)>2.1,`${t} car in the tram`)
      }
    }
  }
  assert.ok(followed>0)
})

test('the old town is one surface of setts from the rails to the squares',()=>{
  assert.equal(squareSurface(5327,509),'sett')
  assert.equal(squareSurface(5482,520),'gravel')
  const mat={main:new ShaderMaterial(),shared:new Set(),uniforms:{}}
  const root=buildRoadTile(27,2,mat),tones=new Set()
  let count=0
  root.traverse(o=>{
    const tone=o.geometry?.attributes.tone
    if(!tone||o.geometry.attributes.missing)return
    for(let i=0;i<tone.count;i++)if(Math.floor(tone.getW(i)+.1)===S.sett){
      count++
      tones.add([tone.getX(i),tone.getY(i),tone.getZ(i)].map(v=>v.toFixed(2)).join())
    }
  })
  assert.ok(count>200&&tones.size===1,`${count} ${[...tones]}`)
})

test('every track in the junction at Durlacher Stachus lies in asphalt',()=>{
  for(const reverse of [false,true]){
    const track=one(reverse)
    let checked=0
    for(let s=0;s<track.route.stops.at(-1).pos;s+=1){
      const f=track.frame(s)
      if(f.x<4815||f.x>5040||f.z<370||f.z>470)continue
      assert.equal(streetSurface(f.x,f.z)&(16|SETT),16,`${f.x},${f.z}`)
      checked++
    }
    assert.ok(checked>150,`${checked}`)
  }
})
