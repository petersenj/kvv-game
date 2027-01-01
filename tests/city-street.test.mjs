import test from 'node:test'
import assert from 'node:assert/strict'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {catenaryInventory} from '../src/track/infrastructure/catenary-data.js'
import {catenaryRoute} from '../src/track/infrastructure/catenary-route.js'
import {surfaceAt,surfaceCuts} from '../src/network/city-street-rails.js'
import {stopBoardSources,stopTarget,releaseAt} from '../src/simulation/boarding.js'
import {doorCentersFor,coupledVehicle} from '../src/vehicles/vehicle-layout.js'
import walls from '../src/data/wall-anchors.json' with {type:'json'}
import wolfartsweier from '../src/data/wolfartsweier-line.json' with {type:'json'}

const tracks=new Map()
function service(id,reverse=false){
  const key=id+reverse
  if(!tracks.has(key)){
    const index=lines.findIndex(l=>l.id===id)
    assert.ok(index>=0,id)
    tracks.set(key,new Track(route(index,reverse)))
  }
  return tracks.get(key)
}
const at=(track,id)=>track.route.stops.find(s=>s.id===id)

test('Karlstraße is paved from the Ebertstraße curve to Europaplatz',()=>{
  for(const reverse of [false,true]){
    const track=service('3',reverse)
    const [a,b]=[at(track,'k63').pos,at(track,'k37w').pos].sort((p,q)=>p-q)
    for(let s=a;s<=b;s++)assert.ok(track.bed[s+600]&16,(reverse?'back ':'out ')+s)
  }
})

test('the eastern route is paved from Durlacher Tor to the junction before Poststraße',()=>{
  for(const reverse of [false,true]){
    const track=service('3',reverse),[a,b]=[at(track,'k3').pos,at(track,'k98').pos].sort((p,q)=>p-q)
    for(let s=a;s<=b;s++){
      const f=track.frame(s)
      // The curve at Poststraße belongs to another change.
      if(f.x>410)assert.ok(track.bed[s+600]&16,(reverse?'back ':'out ')+s)
    }
  }
})

test('Kriegsstraße and Ludwig-Erhard-Allee run in a lawn with paved crossings',()=>{
  for(const reverse of [false,true]){
    const track=service('5',reverse),[a,b]=[at(track,'k61e').pos,at(track,'k623').pos].sort((p,q)=>p-q)
    let lawn=0
    for(let s=a;s<=b;s++){
      const bed=track.bed[s+600]
      assert.ok(bed&(16|4096|8192),'ballast at '+s)
      if(bed&4096)lawn++
    }
    assert.ok(lawn>.8*(b-a),`${lawn} of ${b-a} m`)
  }
  // Pairs of masts carry the wires, with both tracks between them.
  const pairs=catenaryInventory().spans.filter(s=>s.mode===4&&s.a.form===3&&s.b.form===3&&s.a.z>-300&&s.a.z<20&&s.a.x>-160)
  assert.ok(pairs.length>=45)
  const track=service('5',true)
  for(let s=at(track,'k61e').pos+45;s<at(track,'k623').pos+90;s+=5){
    const f=track.frame(s)
    // The junction at Mendelssohnplatz has its own supports.
    if(f.x>820&&f.x<975)continue
    assert.ok(pairs.some(o=>o.drops.some(p=>Math.hypot(p.x-f.x,p.z-f.z)<34)),'gap at '+s)
  }
})

test('the line on to Tullastraße and the one in Philipp-Reis-Straße have two tracks in a lawn',()=>{
  const pairs=catenaryInventory().spans.filter(s=>s.mode===4&&s.a.form===3&&s.b.form===3)
  for(const [line,from,to,share] of [['5','k623','k7',.75],['17','k621','k622',.6]])for(const reverse of [false,true]){
    const track=service(line,reverse),[a,b]=[at(track,from).pos,at(track,to).pos].sort((p,q)=>p-q)
    let lawn=0,length=0
    for(let s=a;s<=b;s++){
      const f=track.frame(s),bed=track.bed[s+600],name=`${line} ${f.x.toFixed()},${f.z.toFixed()}`
      assert.ok(track.railOffset(s)>1.4,'single track at '+name)
      // Beyond these the junctions begin.
      if(line==='5'?f.z< -237:f.x>1240)continue
      assert.ok(bed&(16|4096|8192),'ballast at '+name)
      length++
      if(bed&4096)lawn++
      if(line==='5'&&f.x<1960||line==='17'&&f.x<925)continue
      assert.ok(pairs.some(o=>o.drops.some(p=>Math.hypot(p.x-f.x,p.z-f.z)<34)),'no wire at '+name)
    }
    assert.ok(lawn>share*length,`${line} ${lawn} of ${length} m`)
  }
})

