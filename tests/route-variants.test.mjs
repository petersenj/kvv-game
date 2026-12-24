import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {counterServices,lines,makeService,route,stopName} from '../src/network/network.js'
import {departures} from '../src/ui/visits.js'
import {closest} from '../src/network/berths.js'
import {Simulation,Track} from '../src/simulation/simulation.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {coupledVehicle,doorCentersFor,regionalVehicle,vehicleLength} from '../src/vehicles/vehicle-layout.js'
import {passages} from '../src/network/calls.js'
import {linePaint,paintStyle} from '../src/network/line-colors.js'
import {atPlatform,platformSignalZ,releaseAt,stopBoardLead,stopBoardOffset,stopBoardSources,stopTarget} from '../src/simulation/boarding.js'
import {hasRegionalPlatforms,platformSide} from '../src/stations/regional/regional-platforms-data.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'
import {StationBatch,stationFrame} from '../src/stations/station-geometry.js'
import {buildStation,flatStopMarkers,trackStopMarkers} from '../src/stations/station.js'
import {tunnelPlan} from '../src/stations/tunnel/station-tunnel-plan.js'
import {dispose} from '../src/rendering/geometry.js'
import {surfaceStopPositions,tramGroundBoard,tramStopBoards} from '../src/data/tram-stop-boards.js'
import {signalAlignment,signalTiles} from '../src/track/infrastructure/rail-signals-route.js'
import {signalModels} from '../src/track/infrastructure/rail-signals-models.js'

test('5, 6, E, S1, S11, S12, S31, S32 and FEX use white line-sign text',()=>{
  for(const key of ['5','6','E','S1','S1 Neureut - Bad Herrenalb','S11','S12','S31','S32','FEX Menzingen','FEX Odenheim']){
    assert.equal(linePaint(key).ink,'#fff',key)
    assert.ok(paintStyle(key).endsWith('color:#fff'),key)
    const [r,g,b]=linePaint(key).fill.slice(1).match(/../g).map(hex=>parseInt(hex,16)/255)
      .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
    assert.ok(1.05/(.05+.2126*r+.7152*g+.0722*b)>=4.5,key)
  }
  assert.equal(linePaint('4').ink,'#050d12')
})

test('Line 5 Durlach Bahnhof–Rheinhafen uses the requested stops forwards and backwards',()=>{
  const key='5'
  const line=lines.find(item=>item.id===key)
  assert.ok(line,key+' exists')
  assert.equal(linePaint('5').ink.toLowerCase(),'#fff')
  const expected=[
    'k802','k10','k9','k7','k624','k623','k622','k85','k71','k61e','k61','k62w',
    'k508','k507','k603','k505','k504','k503','k51s','k51w','k58','k501'
  ]
  assert.deepEqual(line.stops,expected)
  assert.deepEqual(line.back,[...expected].filter(id=>id!=='k51s').reverse())
  for(const [ids,reverse,destination] of [
    [line.stops,false,'Rheinhafen'],[line.back,true,'Durlach Bahnhof']
  ]){
    const service=makeService(ids,key,0,reverse)
    assert.equal(service.destination,destination)
    assert.equal(service.stops[service.stops.findIndex(stop=>stop.id==='k603')].platformCode,
      reverse?'2':'1')
  }
})

test('A shortened route only uses aliases for the termini it actually reaches',()=>{
  const full=lines.find(l=>l.id==='1').stops
  const fromDurlacherTor=makeService(full.slice(full.indexOf('du')),'1')
  assert.equal(fromDurlacherTor.destination,'Heide')
  assert.equal(fromDurlacherTor.opposite,stopName('du'))
  const toDurlacherTor=makeService(full.slice(0,full.indexOf('du')+1),'1')
  assert.equal(toDurlacherTor.destination,stopName('du'))
  assert.equal(toDurlacherTor.opposite,'Durlach')
})

test('S2 short workings use the requested origins and destinations',()=>{
  const base=lines.find(line=>line.id==='S2').stops
  const variants=[
    ['S2 Reitschulschlag - Rheinstrandsiedlung','k3013','k206','Rheinstrandsiedlung'],
    ['S2 Reitschulschlag - Mörsch Bach-West','k3013','08215:1501','Rheinstetten'],
    ['S2 Blankenloch Nord - Rheinstrandsiedlung','08215:32033','k206','Rheinstrandsiedlung'],
    ['S2 Blankenloch Nord - Mörsch Bach-West','08215:32033','08215:1501','Rheinstetten']
  ]
  for(const [key,from,to,destination] of variants){
    const line=lines.find(item=>item.id===key)
    assert.ok(line,key+' exists')
    assert.deepEqual(line.stops,base.slice(base.indexOf(from),base.indexOf(to)+1),key+' follows S2')
    assert.equal(line.stops[0],from,key+' origin')
    assert.equal(line.stops.at(-1),to,key+' physical terminus')
    assert.equal(line.ends[0],destination,key+' displayed destination')
    const service=makeService(line.stops,key)
    assert.equal(service.destination,destination,key+' train destination')
    const reverse=makeService(line.back,key,0,true)
    assert.equal(reverse.destination,line.ends[1],key+' reverse destination')
    assert.equal(reverse.opposite,destination,key+' opposite direction label')
  }
  const opposing=counterServices({stops:[{id:'k206',pos:0},{id:'k205',pos:100}]},50).services
  assert.ok(opposing.some(service=>service.id==='S2'&&service.destination==='Rheinstrandsiedlung'))
})

test('S2 destination aliases apply to every affected service without renaming stops',()=>{
  const expected=[
    ['S2','Rheinstetten','Spöck'],
    ['S2 Rheinbergstraße','Knielingen Rheinbergstraße','Spöck'],
    ['S2 Reitschulschlag - Rheinstrandsiedlung','Rheinstrandsiedlung','Reitschulschlag'],
    ['S2 Reitschulschlag - Mörsch Bach-West','Rheinstetten','Reitschulschlag'],
    ['S2 Blankenloch Nord - Mörsch Bach-West','Rheinstetten','Blankenloch Nord']
  ]
  for(const [key,forward,back] of expected){
    const line=lines.find(item=>item.id===key)
    assert.deepEqual(line.ends,[forward,back])
    for(const [ids,reverse,destination] of [[line.stops,false,forward],[line.back,true,back]]){
      assert.equal(makeService(ids,key,0,reverse).destination,destination)
      const stops=[{id:ids[1],pos:0},{id:ids[0],pos:100}]
      assert.ok(counterServices({stops},50).services.some(q=>q.id==='S2'&&q.destination===destination))
    }
  }
  assert.equal(stopName('08215:32296'),'Spöck Richard-Hecht-Schule')
  assert.equal(stopName('k3013'),'Hagsfeld Reitschulschlag')
  assert.equal(stopName('08215:1501'),'Mörsch Bach-West')
})

