import test from 'node:test'
import assert from 'node:assert/strict'
import { stations } from '../src/network/network.js'
import { alignedSurvey,boardingEdge,doorRelease,platformSide } from '../src/stations/regional/regional-platforms-data.js'
import { doorCentersFor } from '../src/vehicles/train.js'
import { unitDoorCentersFor } from '../src/vehicles/vehicle-layout.js'
import { stationLayout,stationName,boardCodes,planSide } from '../src/stations/regional/regional-platforms-layout.js'
import { timetableColumns } from '../src/stations/regional/regional-platforms-fixtures.js'
import { wayfindingMap } from '../src/stations/regional/regional-wayfinding-map.js'
import { route,lines,Track } from '../src/simulation/simulation.js'
import survey from '../src/data/regional-platforms-data.json' with {type:'json'}

const layouts=Object.entries(survey.stops).map(([id,s])=>[id,stationLayout(s)])
const fixtures=(p,k)=>p.fixtures.filter(([kind])=>kind===k)
const refList=p=>fixtures(p,'track').flatMap(([,,,o])=>[o.left,o.right].filter(Boolean))

test('Station signs cover each island and never send both arrows to the same track',()=>{
  let markers=new Set(),platforms=0,numbers=0
  for(const [id,s]of layouts){
    const name=stationName(stations[id])
    assert(name.trim()&&!/undefined|null|\s\s/.test(name),id)
    for(const p of s.platforms){
      platforms++
      const label=id+' '+p.osm
      assert(fixtures(p,'name').length,label)
      assert.deepEqual(new Set(refList(p)),new Set(p.refs),label)
      for(const [,,,o]of fixtures(p,'track')){
        numbers++
        assert(o.left||o.right,label)
        assert.notEqual(o.left,o.right,label)
      }
      for(const [,,,o]of fixtures(p,'display'))if(o?.ref)assert(p.refs.includes(o.ref),label)
      for(const [,,,o]of fixtures(p,'section')){
        assert.match(o.text,/^\d*[A-Z]$/,label)
        assert(!markers.has(o.osm),o.osm)
        markers.add(o.osm)
      }
    }
  }
  assert(platforms>=496&&numbers>=905)
  assert(markers.size>=131)
  assert(markers.has('n3327109597')&&markers.has('n4972686231'))
  assert.equal(stationName(stations.k90),'Karlsruhe Hbf')
  assert.equal(stationName(stations['08215:1551']),'Bretten Bf')
  assert.equal(stationName(stations['08215:1856']),'Bruchsal')
})

test('Every underground entrance has one sign and its transfers point to other platforms',()=>{
  let passages=0,transfers=0
  for(const [id,s]of layouts)for(const p of s.platforms){
    const boards=[...fixtures(p,'exit'),...fixtures(p,'exitRail')]
    for(const [j,flight]of (p.flights||[]).entries()){
      if(flight.forecourt||flight.bridge)continue
      passages++
      const choices=boards.filter(([,,,o])=>o.stair===j)
      assert.equal(choices.length,1,id+' '+p.osm+' stair '+j)
      const transfer=choices[0][3].transfer
      if(!transfer)continue
      transfers++
      const others=s.platforms.filter(q=>q!==p).flatMap(q=>q.refs.map(parseFloat))
      for(const part of transfer.split(', ')){
        const [start,end=start]=part.split('–').map(Number)
        for(let ref=start;ref<=end;ref++)assert(others.includes(ref),id+' '+ref)
      }
    }
  }
  // The stairs at Schloss Rüppurr lead up to a footbridge and do not count.
  assert(passages>=141&&transfers>=72)
})

test('The boarding edge prevails when timetable and switch disagree',()=>{
  const [a,b]=[{refs:[]},{refs:[]}]
  const station={platforms:[a,b]},stop={platformCode:'1',oppositeCode:'2'}
  const paired=boardCodes(station,stop,{platform:a})
  assert.equal(paired.ref(a),'1')
  assert.equal(paired.ref(b),'2')
  const rerouted=boardCodes(station,{...stop,railRef:'3'},{platform:a,ref:'5a'})
  assert.equal(rerouted.ref(a),'5a')
  assert.equal(rerouted.ref(b),'')
  assert(!rerouted.inactive(a,'5'))
  assert(rerouted.inactive(b,'5'))
  assert(rerouted.inactive(a,'3'))
})

