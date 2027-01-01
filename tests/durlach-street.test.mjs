import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,MeshBasicMaterial,Raycaster,ShaderMaterial,Vector3} from 'three'
import {tramWallBoard,wallBracket} from '../src/data/tram-stop-boards.js'
import {elevationNear,railElevation} from '../src/track/gradients.js'
import {catenaryInventory,catenaryCovered} from '../src/track/infrastructure/catenary-data.js'
import {catenaryRoute} from '../src/track/infrastructure/catenary-route.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {crossingZones} from '../src/track/rail-crossings.js'
import {trackCrossings} from '../src/network/track-crossings.js'
import {signalTiles} from '../src/track/infrastructure/rail-signals-route.js'
import {buildCityTile} from '../src/world/buildings/city.js'
import {lines,makeService} from '../src/network/network.js'
import {streetSurface,streetDrop,streetRailLanes,squareSurface,markedCrossings,SETT} from '../src/network/street-rails.js'
import {route} from '../src/simulation/simulation.js'
import {doorCentersFor,regionalVehicle} from '../src/vehicles/vehicle-layout.js'
import {releaseAt,stopBoardSources,stopTarget} from '../src/simulation/boarding.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {Track} from '../src/track/track.js'
import {TrafficFlow} from '../src/world/traffic/traffic-motion.js'
import {projectLane} from '../src/world/traffic/street-tracks.js'
import {S,tint} from '../src/rendering/geometry.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {roadPoint} from '../src/world/traffic/traffic-roads.js'
import {stairwells} from '../src/world/roads/underpass-stairs-layout.js'
import {alleeTrees} from '../src/world/roads/register-trees.js'
import {parkTrees} from '../src/world/roads/roads-objects.js'
import {Batch} from '../src/rendering/geometry.js'
import {endAtFrontage,railWidening} from '../src/world/roads/street-rail-road.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {Details} from '../src/world/scenery-atlas.js'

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
    const {active,at,platforms}=stationProfiles(track,stop,regionalVehicle(track.route))
    // No shelter is mapped here, on either side.
    assert.deepEqual(platforms.flatMap(p=>p.roofs),[])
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
    // Only 14.5 m towards Auer Straße are raised to 34 cm, with a slope at
    // either end that OSM leaves out.
    const [west,east]=reverse?[platforms.find(p=>p!==active),active]:[active,platforms.find(p=>p!==active)]
    assert.equal(east.extra,undefined)
    let raised=0
    for(let z=west.minZ;z<=west.maxZ;z++){
      const f=track.frame(stop.pos-z),h=west.height(z)
      if(f.x>5489.5&&f.x<5502.5)assert.ok(Math.abs(h-.41)<.01,`${f.x} ${h}`)
      if(f.x>5508||f.x<5485.4)assert.ok(h<.15,`${f.x} ${h}`)
      if(h>.4)raised++
    }
    assert.ok(raised>=13&&raised<=16,`${raised}`)
    for(const [p,length] of [[west,76.4],[east,64.1]])assert.ok(Math.abs(p.maxZ-p.minZ-length)<2,`${p.maxZ-p.minZ}`)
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

test('the two tracks cross between Schlossplatz and Turmberg without points',()=>{
  const [q]=trackCrossings()
  assert.equal(trackCrossings().length,1)
  const height=edges=>edges.flatMap(e=>e.points.map((p,i)=>
    Math.hypot(p[0]-q.x,p[1]-q.z)<.05?[railElevation(e,e.chain[i])]:[])).flat()[0]
  assert.ok(Math.abs(height(q.a)-height(q.b))<.002,'one rail would cover the other')
  const distance=(x,z,edges)=>Math.min(...edges.flatMap(({points})=>points.slice(1).map((b,i)=>{
    const a=points[i],dx=b[0]-a[0],dz=b[1]-a[1]
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)))
    return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)
  })))
  for(const track of [one(false),one(true)]){
    const zones=crossingZones(track)
    assert.equal(zones.length,1)
    const [{from,to,own,other}]=zones
    // Outside the zone the opposite track is drawn from the line itself.
    const pair=track.railOffset(from)>track.railOffset(to)?from-1:to+1
    const [x,,z]=track.opposite.at(pair)
    assert.ok(distance(x,z,other)<.1,'step in the opposite rail')
    for(let s=from;s<=to;s+=2){
      const [u,,v]=track.at(s)
      assert.ok(distance(u,v,own)<.06,'off the surveyed rail at '+s)
    }
  }
})