test('S2 mapped and estimated stop boards serve both vehicle lengths in both directions',()=>{
  const northern=['k231','k3102','k233','k3301','k3013','08215:1902','08215:1903',
    '08215:32030','08215:32031','08215:1906','08215:32033','08215:32704',
    '08215:32743','08215:33079','08215:32052','08215:32296']
  const ids=[...northern,'k203','k204','k205','k206','k209','08215:210','08215:212','08215:213','08215:214',
    '08215:215','08215:217','08215:218','08215:219','08215:220','08215:1500','08215:1501']
  const index=lines.findIndex(line=>line.id==='S2')
  for(const reverse of [false,true]){
    const service=route(index,reverse),sim=new Simulation(service)
    const single=new Simulation({...service,vehicle:'5'})
    for(const id of ids){
      const stop=service.stops.find(s=>s.id===id)
      const offset=stopBoardOffset(sim.track,stop)
      const active=stationProfiles(sim.track,stop,false).active
      const sources=stopBoardSources(sim.track,stop)
      const {minZ,maxZ}=active
      const target=stopTarget(sim.track,stop)
      const singleTarget=stopTarget(single.track,stop)
      if(!sources){
        assert.notEqual(platformSignalZ(active),null,id)
        assert.ok(Math.abs(offset+platformSignalZ(active)+stopBoardLead)<.01,id)
        assert.ok(Math.abs(target-singleTarget)<.01,id)
      }else{
        for(const [position,source] of [[singleTarget,sources.single],[target,sources.coupled]])
          if(source)assert.ok(Math.abs(position-stop.pos-source.offset)<.01,id)
      }
      assert.ok(atPlatform(stop,target,false,sim.track),id)
      assert.ok(atPlatform(stop,singleTarget,false,single.track),id)
      const mask=releaseAt(sim.track,stop,target,doorCentersFor(service),platformSide(sim.track,stop))
      const allDoors=(1<<doorCentersFor(service).length)-1
      if(!sources&&maxZ-minZ>=vehicleLength(service)+2)assert.equal(mask,allDoors,id)
      if(!sources&&(northern.includes(id)||['k203','k204','k205'].includes(id))){
        assert.ok(-offset>=minZ&&vehicleLength(service)-offset<=maxZ,id+' fits on the platform')
        assert.equal(mask,allDoors,id+' releases all doors')
      }
      if(stop.index){
        sim.current=stop.index-1;sim.s=target;sim.v=0;sim.doors=0;sim.doorMode='closed'
        assert.ok(Math.abs(sim.remaining)<.01,id)
        sim.toggleDoors()
        assert.equal(sim.here.id,id)
        assert.equal(sim.doorMode,'opening')
      }
    }
    assert.equal(stopBoardOffset(sim.track,service.stops.find(s=>s.id==='k201')),null)
    assert.equal(stopBoardOffset(sim.track,service.stops.find(s=>s.id==='k404')),null)
  }
})

test('S2 uses mapped Sh 7 and Ne 5 boards for each approach and unit length',()=>{
  const expected=[
    ['k231',[3559404009,3559404009],[4109319616,4109319616]],
    ['k3102',[13081636780,13081636780],[3220574468,13194407404]],
    ['k3301',[],[12656282643,12656282642]],
    ['k3013',[5182171606,5182171606],[11255627584,11255627584]],
    ['08215:1902',[12974386477,12974386477],[12974386476,12974386476]],
    ['08215:32033',[],[11255740839,11255740839]],
    ['08215:32704',[null,3522517945],[11255452891,11255452891]],
    ['08215:219',[],[14088302330,14088302330]]
  ]
  const rows=new Map(tramStopBoards.map(row=>[row[0],row]))
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  for(const reverse of [false,true]){
    const service=route(lines.findIndex(line=>line.id==='S2'),reverse)
    const coupled=new Simulation(service),single=new Simulation({...service,vehicle:'5'})
    const align=signalAlignment(coupled.track)
    for(const [id,towardsCity,towardsSpock] of expected){
      const stop=service.stops.find(s=>s.id===id),wanted=reverse?towardsSpock:towardsCity
      const sources=stopBoardSources(coupled.track,stop)
      assert.equal(sources?.single?.id??null,wanted[0]??null,id)
      assert.equal(sources?.coupled?.id??null,wanted[1]??null,id)
      for(const [index,sim] of [single,coupled].entries()){
        if(!wanted[index])continue
        const row=rows.get(wanted[index]),frame=sim.track.frame(stopTarget(sim.track,stop)+stopBoardLead)
        assert.ok(Math.hypot(frame.x-row[1]/100,frame.z-row[2]/100)<1.5,id)
        if(!(row[8]&tramGroundBoard))assert.ok(align(sites.get(row[0]))?.active,id)
      }
    }
    const stop=service.stops.find(s=>s.id==='k3102')
    if(reverse)assert.ok(stopBoardSources(coupled.track,stop).sites.some(s=>s.id===13081641644))
  }
})

test('S2 in-track Sh 7 boards appear at their mapped positions from both directions',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const context=new Proxy({},{
    get:(target,key)=>key in target?target[key]:
      key==='measureText'?()=>({width:80}):
      key==='createLinearGradient'||key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{},
    set:(target,key,value)=>(target[key]=value,true)
  })
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const material=new T.MeshBasicMaterial(),line=lines.find(item=>item.id==='S2')
  const rows=new Map(tramStopBoards.map(row=>[row[0],row]))
  try{
    for(const [id,expected] of [
      ['k231',[3559404009,4109319616]],['k3102',[3220574468]],['08215:32704',[3522517945]]
    ])for(const reverse of [false,true]){
      const service=makeService(reverse?line.back:line.stops,'S2',0,reverse),track=new Track(service)
      const stop=service.stops.find(s=>s.id===id)
      const station=buildStation(track,stop,{main:material,glazing:material,shadow:null,flare:null})
      try{
        station.updateMatrixWorld(true)
        const markers=station.userData.marker.children.filter(m=>m.userData.sourceId)
        assert.deepEqual(markers.map(m=>m.userData.sourceId).sort(),expected.slice().sort(),id)
        for(const marker of markers){
          const row=rows.get(marker.userData.sourceId),p=marker.getWorldPosition(new T.Vector3())
          assert.equal(marker.name,row[7]||'H')
          assert.ok(Math.hypot(p.x-row[1]/100,p.z-row[2]/100)<1.5,id)
        }
      }finally{dispose(station,new Set([material]))}
    }
    const box=StationBatch.prototype.box
    try{
      let labels=0
      StationBatch.prototype.box=function(x,y,z,w,h,d,...rest){
        if(w===.035&&h===.15&&d===.016)labels++
        return box.call(this,x,y,z,w,h,d,...rest)
      }
      for(const [key,id,reverse,expected] of [
        ['S1','k1103',false,1],['S1','k1103',true,0],
        ['S2','08215:32704',false,1],['S2','08215:32704',true,0],
        ['S2','k3102',true,0]
      ]){
        labels=0
        const service=route(lines.findIndex(item=>item.id===key),reverse),track=new Track(service)
        const stop=service.stops.find(s=>s.id===id)
        const station=buildStation(track,stop,{main:material,glazing:material,shadow:null,flare:null})
        try{assert.equal(labels,expected,key+' '+id+' inferred single label')}
        finally{dispose(station,new Set([material]))}
      }
    }finally{StationBatch.prototype.box=box}
  }finally{material.dispose()}
})

test('Estimated stop boards remain separate at platforms without a signal',()=>{
  const service=route(lines.findIndex(line=>line.id==='S2'))
  const sim=new Simulation(service)
  const stop={...service.stops.find(s=>s.id==='k206')}
  const profile={...stationProfiles(sim.track,stop,false).active,signOnly:true}
  assert.equal(platformSignalZ(profile),null)
  assert.ok(Math.abs(stopBoardOffset(sim.track,stop,profile)+profile.minZ+2)<.01)
})

test('S2 terminal loops preserve the shared stopping position when reversing',()=>{
  for(const reverse of [false,true]){
    const sim=new Simulation(route(lines.findIndex(line=>line.id==='S2'),reverse),true)
    sim.current=sim.service.stops.length-1
    sim.s=stopTarget(sim.track,sim.here)
    const before=sim.track.frame(sim.s)
    sim.reverse()
    const after=sim.track.frame(sim.s)
    assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<.1)
    assert.ok(atPlatform(sim.here,sim.s,true,sim.track))
  }
})

test('Gottesauer Platz uses mapped NF and 2S boards for the vehicle type in both directions',()=>{
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  for(const [reverse,nf,regional] of [
    [false,3547526591,3547526694],[true,4109319608,13263987748]
  ]){
    const service=route(lines.findIndex(line=>line.id==='1'),reverse)
    const sim=new Simulation(service,true),stop=service.stops.find(s=>s.id==='go')
    const sources=stopBoardSources(sim.track,stop),align=signalAlignment(sim.track)
    assert.equal(sources.single.id,nf)
    assert.equal(sources.coupled.id,regional)
    for(const id of [nf,regional]){
      const state=align(sites.get(id))
      assert.ok(state?.active,id+' visible on the active track')
      assert.equal(state.stopBoard,false)
      assert.equal(state.singleBoard,false)
    }
    let nfTarget,regionalTarget
    for(const vehicle of ['5','1','2','S12','6','ET2010']){
      sim.service={...sim.service,vehicle}
      sim.track.route=sim.service
      const target=stopTarget(sim.track,stop),site=sites.get(['6','ET2010'].includes(vehicle)?regional:nf)
      const frame=sim.track.frame(target+stopBoardLead)
      assert.ok(Math.hypot(frame.x-site.axisX,frame.z-site.axisZ)<2.3,vehicle)
      assert.ok(atPlatform(stop,target,false,sim.track),vehicle)
      assert.equal(releaseAt(sim.track,stop,target,doorCentersFor(sim.service),platformSide(sim.track,stop)),
        (1<<doorCentersFor(sim.service).length)-1,vehicle+' releases all doors')
      if(['6','ET2010'].includes(vehicle)){
        regionalTarget??=target
        assert.equal(target,regionalTarget)
      }else{
        nfTarget??=target
        assert.equal(target,nfTarget)
      }
    }
    assert.ok(regionalTarget-nfTarget>15)
    assert.ok(sim.selectSprint(true))
    assert.equal(stopTarget(sim.track,stop),nfTarget)
    assert.ok(sim.selectSprint(false))
    assert.equal(stopTarget(sim.track,stop),regionalTarget)
  }
})

