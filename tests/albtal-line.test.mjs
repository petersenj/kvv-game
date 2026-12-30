import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster,Vector3,Group,Mesh,BufferGeometry,Float32BufferAttribute,MeshBasicMaterial,DoubleSide } from 'three'
import { lines,route,makeService } from '../src/network/network.js'
import { getRailGraph } from '../src/network/sidetracks-graph.js'
import { Track } from '../src/track/track.js'
import { buildSection } from '../src/track/track-mesh.js'
import { trackBeside } from '../src/track/regional-surface.js'
import { stationLayout } from '../src/stations/regional/regional-platforms-layout.js'
import { Simulation } from '../src/simulation/simulation.js'
import { stopTarget,stopBoardSources,releaseAt } from '../src/simulation/boarding.js'
import { platformSide } from '../src/stations/regional/regional-platforms-data.js'
import { doorCentersFor,coupledVehicle } from '../src/vehicles/vehicle-layout.js'
import { Batch } from '../src/rendering/geometry.js'
import { Details } from '../src/world/scenery-atlas.js'
import { reliefTile } from '../src/world/terrain/relief.js'
import { deckStreets } from '../src/world/roads/road-decks-layout.js'
import { treeSurvey } from '../src/world/terrain/entenfang-woods.js'
import { parkTrees } from '../src/world/roads/roads-objects.js'
import { roadTunnels,crossingProfile,tileCrossings } from '../src/world/roads/road-tunnels-profile.js'
import { addRoadTunnels } from '../src/world/roads/road-tunnels.js'
import { roadTunnelCut } from '../src/world/roads/road-tunnels-cut.js'
import { hall,hallAt,hallPoint,hallStation } from '../src/world/roads/schwarzwald-underpass.js'
import { wallLine,erbprinzWall,albgaubadWalls,addTrackWalls } from '../src/world/roads/track-walls.js'
import { hedgeLines,hedgeWidth,addTrackHedges } from '../src/world/roads/track-hedges.js'
import { cameraRoom } from '../src/world/track-screens.js'
import { signalTiles } from '../src/track/infrastructure/rail-signals-route.js'
import { bridgeStairs,stairLevels,addBridgeStairs } from '../src/world/bridges/rueppurr-stairs.js'
import { applyStreetGrade } from '../src/track/street-grades.js'
import { regionalSurvey } from '../src/stations/regional/regional-platforms-data.js'
import { buildCityTile } from '../src/world/buildings/city.js'
import { regionalBuildings } from '../src/world/buildings/region.js'
import { suppressTramBuilding,suppressTramFootprint } from '../src/stations/station-clearance.js'
import { railProfile } from '../src/world/terrain/terrain-rails.js'
import register from '../src/data/albtal-trees.json' with {type:'json'}
import ettlingen from '../src/data/albtal-hedges.json' with {type:'json'}

const service=(id,reverse,vehicle)=>{
  const s={...route(lines.findIndex(l=>l.id===id),reverse)}
  if(vehicle)s.vehicle=vehicle
  return s
}
const graph=getRailGraph()

test('both tracks between Albtalbahnhof and Dammerstock follow their own mapped rail',()=>{
  const running={}
  for(const reverse of [false,true]){
    const track=new Track(service('S1',reverse)),stop=id=>track.route.stops.find(s=>s.id===id).pos
    const from=Math.min(stop('k1201'),stop('k1206')),to=Math.max(stop('k1201'),stop('k1206'))
    const path=running[reverse]=[]
    // The fan of tracks at Albtalbahnhof has its own survey.
    for(let s=from+(reverse?30:110);s<to-(reverse?110:30);s+=5){
      const f=track.frame(s)
      for(const side of track.soloAt(s)?[0]:[0,-2*f.offset]){
        const x=f.x+side*f.c,z=f.z+side*f.b
        const d=Math.min(...graph.nearby(x,z,4).filter(e=>e.flags&3&&!(e.flags&4)).map(e=>graph.project(e,x,z).distance))
        assert.ok(d<.65,`${reverse} ${s-from} side ${side}: ${d}`)
      }
      if(!track.soloAt(s))assert.ok(f.offset>1.35,`gap at ${s-from}: ${2*f.offset}`)
      path.push(f)
    }
  }
  // Trams keep to the right, so the two directions never share a rail.
  let checked=0
  for(const f of running.false){
    const g=running.true.reduce((a,b)=>Math.hypot(a.x-f.x,a.z-f.z)<Math.hypot(b.x-f.x,b.z-f.z)?a:b)
    if(Math.hypot(g.x-f.x,g.z-f.z)>7)continue
    checked++
    const side=(g.x-f.x)*f.c+(g.z-f.z)*f.b
    assert.ok(side<-2.6&&side>-8,`${side} at ${f.x},${f.z}`)
  }
  assert.ok(checked>200,`${checked}`)
})