test('Auer Straße has its platforms where OSM has them, up to the crossing',()=>{
  // Eastern ends of ways 322658556 and 322658558.
  const ends={1:[4813.4,370.9],2:[4809.1,376.3]}
  for(const track of [one(false),one(true)]){
    const stop=stopOf(track,'k11'),{platforms,separation}=stationProfiles(track,stop,false)
    for(const p of platforms){
      const reach=[p.minZ,p.maxZ].map(z=>{
        const f=track.frame(stop.pos-z),x=p.at(p.edge)+(p.dir===1?0:separation-2*f.offset)
        return Math.hypot(f.x+x*f.c-ends[p.ref][0],f.z+x*f.b-ends[p.ref][1])
      })
      assert.ok(Math.min(...reach)<1.2,'platform '+p.ref+' ends '+Math.min(...reach)+' m off')
    }
    const centers=doorCentersFor(track.route)
    assert.equal(releaseAt(track,stop,stopTarget(track,stop),centers,stop.platformSide??1),(1<<centers.length)-1)
  }
})

test('the marked crossings beside the rails are drawn on the roads',()=>{
  const near=markedCrossings.filter(q=>q.x>4700&&q.x<4900&&q.z>330&&q.z<420)
  assert.ok(near.length>=7)
  const paint=tint(0xeae7d9,1),mat={main:new ShaderMaterial(),shared:new Set(),uniforms:{}},tiles=new Map()
  for(const {id,x,z} of near){
    const ix=Math.floor(x/192),iz=Math.floor(z/192),key=ix+','+iz
    if(!tiles.has(key))tiles.set(key,buildRoadTile(ix,iz,mat))
    let count=0
    tiles.get(key).traverse(({geometry})=>{
      const {position:p,tone:c}=geometry?.attributes||{}
      if(!p||!c)return
      for(let i=0;i<p.count;i++)
        if(Math.hypot(p.getX(i)+ix*192-x,p.getZ(i)+iz*192-z)<3&&
          paint.every((v,k)=>Math.abs(c.getComponent(i,k)-v)<.001))count++
    })
    assert.ok(count>=8,`crossing ${id} is not drawn (${count})`)
  }
})

test('around Turmberg the wire hangs from the pavements and houses, not from the road',()=>{
  const {posts,spans}=catenaryInventory(),wall=5,mast=3
  const road=(x,z)=>Math.min(...[-1,0,1].flatMap(i=>[-1,0,1].flatMap(j=>
    deckStreets(Math.floor(x/192)+i,Math.floor(z/192)+j).filter(s=>!s.raised&&s.street.kind<=34).map(s=>{
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      const u=s.x+t*s.dx,v=s.z+t*s.dz,half=s.street.width/2
      // The road is drawn wider where the rails lie in its outer lane.
      return Math.hypot(x-u,z-v)-half-(railWidening(u,v,s.dx,s.dz,half)||0)
    }))))
  for(const p of posts)if(p.x>5640&&p.x<5900&&p.z>370&&p.z<600&&p.form===mast)
    assert.ok(road(p.x,p.z)>.4,`mast in the road at ${p.x},${p.z}`)
  const home=one(false),out=one(true),end=stopOf(out,'k18').pos
  // Gymnasiumstraße, Badener Straße and Hengstplatz, left and right of the way.
  for(const [track,from,to,left,right] of [[home,96,224,mast,mast],[home,320,392,wall,wall],[out,end-225,end-125,mast,wall]]){
    const align=catenaryRoute(track)
    let count=0
    for(let s=from;s<=to;s+=8){
      const f=track.frame(s)
      assert.ok(catenaryCovered(f.x,f.z),'placeholder mast at '+s)
    }
    for(const span of spans){
      const s=align.nearest((span.a.x+span.b.x)/2,(span.a.z+span.b.z)/2)
      if(s.dist>8||s.at<from-12||s.at>to+12)continue
      const f=track.frame(s.at),side=p=>(p.x-f.x)*f.c+(p.z-f.z)*f.b
      const [l,r]=[span.a,span.b].sort((a,b)=>side(a)-side(b))
      assert.deepEqual([l.form,r.form],[left,right])
      assert.ok(align.enabled(span))
      count++
    }
    assert.ok(count>=3,`${count} supports`)
  }
})

