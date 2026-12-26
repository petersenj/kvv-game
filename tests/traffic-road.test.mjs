import test from 'node:test'
import assert from 'node:assert/strict'
import {Track,lines,route} from '../src/simulation/simulation.js'
import {makeService} from '../src/network/network.js'
import {Group,Mesh,BufferGeometry,Matrix4,Vector3,MeshBasicMaterial,ShaderMaterial,DoubleSide} from 'three'
import {registerRoad,roadPoint,signalDrop} from '../src/world/traffic/traffic-roads.js'
import {roadPose} from '../src/world/traffic/traffic-chassis.js'
import {pavementPatch} from '../src/world/traffic/traffic-shadows.js'
import {rueppurrerLift} from '../src/world/roads/rueppurrer-strasse.js'
import {vehicles,wheelOffset} from '../src/world/traffic/traffic-vehicles.js'
import {TrafficFlow,pointAt} from '../src/world/traffic/traffic-motion.js'
import {buildTraffic} from '../src/world/traffic/traffic.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {Details} from '../src/world/scenery-atlas.js'

// A synthetic tile outside the active network isolates the triangle tests
// from regional survey changes. +X is the road's forward direction.
const tile=733,X=tile*192
const close=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,`${a} vs. ${b}`)
const sample=(x,z)=>roadPoint(X+x,X+z,1,0)
const point=(x,drop,cross=0)=>({x,y:92,nx:0,nz:1,drop,cross})
function add(pts,kind=32,elevated=false){
  const root=new Group()
  registerRoad(root,tile,tile,kind,pts,8,elevated)
  const mesh=new Mesh(new BufferGeometry())
  root.add(mesh)
  return ()=>{mesh.geometry.dispose();mesh.material.dispose()}
}
function car(spec,s=92){
  return {x:X+s,z:X+92,dx:1,dz:0,s,angle:-Math.PI*.5,spec,half:spec.length*.5,
    kind:vehicles.indexOf(spec),lane:{id:5},paint:0x9a8874,dist:10,opacity:1,brake:false}
}

test('Pavement contact follows the same diagonal and crossfall as the road mesh',()=>{
  const release=add([point(84,-2,.05),point(100,-4,-.01)],34)
  try{
    const a=sample(88,90),b=sample(96,94)
    assert(a.mapped&&b.mapped)
    // Both first corners are at x=84, followed by the left corner at 100.
    close(a.height,11.331+.5*1.8+.25*2.2+.25*4.04)
    close(b.height,11.331+.25*4.04+.25*2.2+.5*3.96)
    close(a.bank,.05)
    close(b.bank,-.01)
    assert(!sample(96,97).mapped)
  }finally{release()}
  assert(!sample(88,90).mapped)
})

test('Intersecting streets and streamed replacements retain their own level',()=>{
  const first=add([point(48,4),point(148,4)])
  const second=add([point(48,4),point(148,4)])
  const deck=add([44,143].map(y=>({x:92,y,nx:-1,nz:0,drop:-3,cross:0})),32,true)
  first()
  try{
    close(sample(92,92).height,7.334)
    const upper=roadPoint(X+92,X+92,0,1)
    close(upper.height,14.334)
    assert.equal(upper.layer,2)
    assert.equal(sample(92,92).layer,1)
  }finally{second();deck()}
  assert(!sample(92,92).mapped)
})

test('All seven vehicles rest on both axles on hills above and below the origin',()=>{
  const rot=new Matrix4()
  for(const [h,slope,bank]of [[84,.125,.047],[-6,-.13,-.055],[0,0,0]]){
    const release=add([point(42,-h+50*slope,bank),point(142,-h-50*slope,bank)])
    try{
      for(const spec of vehicles){
        const c=car(spec),pose=roadPose(c)
        close(pose.height,11.334+h)
        close(pose.pitch,Math.atan(slope))
        const m=new Matrix4().makeRotationY(c.angle).multiply(rot.makeRotationX(pose.pitch))
          .multiply(rot.makeRotationZ(pose.roll)).setPosition(c.x,pose.height,c.z)
        for(const z of spec.axles)for(const d of [-1,1]){
          const tire=new Vector3(d*wheelOffset(spec),0,z).applyMatrix4(m)
          close(tire.y,roadPoint(tire.x,tire.z,c.dx,c.dz).height)
        }
      }
    }finally{release()}
  }
})