test('trains stop at the mapped boards from Dammerstock to Battstraße',()=>{
  const south={k1206:[3991814961],k1207:[1122039505,1122039505],
    k1208:[1636970361,9740180115],k1209:[3991814960,3991814959],k1210:[4538450454,1636969600]}
  const north={k1206:[3089036894,3089036894],k1207:[1835258108,12841617107],
    k1208:[12837237494,12837237494],k1210:[5198651863,5198651863]}
  // Doors beside a notch in the platform or behind its end stay closed.
  const closed={'S1 south k1210':1,'S1 north k1209':1}
  for(const reverse of [false,true])for(const vehicle of [undefined,'5']){
    const sim=new Simulation(service('S1',reverse,vehicle)),{track}=sim,coupled=coupledVehicle(track.route)
    assert.equal(coupled,!vehicle)
    for(const [id,boards] of Object.entries(reverse?north:south)){
      const stop=track.route.stops.find(s=>s.id===id),sources=stopBoardSources(track,stop)
      assert.equal((coupled?sources.coupled:sources.single)?.id,boards[Number(coupled)],`${id} ${reverse} ${coupled}`)
    }
    for(const id of Object.keys(south)){
      const stop=track.route.stops.find(s=>s.id===id),doors=doorCentersFor(track.route)
      const mask=releaseAt(track,stop,stopTarget(track,stop),doors,platformSide(track,stop))
      const shut=doors.filter((_,i)=>!(mask&(1<<i))).length
      assert.equal(shut,coupled?closed[`S1 ${reverse?'north':'south'} ${id}`]??0:0,`${id} ${reverse} ${coupled}`)
    }
  }
})

const owner=roadTunnels.find(r=>r.hall==='road')
const [ix,iz]=[-1,6]
const grid=reliefTile(ix,iz),origin=new Vector3(ix*192,11.3,iz*192)
function scene(){
  const b=new Batch(),root=new Group(),meshes=[]
  assert.ok(tileCrossings(ix,iz).includes(owner))
  addRoadTunnels({ix,iz,b,root:null})
  const add=(positions,index)=>{
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setIndex(index)
    const mesh=new Mesh(g,new MeshBasicMaterial({side:DoubleSide}))
    mesh.position.copy(origin);root.add(mesh);meshes.push(mesh)
  }
  add(b.p,b.idx)
  const n=97,p=[],index=[],cut=roadTunnelCut(grid,origin,n)
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    p.push(2*x,-grid[z*n+x]*.05,2*z)
    const i=z*n+x
    if(x<n-1&&z<n-1){
      if(!cut?.[2*i])index.push(i,i+n,i+1)
      if(!cut?.[2*i+1])index.push(i+1,i+n,i+n+1)
    }
  }
  add(p,index)
  root.updateMatrixWorld(true)
  return meshes
}