test('masts on both pavements carry the wires over the two tracks at the Turmberg stop',()=>{
  const track=one(true),end=stopOf(track,'k18').pos,graph=getRailGraph(),align=catenaryRoute(track)
  const spans=catenaryInventory().spans.filter(s=>s.mode===4&&s.a.x>5765&&s.a.x<5885&&s.a.z<425)
  assert.equal(spans.length,4)
  const trees=[29,30].flatMap(ix=>[1,2].flatMap(iz=>alleeTrees(ix,iz).map(t=>[ix*192+t.x,iz*192+t.z])))
  for(const span of spans){
    assert.deepEqual([span.a.form,span.b.form],[3,3])
    assert.ok(align.enabled(span))
    assert.equal(span.drops.length,2)
    for(const {x,z} of span.drops){
      assert.ok(graph.nearby(x,z,.15).length,`no track below ${x},${z}`)
      assert.ok(catenaryCovered(x,z))
    }
    // Beyond the road on either side, not on a platform or between the tracks.
    assert.ok(span.drops[0].d>11&&span.length-span.drops[1].d>5)
    for(const p of [span.a,span.b])assert.ok(trees.every(([x,z])=>Math.hypot(x-p.x,z-p.z)>.9),`tree at ${p.x},${p.z}`)
  }
  for(let s=end-65;s<=end+40;s+=5){
    const f=track.frame(s)
    assert.ok(catenaryCovered(f.x,f.z),'placeholder mast at '+s)
  }
})

test('the whole loop around Turmberg lies in asphalt',()=>{
  // OSM tags the tracks shared with buses psv=yes, the rest surface=asphalt.
  const PAVED=16,street=131072
  for(const reverse of [false,true]){
    const track=one(reverse),end=stopOf(track,'k18').pos
    for(let s=end-(reverse?250:120);s<=end+(reverse?60:400);s++){
      const bed=track.bed[Math.round(s)+600],f=track.frame(s)
      assert.ok(bed&PAVED&&bed&street,`ballast at ${f.x.toFixed(0)},${f.z.toFixed(0)}`)
    }
  }
})

test('the single track keeps to its surveyed rails in the curves of the Turmberg loop',()=>{
  // Beyond 1.5 m the surveyed rail is drawn as a second one beside it.
  const graph=getRailGraph()
  for(const reverse of [false,true]){
    const track=one(reverse),end=stopOf(track,'k18').pos
    for(let s=end-(reverse?220:120);s<=end+(reverse?120:400);s++){
      const f=track.frame(s)
      if(f.offset>.055)continue
      const off=Math.min(...graph.nearby(f.x,f.z,3).map(e=>graph.project(e,f.x,f.z).distance))
      assert.ok(off<.6,`${off} m off at ${f.x.toFixed(0)},${f.z.toFixed(0)}`)
    }
  }
})

test('both platforms at Auer Straße have a fence with solid panels',()=>{
  const track=one(true)
  for(const p of stationProfiles(track,stopOf(track,'k11'),false).platforms)assert.ok(p.shield)
})

test('stairs lead from both platforms at Auer Straße down to the underpass',()=>{
  assert.deepEqual(stairwells.map(w=>[w.id,w.steps]),[[134887443,20],[322658535,20]])
  const mat={main:new ShaderMaterial({side:DoubleSide}),shared:new Set(),uniforms:{}}
  const root=buildRoadTile(24,1,mat),ray=new Raycaster()
  root.traverse(o=>{if(o.material)o.material.side=DoubleSide})
  root.updateMatrixWorld(true)
  const height=(x,z)=>{
    ray.set(new Vector3(x,20,z),new Vector3(0,-1,0))
    return ray.intersectObject(root,true)[0]?.point.y
  }
  for(const well of stairwells)for(const a of [-.7,0,.7]){
    // Nothing covers the opening, and every step is an easy rise.
    let before=height(...well.at(well.cover+.3,a))
    assert.ok(Math.abs(before-11)<.1,`floor at ${before}`)
    let risers=0
    for(let s=well.cover+.35;s<well.length+.1;s+=.05){
      const y=height(...well.at(s,a))
      assert.ok(y>before-.02&&y<before+.2,`${well.id}: ${before} to ${y} at ${s}`)
      if(y>before+.08)risers++
      before=y
    }
    assert.equal(risers,well.steps)
    const ground=height(...well.at(well.length+.6,a))
    assert.ok(Math.abs(ground-before)<.08,`ground ${ground}, top step ${before}`)
    // The ground beside the wall stays closed.
    for(const side of [-1,1])for(let s=3;s<well.length;s++)
      assert.ok(height(...well.at(s,side*(well.half+.35)))>13.3)
  }
  // The rails and the crossing are not above an opening.
  for(const well of stairwells)for(const p of well.opening)
    assert.ok(Number.isNaN(elevationNear(...p,0,0,1.5,NaN)))
})