test('Shared bus kerbs and opposite faces of a single rail release the correct doors',()=>{
  const expected={
    '08215:1132':{'1':'w193494491','2':'w193494489'},
    '08215:1408':{'1':'w404291913','2':'w404291890','3':'w404291896'},
    '08235:9558':{'1':'w819186416'}
  }
  const signs=new Set(['08215:31005','08215:32007'])
  const verified=new Set()
  for(let n=0;n<lines.length;n++)for(const back of [false,true]){
    const service=route(n,back)
    const stops=service.stops.filter(s=>expected[s.id]||signs.has(s.id))
    if(!stops.length)continue
    const track=new Track(service)
    for(const s of stops){
      if(s.index<track.low||s.index>track.high)continue
      const {platform,side,ref}=boardingEdge(track,s)
      const key=s.id+' '+s.platformCode
      if(signs.has(s.id)){
        const [p]=stationLayout(alignedSurvey(track,s)).platforms
        const f=track.frame(s.pos-16)
        const cross=f.c*Math.cos(p.yaw)-f.b*Math.sin(p.yaw)
        const face=side*cross<0?'right':'left'
        assert.equal(ref,s.railRef,key)
        for(const [,,,o]of fixtures(p,'track'))assert.equal(o[face],ref,key)
      }else{
        assert.equal(platform.osm,expected[s.id][s.platformCode],key)
        assert.equal(platformSide(track,s),side,key)
        const doors=unitDoorCentersFor(service)
        assert.equal(doorRelease(track,s,s.pos,doors,side),(1<<doors.length)-1,key)
        if(s.id==='08215:1132')assert.equal(side,1,key)
        if(s.id==='08215:1408'&&s.platformCode==='3')assert.equal(ref,'2',key)
      }
      verified.add(key)
    }
  }
  for(const [id,refs]of Object.entries(expected))for(const ref of Object.keys(refs))assert(verified.has(id+' '+ref))
  for(const id of signs)for(const ref of ['1','2'])assert(verified.has(id+' '+ref))
  assert(survey.stops['08215:1231'].platforms.some(p=>p.osm==='w289565553'&&p.edges.some(([,ref])=>ref==='4')))
})

test('Every regional run has a matching platform and only its boarding side can show the player',()=>{
  const visited=new Set()
  for(let i=0;i<lines.length;i++)for(const back of [false,true]){
    const service=route(i,back)
    for(const first of new Set([0,...service.stops.filter(s=>s.turnback).map(s=>s.index)])){
      const track=new Track(service,undefined,undefined,first)
      for(const stop of service.stops.slice(track.low,track.high+1)){
        const record=alignedSurvey(track,stop)
        if(!record)continue
        const edge=boardingEdge(track,stop)
        const s=stationLayout(record)
        const active={...edge,platform:s.platforms[record.platforms.indexOf(edge.platform)]}
        const key=service.id+' '+stop.id
        assert(active.platform,key)
        const codes=boardCodes(s,stop,active)
        assert.equal(codes.ref(active.platform),edge.ref||stop.railRef||stop.platformCode,key)
        for(const p of s.platforms){
          const ref=codes.ref(p)
          assert.equal(codes.inactive(p,ref),active.platform!==p,key)
          const displays=fixtures(p,'display')
          if(p===active.platform&&displays.length){
            assert(displays.some(([,,,o])=>!codes.inactive(p,o?.ref||ref)),key)
          }
          if(p!==active.platform&&p.refs.length)assert.equal(ref,p.refs.join(' / '),key)
        }
        visited.add(stop.id)
      }
    }
  }
  assert.equal(visited.size,layouts.length)
})

test('Printed plans include the real track sections, clear locator positions and no blank timetables',()=>{
  let maps=0,cases=0
  for(const [id,s]of layouts){
    const columns=timetableColumns(id)
    assert(columns.length<=2&&columns.every(([,rows])=>rows.length))
    if(columns.length&&(s.platforms.length<3||!s.platforms.some(p=>p.stairs?.length)))continue
    const plan=wayfindingMap(s,id,stationName(stations[id]))
    const {w,h}=plan.art
    maps++
    const refs=new Set(s.platforms.flatMap(p=>p.refs))
    assert.deepEqual(new Set(plan.tracks.map(q=>q.ref)),refs,id)
    for(const [i,{point:[x,y]}]of plan.tracks.entries()){
      assert(x>22&&x<w-22&&y>92&&y<h-91,id)
      for(const {point:[a,b]}of plan.tracks.slice(i+1)){
        assert(Math.abs(a-x)>42||Math.abs(b-y)>32,id)
      }
    }
    for(const p of s.platforms)for(const [,x,z]of fixtures(p,'timetable')){
      cases++
      assert.equal(Math.abs(planSide(p,x,z)),1)
      const [u,v]=plan.position(x,z)
      assert(Math.abs(u)<.48&&Math.abs(v)<.45,id)
    }
  }
  assert(maps>=18&&cases>=81)
})