test('Underbody, headlight and rear reflection samples bend over a crest',()=>{
  const release=add([point(54,-2),point(92,-5),point(130,-3)])
  try{
    const c=car(vehicles.at(-1)),pose=roadPose(c)
    const {geometry,place}=pavementPatch(4)
    for(const lit of [0,.62,1]){
      place(2,c,lit)
      const {position,uv}=geometry.attributes
      for(let i=0;i<position.count;i+=3){
        const row=uv.getY(i)
        const u=position.getY(i)*c.half+position.getZ(i)+uv.getX(i)*lit
        const array=geometry.attributes['road'+(row>>1)].array
        close(pose.height+array[8+2*(row%2)],sample(92-u,92).height)
      }
    }
    geometry.dispose()
  }finally{release()}
})

test('Running lights, tyres and traffic signals share the mounted height after an update',()=>{
  const release=add([point(42,1,.04),point(142,-9,.04)])
  const main=new MeshBasicMaterial()
  main.uniforms={}
  const c=car(vehicles[3]),root=buildTraffic({main})
  const p={x:X+96,z:X+93,angle:.3,id:2,phase:0},original=TrafficFlow.prototype.update
  const matrix=(name,index=0)=>{
    const model=root.children.find(mesh=>mesh.name===name)
    assert(model.count>index)
    const m=new Matrix4()
    model.getMatrixAt(index,m)
    return m
  }
  try{
    TrafficFlow.prototype.update=function(){
      this.cars=[c];this.head={x:c.x,z:c.z};this.posts=[p]
      return true
    }
    root.userData.update({time:18,night:true,rain:true})
    const carMatrix=matrix('suv 2'),r=c.spec.wheelRadius
    const axis=new Vector3()
    for(const [i,z]of c.spec.axles.entries()){
      const axle=matrix('suv 3',i)
      axis.setFromMatrixPosition(axle)
      assert(axis.distanceTo(new Vector3(0,r,z).applyMatrix4(carMatrix))<1e-5)
    }
    const [u,h,v]=c.spec.lights
    axis.setFromMatrixPosition(matrix('Running lights'))
    assert(axis.distanceTo(new Vector3(-u,h,v).applyMatrix4(carMatrix))<1e-5)
    const pole=matrix('Traffic signals')
    close(pole.elements[13]+root.position.y,11.3-signalDrop(p.x,p.z,p.angle))
    close(pole.elements[5],1)
    close(matrix('Road reflections').elements[13],carMatrix.elements[13])
  }finally{
    TrafficFlow.prototype.update=original
    for(const m of root.children){m.geometry.dispose();m.material.dispose();m.dispose()}
    release()
  }
})

// Drive an isolated lane through the real traffic update. The tracks cross
// its centre in plan, while either the train or the road can be elevated.
function crossingRun(railY,{terminal=false,opposing=false}={}){
  const flow=new TrafficFlow()
  const lane={id:1,points:[X,X+92,0,X+180,X+92,180],limits:[{s:0,v:11}],bends:[],zones:[]}
  if(!terminal)lane.zones.push({lo:84,hi:100,nodes:[],rails:[{x:X+92,z:X+92,dx:1,dz:0}]})
  const c={...car(vehicles[0],52),lane,v:10,zone:0,passes:new Set(),half:2,pace:1,accel:2,factor:1}
  const hi=terminal?98:180
  const stream={lane,cars:[c],start:{x:X,z:X+92},end:{x:X+hi,z:X+92,dx:1,dz:0},lo:0,hi,wait:200}
  flow.streams.set(lane,stream)
  const track={route:{id:'1',stops:[{pos:-500},{pos:500}]},low:0,high:1,
    frame:s=>({x:X+92,z:X+92+s,y:railY,level:11.5,c:1,b:0}),singleAt:()=>false,railOffset:()=>1.8}
  const s=opposing?-100:0
  flow.center=track.frame(s)
  flow.time=0
  for(let i=1;i<=80;i++){
    const time=i/10
    flow.update({s,track,v:0,travel:325,time,next:opposing})
  }
  return stream.cars.length?c.s:Infinity
}