test('the Schwarzwaldstraße underpass is one opening for the road, the paths and the tracks',()=>{
  const meshes=scene(),ray=new Raycaster()
  assert.deepEqual(roadTunnels.filter(r=>r.hall).map(r=>r.hall).sort(),['path','pavement','road'])
  const cast=(a,b)=>{
    const from=new Vector3(...a),to=new Vector3(...b),d=to.clone().sub(from)
    ray.far=d.length();ray.set(from,d.normalize())
    return ray.intersectObjects(meshes)
  }
  const at=(s,c,y)=>{const [x,z]=hallPoint(s,c);return [x,y,z]}
  // Nothing along the whole length, from the pavement to the far track.
  for(const [c,ys] of [[-4.6,[12,14,15.9]],[0,[11.8,13,15.9]],[4.6,[10.6,13,15.9]],[8.8,[10.6,13,15.9]],[12,[10.6,13,15.9]],[14,[10.6,15.9]]])
    for(const y of ys)assert.equal(cast(at(-9,c,y),at(74,c,y)).length,0,`blocked at ${c}, ${y}`)
  for(let s=2;s<64;s+=4){
    // Open from wall to wall above the railing, with a wall on either side.
    assert.equal(cast(at(s,hall.east+.2,14),at(s,hall.west-.2,14)).length,0,`partition at ${s}`)
    assert.ok(cast(at(s,0,14),at(s,hall.east-.2,14)).length)
    assert.ok(cast(at(s,0,14),at(s,hall.west+.2,14)).length)
    // Closed above and below at every point.
    for(let c=hall.east+.3;c<hall.west;c+=.9){
      assert.ok(cast(at(s,c,15),at(s,c,17.2)).length,`no roof at ${s}, ${c}`)
      assert.ok(cast(at(s,c,12.9),at(s,c,9)).length,`no floor at ${s}, ${c}`)
    }
  }
})

test('trams, wires and the railway above clear the underpass',()=>{
  for(const reverse of [false,true]){
    const track=new Track(service('S1',reverse)),stop=track.route.stops.find(s=>s.id==='k1201')
    let inside=0
    for(let d=60;d<260;d+=2){
      const f=track.frame(stop.pos+(reverse?-d:d)),{s,c}=hallStation(f.x,f.z)
      if(s<0||s>hall.length)continue
      inside++
      assert.ok(c-hall.ledge>3&&hall.west-c>2.2,`${c}`)
      assert.ok(hall.roof-f.y>5.99,`${hall.roof-f.y}`)
    }
    assert.ok(inside>28)
  }
  for(const row of roadTunnels.filter(r=>r.hall)){
    const {rows,height}=crossingProfile(row)
    assert.ok(rows.every(p=>p.y+height<=hall.roof+.001))
  }
})

test('shelters stand at their mapped places without the survey shells on tall posts',()=>{
  // [stop, x, z, length] of the OSM shelters.
  for(const [id,x,z,length] of [['k1206',358.6,2087.1,12.5],['k1206',370.4,2086.2,12.9],['k1207',370.6,2469.5,12.1],
    ['k1207',379.9,2470.1,9.4],['k1208',573.6,3050.9,7.5],['k1208',581.1,3065.7,11.7],['k1210',435.05,4272.9,31.8]]){
    const {origin:[u,v],platforms}=regionalSurvey({id})
    const shelters=platforms.flatMap(p=>p.fixtures).filter(([kind])=>kind==='shelter')
    assert.ok(shelters.some(([,a,b,q])=>Math.hypot(a+u-x,b+v-z)<.9&&Math.abs(q.length-length)<.3),`${id} ${x},${z}`)
  }
  for(const [ix,iz] of [[-1,5],[1,10],[1,12],[1,13],[2,22]]){
    const shells=[]
    buildCityTile(ix,iz,{uniforms:{},shared:new Set()},o=>{
      if(o.style===12&&!suppressTramBuilding(o))shells.push([o.x,o.z])
      return true
    })
    for(const [x,z] of [[358.78,2087.38],[373.04,2495.9],[434.6,4273.53]])
      assert.ok(shells.every(([u,v])=>Math.hypot(u-x,v-z)>3),`${x},${z}`)
  }
})

test('the glass shelters at Erbprinz replace their two closed footprints and nothing else',()=>{
  const {origin:[u,v],platforms}=regionalSurvey({id:'08215:1223'})
  const shelters=platforms.flatMap(p=>p.fixtures).filter(([kind])=>kind==='shelter').map(([,x,z])=>[x+u,z+v])
  const gone=regionalBuildings(1,36).filter(([h,ring])=>suppressTramFootprint(1,36,h,ring))
  assert.equal(shelters.length,2)
  assert.equal(gone.length,2)
  const middle=(ring,k)=>{
    const values=ring.filter((_,i)=>i%2===k)
    return (Math.min(...values)+Math.max(...values))/2
  }
  for(const [x,z] of shelters)
    assert.ok(gone.some(([,ring])=>Math.hypot(192+middle(ring,0)-x,6912+middle(ring,1)-z)<1),`${x},${z}`)
})