test('Durlacher Tor surface platforms use the mapped shared stop boards',()=>{
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  for(const [key,reverse,id,caption] of [
    ['3',false,11255985334,''],['3',true,31263270,'ST'],
    ['1 Oberirdisch',false,13263981899,'ST'],['1 Oberirdisch',true,8781009489,'']
  ]){
    const sim=new Simulation(route(lines.findIndex(line=>line.id===key),reverse))
    const stop=sim.service.stops.find(s=>s.id==='k3'),source=stopBoardSources(sim.track,stop)
    assert.equal(source.single.id,id)
    assert.equal(source.coupled.id,id)
    assert.equal(sites.get(id).ref,caption)
    assert.ok(signalAlignment(sim.track)(sites.get(id))?.active)
    let shared
    for(const vehicle of ['1','2','S12','6','ET2010']){
      sim.service={...sim.service,vehicle}
      sim.track.route=sim.service
      const target=stopTarget(sim.track,stop),frame=sim.track.frame(target+stopBoardLead)
      assert.ok(Math.hypot(frame.x-sites.get(id).axisX,frame.z-sites.get(id).axisZ)<.2)
      shared??=target
      assert.equal(target,shared)
      const platform=stationProfiles(sim.track,stop,regionalVehicle(sim.service)).active
      for(let z=platform.minZ;z<=platform.maxZ;z+=2)
        assert.ok(platform.height(z)<=platform.base+.01,'surface platform has no high section')
    }
  }
})

test('Durlacher Tor underground uses mapped stop positions and fixed raised sections',()=>{
  for(const [reverse,low,high] of [
    [false,[3234308897,1358.794,-616.703],[3234308899,1337.955,-621.010]],
    [true,[402621777,1403.766,-603.729],[10265764875,1422.218,-599.919]]
  ]){
    const sim=new Simulation(route(lines.findIndex(line=>line.id==='1'),reverse),true)
    const stop=sim.service.stops.find(s=>s.id==='du'),sources=stopBoardSources(sim.track,stop)
    assert.equal(sources.single.id,low[0])
    assert.equal(sources.coupled.id,high[0])
    const local=stationProfiles(sim.track,stop,false),regional=stationProfiles(sim.track,stop,true)
    for(const [i,p] of local.platforms.entries())for(let z=-40;z<=60;z+=2)
      assert.ok(Math.abs(p.height(z)-regional.platforms[i].height(z))<1e-8,'platform height is vehicle-independent')
    for(const p of local.platforms){
      const z=Array.from({length:101},(_,i)=>i-40).find(z=>p.height(z)>.61)
      assert.notEqual(z,undefined,'raised section exists')
      assert.ok(Math.abs(local.height(p.at(p.edge+.2),z,0)-local.height(p.at(p.edge+3.5),z,0))<1e-8,
        'raised platform is flat across its walking area')
    }
    for(const [vehicle,point] of [['1',low],['2',low],['S12',low],['6',high],['ET2010',high]]){
      sim.service={...sim.service,vehicle}
      sim.track.route=sim.service
      const target=stopTarget(sim.track,stop),f=sim.track.frame(target)
      assert.ok(Math.hypot(f.x-point[1],f.z-point[2])<.2,vehicle+' matches the mapped stop position')
      assert.ok(atPlatform(stop,target,false,sim.track))
      const doors=doorCentersFor(sim.service)
      assert.equal(releaseAt(sim.track,stop,target,doors,platformSide(sim.track,stop)),(1<<doors.length)-1)
      const level=local.active.height(doors[0]+stop.pos-target)
      if(regionalVehicle(sim.service))assert.ok(level>.59,'regional front door reaches raised section')
      else assert.ok(level<.43,'low-floor front door remains at the low platform')
    }
    assert.ok(sim.selectSprint(true))
    const f=sim.track.frame(stopTarget(sim.track,stop))
    assert.ok(Math.hypot(f.x-low[1],f.z-low[2])<.2,'Sprint uses low-floor stop')
  }
})

test('Durlacher Tor underground displays both mapped track-centre markings on each track',t=>{
  const previous=globalThis.document,labels=[]
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText:text=>labels.push(text)
  })})}
  const points=new Map([
    [3234308897,[1358.794,-616.703]],[3234308899,[1337.955,-621.010]],
    [402621777,[1403.766,-603.729]],[10265764875,[1422.218,-599.919]]
  ])
  for(const reverse of [false,true]){
    const sim=new Simulation(route(lines.findIndex(line=>line.id==='1'),reverse),true)
    const stop=sim.service.stops.find(s=>s.id==='du'),sources=stopBoardSources(sim.track,stop)
    const profiles=stationProfiles(sim.track,stop,false),separation=2*sim.track.railOffset(stop.pos)
    const frame=stationFrame(sim.track,stop,profiles.height,null,separation),root=new T.Group()
    const markings=[
      {source:sources.single,text:'NF',x:0,yaw:0},
      {source:sources.coupled,text:'2S',x:0,yaw:0},
      {source:sources.opposite.single,text:'NF',x:-separation,yaw:Math.PI},
      {source:sources.opposite.coupled,text:'2S',x:-separation,yaw:Math.PI}
    ]
    labels.length=0
    trackStopMarkers(root,frame,markings)
    assert.deepEqual(labels,['NF','2S','NF','2S'])
    assert.equal(root.children.length,4)
    for(const [i,source] of [sources.single,sources.coupled,sources.opposite.single,sources.opposite.coupled].entries()){
      const marker=root.children[i],opposite=i>=2
      assert.equal(marker.userData.sourceId,source.id)
      assert.equal(marker.name,i%2?'2S':'NF')
      assert.ok(marker.visible)
      assert.ok(marker.geometry instanceof T.PlaneGeometry)
      assert.ok(marker.geometry.parameters.width<.65&&marker.geometry.parameters.height<.32)
      assert.ok(marker.geometry.parameters.width/marker.geometry.parameters.height>=4)
      const p=frame.project(opposite?-separation:0,-source.offset,opposite?Math.PI:0)
      assert.ok(Math.abs(marker.rotation.x-(-Math.PI/4+(opposite?-p.pitch:p.pitch)))<1e-8)
      const normal=new T.Vector3(0,0,1).applyQuaternion(marker.quaternion)
      const approach=new T.Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw))
      assert.ok(normal.dot(approach)>.70,'marking faces the approaching train')
      assert.equal(marker.material.side,T.FrontSide)
      const back=marker.children[0]
      assert.ok(back?.isMesh,'marking has a solid reverse side')
      assert.equal(back.material.side,T.BackSide)
      assert.equal(back.material.color.getHex(),0)
      assert.equal(back.material.transparent,false)
      assert.equal(back.material.depthWrite,true)
      marker.updateWorldMatrix(true,true)
      const center=marker.getWorldPosition(new T.Vector3())
      for(const [sign,expected] of [[1,marker],[-1,back]]){
        const direction=normal.clone().multiplyScalar(-sign)
        const origin=center.clone().addScaledVector(normal,sign)
        const hits=new T.Raycaster(origin,direction).intersectObject(marker,true)
        assert.ok(hits.length)
        assert.ok(hits.every(hit=>hit.object===expected),'each side exposes only its own face')
      }
      assert.ok(marker.position.distanceTo(new T.Vector3(p.x,p.y+.025+.055*Math.SQRT1_2,p.z))<1e-8)
      const bottom=new T.Vector3(0,-.055,0).applyQuaternion(marker.quaternion).add(marker.position)
      assert.ok(Math.abs(bottom.y-p.y-.025)<.01,'lower edge stays at track level')
      const f=sim.track.frame(stop.pos+source.offset),gap=opposite?2*sim.track.railOffset(stop.pos+source.offset):0
      const [x,z]=points.get(source.id)
      assert.ok(Math.hypot(f.x-gap*f.c-x,f.z-gap*f.b-z)<.2,'marking matches mapped position')
    }
    dispose(root)
    const single=new T.Group()
    trackStopMarkers(single,frame,markings.slice(0,1))
    assert.equal(single.children.length,1,'individual markings can be placed independently')
    dispose(single)
  }
})