test('the wires between Ebertstraße and Kaiserplatz hang from the houses',()=>{
  const {spans}=catenaryInventory(),own=spans.filter(s=>s.mode===4)
  assert.equal(own.length,walls.spans.length+wolfartsweier.wires.length)
  const posts=own.filter(s=>s.a.form===5||s.b.form===5).flatMap(s=>[s.a,s.b])
  assert.ok(posts.filter(p=>p.form===5).length>=posts.length*.9)
  for(const {a,b,length,drops} of own){
    assert.ok(drops.length>=2&&drops.every(p=>p.d>1&&p.d<length-1))
    assert.ok(a.height>6.12&&b.height>6.12)
  }
  // No generic mast may fill a gap along the route.
  const track=service('3')
  for(const [from,to] of [[at(track,'k63').pos,at(track,'k37w').pos],[at(track,'k3').pos+58,at(track,'k98').pos-68]])
    for(let s=from;s<to;s+=5){
      const f=track.frame(s)
      assert.ok(own.some(o=>o.drops.some(p=>Math.hypot(p.x-f.x,p.z-f.z)<24)),'gap at '+s)
    }
})

test('the northbound platforms clear the tracks turning east',()=>{
  for(const [stop,turning,reverse] of [['k61','5',true],['k62','E Gleis 88',true]]){
    const through=service('3'),s=at(through,stop),p=stationProfiles(through,s,false).active
    const branch=service(turning,reverse),from=at(branch,stop).pos,rail=[]
    for(let d=-90;d<60;d+=.25)rail.push(branch.frame(from+d))
    for(let z=p.minZ-p.frontRamp;z<p.maxZ+p.backRamp;z+=.5)for(let x=p.edge;x<=p.outer;x+=.35){
      const f=through.frame(s.pos-z),v=p.fit?.(x,z)??x,px=f.x+v*f.c,pz=f.z+v*f.b
      const gap=Math.min(...rail.map(r=>Math.hypot(r.x-px,r.z-pz)))
      assert.ok(gap>1.325,`${stop} ${z.toFixed(1)} ${gap.toFixed(2)}`)
    }
  }
})

test('the turns at Karlstor and Mathystraße follow the surveyed rails',()=>{
  // OSM ways 822870404 and 145048133.
  for(const [line,stop,points] of [
    ['5','k61',[[-270.3,-219.1],[-266.4,-226.6],[-260.9,-232.2],[-251.1,-237.6]]],
    ['E Gleis 88','k62',[[-296.8,114.9],[-293.7,109.3],[-286.4,101.9],[-279.9,98.5]]]]){
    const track=service(line,true),{pos}=at(track,stop)
    for(const [x,z] of points){
      let best=9
      for(let d=0;d<70;d+=.2){const f=track.frame(pos+d);best=Math.min(best,Math.hypot(f.x-x,f.z-z))}
      assert.ok(best<.6,`${stop} ${best}`)
    }
  }
})

test('every stop on the way has its mapped stopping point within reach of the doors',()=>{
  const ids=new Set(['k63','k62','k62w','k61','k61e','k37','k37w','k80','k83','k84','k85','k71','k621','k622','k623','k624'])
  for(const line of ['1 Oberirdisch','2','3','4','5','6','17'])for(const reverse of [false,true]){
    const track=service(line,reverse)
    for(const stop of track.route.stops)if(ids.has(stop.id)){
      assert.ok(stopBoardSources(track,stop),line+' '+stop.id)
      if(coupledVehicle(track.route))continue
      const doors=doorCentersFor(track.route)
      assert.equal(releaseAt(track,stop,stopTarget(track,stop),doors,1),(1<<doors.length)-1,line+' '+stop.id)
    }
  }
})

test('no pair of masts in the east is left out for want of clearance',()=>{
  const pairs=catenaryInventory().spans.filter(s=>s.mode===4).slice(-88)
  assert.ok(pairs.every(s=>s.a.form===3&&s.b.form===3))
  for(const line of ['5','17'])for(const reverse of [false,true]){
    const wires=catenaryRoute(service(line,reverse))
    for(const pair of pairs)assert.ok(wires.enabled(pair),`${line} ${pair.a.x},${pair.a.z}`)
  }
})

test('a long span changes its surface exactly at a narrow crossing',()=>{
  // The crossing between two lawns in Philipp-Reis-Straße is 6 m wide.
  const p={x:1000,z:-120},q={x:1090,z:-118},cuts=surfaceCuts(p,q,1),x=t=>p.x+t*(q.x-p.x)
  assert.deepEqual(cuts.map(t=>Math.round(x(t)*1e6)/1e6),[1000,1066,1072,1090])
  const surfaces=cuts.slice(1).map((t,i)=>surfaceAt(x((t+cuts[i])/2),-119,1)&(16|4096))
  assert.deepEqual(surfaces,[4096,0,4096])
  assert.deepEqual(surfaceCuts({x:0,z:0},{x:9,z:0},1),[0,1])
  assert.deepEqual(surfaceCuts(p,q,8193),[0,1])
})