test('the white brick wall follows the southbound track to Tulpenstraße clear of the trams',()=>{
  const track=new Track(service('S1',false)),stop=id=>track.route.stops.find(s=>s.id===id).pos
  const frames=[]
  for(let s=stop('k1208');s<stop('k1209');s+=.5)frames.push(track.frame(s))
  const platform=regionalSurvey({id:'k1208'}).platforms[0].outline.map(([x,z])=>[x+579,z+3069])
  const beside=([x,z])=>Math.min(...platform.map(([a,c],i)=>{
    const [u,v]=platform[(i+1)%platform.length],t=Math.max(0,Math.min(1,((x-a)*(u-a)+(z-c)*(v-c))/((u-a)**2+(v-c)**2)))
    return Math.hypot(x-a-t*(u-a),z-c-t*(v-c))
  }))
  for(const p of wallLine.filter(p=>p[1]<3125))assert.ok(beside(p)>.19&&beside(p)<.3,`${p}`)
  for(const [x,z] of wallLine){
    const f=frames.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b)
    const side=(x-f.x)*f.c+(z-f.z)*f.b
    assert.ok(side>2.1&&(z<3130||side<2.4),`${side} at ${x},${z}`)
  }
  assert.ok(wallLine[0][1]<3041&&wallLine.at(-1)[1]<3538)
  let meshes=0
  for(let ix=0;ix<4;ix++)for(let iz=15;iz<20;iz++){
    const b=new Batch()
    addTrackWalls({ix,iz,b})
    if(b.idx.length)meshes++
    assert.ok(b.p.every(Number.isFinite))
  }
  assert.ok(meshes>=3)
})

test('registered trees along the Alb valley line stand clear of rails, roads and other trees',()=>{
  let count=0
  const seen=[]
  for(const [key,points] of Object.entries(register.tiles)){
    const [ix,iz]=key.split(',').map(Number),d=new Details()
    d.crowns=[]
    parkTrees({ix,iz,d,b:new Batch(),r:()=>assert.fail('Changed the road tile random sequence')})
    assert.equal(d.crowns.length,7*points.length)
    const older=[],streets=[]
    for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
      older.push(...treeSurvey(i,j).trees.map(([a,b])=>{
        const row=register.moved[i+','+j]?.find(([c,d])=>Math.hypot(i*192+c/10-a,j*192+d/10-b)<.1)
        return row?[i*192+row[2]/10,j*192+row[3]/10]:[a,b]
      }))
      streets.push(...deckStreets(i,j))
    }
    for(const [u,v,form] of points){
      const x=ix*192+u/10,z=iz*192+v/10
      const rail=Math.min(99,...graph.nearby(x,z,20).map(e=>graph.project(e,x,z).distance))
      // Slim crowns are up to 2.4 m wide, clear of a 2.65 m tram.
      assert.ok(rail>(form&8?2.53:3.3),`rail ${rail} at ${x},${z}`)
      assert.ok(!hallAt(x,z,2),`underpass at ${x},${z}`)
      assert.ok([...older,...seen].every(([a,b])=>Math.hypot(a-x,b-z)>2.8),`tree at ${x},${z}`)
      for(const s of streets)if(s.reach>2){
        const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
        assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>s.reach+.1,`road at ${x},${z}`)
      }
      seen.push([x,z]);count++
    }
  }
  assert.ok(count>400)
})