test('Other underground through platforms use their mapped vehicle-specific stops',()=>{
  const cases=[
    ['kr','1',[[12529534374,852.67,-663.08],[9332240335,840,-663.81]],
      [[9332240334,916.27,-655.13],[12529534373,928.79,-654.25]]],
    ['ka','1',[[9458813662,285.83,-704.21],[3234308913,273.29,-705.18]],
      [[9458813716,333.62,-696.31],[9332104960,349.53,-695.12]]],
    ['eu','1',[[10075788813,-315.16,-749.77],[3234308919,-325.21,-750.49]],
      [[9933781958,-270.35,-743.26],[5083348340,-253.87,-742.00]]],
    ['py','S1',[[2640942878,393.81,-586.01],[12529534370,393.61,-568.88]],
      [[12529534369,397.85,-627.05],[9332104958,397.99,-645.85]]],
    ['et','S1',[[10309544062,373.20,-203.78],[12529534366,371.97,-188.28]],
      [[12529534365,381.43,-267.33],[10309544063,382.70,-283.14]]],
    ['ko','S1',[[9348363487,344.48,124.65],[12529534371,343.43,139.63]],
      [[9348363488,352.40,55.40],[12529534372,353.92,33.84]]]
  ]
  for(const [id,line,...directions] of cases)for(const reverse of [false,true]){
    const sim=new Simulation(route(lines.findIndex(item=>item.id===line),reverse),true)
    const stop=sim.service.stops.find(s=>s.id===id),sources=stopBoardSources(sim.track,stop)
    const [low,regional]=directions[Number(reverse)]
    assert.equal(sources.single.id,low[0],id)
    assert.equal(sources.coupled.id,regional[0],id)
    assert.equal(sources.opposite.single.id,directions[Number(!reverse)][0][0],id)
    assert.equal(sources.opposite.coupled.id,directions[Number(!reverse)][1][0],id)
    const local=stationProfiles(sim.track,stop,false),high=stationProfiles(sim.track,stop,true)
    for(const [i,p] of local.platforms.entries())for(let z=-40;z<=60;z+=2)
      assert.ok(Math.abs(p.height(z)-high.platforms[i].height(z))<1e-8,id+' fixed platform height')
    for(const [vehicle,point] of [['1',low],['2',low],['S12',low],['S4',regional],['6',regional],['ET2010',regional]]){
      sim.service={...sim.service,vehicle}
      sim.track.route=sim.service
      const target=stopTarget(sim.track,stop),f=sim.track.frame(target)
      assert.ok(Math.hypot(f.x-point[1],f.z-point[2])<.7,id+' '+vehicle+' mapped stop')
      const doors=doorCentersFor(sim.service)
      assert.equal(releaseAt(sim.track,stop,target,doors,platformSide(sim.track,stop)),(1<<doors.length)-1)
      const level=local.active.height(doors[0]+stop.pos-target)
      // At Europaplatz westbound the OSM raised edge ends right at ET 2010's
      // front door, so GT8-100C/2S's slightly further-back first door sits on
      // the transition foot.
      if(regionalVehicle(sim.service))assert.ok(level>(id==='eu'&&!reverse&&vehicle==='6'?.379:.42),id+' '+vehicle+' regional first door')
      else assert.ok(level<.43,id+' low-floor first door')
    }
  }
})

test('Underground raised sections remain level across the full platform to the wall',()=>{
  for(const [id,line] of [['du','1'],['kr','1'],['ka','1'],['eu','1'],
    ['py','S1'],['et','S1'],['ko','S1']])for(const reverse of [false,true]){
    const sim=new Simulation(route(lines.findIndex(item=>item.id===line),reverse),true)
    const stop=sim.service.stops.find(s=>s.id===id),profiles=stationProfiles(sim.track,stop,false)
    const plan=tunnelPlan(sim.track,stop,profiles)
    for(const side of plan.sides){
      const z=Array.from({length:131},(_,i)=>i-65).find(d=>side.profile.height(d)>.61)
      assert.notEqual(z,undefined,id+' raised section')
      const rise=side.profile.height(z)-.375
      for(const r of [side.edge+.2,(side.edge+side.wall)*.5,side.wall]){
        assert.ok(Math.abs(profiles.height(side.at(r),z,0)-rise)<1e-8,id+' level up to wall')
        assert.equal(profiles.height(side.at(r),z,2),0,id+' keeps the upper hall level')
      }
      if(side.bay)assert.equal(profiles.height(side.at(side.bayEdge+.5),z,0),0,id+' bay track')
    }
  }
})

test('S1 and S11 use reviewed boards and platform signals for each vehicle length',()=>{
  const expected=[
    ['k1103',[null,6302002975],[]],['k1104',[5200824950,5200824950],[]],
    ['k1105',[5200824951,5200824951],[]],['k1106',[],[]],
    ['k1110',[4433086059,4433086059],[]],
    ['k1111',[12909787926,12909787926],[12909787912,12909787912]],
    ['k1114',[12922888992,12922888992],[12922888994,12922888994]],
    ['k1115',[12927976094,12927976094],[4434071429,5200884119]],
    ['08215:1124',[12985787615,12985800758],[]],
    ['08215:1120',[12966941155,1656875634],[5109192552,5109192552]],
    ['08215:1122',[5109192563,5109192563],[12966870963,12966870962]],
    ['08215:1123',[5109192572,5109192572],[12974152621,12974152620]],
    ['08215:1131',[12987893975,12987893974],[5109192580,5109192581]],
    ['08215:1132',[12988012092,12988012092],[12988012099,12988012099]],
    ['08215:1133',[4580140310,4580140310],[12809499468,12988135161]],
    ['08215:1151',[12966255613,12966255620],[12966255618,12966255618]],
    ['08215:1152',[12971443003,12971443002],[12966252586,12966252586]],
    ['08215:1153',[],[]],['08215:1154',[],[3516724890,2029712196]],
    ['08215:1155',[12964773894,12964773894],[1656976639,12964773898]],
    ['08215:1156',[],[]],['08215:1157',[662432420,662432420],[662432420,662432420]]
  ]
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  for(const key of ['S1','S11'])for(const reverse of [false,true]){
    const service=route(lines.findIndex(line=>line.id===key),reverse)
    const single=new Simulation({...service,vehicle:'S12'}),coupled=new Simulation(service)
    const align=signalAlignment(coupled.track)
    for(const [id,south,north] of expected){
      const stop=service.stops.find(s=>s.id===id),wanted=reverse?north:south
      const sources=stopBoardSources(coupled.track,stop)
      assert.equal(sources?.single?.id??null,wanted[0]??null,id+' single')
      assert.equal(sources?.coupled?.id??null,wanted[1]??null,id+' coupled')
      for(const [i,sim] of [single,coupled].entries()){
        const target=stopTarget(sim.track,stop),source=wanted[i]&&sites.get(wanted[i])
        assert.ok(atPlatform(stop,target,false,sim.track),id)
        if(source){
          const frame=sim.track.frame(target+stopBoardLead)
          assert.ok(Math.hypot(frame.x-source.axisX,frame.z-source.axisZ)<1.5,id)
          const state=align(source)
          assert.ok(state?.active,id+' visible source')
          assert.equal(state.stopBoard,source.kind!=='ne5'&&source.kind!=='sh7',id)
        }else{
          const active=stationProfiles(sim.track,stop,false).active
          const signal=platformSignalZ(active)
          const offset=signal===null||hasRegionalPlatforms(stop)?-active.minZ-2:-signal-stopBoardLead
          assert.ok(Math.abs(target-stop.pos-offset)<.01,id+' estimated target')
        }
        const mask=releaseAt(sim.track,stop,target,doorCentersFor(sim.service),platformSide(sim.track,stop))
        assert.notEqual(mask,0,id+' has a usable door')
        if(i===1&&id==='08215:1131')assert.equal(mask,0x3ff,id)
        if(i===1&&!reverse&&id==='k1110')assert.equal(mask,0x3fe,id)
        if(i===1&&!reverse&&id==='k1106')assert.equal(mask,0x3ff,id)
        if(stop.index){
          sim.current=stop.index-1;sim.s=target;sim.v=0;sim.doors=0;sim.doorMode='closed'
          sim.toggleDoors()
          assert.equal(sim.here.id,id)
          assert.equal(sim.doorMode,'opening',id)
        }
        for(const id of reverse?[5200884119,12966870962,5109192581]:
          [12971443002,12985800758,12987893974]){
          assert.equal(align(sites.get(id))?.singleBoard,false,String(id))
        }
        for(const id of reverse?[4434071429,5109192580]:[12987893975])
          assert.equal(align(sites.get(id))?.singleBoard,true,String(id))
      }
    }
  }
})

