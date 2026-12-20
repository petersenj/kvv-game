import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {lines,makeService,route} from '../src/network/network.js'
import {Simulation,Track} from '../src/simulation/simulation.js'
import {dispose,place} from '../src/rendering/geometry.js'
import {buildSection} from '../src/track/track-mesh.js'
import {buildSidetracks} from '../src/track/infrastructure/sidetracks.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {StationBatch,stationFrame} from '../src/stations/station-geometry.js'
import {yorckCrossing} from '../src/stations/tram/station-yorck.js'

function approach(line,back=false){
  const i=lines.findIndex(l=>l.id===line)
  const first=(back?lines[i].back:lines[i].stops).indexOf('k41')-1
  const sim=new Simulation(route(i,back,first),true)
  sim.s=sim.next.pos-155
  return sim
}

test('Yorckstraße has three rail pairs across the platform even after switching from 3 to 1',()=>{
  const sim=approach('2')
  const check=()=>{
    const {track,next:stop}=sim
    const mat={main:new MeshBasicMaterial({side:DoubleSide})}
    const root=new Group()
    // Omit the canvas sign. Keep all three rail geometry sources.
    const section=Object.create(track)
    section.route={...track.route,branches:[]}
    const start=Math.floor(stop.pos/48)*48
    for(let i=-1;i<=1;i++)root.add(buildSection(section,start+48*i,mat))
    const sides=buildSidetracks(mat)
    sides.userData.update({s:stop.pos,track})
    root.add(sides)
    const p=stationProfiles(track,stop,false)
    const b=new StationBatch(stationFrame(track,stop,p.height,null,p.separation,p.fit))
    for(const platform of p.platforms)if(platform.crossing)yorckCrossing(b,platform.crossing)
    const hall=place(new Group(),track,stop.pos)
    hall.rotation.x=0
    b.mesh(mat.main,hall)
    root.add(hall)
    root.updateMatrixWorld()
    try{
      // Section through the three surveyed track centres at easting -1652 m.
      for(const [ref,z] of [[1,-859.98],[2,-856.47],[3,-866.12]])for(const side of [-1,1]){
        const ray=new Raycaster(new Vector3(-1652,12,z+side*.757),new Vector3(0,-1,0))
        assert.ok(ray.intersectObject(root).some(h=>Math.abs(h.point.y-11.57)<.006),
          'missing rail at track '+ref+' going to '+sim.service.stops[stop.index+1].name)
      }
    }finally{dispose(root)}
  }
  check()
  sim.switch(-1)
  assert.equal(sim.next.platformCode,'1')
  check()
  sim.switch(1)
  check()
})

test('Both westbound paths share the Kaiserallee switch before the platforms',()=>{
  for(const [line,back] of [['2'],['3'],['5 Yorckstraße'],['S1',true],['S11',true],['S5',true],['S51',true]]){
    const sim=approach(line,back),point=sim.switchInfo
    assert.equal(point.title,'Yorckstraße',line)
    assert.ok(Math.abs(point.options.find(o=>o.id==='k44').yaw)<.12,line+' straight arrow')
    assert.ok(point.options.find(o=>o.id==='k1101').yaw>.23,line+' right arrow')
    const f=sim.track.frame(point.pos)
    assert.ok(Math.hypot(f.x+1542.14,f.z+851.52)<.15,line+' switch position')
    sim.s=point.pos-2.1
    const old=sim.track
    for(let n=0;n<2;n++){
      const current=sim.switchInfo
      const selected=sim.service.ids[current.stationIndex+1]
      const target=current.options.findIndex(o=>o.id===(selected==='k44'?'k1101':'k44'))
      sim.switch(target-current.index)
      const {track,next:stop}=sim
      assert.equal(sim.switchInfo.pos,point.pos)
      const through=sim.service.ids[stop.index+1]==='k44'
      assert.equal(stop.platformCode,through?'1':'3')
      const direct=new Track(sim.service)
      for(let d=-40;d<=125;d++){
        const s=point.pos+d
        const a=track.frame(s),b=(d<=-2?old:direct).frame(s)
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.02,line+' alignment at '+d)
      }
    }
    sim.s=point.pos+1
    assert.notEqual(sim.switchInfo?.title,'Yorckstraße')
  }
})

test('Starting at Yorckstraße cannot switch behind the train, eastbound choices stay available',()=>{
  for(const [to,line] of [['k44','3'],['k1101','2']]){
    const sim=new Simulation(makeService(['k41',to],line),true)
    assert.notEqual(sim.switchInfo?.title,'Yorckstraße')
  }
  const sim=approach('2',true)
  sim.s=sim.next.pos
  assert.deepEqual(sim.switchInfo.options.map(o=>o.id),['mu','k40'])
  assert.ok(sim.switchInfo.distance>200)
})