test('two staircases join the platforms at Schloss Rüppurr to the bridge',()=>{
  const tracks=[false,true].map(r=>new Track(service('S1',r)))
  for(const p of regionalSurvey({id:'k1207'}).platforms)assert.ok(!p.stairs,'no shaft in the platform')
  for(const stair of bridgeStairs){
    const [ix,iz]=stair.tile,levels=stairLevels(stair)
    // The top flight ends level with the raised deck.
    const deck=deckStreets(ix,iz).find(q=>q.raised&&[0,q.length].some(s=>
      Math.hypot(q.x+q.dx*s-stair.top[0],q.z+q.dz*s-stair.top[1])<.1))
    const path=deck.street.path.map(p=>p.clone())
    applyStreetGrade({ix,iz},path,deck.street.kind-16,true)
    for(const p of path)assert.ok(Math.abs(.023-p.drop-levels.at(-1)[1])<.02)
    const rise=(levels[0][1]-levels[0][0])/stair.steps
    assert.ok(rise>.15&&rise<.2,`${rise}`)
    const b=new Batch()
    addBridgeStairs({b,ix,iz})
    let high=-Infinity
    for(let i=0;i<b.p.length;i+=3){
      const x=ix*192+b.p[i],z=iz*192+b.p[i+2]
      assert.ok(Number.isFinite(x+b.p[i+1]+z))
      high=Math.max(high,b.p[i+1])
      for(const t of tracks){
        const at=t.route.stops.find(s=>s.id==='k1207').pos
        for(let s=at-70;s<at+70;s+=4){
          const f=t.frame(s)
          if(Math.abs((x-f.x)*f.b-(z-f.z)*f.c)<4)assert.ok(Math.abs((x-f.x)*f.c+(z-f.z)*f.b)>1.9,`${x},${z}`)
        }
      }
    }
    assert.ok(high>8&&high<8.6,`${high}`)
  }
})

test('fences line the back of three platforms and keep off the boarding edge',()=>{
  for(const [id,osm,length] of [['k1208','w157466519',75],['k1209','w157583649',87],['k1210','w150824900',115]]){
    const p=regionalSurvey({id}).platforms.find(p=>p.osm===osm)
    const away=(x,z,i)=>{
      const [a,c]=p.outline[i],[u,v]=p.outline[(i+1)%p.outline.length],l=(u-a)**2+(v-c)**2
      const t=Math.max(0,Math.min(1,((x-a)*(u-a)+(z-c)*(v-c))/l))
      return Math.hypot(x-a-t*(u-a),z-c-t*(v-c))
    }
    let total=0
    for(const path of p.fences)for(let i=0;i<path.length;i++){
      const [x,z]=path[i]
      assert.ok(Math.min(...p.outline.map((_,j)=>away(x,z,j)))<.3,`${id} ${x},${z}`)
      assert.ok(Math.min(...p.edges.map(([j])=>away(x,z,j)))>1.2,`${id} ${x},${z}`)
      if(i)total+=Math.hypot(x-path[i-1][0],z-path[i-1][1])
    }
    assert.ok(Math.abs(total-length)<4,`${id} ${total}`)
  }
})

test('trains stop at the mapped boards in Ettlingen and open every door the platform allows',()=>{
  const boards={'08215:1220':[[12966318857,12966318858],[12966318856,12966318856]],'08215:1221':[null,[undefined,12989515199]],
    '08215:1223':[[3991762768,3991762768],[3991762775,3991762778]],'08215:1231':[null,null]}
  for(const reverse of [false,true])for(const vehicle of [undefined,'5']){
    const {track}=new Simulation(service('S1',reverse,vehicle)),coupled=coupledVehicle(track.route)
    for(const [id,ways] of Object.entries(boards)){
      const stop=track.route.stops.find(s=>s.id===id),sources=stopBoardSources(track,stop),row=ways[Number(reverse)]
      assert.deepEqual(sources&&[sources.single?.id,sources.coupled?.id],row,`${id} ${reverse}`)
      const doors=doorCentersFor(track.route),mask=releaseAt(track,stop,stopTarget(track,stop),doors,platformSide(track,stop))
      const closed=doors.filter((_,i)=>!(mask&(1<<i))).length
      // The southbound platform at Wasen is shorter than a coupled train.
      assert.equal(closed,coupled&&!reverse&&id==='08215:1221'?2:0,`${id} ${reverse} ${coupled}`)
    }
  }
})