test('Yorckstraße to Knielingen Nord uses mapped Sh 7 boards and stop positions',()=>{
  // Service, direction, then stop with the single/low-floor and longer/regional source.
  const branch=[['k521',6301905057,6301905056],['k522',6301826865,6301826864],
    ['k523',6301826867,6301816244],['k524',6301816252,6301816251],['k525',6301816263,6301816262],
    ['k237',8176988996,8176988997],['k238',8176988998,8176988999],['k239',8174262322,8174262321],
    ['k240',7600180592,7600180592]]
  const cases=[]
  for(const [id,north,south] of branch)cases.push(['2',false,id,north,north],['2',true,id,south,south])
  cases.push(['2',false,'k41',1637997565,1637997565],['2',true,'k41',1637997552,12529534386],
    ['3',false,'k41',30030050,12529534387],['3',true,'k41',1637997552,12529534386],
    ['S1',false,'k41',1637997552,12529534386],['S1',true,'k41',1637997565,1637997565],
    ['S5',false,'k41',1637997552,12529534386],['S5',true,'k41',30030050,12529534387],
    ['2',false,'k1101',6301905053,6301905053],['2',true,'k1101',6301905052,6301905052],
    ['S1',true,'k1101',1744240422,6302002979],['S1',false,'k1101',6302002981,6302002981])
  const rows=new Map([...tramStopBoards,...surfaceStopPositions].map(row=>[row[0],row]))
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  for(const [key,reverse,id,single,coupled] of cases){
    const label=[key,reverse,id].join(' ')
    const sim=new Simulation(route(lines.findIndex(line=>line.id===key),reverse))
    const stop=sim.service.stops.find(s=>s.id===id),sources=stopBoardSources(sim.track,stop)
    assert.equal(sources?.single?.id,single,label)
    assert.equal(sources?.coupled?.id,coupled,label)
    const align=signalAlignment(sim.track)
    for(const source of [sources.single,sources.coupled]){
      const row=rows.get(source.id),board=row[6]==='sh7'
      const frame=sim.track.frame(stop.pos+source.offset+(board?stopBoardLead:0))
      assert.ok(Math.hypot(frame.x-row[1]/100,frame.z-row[2]/100)<.7,label+' position')
      if(board)assert.ok(align(sites.get(source.id))?.active,label+' visible board')
    }
    const high=sources.byVehicle?regionalVehicle(sim.service):coupledVehicle(sim.service)
    const target=stopTarget(sim.track,stop)
    assert.ok(Math.abs(target-stop.pos-(high?sources.coupled:sources.single).offset)<.01,label+' target')
    assert.ok(atPlatform(stop,target,false,sim.track),label)
    const doors=doorCentersFor(sim.service)
    const mask=releaseAt(sim.track,stop,target,doors,platformSide(sim.track,stop))
    assert.equal(mask,(1<<doors.length)-1,label+' doors')
    const {active}=stationProfiles(sim.track,stop,false),nose=stop.pos-target
    if(id==='k41'&&sources.byVehicle){
      if(high)assert.ok(Math.abs(nose-active.minZ)<.6,label+' at the platform edge')
      else assert.ok(active.height(nose+3)<.43&&active.height(nose-4)>.55,label+' at the start of the ramp')
    }
  }
})

test('Surface stop positions are white markings lying flat on each track',t=>{
  const previous=globalThis.document
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const fills=[],context={fillRect(){fills.push(this.fillStyle)},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const rows=new Map(surfaceStopPositions.map(row=>[row[0],row]))
  for(const [key,reverse,id,expected] of [
    ['2',false,'k41',{30030050:'NF',12529534387:'2S',1637997552:'NF',12529534386:'2S',1637997565:'H'}],
    ['3',true,'k41',{30030050:'NF',12529534387:'2S',1637997552:'NF',12529534386:'2S',1637997565:'H'}],
    ['S1',true,'k1101',{1744240422:'H 1'}],['S1',false,'k1101',{1744240422:'H 1'}],
    ['2',false,'mu',{3170124330:'NF',2287858756:'2S',1637996711:'NF',2287858751:'2S'}],
    ['2',false,'k238',{8176988998:'H',8176988999:'H'}],['2',true,'k240',{7600180592:'H'}]
  ]){
    const sim=new Simulation(route(lines.findIndex(line=>line.id===key),reverse))
    const stop=sim.service.stops.find(s=>s.id===id),base=sim.track.frame(stop.pos),root=new T.Group()
    flatStopMarkers(root,sim.track,stop,stopBoardSources(sim.track,stop).ground)
    assert.deepEqual(Object.fromEntries(root.children.map(m=>[m.userData.sourceId,m.name])),expected,key+' '+id)
    for(const marker of root.children){
      const row=rows.get(marker.userData.sourceId),{x,z}=marker.position
      const east=base.x+x*base.c-z*base.b,south=base.z+x*base.b+z*base.c
      assert.ok(Math.hypot(east-row[1]/100,south-row[2]/100)<.5,key+' '+marker.name)
      const normal=new T.Vector3(0,0,1).applyQuaternion(marker.quaternion)
      assert.ok(normal.y>.99,'marking is flat')
      const rise=marker.position.y-(sim.track.frame(stop.pos+stopBoardSources(sim.track,stop).ground
        .find(mark=>mark.id===marker.userData.sourceId).offset).y-base.y)
      assert.ok(rise>.043&&rise<.063,'marking is above paving and below the rail heads')
      // The caption reads upright for a train on that track.
      const up=new T.Vector3(0,1,0).applyQuaternion(marker.quaternion)
      const a=row[3]/10000,dx=up.x*base.c-up.z*base.b,dz=up.x*base.b+up.z*base.c
      assert.ok(dx*Math.sin(a)-dz*Math.cos(a)>.99,'caption faces its own trains')
    }
  }
  assert.ok(fills.length&&fills.every(color=>color==='#eeeeea'))
})

test('S1 and S11 preserve the stopping position through the Hochstetten loop',()=>{
  for(const key of ['S1','S11']){
    const sim=new Simulation(route(lines.findIndex(line=>line.id===key),true),true)
    sim.current=sim.service.stops.length-1
    sim.s=stopTarget(sim.track,sim.here)
    const before=sim.track.frame(sim.s)
    sim.reverse()
    const after=sim.track.frame(sim.s)
    assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<.1,key)
    assert.ok(atPlatform(sim.here,sim.s,true,sim.track),key)
  }
})