test('Both trams stop traffic only at grade, in either vertical order',()=>{
  const release=add([point(0,-6),point(180,-6)],32,true)
  try{
    for(const options of [{},{opposing:true},{terminal:true}]){
      assert.ok(crossingRun(17.5,options)<96,'same level')
      assert.ok(crossingRun(11.5,options)>=98,'road above train')
      assert.ok(crossingRun(23.5,options)>=98,'road below train')
    }
  }finally{release()}
})

test('Bad Herrenalb loop crossings reserve every road lane and release traffic when clear',t=>{
  t.mock.method(Details.prototype,'finish',()=>{})
  const mat={main:new ShaderMaterial({side:DoubleSide}),shared:new Set()}
  const tile=buildRoadTile(14,116,mat)
  t.after(()=>{
    tile.traverse(o=>o.geometry?.dispose())
    mat.main.dispose()
    for(const m of mat.shared)m.dispose()
  })
  const line=lines.find(l=>l.id==='S1')
  const service=makeService(line.stops.slice(-2),'S1'),track=new Track(service)
  const flow=new TrafficFlow()
  flow.update({s:service.end-120,track,time:0,v:0,travel:0})
  const lanes=new Map([...flow.streams.keys()].map(lane=>[lane.id,lane]))
  for(const [id,from,to] of [[4006,69,76],[4006,116,125],[4006,148,167],
    [4007,1,7],[4008,92,98],[4061,106,112]]){
    const lane=lanes.get(id)
    assert.ok(lane,`missing lane ${id}`)
    for(let s=from;s<=to;s++){
      const p=pointAt(lane,s)
      assert.ok(lane.zones.some(q=>q.lo<=s&&q.hi>=s&&
        q.rails.some(r=>Math.hypot(r.x-p.x,r.z-p.z)<10)),`lane ${id} is unprotected at ${s} m`)
    }
  }
  const lane=lanes.get(4006)
  for(const [x,z] of [[2811,22433],[2838,22394],[2846,22350]]){
    const zone=lane.zones.find(q=>q.rails.some(r=>Math.hypot(r.x-x,r.z-z)<9))
    assert.ok(zone,`missing crossing near ${x}, ${z}`)
    let s=0,best=Infinity
    for(let at=service.end-400;at<=service.end;at++){
      const p=track.frame(at),d=Math.hypot(p.x-x,p.z-z)
      if(d<best){best=d;s=at}
    }
    assert.ok(best<5,'crossing must be on the S1 track')
    const pavement=roadPoint(x,z,1,0)
    assert.ok(pavement.mapped&&Math.abs(pavement.height-track.frame(s).y)<3,'crossing must be at grade')
    const c={...car(vehicles[0],zone.lo-22),lane,v:8,zone:0,passes:new Set(),
      half:2.06,pace:1,accel:2,factor:1}
    const stream={lane,cars:[c],start:{...pointAt(lane,0),dx:1,dz:0},
      end:{...pointAt(lane,lane.length),dx:1,dz:0},lo:0,hi:lane.length,entry:0,wait:200,spacing:60}
    const traffic=new TrafficFlow()
    traffic.streams.set(lane,stream)
    traffic.center=track.frame(s)
    traffic.time=0
    for(let i=1;i<=100;i++)traffic.update({s,track,v:0,time:i/10,travel:0})
    assert.ok(c.s+c.half<zone.lo,`car did not stop for train near ${x}, ${z}`)
    assert.equal(c.v,0)
    s=service.end-650
    traffic.center=track.frame(s)
    for(let i=101;i<=180;i++)traffic.update({s,track,v:0,time:i/10,travel:0})
    assert.ok(c.s+c.half>zone.lo,`car did not resume near ${x}, ${z}`)
  }
})