test('Ettlingen Stadt stops by track: shared boards on 1 and 2, the far platform end on 3 and 4',()=>{
  const id='08215:1231'
  for(const reverse of [false,true]){
    const at={}
    for(const ref of ['1','2','3','4'])for(const vehicle of [undefined,'5']){
      const line=service('S1',reverse,vehicle),index=line.ids.indexOf(id)
      const {track}=new Simulation(makeService(line.ids,line.key,0,reverse,{[index]:ref},[],line.vehicle))
      const stop=track.route.stops[index],target=stopTarget(track,stop),f=track.frame(target)
      assert.equal(stop.railRef,ref)
      // Only track 1 has mapped boards, the others keep the estimated design.
      assert.equal(!!stopBoardSources(track,stop),ref==='1')
      at[ref+(coupledVehicle(track.route)?'c':'s')]={f,offset:target-stop.pos}
      const doors=doorCentersFor(track.route),mask=releaseAt(track,stop,target,doors,platformSide(track,stop))
      const closed=doors.filter((_,i)=>!(mask&(1<<i))).length
      assert.equal(closed,reverse&&ref==='4'&&coupledVehicle(track.route)?2:0,`${ref} ${reverse} ${vehicle}`)
    }
    for(const unit of ['s','c']){
      const a=at['1'+unit].f,b=at['2'+unit].f
      assert.ok(Math.abs((b.x-a.x)*a.b-(b.z-a.z)*a.c)<.7,`level ${reverse} ${unit}`)
    }
    for(const ref of ['3','4'])assert.ok(Math.abs(at[ref+'s'].offset-at[ref+'c'].offset)<.01,ref)
    assert.ok(Math.abs(at['3s'].offset-(reverse?50:19.3))<1,`${reverse} ${at['3s'].offset}`)
  }
})

test('level crossings of the Alb valley line are paved on both tracks',()=>{
  for(const reverse of [false,true]){
    const track=new Track(service('S1',reverse)),at=id=>track.route.stops.find(s=>s.id===id).pos
    let paved=0
    for(let s=Math.min(at('k1206'),at('08215:1231'))+2;s<Math.max(at('k1206'),at('08215:1231'))-2;s++){
      const f=track.frame(s+.5)
      const under=graph.nearby(f.x,f.z,.7).filter(e=>!(e.flags&4))
      if(!under.length||under.some(e=>!(e.flags&8192))){continue}
      assert.ok(track.bed[Math.floor(s)+600]&8192,`${reverse} ${s}`)
      paved++
    }
    assert.ok(paved>90,`${paved}`)
  }
})

test('the distant track shows both rails of the line to Ettlingen',()=>{
  for(const reverse of [false,true]){
    const track=new Track(service('S1',reverse)),stop=track.route.stops.find(s=>s.id==='k1210')
    const field=railProfile(32),s=stop.pos+(reverse?-900:500),{x,z}=track.frame(s),pieces=[]
    field.update({track,s},x,z)
    field.insert(pieces,Array(60).fill(1))
    assert.ok(pieces.length<=field.capacity)
    const other=pieces.filter(p=>p.opposite)
    assert.ok(other.length>.95*pieces.length/2,`${other.length} of ${pieces.length}`)
    for(const {start} of other)if(start.beside!=null)assert.ok(start.beside<-2.6&&start.beside>-6.5,`${start.beside}`)
    field.dispose()
  }
})

test('walls stand behind the platforms at Erbprinz and Albgaubad and leave the footpath open',()=>{
  const gap=([x,z],points,closed)=>Math.min(...points.map(([a,c],i)=>{
    if(!i&&!closed)return Infinity
    const [u,v]=points.at(i-1),t=Math.max(0,Math.min(1,((x-a)*(u-a)+(z-c)*(v-c))/((u-a)**2+(v-c)**2)))
    return Math.hypot(x-a-t*(u-a),z-c-t*(v-c))
  }))
  for(const [id,osm,lines] of [['08215:1223','w396366679',[erbprinzWall]],['08215:1235','w404291872',albgaubadWalls]]){
    const {origin:[u,v],platforms}=regionalSurvey({id})
    const outline=platforms.find(p=>p.osm===osm).outline.map(([x,z])=>[x+u,z+v])
    for(const p of lines.flat())assert.ok(gap(p,outline,true)>.15&&gap(p,outline,true)<.35,`${id} ${p}`)
  }
  const path=[[1149.4,7397.4],[1129.8,7447.6]]
  for(const line of albgaubadWalls)for(const p of line)assert.ok(gap(p,path)>1.4,`${p}`)
})