test('Length-specific H boards distinguish single units without inferring 2',t=>{
  const previous=globalThis.document,labels=[]
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},save(){},translate(){},scale(){},restore(){},fillText:text=>labels.push(text)
  })})}
  const service=route(lines.findIndex(line=>line.id==='S1'),true)
  const align=signalAlignment(new Simulation(service).track)
  const alignSouth=signalAlignment(new Simulation(route(lines.findIndex(line=>line.id==='S1'),false)).track)
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  function render(site,state=align(site)){
    labels.length=0
    const root=signalModels([site],()=>state,0,0,false,{main:null,flare:{}})
    for(const child of root.children){
      child.geometry.dispose()
      child.material?.map?.dispose?.()
      child.material?.dispose()
    }
    return [...labels]
  }
  assert.deepEqual(render(sites.get(5200884119)),['GT 8+8'])
  assert.deepEqual(render(sites.get(5109192580)),['1'])
  assert.deepEqual(render(sites.get(12987893975),alignSouth(sites.get(12987893975))),['1'])
  assert.deepEqual(render(sites.get(12809499468)),['1'])
  assert.deepEqual(render(sites.get(12988135161)),[])
  assert.deepEqual(render(sites.get(12988012099)),[])
  assert.deepEqual(render(sites.get(12966870963)),['1'])
  assert.deepEqual(render(sites.get(12966870962)),['2 GT 8+8'])
  assert.deepEqual(render(sites.get(4434071429)),['1'])
  assert.deepEqual(render(sites.get(4109319608)),['NF'])
  assert.deepEqual(render(sites.get(13263987748)),['2S'])
  assert.deepEqual(render(sites.get(31263270),{active:true}),['ST'])
  assert.deepEqual(render(sites.get(8781009489),{active:true}),[])
  const single={...sites.get(5200884119),ref:'GT 8'}
  assert.deepEqual(render(single,{active:true,singleBoard:true}),['GT 8','1'])
})

test('S1 numbered H boards use the corresponding unit-length targets',()=>{
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  const cases=[
    [false,'08215:1124','1','2 GT 8+8'],
    [false,'08215:1120','1','2'],
    [true,'08215:1122','1','2 GT 8+8'],
    [true,'08215:1123','1','2 GT 8+8'],
    [true,'08215:1154','1','2 GT 8+8'],
    [true,'08215:1155','1','2 GT 8+8'],
    [false,'08215:1151','1','2'],
    [false,'08215:1152','1;2','2 GT 8+8']
  ]
  for(const [reverse,id,single,coupled] of cases){
    const sim=new Simulation(route(lines.findIndex(line=>line.id==='S1'),reverse))
    const sources=stopBoardSources(sim.track,sim.service.stops.find(stop=>stop.id===id))
    assert.equal(sites.get(sources.single.id).ref,single,id+' single caption')
    assert.equal(sources.coupled?sites.get(sources.coupled.id).ref:null,coupled,id+' coupled caption')
  }
})

test('The S2 event service reverses beyond Hallenbad and returns through the Leichtsand siding',()=>{
  const index=lines.findIndex(line=>line.id==='S2 Hauptbahnhof - Messe')
  assert.ok(index>=0)
  const out=route(index),back=route(index,true)
  assert.deepEqual(out.ids.slice(0,8),['k89','k98','au','ko','et','py','ka','eu'])
  assert.deepEqual(out.ids.slice(-3),['08215:210','08215:212','special:hallenbad-turn'])
  assert.deepEqual(back.ids.slice(0,4),['special:hallenbad-turn','08215:212','special:leichtsand-siding','08215:210'])
  assert.deepEqual(back.ids.slice(-8),['mu','k37w','k37','k61','k62','k63','k91','k89'])
  assert.equal(out.destination,'Messe/Leichtsandstraße')
  assert.equal(back.destination,'Hauptbahnhof')
  for(const service of [out,back]){
    assert.ok(regionalVehicle(service)&&coupledVehicle(service))
    assert.equal(vehicleLength(service),74.9)
    assert.ok(service.stops.find(stop=>stop.id==='08215:212').nonstop)
    assert.ok(passages(service.ids,service.key).includes('08215:212'))
  }
  for(const reverse of [false,true]){
    const regular=route(lines.findIndex(line=>line.id==='S2'),reverse)
    assert.equal(regular.stops.find(stop=>stop.id==='08215:212').nonstop,false)
  }
  const outboundSim=new Simulation(out,false)
  outboundSim.current=out.stops.findIndex(stop=>stop.id==='08215:210')
  assert.equal(outboundSim.next.id,'special:hallenbad-turn')
  const graph=getRailGraph(),returnTrack=new Track(back)
  const siding=back.stops.find(stop=>stop.id==='special:leichtsand-siding')
  assert.ok(siding.technical)
  for(const d of [0,37,74.9]){
    const f=returnTrack.frame(siding.pos-d)
    assert.ok(graph.nearby(f.x,f.z,2).some(edge=>(edge.flags&4)&&graph.project(edge,f.x,f.z).distance<.7))
  }
  const regular=route(lines.findIndex(line=>line.id==='S2'),true)
  const hall=back.stops.find(stop=>stop.id==='08215:212')
  const regularHall=regular.stops.find(stop=>stop.id==='08215:212')
  const a=returnTrack.frame(hall.pos),b=new Track(regular).frame(regularHall.pos)
  assert.equal(hall.platformCode,'2')
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.5)
  for(const free of [false,true]){
    const sim=new Simulation(out,free)
    sim.current=out.stops.length-2
    sim.s=out.end
    sim.doors=0;sim.doorMode='closed'
    const before=[0,37,74.9].map(d=>sim.track.frame(sim.s-d))
    sim.arrive()
    assert.equal(sim.finished,false)
    assert.equal(sim.service.reverse,true)
    assert.equal(sim.free,free)
    assert.equal(sim.next.id,free?'08215:212':'special:leichtsand-siding')
    for(const [i,d] of [74.9,37.9,0].entries()){
      const after=sim.track.frame(sim.s-d)
      assert.ok(Math.hypot(after.x-before[i].x,after.z-before[i].z)<.35)
      assert.ok(Math.cos(after.a-before[i].a)<-.999)
    }
  }
  for(const [from,to] of [['k98','k89'],['k89','k98'],['k37w','mu'],['mu','k37w']]){
    const services=counterServices({stops:[{id:from,pos:0},{id:to,pos:100}]},50).services
    assert.ok(!services.some(q=>q.id==='S2'&&['Messe/Leichtsandstraße','Hauptbahnhof'].includes(q.destination)))
  }
})

test('Services terminating at Bad Herrenalb use its destination alias',()=>{
  for(const key of ['S1','S1 Neureut - Bad Herrenalb','FEX Menzingen','FEX Odenheim']){
    const line=lines.find(item=>item.id===key)
    assert.equal(stopName(line.stops.at(-1)),'Bad Herrenalb Bahnhof')
    assert.equal(makeService(line.stops,key).destination,'Bad Herrenalb')
    const back=makeService(line.back,key,0,true)
    assert.equal(back.destination,stopName(line.stops[0]))
    assert.equal(back.opposite,'Bad Herrenalb')
    const stops=[{id:line.stops.at(-1),pos:0},{id:line.stops.at(-2),pos:100}]
    assert.ok(counterServices({stops},50).services.some(q=>q.id===key.split(' ')[0]&&q.destination==='Bad Herrenalb'))
  }
})

test('Line 3 uses Rappenwört as its destination without renaming the stop',()=>{
  const line=lines.find(item=>item.id==='3')
  assert.equal(stopName(line.stops.at(-1)),'Daxlanden Rappenwört')
  assert.equal(makeService(line.stops,line.id).destination,'Rappenwört')
  const back=makeService(line.back,line.id,0,true)
  assert.equal(back.destination,stopName(line.stops[0]))
  assert.equal(back.opposite,'Rappenwört')
  const stops=[{id:line.stops.at(-1),pos:0},{id:line.stops.at(-2),pos:100}]
  assert.ok(counterServices({stops},50).services.some(q=>q.id==='3'&&q.destination==='Rappenwört'))
})

