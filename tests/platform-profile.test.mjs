import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Batch } from '../src/rendering/geometry.js'
import { hasProfile,profileHeight,profileCuts } from '../src/stations/regional/platform-profile.js'
import { profileEvidence } from '../src/stations/regional/platform-profile-sources.js'
import { canopy,platformSlab,roofProfile } from '../src/stations/regional/regional-platforms-structures.js'
import { alignedSurvey,boardingEdge,platformLevel } from '../src/stations/regional/regional-platforms-data.js'
import { stationLayout } from '../src/stations/regional/regional-platforms-layout.js'
import { fitRegionalGrades } from '../src/stations/regional/regional-platforms-height.js'
import { lines,makeService } from '../src/network/network.js'
import { Simulation,Track } from '../src/simulation/simulation.js'
import { railDirections,railChoice } from '../src/network/rail-drive.js'
import { departures } from '../src/ui/visits.js'
import { walkSurface } from '../src/simulation/walk-surface.js'
import survey from '../src/data/regional-platforms-data.json' with {type:'json'}

const platforms=new Map(Object.values(survey.stops).flatMap(s=>s.platforms.map(p=>[p.osm,p])))
const near=(a,b,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`)

test('Bad Herrenalb canopy has seven supports per side and clears both approaches',()=>{
  const source=survey.stops['08235:9558']
  for(const key of ['S1','FEX Menzingen']){
    const line=lines.find(l=>l.id===key)
    const service=makeService(line.stops.slice(-2),key)
    const track=new Track(service),stop=service.stops.at(-1)
    const survey=alignedSurvey(track,stop),station=stationLayout(survey)
    const edge=boardingEdge(track,stop)
    fitRegionalGrades(station,track,stop,station.platforms[survey.platforms.indexOf(edge.platform)])
    assert.deepEqual(station.platforms.map(p=>p.height),source.platforms.map(p=>p.height))
    const solid=new Batch(),glass=new Batch(),root=new T.Group(),pillars=[]
    canopy(solid,glass,station.roofs[0],station,pillars)
    const material=new T.MeshBasicMaterial({side:T.DoubleSide})
    solid.mesh(material,root)
    glass.mesh(material,root)
    root.updateMatrixWorld(true)
    const ray=new T.Raycaster(),[ox,oz]=station.origin
    const {frame,from,to,half}=roofProfile(station.roofs[0],station)
    assert.equal(pillars.length,14)
    for(const side of [-1,1]){
      const platform=station.platforms.find(p=>p.osm===(side<0?'w819186416':'w1432785238'))
      const row=pillars.filter(([x,z])=>Math.sign(frame.across([x,z]))===side)
        .sort((a,b)=>frame.along(a)-frame.along(b))
      assert.equal(row.length,7)
      const positions=row.map(([x,z])=>frame.along([x,z]))
      near(positions[0]-from,.2)
      near(to-positions.at(-1),.2)
      for(let i=1;i<row.length;i++)near(positions[i]-positions[i-1],(to-from-.4)/6)
      for(const [x,z] of row){
        assert.ok(Math.abs(frame.across([x,z]))>half-1.3)
        let inside=false
        for(let i=0,j=platform.outline.length-1;i<platform.outline.length;j=i++){
          const [a,b]=platform.outline[i],[c,d]=platform.outline[j]
          if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))inside=!inside
        }
        assert.ok(inside,'pole must stand on its platform')
        ray.set(new T.Vector3(x-.5,1.5,z),new T.Vector3(1,0,0))
        assert.ok(ray.intersectObject(root,true).some(hit=>hit.distance<.5),'missing rendered pole')
      }
    }
    let hits=0
    for(let s=stop.pos-110;s<=stop.pos+100;s+=2){
      const f=track.frame(s)
      for(const offset of [-1.25,0,1.25]){
        ray.set(new T.Vector3(f.x+offset*f.c-ox,-1,f.z+offset*f.b-oz),new T.Vector3(0,1,0))
        const hit=ray.intersectObject(root,true)[0]
        if(!hit)continue
        hits++
        // The high-voltage overhead support wire reaches 6.323 m above
        // the 11.5 m track datum.
        const clearance=hit.point.y-(f.y-track.height(stop.pos))
        assert.ok(clearance>=6.5,`${key}: ${clearance} m at ${s-stop.pos}, ${offset}`)
      }
    }
    assert.ok(hits>40,key+' crosses the canopy')
    root.traverse(node=>node.geometry?.dispose())
    material.dispose()
  }
})

test('Every height override belongs to a documented, surveyed station polygon',()=>{
  const known=new Set()
  for(const [id,source] of Object.entries(profileEvidence)){
    const station=survey.stops[id]
    assert.ok(station&&source.date&&source.tiles.length)
    for(const osm of source.ids){
      assert.ok(station.platforms.some(p=>p.osm===osm))
      assert.ok(hasProfile(platforms.get(osm)),osm)
      known.add(osm)
    }
  }
  for(const p of platforms.values()){
    assert.equal(hasProfile(p),known.has(p.osm))
    if(!hasProfile(p)){
      assert.equal(profileHeight(p,...p.outline[0]),p.height)
      assert.deepEqual(profileCuts(p),[])
    }
  }
  // The roof hides the transition at 102.
  assert.equal(hasProfile(platforms.get('w173915486')),false)
})

test('Bretten, Gernsbach and the main station have distinct boarding zones',()=>{
  const height=(key,s)=>{
    const p=platforms.get(key),[[nx,nz]]=profileCuts(p)
    return profileHeight(p,nx*s,nz*s)
  }
  near(height('w35935123',-76),.38)
  near(height('w35935123',0),.55)
  near(height('w35935123',74),.375)
  near(height('w35935123',84),.20)
  near(height('w192922858',-124),.38)
  near(height('w192922858',-106),.465)
  near(height('w192922858',-63),.55)
  near(height('r3210509.0',-118),0)
  near(height('r3210510.0',-114),0)
  near(height('r3210507.0',20),.76)
  near(height('r3210507.0',274),.38)
})

test('A separate ramp meets both adjacent slabs along their shared seams',()=>{
  for(const key of ['w1413810850','w1413810853','w1429255957','w1429268380','r19400180.0']){
    const p=platforms.get(key)
    const ring=p.outline
    const station=Object.values(survey.stops).find(s=>s.platforms.includes(p))
    const heights=new Set()
    for(const other of station.platforms){
      if(other===p)continue
      // The clearance pass trims one corner by 14 cm at Rastatt 4/5.
      // Use the nearest points of the neighbouring slab in that case.
      const joint=other.outline.filter(([x,z])=>ring.some(([u,v])=>Math.hypot(u-x,v-z)<.15))
      if(joint.length<2)continue
      const [[x,z],[u,v]]=joint
      for(const t of [0,.5,1])near(profileHeight(p,x+t*(u-x),z+t*(v-z)),other.height,.002)
      heights.add(other.height)
    }
    assert.deepEqual([...heights].sort(),[.55,.76],key)
  }
})

function checkDeck(p){
  const batch=new Batch()
  const [first,end]=platformSlab(batch,p,p.osm==='w35935123')
  assert.ok(batch.p.every(Number.isFinite)&&end>first,p.osm)
  assert.ok(batch.idx.every(k=>k>=0&&k*3<batch.p.length))
  assert.equal(batch.attr.length*3,batch.p.length*4)
  let area=0
  for(let i=first;i<end;i+=3){
    const points=batch.idx.slice(i,i+3).map(k=>batch.p.slice(k*3,k*3+3))
    const [[a,,b],[c,,d],[u,,v]]=points
    area+=Math.abs((c-a)*(v-b)-(d-b)*(u-a))/2
    const x=(a+c+u)/3,z=(b+d+v)/3
    const y=points.reduce((s,q)=>s+q[1]/3,0)
    near(y,.07+profileHeight(p,x,z),.003)
  }
  const ringArea=ring=>Math.abs(T.ShapeUtils.area(ring.map(([x,z])=>new T.Vector2(x,z))))
  const expected=ringArea(p.outline)-(p.openings||[]).reduce((s,r)=>s+ringArea(r),0)
  // Touching stair openings can overlap by a centimetre at the landing.
  near(area,expected,.02)
}

test('Deck triangles follow the profile without bridging stair openings',()=>{
  for(const p of platforms.values())if(hasProfile(p)||p.openings?.length)checkDeck(p)
})

test('Moving a boarding lip to the chosen track preserves platform and contact levels',()=>{
  for(const id of ['07334:32637','08215:1551','k801','08211:1847']){
    const key=departures(id)[0].key
    for(const direction of railDirections(id)){
      for(const {entry} of direction.options){
        const {service}=railChoice(direction,entry.ref,key)
        const {track,here}=new Simulation(service)
        const edge=boardingEdge(track,here)
        const h=profileHeight(edge.platform,edge.x,edge.z)
        near(platformLevel(track,here)-track.height(here.pos),.07+h)
        if(id==='07334:32637')near(h,['2','5'].includes(entry.ref)?.76:.55,.01)
        for(const p of alignedSurvey(track,here).platforms)if(hasProfile(p)||p.openings?.length)checkDeck(p)
      }
    }
  }
})

test('A walk follows the full rise even when the low end is more than 30 cm below departure',()=>{
  const source=platforms.get('r3210509.0')
  const [[nx,nz]]=profileCuts(source)
  const at=(s,d)=>[s*nx+d*nz,s*nz-d*nx]
  const p={...source,outline:[at(-140,2),at(-140,6),at(-82,6),at(-82,2)],edges:[[3,'1']],openings:[]}
  const b=new Batch(),hall=new T.Group()
  const range=platformSlab(b,p,false)
  const mesh=b.mesh(new T.MeshBasicMaterial(),hall)
  mesh.userData.deckRanges=[range]
  hall.userData.platformY=.07+.76
  const [x,z]=at(-100,0)
  const sim={s:0,current:0,platformSide:-1,here:{id:'fixture',pos:0},
    track:{height:()=>0,frame:()=>({x,z,b:nx,c:-nz})}}
  const walk=walkSurface({halls:new Map([[0,hall]])},sim)
  assert.ok(walk)
  for(const [s,h] of [[-134,.38],[-118,0],[-102,.76]]){
    const local=walk.height(-3,s+100)
    assert.notEqual(local,null)
    near(local+walk.level,.07+h,.003)
  }
  assert.equal(walk.height(0,0),null)
})

test('Ettlingen Stadt roof clears all tracks and stands on the two outer platforms',()=>{
  const service=makeService(['08215:1223','08215:1231','08215:1235'],'S1')
  const track=new Track(service),station=stationLayout(alignedSurvey(track,service.stops[1]))
  const pillars=[],solid=new Batch(),glass=new Batch(),root=new T.Group()
  canopy(solid,glass,station.roofs[0],station,pillars)
  const {frame,from,to,half,level}=roofProfile(station.roofs[0],station)
  assert.equal(pillars.length,18)
  for(const side of [-1,1])assert.equal(pillars.filter(([x,z])=>Math.sign(frame.across([x,z]))===side).length,9)
  assert.ok(level(0,from)-level(half,from)>3,'pointed gable')
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  solid.mesh(material,root)
  glass.mesh(material,root)
  root.updateMatrixWorld(true)
  // Rails of tracks 1 to 4, measured across the axis of the roof.
  const ray=new T.Raycaster()
  for(const rail of [-7.1,-1.17,3.05,8.3])for(const offset of [-1.25,0,1.25]){
    for(let s=from+.1;s<to;s+=.7){
      ray.set(new T.Vector3(...frame.at(rail+offset,-1,s)),new T.Vector3(0,1,0))
      const hit=ray.intersectObject(root,true)[0]
      assert.ok(hit?.point.y>=6.5,`${hit?.point.y} m at ${s}, ${rail+offset}`)
    }
  }
  const inside=([x,z],ring)=>ring.reduce((odd,[a,b],i)=>{
    const [c,d]=ring.at(i-1)
    return (b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b)?!odd:odd
  },false)
  const outer=['w289565550','w289565553'].map(osm=>station.platforms.find(p=>p.osm===osm).outline)
  for(const p of pillars)assert.ok(outer.some(ring=>inside(p,ring)),`${p}`)
})