test('the boards at Ostendorfplatz hang in front of the wall',()=>{
  const sites=[...signalTiles().values()].flat()
  for(const id of [1636970361,9740180115]){
    const {x,z}=sites.find(s=>s.id===id)
    const d=Math.min(...wallLine.slice(1).map(([a,c],i)=>{
      const [u,v]=wallLine[i],t=Math.max(0,Math.min(1,((x-a)*(u-a)+(z-c)*(v-c))/((u-a)**2+(v-c)**2)))
      return Math.hypot(x-a-t*(u-a),z-c-t*(v-c))
    }))
    // Half the wall and half the board fit in between.
    assert.ok(d>.12+.24&&d<.5,`${id} ${d}`)
  }
})

test('hedges line the track from Hermann-Löns-Weg to Ettlingen Stadt clear of trams and crossings',()=>{
  let total=0
  for(const line of hedgeLines)for(const [i,[x,z]] of line.entries()){
    assert.ok(z>6132&&z<7210)
    for(const e of graph.nearby(x,z,8)){
      const d=graph.project(e,x,z).distance
      assert.ok(d>hedgeWidth/2+2.4,`rail ${d} at ${x},${z}`)
      if(e.flags&8192)assert.ok(d>6,`crossing ${d} at ${x},${z}`)
    }
    if(i)total+=Math.hypot(x-line[i-1][0],z-line[i-1][1])
  }
  assert.ok(total>1000,`${total}`)
  const d=new Details()
  for(let ix=-1;ix<4;ix++)for(let iz=31;iz<38;iz++)addTrackHedges({ix,iz,d})
  assert.ok(d.p.length&&d.p.every(Number.isFinite))
})

test('between Erbprinz and Ettlingen Stadt the hedge follows the northbound track, trees the southbound one',()=>{
  const stretch=reverse=>{
    const track=new Track(service('S1',reverse))
    const [from,to]=['08215:1223','08215:1231'].map(id=>track.route.stops.find(s=>s.id===id).pos).sort((a,b)=>a-b)
    return Array.from({length:Math.floor(to-from)},(_,i)=>track.frame(from+i))
  }
  const side=(frames,x,z)=>{
    const f=frames.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b)
    return (x-f.x)*f.c+(z-f.z)*f.b
  }
  const north=stretch(true),south=stretch(false)
  let length=0
  for(const line of hedgeLines.filter(l=>l.every(([x])=>x>370)))for(const [i,[x,z]] of line.entries()){
    assert.ok(side(north,x,z)>3,`hedge at ${x},${z}`)
    if(i)length+=Math.hypot(x-line[i-1][0],z-line[i-1][1])
  }
  assert.ok(length>200,`${length}`)
  let count=0
  for(const [key,points] of Object.entries(ettlingen.trees)){
    const [ix,iz]=key.split(',').map(Number),d=new Details()
    assert.ok(!register.tiles[key])
    d.crowns=[]
    parkTrees({ix,iz,d,b:new Batch(),r:()=>assert.fail('Changed the road tile random sequence')})
    assert.equal(d.crowns.length,7*points.length)
    for(const [u,v] of points){
      const x=ix*192+u/10,z=iz*192+v/10
      assert.ok(side(south,x,z)>4,`tree at ${x},${z}`)
      for(const e of graph.nearby(x,z,8))assert.ok(graph.project(e,x,z).distance>4.4,`rail at ${x},${z}`)
      count++
    }
  }
  assert.ok(count>10)
})

test('the outside camera stays on the track side of walls and hedges',()=>{
  const track=new Track(service('S1',false)),at=id=>track.route.stops.find(s=>s.id===id).pos
  for(let s=at('k1208')+60;s<at('k1209')-60;s+=5){
    const room=cameraRoom(track.frame(s))
    assert.ok(room>1.7&&room<2.13,`${room}`)
  }
  assert.equal(cameraRoom(track.frame(at('k1207'))),Infinity)
})

test('both tracks at Dammerstock are paved at every foot crossing',()=>{
  for(const reverse of [false,true]){
    const track=new Track(service('S1',reverse)),stop=track.route.stops.find(s=>s.id==='k1206').pos
    for(const z of [2052.9,2067,2186.7]){
      const s=Array.from({length:300},(_,i)=>stop-150+i).reduce((a,b)=>Math.abs(track.frame(a).z-z)<Math.abs(track.frame(b).z-z)?a:b)
      assert.ok(track.bed[s+600]&8192,`${reverse} ${z}`)
    }
  }
})