test('S5 short workings follow the regular route in both directions',()=>{
  const base=lines.find(line=>line.id==='S5').stops
  for(const [key,from,to] of [
    ['S5 Rheinbergstraße - Berghausen','k107','08215:2008'],
    ['S5 Rheinbergstraße - Wörth','k107','07334:1731'],
    ['S5 Rheinbergstraße - Söllingen','k107','08215:1617'],
    ['S5 Wörth Badepark - Berghausen','07334:1738','08215:2008'],
    ['S5 Wörth Badepark - Söllingen','07334:1738','08215:1617']
  ]){
    const line=lines.find(item=>item.id===key)
    const a=base.indexOf(from),b=base.indexOf(to)
    const expected=a<b?base.slice(a,b+1):base.slice(b,a+1).reverse()
    assert.deepEqual(line.stops,expected,key)
    assert.deepEqual(line.back,[...expected].reverse(),key)
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.equal(service.stops[0].id,ids[0])
      assert.equal(service.stops.at(-1).id,ids.at(-1))
      assert.equal(service.stops.filter(s=>s.nonstop).length,0)
    }
  }
})

test('S4 short workings use the regular stopping pattern and short destination labels',()=>{
  const base=lines.find(line=>line.id==='S4').stops
  for(const [key,terminus,destination] of [
    ['S4 Albtalbahnhof - Bretten','08215:1551','Bretten'],
    ['S4 Albtalbahnhof - Flehingen','08215:32092','Flehingen']
  ]){
    const line=lines.find(item=>item.id===key)
    assert.deepEqual(line.stops,base.slice(0,base.indexOf(terminus)+1))
    assert.deepEqual(line.back,[...line.stops].reverse())
    assert.equal(stopName(terminus),destination+' Bahnhof')
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.equal(service.destination,reverse?'Albtalbahnhof':destination)
      assert.equal(service.opposite,reverse?destination:'Albtalbahnhof')
      assert.deepEqual(service.stops.filter(s=>s.nonstop).map(s=>s.id),['k1510'])
    }
    const stops=[{id:line.stops[1],pos:0},{id:line.stops[0],pos:100}]
    assert.ok(counterServices({stops},50).services.some(q=>q.id==='S4'&&q.destination===destination))
  }
})

test('S6 services reach Bad Wildbad via Pforzheim with the requested calls',()=>{
  const base=lines.find(line=>line.id==='S5').stops
  const wildbad=lines.find(line=>line.id==='S6').stops
  const pforzheim=base.indexOf('08231:50')
  const sollingen=base.indexOf('08215:1617')
  for(const [key,expected,skipped] of [
    ['S6 Rheinbergstraße - Bad Wildbad Kurpark',
      [...base.slice(base.indexOf('k107'),pforzheim+1),...wildbad.slice(1)],[]],
    ['S6 Hauptbahnhof - Bad Wildbad Kurpark',
      ['k90','k801','k1521',...base.slice(sollingen,pforzheim+1),...wildbad.slice(1)],['k1521']]
  ]){
    const line=lines.find(item=>item.id===key)
    assert.deepEqual(line.stops,expected)
    assert.deepEqual(line.back,[...expected].reverse())
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.deepEqual(service.stops.filter(s=>s.nonstop).map(s=>s.id),skipped)
      assert.ok(service.stops.find(s=>s.id==='08231:50').turnback)
    }
  }
  const key='S6 Hauptbahnhof - Bad Wildbad Kurpark'
  assert.ok(departures('k801').some(trip=>trip.key===key&&trip.next==='08215:1617'))
  assert.ok(!departures('k1521').some(trip=>trip.key===key))
})

test('S8, S31 and S32 short workings follow their regular routes in both directions',()=>{
  for(const [key,baseKey,from,to] of [
    ['S8 Freudenstadt Hbf','S8','k7','08237:1050'],
    ['S31 Bruchsal - Odenheim','S31','08215:1856','08215:31008'],
    ['S32 Bruchsal - Menzingen','S32','08215:1856','08215:32009']
  ]){
    const base=lines.find(line=>line.id===baseKey).stops
    const line=lines.find(item=>item.id===key)
    const expected=base.slice(base.indexOf(from),base.indexOf(to)+1)
    assert.deepEqual(line.stops,expected,key)
    assert.deepEqual(line.back,[...expected].reverse(),key)
    for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
      const service=makeService(ids,key,0,reverse)
      assert.equal(service.destination,stopName(ids.at(-1)))
      assert.equal(service.opposite,stopName(ids[0]))
      assert.deepEqual(service.stops.filter(s=>s.nonstop).map(s=>s.id),[])
    }
  }
})

test('S7 short working serves Baden-Baden station in both directions',()=>{
  const base=lines.find(line=>line.id==='S7').stops
  const line=lines.find(item=>item.id==='S7 Baden-Baden')
  const terminus='08211:1847'
  assert.deepEqual(line.stops,base.slice(0,base.indexOf(terminus)+1))
  assert.deepEqual(line.back,[...line.stops].reverse())
  for(const [ids,reverse] of [[line.stops,false],[line.back,true]]){
    const service=makeService(ids,line.id,0,reverse)
    assert.equal(service.destination,line.ends[reverse?1:0])
    assert.equal(service.stops.filter(s=>s.nonstop).length,0)
    assert.ok(service.stops.find(s=>s.id===terminus).railRef)
  }
})

test('S7 Baden-Baden switches near the terminus and uses the requested platforms',()=>{
  const line=lines.find(item=>item.id==='S7 Baden-Baden')
  const service=makeService(line.stops,line.id)
  for(const [from,to,points] of [
    ['08216:1844','08211:35110',[[-13639.26,17353.04],[-13643.74,18455.17],[-13657.53,19562.87],[-13728.41,20111.88]]],
    ['08211:35110','08211:1847',[[-14458.77,21888.47],[-14716.03,22372.68],[-15092.35,23041.33],[-15204.27,23229.8]]]
  ]){
    const index=service.ids.indexOf(from)
    assert.equal(service.ids[index+1],to)
    for(const point of points)assert.ok(closest(service.legs[index],point).d<1,`${from} to ${to} at ${point}`)
  }
  assert.equal(service.stops.find(s=>s.id==='08211:35110').railRef,'2')
  assert.equal(service.stops.at(-1).railRef,'1')
  const back=makeService(line.back,line.id,0,true)
  assert.equal(back.stops[0].railRef,'1')
  assert.equal(back.stops.find(s=>s.id==='08211:35110').railRef,'1')
  assert.ok(closest(back.legs[0],[-14712.43,22374.63]).d<1)
  const returnLeg=back.legs[back.ids.indexOf('08211:35110')]
  assert.ok(closest(returnLeg,[-13724.42,20112.67]).d<1)
  assert.ok(closest(returnLeg,[-13728.41,20111.88]).d>3)

  const index=service.ids.indexOf('08216:1844')
  const sim=new Simulation(service,true)
  sim.s=service.stops[index].pos+closest(service.legs[index],[-13728.41,20111.88]).at
  assert.equal(sim.limit,160)
  assert.equal(sim.limitEstimated,false)
  assert.ok(Number.isFinite(sim.track.frame(sim.s).y))
})

test('S7 changes direction at Baden-Baden track 1 without jumping tracks',()=>{
  const line=lines.find(item=>item.id==='S7 Baden-Baden')
  const service=makeService(line.stops,line.id)
  const sim=new Simulation(service,true)
  sim.current=service.stops.length-2
  sim.s=service.end
  const before=sim.track.frame(sim.s)
  sim.reverse()
  const after=sim.track.frame(sim.s)
  assert.equal(sim.here.id,'08211:1847')
  assert.equal(sim.here.platformCode,'1')
  assert.equal(sim.here.railRef,'1')
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)<.1)
  assert.ok(Math.cos(after.a-before.a)<-.999)
})

test('Schillerstraße and Heilbronn stop targets keep every scheduled door at the platform',()=>{
  const reviewed=new Set(['k40','k602',
    '08121:31002','08121:31001','08121:31003','08121:31004','08121:31501'])
  const visits=new Set()
  for(const line of lines)for(const ids of [line.stops,line.back]){
    if(!ids.some(id=>reviewed.has(id)))continue
    const service=makeService(ids,line.id,0,ids===line.back),track=new Track(service)
    const doors=doorCentersFor(service)
    for(const stop of service.stops.filter(s=>reviewed.has(s.id))){
      const label=line.id+' '+stop.name+' towards '+service.destination
      const profile=stationProfiles(track,stop,regionalVehicle(service)).active
      const target=stopTarget(track,stop),offset=target-stop.pos
      assert.equal(releaseAt(track,stop,target,doors,platformSide(track,stop)),(1<<doors.length)-1,label)
      const signal=platformSignalZ(profile)
      assert.ok(Math.abs(offset+(signal===null?profile.minZ+2:signal+stopBoardLead))<.01,label)
      assert.ok(vehicleLength(service)-offset<=profile.maxZ,label)
      visits.add(stop.id)
    }
  }
  assert.deepEqual(visits,reviewed)
})

