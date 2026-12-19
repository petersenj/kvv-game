import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ShaderMaterial,DoubleSide,Raycaster} from 'three'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {Details} from '../src/world/scenery-atlas.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {TrafficFlow,pointAt} from '../src/world/traffic/traffic-motion.js'
import {roadPoint} from '../src/world/traffic/traffic-roads.js'
import {reliefDrop,reliefTile} from '../src/world/terrain/relief.js'
import {elevationNear} from '../src/track/gradients.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {applyStreetGrade} from '../src/track/street-grades.js'

function streets(t,x0,x1,z0,z1){
  // Only decorative atlas stamps require a browser canvas.
  t.mock.method(Details.prototype,'finish',()=>{})
  const mat={main:new ShaderMaterial({side:DoubleSide}),shared:new Set()}
  const tiles=[]
  t.after(()=>{
    for(const root of tiles)root.traverse(o=>o.geometry?.dispose())
    mat.main.dispose()
    for(const m of mat.shared)m.dispose()
  })
  for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){
    const root=buildRoadTile(ix,iz,mat)
    root.updateMatrixWorld()
    tiles.push(root)
  }
  return tiles.flatMap(root=>root.children.filter(o=>o.material===mat.main))
}

test('Hirschbrücke carries Hirschstraße above the tram and both crossing streets',t=>{
  const meshes=streets(t,-3,-3,-1,1)
  for(const [x,z,dx,dz] of [[-540.7,23.8,.953,.302],[-545.2,92.9,.765,.644]]){
    const upper=roadPoint(x,z,-.057,.998)
    const lower=roadPoint(x,z,dx,dz)
    assert.ok(upper.mapped&&lower.mapped)
    assert.ok(upper.height-lower.height>6.5)
  }

  const ray=new Raycaster()
  ray.ray.origin.set(-542.5,11.5,60)
  ray.ray.direction.set(0,1,0)
  const hits=ray.intersectObjects(meshes)
  assert.ok(hits.length>0,'bridge underside is missing')
  assert.ok(hits[0].distance>5.8&&hits[0].distance<6.5)

  for(const z of [-75,-20,0,15.5,104,144,192,240]){
    const x=-539.13-.067*z
    const road=roadPoint(x,z,-.067,1)
    assert.ok(road.mapped,`missing Hirschstraße at ${z}`)
    if(z===144)assert.ok(road.height>15.5,'approach should meet upper building floors')
    if(z===240)assert.ok(road.height<12,'approach must return to street level')
  }
  const west=roadPoint(-548.2,144.5,1,.075)
  const east=roadPoint(-548,144.5,1,.075)
  assert.ok(west.mapped&&east.mapped)
  assert.ok(Math.abs(west.height-east.height)<.1,'Roonstraße junction has a step')
})

test('Untermühlstraße bridge roads follow the tram deck and clear the highway',t=>{
  streets(t,19,20,0,0)
  for(const [x,z,u,v] of [
    [3775.875,70.25,3835.5625,85.5625],
    [3764.1875,81.25,3823.4375,96.875]
  ]){
    const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
    let previous
    for(let i=1;i<length;i++){
      const a=x+dx*i,b=z+dz*i
      const road=roadPoint(a,b,dx,dz)
      const rail=11.5+elevationNear(a,b,dx,dz,15,NaN)
      assert.ok(road.mapped,`Missing bridge road at ${a},${b}`)
      assert.ok(Math.abs(road.height-rail)<.35,`Road/rail difference at ${a},${b}: ${road.height-rail}`)
      if(previous!==undefined)assert.ok(Math.abs(road.height-previous)<.15,`Abrupt road grade at ${a},${b}`)
      if(i>length*.4&&i<length*.6)
        assert.ok(road.height-(11.288-reliefDrop(a,b))>4.5,`Insufficient clearance under bridge at ${a},${b}`)
      previous=road.height
    }
  }
  for(const path of [
    [[3736.75,60.25],[3775.875,70.25],[3835.5625,85.5625],[3840,86.75],[3875.0625,96.375]],
    [[3726.75,71.625],[3764.1875,81.25],[3823.4375,96.875],[3840,101.375],[3859.4375,106.625]]
  ]){
    for(let i=1;i<path.length-1;i++){
      const [x,z]=path[i],a=path[i-1],b=path[i+1]
      const before=Math.hypot(x-a[0],z-a[1]),after=Math.hypot(b[0]-x,b[1]-z)
      const p=roadPoint(x-.08*(x-a[0])/before,z-.08*(z-a[1])/before,(x-a[0])/before,(z-a[1])/before)
      const q=roadPoint(x+.08*(b[0]-x)/after,z+.08*(b[1]-z)/after,(b[0]-x)/after,(b[1]-z)/after)
      assert.ok(p.mapped&&q.mapped,`Missing road at approach joint ${x},${z}`)
      assert.ok(Math.abs(p.height-q.height)<.08,`Discontinuous road at ${x},${z}: ${p.height-q.height}`)
    }
  }
  for(const [x,z] of [[3797.2094,75.7232],[3812.9121,94.0993]]){
    const upper=roadPoint(x,z,.967,.255),lower=roadPoint(x,z,-.722,.692)
    assert.ok(upper.mapped&&lower.mapped&&upper.layer===2&&lower.layer===1)
    assert.ok(upper.height-lower.height>6.25,`Highway clearance at ${x},${z}: ${upper.height-lower.height}`)
    assert.ok(lower.height<8.9,`Highway was not lowered at ${x},${z}`)
  }
  const walks=new Set(deckStreets(19,0).filter(s=>s.street.kind===52&&
    s.x>3700&&s.x<3850&&s.z>40&&s.z<120).map(s=>s.street))
  assert.equal(walks.size,2)
  for(const walk of walks){
    const points=walk.path.map(p=>p.clone())
    applyStreetGrade(walk,points,36,true)
    for(const p of points){
      const x=walk.ix*192+p.x,z=walk.iz*192+p.y
      const rail=11.5+elevationNear(x,z,.967,.255,18,NaN)
      assert.ok(Math.abs(11.334-p.drop-rail)<.35,`Footpath/rail difference at ${x},${z}`)
    }
  }
})