test('Road traffic reservations conflict only when the junction movements share a level',()=>{
  function run(raise){
    const release=add([point(0,0),point(180,0)])
    const root=new Group()
    registerRoad(root,tile,tile,32,[0,180].map(y=>({x:92,y,nx:-1,nz:0,drop:-raise,cross:0})),8,raise>0)
    const mesh=new Mesh(new BufferGeometry())
    root.add(mesh)
    const node=(dx,dz,bit,mask)=>({id:42,bit,mask,x:X+92,z:X+92,dx,dz})
    const lane=(vertical,n)=>({
      id:vertical?2:1,points:vertical?[X+92,X,0,X+92,X+180,180]:[X,X+92,0,X+180,X+92,180],
      limits:[{s:0,v:11}],bends:[],zones:[{lo:84,hi:100,nodes:[n],rails:[]}]
    })
    const a=lane(false,node(1,0,1,2)),b=lane(true,node(0,1,2,1))
    const first={...car(vehicles[0],90),lane:a,v:0,zone:0,passes:new Set([a.zones[0]]),
      half:2,pace:1,accel:2,factor:0}
    const second={...car(vehicles[0],70),lane:b,v:10,zone:0,passes:new Set(),
      half:2,pace:1,accel:2,factor:1}
    const flow=new TrafficFlow()
    for(const [l,c] of [[a,first],[b,second]])flow.streams.set(l,{
      lane:l,cars:[c],start:{x:X,z:X},end:{x:X+180,z:X+180,dx:1,dz:0},
      lo:0,hi:180,entry:0,wait:200,spacing:60
    })
    const track={route:{id:'1',stops:[{pos:-500},{pos:500}]},low:0,high:1,
      frame:s=>({x:X-100,z:X-100+s,y:11.5,level:11.5,c:1,b:0}),singleAt:()=>false,railOffset:()=>1.8}
    flow.center=track.frame(0)
    flow.time=0
    try{
      for(let i=1;i<=60;i++)flow.update({s:0,track,v:0,travel:0,time:i/10})
      return second.s
    }finally{
      release()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  assert.ok(run(0)<84,'same-level traffic must yield')
  assert.ok(run(6)>105,'traffic on separate decks must not yield')
})

test('Durlach bridge traffic does not reserve the highway beneath it',t=>{
  t.mock.method(Details.prototype,'finish',()=>{})
  const mat={main:new ShaderMaterial({side:DoubleSide}),shared:new Set()}
  const tiles=[buildRoadTile(19,0,mat),buildRoadTile(20,0,mat)]
  t.after(()=>{
    for(const root of tiles)root.traverse(o=>o.geometry?.dispose())
    mat.main.dispose()
    for(const m of mat.shared)m.dispose()
  })
  const track=new Track(route(lines.findIndex(l=>l.id==='1'),true)),s=7825
  function run(hold){
    const flow=new TrafficFlow()
    flow.update({s,track,time:0,travel:0,v:0})
    const gates=[]
    for(const stream of flow.streams.values())for(const zone of stream.lane.zones)for(const node of zone.nodes){
      if(Math.hypot(node.x-3800,node.z-83)>32)continue
      const road=roadPoint(node.x,node.z,node.dx,node.dz)
      if(road.mapped)gates.push({stream,zone,node,height:road.height})
    }
    let upper,lower
    for(const a of gates)for(const b of gates){
      if(a.height-b.height>5&&a.node.id===b.node.id&&(b.node.mask&a.node.bit)){
        upper=a;lower=b;break
      }
    }
    assert.ok(upper&&lower,'Missing mapped bridge/highway conflict')
    flow.streams.clear()
    const holder={...car(vehicles[0],upper.zone.lo+5),lane:upper.stream.lane,v:0,
      zone:upper.stream.lane.zones.indexOf(upper.zone),passes:new Set([upper.zone]),
      half:2,pace:1,accel:2,factor:0}
    const follower={...car(vehicles[0],lower.zone.lo-14),lane:lower.stream.lane,v:10,
      zone:lower.stream.lane.zones.indexOf(lower.zone),passes:new Set(),
      half:2,pace:1,accel:2,factor:1}
    upper.stream.cars=hold?[holder]:[]
    lower.stream.cars=[follower]
    upper.stream.wait=lower.stream.wait=200
    flow.streams.set(upper.stream.lane,upper.stream)
    flow.streams.set(lower.stream.lane,lower.stream)
    const distant={route:{id:'1',stops:[{pos:-500},{pos:500}]},low:0,high:1,
      frame:p=>({x:3000,z:1000+p,y:11.5,level:11.5,c:1,b:0}),singleAt:()=>false,railOffset:()=>1.8}
    flow.center=distant.frame(0)
    flow.time=0
    for(let i=1;i<=60;i++)flow.update({s:0,track:distant,v:0,travel:0,time:i/10})
    return follower.s
  }
  assert.equal(run(true),run(false))
})

test('Traffic on the mapped Durlach underpass is independent of the tram above it',()=>{
  const track=new Track(route(lines.findIndex(l=>l.id==='1')))
  // Locate the crossing from its map coordinates rather than a lane ID.
  let s=0,best=Infinity
  for(let i=0;i<track.route.end;i+=3){
    const f=track.frame(i),d=Math.hypot(f.x-3798,f.z-81)
    if(d<best){best=d;s=i}
  }
  assert.ok(best<3)
  function speeds(shift){
    const flow=new TrafficFlow(),probe=Object.create(track),values=[]
    probe.frame=pos=>{
      const f=track.frame(pos)
      f.y+=shift
      return f
    }
    flow.update({s,track:probe,time:0,travel:0,v:0})
    // Keep only the motorway lanes. Adjacent exit ramps can respond to
    // different grade crossings and queue into the shared area.
    for(const [lane] of flow.streams){
      const under=lane.zones.some(zone=>zone.rails.some(r=>
        Math.hypot(3798-r.x,81-r.z)<18&&track.height(s)-roadPoint(r.x,r.z,r.dx,r.dz).height>5.5))
      if(!under)flow.streams.delete(lane)
    }
    for(let i=1;i<100;i++){
      flow.update({s,track:probe,time:i/4,travel:0,v:0})
      for(const {lane,cars} of flow.streams.values())for(const zone of lane.zones){
        if(!zone.rails.some(r=>Math.hypot(3798-r.x,81-r.z)<18))continue
        for(const c of cars)if(c.s>zone.lo-10&&c.s<zone.hi)values.push(c.v)
      }
    }
    return values
  }
  const actual=speeds(0)
  assert.ok(actual.some(v=>v>4))
  assert.deepEqual(actual,speeds(30))
  assert.notDeepEqual(actual,speeds(-6))
})

test('the shadow of a car lies on the raised Rüppurrer Straße',()=>{
  // At the start of the street the surface rises from the ordinary road.
  for(const z of [10,106]){
    const c={...car(vehicles[0]),x:882,z,dx:0,dz:1},pose=roadPose(c),{geometry,place}=pavementPatch(1)
    place(0,c,1)
    const {position,uv}=geometry.attributes
    for(let i=0;i<position.count;i+=3){
      const row=uv.getY(i),u=position.getY(i)*c.half+position.getZ(i)+uv.getX(i)
      const y=geometry.attributes['road'+(row>>1)].array[2*(row%2)]
      close(pose.height+y,roadPoint(c.x,c.z-u,0,1).height+rueppurrerLift(c.x,c.z-u),1e-5)
    }
    assert(rueppurrerLift(882,106)>.15)
    geometry.dispose()
  }
})