test('Line 1 uses the mapped Sh 7 boards on the Nordstadt branch in both directions',()=>{
  const line=lines.find(item=>item.id==='1')
  const expected=[
    {mu:[12971882152,1627140145],k7003:[12971882177,12971882177],
      k5:[12972087003,12972087003],k8:[12972087004,12972087004],
      k12:[12972087008,12972087008],k7009:[12972087010,12972087010]},
    {mu:[4066395754,4066395754],k7003:[12971882179,12971882178],
      k5:[12972087002,12972087002],k8:[12972087005,12972087006],
      k12:[12972087007,12972087007],k7009:[12972087009,12972087009]}
  ]
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  for(const reverse of [false,true])for(const vehicle of ['5','1','S1']){
    const service=makeService(reverse?line.back:line.stops,'1',0,reverse)
    service.vehicle=vehicle
    const track=new Track(service),align=signalAlignment(track)
    for(const [id,pair] of Object.entries(expected[Number(reverse)])){
      const stop=service.stops.find(s=>s.id===id),sources=stopBoardSources(track,stop)
      assert.deepEqual([sources?.single?.id,sources?.coupled?.id],pair,id)
      const shortPair=vehicle==='1'&&id==='k7003'&&reverse
      const selected=vehicle==='5'||shortPair?sources.single:sources.coupled
      assert.ok(Math.abs(stopTarget(track,stop)-stop.pos-selected.offset)<.001,id)
      const board=sites.get(selected.id),frame=track.frame(stopTarget(track,stop)+stopBoardLead)
      assert.ok(Math.hypot(frame.x-board.axisX,frame.z-board.axisZ)<1.5,id)
      for(const source of sources.sites)assert.ok(align(sites.get(source.id))?.active,id+' '+source.id)
      if(vehicle==='1'&&id!=='mu'){
        const doors=doorCentersFor(service)
        assert.equal(releaseAt(track,stop,stopTarget(track,stop),doors,platformSide(track,stop)),
          (1<<doors.length)-1,id)
      }
    }
    const terminal=service.stops.find(s=>s.id==='k13')
    assert.equal(stopBoardSources(track,terminal),null)
    const profile=stationProfiles(track,terminal,false).active,signal=platformSignalZ(profile)
    assert.ok(Math.abs(stopBoardOffset(track,terminal)+(signal===null?profile.minZ+2:signal+stopBoardLead))<.001)
  }
})

test('Both Grashofstraße platforms reach the northbound 2T board and fit a coupled tram',()=>{
  const line=lines.find(item=>item.id==='1')
  const board=tramStopBoards.find(row=>row[0]===1627140145)
  for(const reverse of [false,true]){
    const service=makeService(reverse?line.back:line.stops,'1',0,reverse)
    service.vehicle='1'
    const track=new Track(service),stop=service.stops.find(s=>s.id==='mu')
    const profiles=stationProfiles(track,stop,false),target=stopTarget(track,stop)
    let mark=0,distance=Infinity
    for(let z=-140;z<=140;z+=.25){
      const frame=track.frame(stop.pos-z)
      const d=Math.hypot(frame.x-board[1]/100,frame.z-board[2]/100)
      if(d<distance){distance=d;mark=z}
    }
    assert.deepEqual(profiles.platforms.map(p=>p.ref).sort(),['3','4'])
    for(const platform of profiles.platforms){
      assert.ok(mark>=platform.minZ&&mark<=platform.maxZ,platform.ref+' reaches the 2T board')
      assert.ok(Math.abs((reverse?platform.maxZ:platform.minZ)-mark)<2.5,platform.ref+' starts or ends near the board')
    }
    const offset=target-stop.pos,doors=doorCentersFor(service)
    assert.ok(-offset>=profiles.active.minZ&&vehicleLength(service)-offset<=profiles.active.maxZ)
    assert.equal(releaseAt(track,stop,target,doors,platformSide(track,stop)),(1<<doors.length)-1)
    if(!reverse)for(const source of stopBoardSources(track,stop).sites){
      const z=-source.offset-stopBoardLead
      assert.ok(z>=profiles.active.minZ&&z<=profiles.active.maxZ,source.ref+' board is at the platform')
    }
  }
})

test('Mühlburger Tor and Tullastraße stop at the mapped point of their platform section',()=>{
  const rows=new Map([...tramStopBoards,...surfaceStopPositions].map(row=>[row[0],row]))
  const sites=new Map([...signalTiles().values()].flat().map(site=>[site.id,site]))
  // Line, direction, stop, platform, target node.
  for(const [key,reverse,id,code,node] of [
    ['2',false,'mu','1a',3170124330],['S1',true,'mu','1a',3170124330],
    ['S2 Hauptbahnhof - Messe',false,'mu','1a',3170124330],
    ['2',true,'mu','2a',1637996711],['S1',false,'mu','2a',1637996711],
    ['S5',true,'mu','1b',2287858756],['S5',false,'mu','2b',2287858751],
    ['1',false,'k7','1a',11255774184],['18',true,'k7','1a',11255774184],
    ['1',true,'k7','2a',4210719696],['5',true,'k7','2a',4210719696],
    ['S4',true,'k7','1b',1135823845],['S5',true,'k7','1b',1135823845],
    ['S4',false,'k7','2b',11255778574],['S5',false,'k7','2b',11255778574],
    ['S7',true,'k7','2b',11255778574],['S8',true,'k7','2b',11255778574],
    ['17',false,'k7n','3',11255774183],['S2',false,'k7n','3',11255774183],
    ['18',true,'k7n','4',3665155931],['S2',true,'k7n','4',3665155931],['5 Gleis 43',true,'k7n','4',3665155931]
  ]){
    const label=[key,reverse,id].join(' ')
    // Start next to the stop; long lines load only a part of their track.
    const index=lines.findIndex(line=>line.id===key),at=route(index,reverse).ids.indexOf(id)
    const sim=new Simulation(route(index,reverse,Math.max(0,at-1)),true)
    const stop=sim.service.stops[at],sources=stopBoardSources(sim.track,stop)
    assert.equal(stop.platformCode,code,label)
    assert.ok(stopTarget(sim.track,stop)+stopBoardLead+5<sim.track.finish,label+' stops on the track')
    const row=rows.get(node),board=row[6]==='sh7',target=stopTarget(sim.track,stop)
    const frame=sim.track.frame(target+(board?stopBoardLead:0))
    // The smoothed track can lie up to 2 m beside the mapped one, but not along it.
    const dx=row[1]/100-frame.x,dz=row[2]/100-frame.z
    assert.ok(Math.abs(dx*frame.b-dz*frame.c)<.1,label+' position along the track')
    assert.ok(Math.hypot(dx,dz)<2,label+' position')
    if(board)assert.ok(signalAlignment(sim.track)(sites.get(node))?.active,label+' visible board')
    else assert.ok(sources.ground.some(mark=>mark.id===node&&mark.lateral===0),label+' marking between its rails')
    const doors=doorCentersFor(sim.service)
    assert.equal(releaseAt(sim.track,stop,target,doors,platformSide(sim.track,stop)),(1<<doors.length)-1,label+' doors')
    const {active}=stationProfiles(sim.track,stop,regionalVehicle(sim.service))
    assert.ok(Math.abs(active.height(doors[0]+stop.pos-target)-(code.endsWith('b')?.62:.41))<.02,label+' section')
  }
})

test('Line 1 keeps its arrival position when turning at Neureut-Heide',()=>{
  const line=lines.find(item=>item.id==='1')
  const sim=new Simulation(makeService(line.stops,'1'),true)
  sim.current=sim.service.stops.length-1
  sim.s=stopTarget(sim.track,sim.here)
  const before=sim.track.frame(sim.s)
  sim.reverse()
  const after=sim.track.frame(sim.s)
  assert.equal(sim.here.id,'k13')
  assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<.1)
})