test('trains starting at Albgaubad leave on track 2',()=>{
  const index=lines.findIndex(l=>l.id==='S1 Hochstetten - Ettlingen Albgaubad')
  const track=new Track(route(index,true)),[from,to]=track.route.stops
  assert.deepEqual([from.id,to.id],['08215:1235','08215:1231'])
  for(let s=from.pos;s<to.pos;s+=10){
    const {x,z}=track.frame(s)
    const near=graph.nearby(x,z,1).filter(e=>graph.project(e,x,z).distance<.4)
    assert.ok(near.some(e=>e.ref==='2'&&!(e.flags&4)),`${s-from.pos}`)
  }
})

test('a neighbouring track is found at any distance within reach',()=>{
  let checked=0
  for(const {flags,points} of graph.edges){
    if(flags&4)continue
    const [[x,z],[u,v]]=points,length=Math.hypot(u-x,v-z)
    if(length<30||checked>2000)continue
    const b=(u-x)/length,c=-(v-z)/length
    for(const d of [-6.3,6.3]){
      const side=trackBeside({x:(x+u)/2+d*c,z:(z+v)/2+d*b,c,b})
      assert.ok(side&&Math.abs(side)<6.31,`${side} at ${x},${z}`)
      checked++
    }
  }
  assert.ok(checked>500)
})

test('the second track is drawn exactly up to its handover near Dammerstock',()=>{
  for(const reverse of [false,true]){
    const track=new Track(service('S1',reverse))
    // Southbound the second track ends here, northbound it begins.
    const near=track.route.stops.find(s=>s.id==='k1206').pos,step=reverse?1:-1,ends=!reverse
    let edge=near
    while(!track.soloAt(edge))edge+=step
    while(track.soloAt(edge+step))edge+=step
    if(reverse)edge++
    const start=Math.floor(edge/48)*48,root=buildSection(track,start,{})
    let reach=ends?-Infinity:Infinity
    root.traverse(o=>{
      const p=o.geometry?.attributes.position
      if(!p)return
      for(let i=0;i<p.count;i++){
        const x=p.getX(i)+root.position.x,z=p.getZ(i)+root.position.z
        for(let s=edge-6;s<=edge+6;s++){
          const f=track.frame(s),along=(x-f.x)*f.b-(z-f.z)*f.c,across=(x-f.x)*f.c+(z-f.z)*f.b
          if(Math.abs(along)<=.5&&across<-2.6&&across>-4.8)reach=ends?Math.max(reach,s+along):Math.min(reach,s+along)
        }
      }
    })
    assert.ok(Math.abs(reach-edge)<.1,`${reverse}: ${reach} instead of ${edge}`)
  }
})

test('distant rails never change from a neighbour to the second track',()=>{
  const field=railProfile(32)
  let paired=0
  for(const reverse of [false,true]){
    const track=new Track(service('1',reverse))
    for(let s=track.begin+400;s<track.finish;s+=900){
      const {x,z}=track.frame(s),parts=[]
      field.update({track,s},x,z)
      field.insert(parts,Array.from({length:49},(_,i)=>i))
      for(const {start,end,opposite} of parts){
        if(!opposite)continue
        paired++
        const lane=f=>f.beside??-2*f.offset
        assert.equal(start.beside==null,end.beside==null,`at ${start.s}`)
        assert.ok(Math.abs(lane(start)-lane(end))<.8,`${lane(start)} to ${lane(end)} at ${start.s}`)
      }
    }
  }
  field.dispose()
  assert.ok(paired>500)
})

test('mapped lamps at Dammerstock replace only the estimated ones beside them',()=>{
  const survey=regionalSurvey({id:'k1206'}),platform=stationLayout(survey).platforms.find(p=>p.osm==='w150824902')
  const lamps=platform.fixtures.filter(([k])=>k==='lamp').map(([,,z])=>z).sort((a,b)=>a-b)
  assert.deepEqual(lamps,[-21.7,2.84,25.67,48.46,71.26])
})