test('the registered trees line Durlacher Allee and leave the tracks, roads and masts clear',()=>{
  const masts=catenaryInventory().posts.filter(p=>p.form!==5&&p.x>4400&&p.x<4950&&p.z>100&&p.z<600)
  let count=0,groves=0
  const mat={uniforms:{},shared:new Set()},ray=new Raycaster()
  ray.ray.direction.set(0,-1,0)
  for(let ix=22;ix<=26;ix++)for(let iz=0;iz<=3;iz++){
    const rows=alleeTrees(ix,iz)
    if(!rows.length)continue
    const d=new Details()
    parkTrees({ix,iz,d,b:new Batch(),r:()=>assert.fail('Changed the road tile random sequence')})
    assert.equal(d.crowns.length,7*rows.length)
    const streets=[-1,0,1].flatMap(i=>[-1,0,1].flatMap(j=>deckStreets(ix+i,iz+j))).filter(s=>s.reach>2)
    const city=buildCityTile(ix,iz,mat)
    city.updateMatrixWorld()
    for(const {x,z,height,width,near,grove} of rows){
      const u=ix*192+x,v=iz*192+z
      assert.ok(height>=6&&height<=20&&width>=3&&width<=14)
      assert.ok(!(near&&grove))
      ray.ray.origin.set(u,200,v)
      assert.equal(ray.intersectObject(city,true).length,0,`house at ${u},${v}`)
      // The whole crown stays out of the trams.
      assert.ok(Number.isNaN(elevationNear(u,v,0,0,Math.max(3.4,width/2+1.5),NaN)),`track at ${u},${v}`)
      assert.ok(masts.every(p=>Math.hypot(p.x-u,p.z-v)>.9),`mast at ${u},${v}`)
      for(const s of streets){
        const t=Math.max(0,Math.min(s.length,(u-s.x)*s.dx+(v-s.z)*s.dz))
        assert.ok(Math.hypot(u-s.x-t*s.dx,v-s.z-t*s.dz)>s.reach+.1,`road at ${u},${v}`)
      }
      count++;groves+=grove
    }
  }
  assert.ok(count>280&&groves>120)
})

test('masts stand on both pavements of Durlacher Allee from the junction to the bridge',()=>{
  const track=one(true),halt=stopOf(track,'k11').pos,align=catenaryRoute(track),found=[]
  for(const span of catenaryInventory().spans){
    if(span.mode!==4||span.a.x<4560||span.a.x>4875)continue
    const s=align.nearest((span.a.x+span.b.x)/2,(span.a.z+span.b.z)/2)
    if(s.dist>12||!align.enabled(span))continue
    const f=track.frame(s.at),side=p=>(p.x-f.x)*f.c+(p.z-f.z)*f.b
    assert.ok(side(span.a)*side(span.b)<0)
    assert.deepEqual([span.a.form,span.b.form],[3,3])
    // Beyond the road, not between it and the track.
    assert.ok(Math.min(Math.abs(side(span.a)),Math.abs(side(span.b)))>7)
    found.push(s.at)
  }
  found.sort((a,b)=>a-b)
  assert.ok(found.length>=11,`${found.length} pairs`)
  assert.ok(found[0]<halt-180&&found.at(-1)>halt+80)
  for(let i=1;i<found.length;i++)assert.ok(found[i]-found[i-1]<46)
})

test('side streets end at the frontage of the street with rails',()=>{
  // Zehntstraße runs south to the middle of Pfinztalstraße.
  const ctx={ix:27,iz:2},line=Array.from({length:21},(_,i)=>({x:50-.1*i,y:75+1.8*i}))
  const kept=endAtFrontage(ctx,line)
  assert.ok(kept.length>5&&kept.length<line.length-1&&kept[0]===line[0]&&kept.at(-1).square)
  // A footpath along the rails stays whole.
  const along=Array.from({length:21},(_,i)=>({x:20+2*i,y:104.5}))
  assert.equal(endAtFrontage(ctx,along).length,along.length)
})

test('the trees of the register stand along the old town',()=>{
  const trees=[25,26,27,28].flatMap(ix=>alleeTrees(ix,2).map(t=>({...t,x:ix*192+t.x,z:384+t.z})))
  for(const [x,z] of [[5351.1,506.1],[5348.2,523.1],[5351.3,494.9]])
    assert.ok(trees.some(t=>Math.hypot(t.x-x,t.z-z)<2.6),x+' '+z)
  for(const t of trees)assert.ok(Math.min(99,...getRailGraph().nearby(t.x,t.z,8).map(e=>getRailGraph().project(e,t.x,t.z).distance))>3.5)
})