test('The Durlach highway cutting is smooth and joins across terrain tiles',()=>{
  const height=(s,c)=>11.3-reliefDrop(3800+.722*s+.692*c,83-.692*s+.722*c)
  for(let s=-28;s<=28;s+=2)for(let c=-18;c<=18;c+=2){
    for(const [a,b] of [[2,0],[0,2]]){
      assert.ok(Math.abs(height(s+a,c+b)-height(s,c))<.26,`Steep terrain at ${s},${c}`)
      assert.ok(Math.abs(height(s+a,c+b)+height(s-a,c-b)-2*height(s,c))<.15,
        `Uneven terrain at ${s},${c}`)
    }
  }
  for(const iz of [-1,0]){
    const a=reliefTile(19,iz),b=reliefTile(20,iz)
    for(let i=0;i<97;i++)assert.equal(a[i*97+96],b[i*97])
  }
})

test('Rappenwört traffic runs above the forest floor on both lanes of the embankment',t=>{
  streets(t,-40,-33,1,2)
  const index=lines.findIndex(l=>l.id==='3')
  const sim=new Simulation(route(index,false,lines[index].stops.indexOf('k307')))
  const flow=new TrafficFlow(),lanes=new Set()
  for(;sim.s<=sim.service.end;sim.s+=25){
    sim.time+=.1
    flow.update(sim)
    for(const {lane} of flow.streams.values())lanes.add(lane)
  }
  const metres=[0,0]
  for(const lane of lanes)for(let s=1;s<lane.length-1;s+=.5){
    const p=pointAt(lane,s)
    if(p.x< -7488||p.x> -6336||p.z<220||p.z>540)continue
    const a=pointAt(lane,s-.5),b=pointAt(lane,s+.5)
    const length=Math.hypot(b.x-a.x,b.z-a.z)
    const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
    metres[dx>0?1:0]+=.5
    for(const d of [-.9,0,.9]){
      const x=p.x-d*dz,z=p.z+d*dx
      const road=roadPoint(x,z,dx,dz)
      assert.ok(road.mapped,`Missing pavement at ${x},${z}`)
      // The ground shader lowers the 11.30 m tile datum by 12 mm.
      const clearance=road.height-(11.288-reliefDrop(x,z))
      assert.ok(clearance>0,`Road buried at ${x},${z} by ${-clearance} m`)
    }
  }
  assert.ok(metres.every(n=>n>1100),`Distance tested by direction: ${metres}`)
})

test('Bad Wildbad streets and sidewalks leave both S6 approaches to Uhlandplatz clear',t=>{
  const meshes=streets(t,56,56,145,147)
  const ray=new Raycaster()
  ray.ray.direction.set(0,1,0)
  ray.far=4.2
  for(const reverse of [false,true]){
    const service=route(lines.findIndex(l=>l.id==='S6'),reverse)
    const {track}=new Simulation(service)
    let shared=0
    for(let d=145;d<=490;d++){
      const f=track.frame(reverse?d:service.end-d)
      for(const lateral of [-1.4,-.755,0,.755,1.4]){
        const x=f.x+f.c*lateral,z=f.z+f.b*lateral
        const road=roadPoint(x,z,f.b,-f.c)
        if(road.mapped){
          assert.ok(road.height<f.y+.065,`Street above S6 at ${x},${z} by ${road.height-f.y} m`)
          if(!lateral&&road.height>11.288-reliefDrop(x,z))shared++
        }
        if(d%3===0){
          ray.ray.origin.set(x,f.y+.07,z)
          assert.equal(ray.intersectObjects(meshes,false).length,0,`Street structure above rails at ${x},${z}`)
        }
      }
    }
    assert.ok(shared>270,`Missing shared roadway in Bad Wildbad: ${shared} m`)
  }
})

test('Both Enz bridges stay above the river and connect to their approaches',t=>{
  streets(t,56,56,145,147)
  for(const [x,z,u,v] of [
    [10872.9375,27957.25,10885,27968.0625],
    [10888.75,28189.375,10901.0625,28186.125]
  ]){
    const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
    for(let i=1;i<40;i++)for(const d of [-1.7,0,1.7]){
      const a=x+(u-x)*i/40-dz*d,b=z+(v-z)*i/40+dx*d
      const deck=roadPoint(a,b,dx,dz)
      assert.ok(deck.mapped)
      const gap=deck.height-(11.288-reliefDrop(a,b))
      assert.ok(gap>(i===20?1:0),`Enz deck clearance at ${a},${b}: ${gap}`)
    }
  }
  for(const iz of [145,146]){
    const a=reliefTile(56,iz),b=reliefTile(56,iz+1)
    assert.deepEqual(a.slice(96*97,97*97),b.slice(0,97))
  }
})
