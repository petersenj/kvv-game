import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch} from '../src/rendering/geometry.js'
import {passenger,writePose,seatedRider,crowd,plannedDoorPositions} from '../src/passengers/passengers.js'
import {lines,route,Simulation} from '../src/simulation/simulation.js'
import {stopTarget} from '../src/simulation/boarding.js'
import {doorCentersFor,getDoorOffsets} from '../src/vehicles/train.js'
import {unitDoorCentersFor} from '../src/vehicles/vehicle-layout.js'
import {platformSide} from '../src/stations/regional/regional-platforms-data.js'

function pose(model,settings={}){
  const person={model,offset:0,scale:1,floor:0,contact:new Float32Array(8),...settings}
  const vertices=new Float32Array(model.position.length)
  const attrs={position:{array:vertices},normal:{array:new Float32Array(vertices.length)}}
  const move=(...args)=>writePose(person,attrs,...args)
  const feet=()=>{
    let start=0
    const shoes=[]
    for(const {part,end} of model.sections){
      if(part==='shoe'){
        let sole=Infinity
        for(let i=start+1;i<end;i+=3)sole=Math.min(sole,vertices[i])
        shoes.push(sole)
      }
      start=end
    }
    return shoes
  }
  return {person,vertices,move,feet}
}

test('Both thighs meet the seat and both soles meet the floor on each bench type',()=>{
  for(const seat of [.404,.446,.4885,.4935])for(let k=0;k<12;k++){
    const model=passenger(k,'sitting',false,seat)
    const {move,vertices,feet}=pose(model)
    move(0,0,0)
    const contacts=[Infinity,Infinity]
    for(let i=0;i<model.upper;i+=3){
      const x=vertices[i],y=vertices[i+1],side=vertices[i+2]<0?0:1
      if(x>=-.29&&x<=.1)contacts[side]=Math.min(contacts[side],y)
    }
    for(const height of contacts)assert.ok(Math.abs(height-seat)<.006,`${k}: seat ${seat}, contact ${height}`)
    for(const height of feet())assert.ok(height>=0&&height<.004)
  }
})

test('Idle gestures keep both soles still and preserve each cached template',()=>{
  for(const kind of ['idle','phone','sitting']){
    const model=passenger(8,kind)
    const {move,vertices}=pose(model)
    const original=model.position.slice()
    move(3,5,-.4)
    const before=vertices.slice()
    move(3,5,-.4,0,0,1.9)
    assert.deepEqual(before.subarray(0,model.upper),vertices.subarray(0,model.upper))
    assert.notDeepEqual(before.subarray(model.upper),vertices.subarray(model.upper))
    assert.deepEqual(model.position,original)
  }
})

test('Boarding can put one foot on the sill and one on the platform',()=>{
  for(const floor of [.43,.63])for(const platform of [.22,.375,.63,.76]){
    for(const yaw of [0,Math.PI]){
      const model=passenger(5,'walking')
      const layout={floor,project:(x,z,yaw)=>({x,z,yaw,y:platform-.375,rise:0})}
      const {move,feet,vertices}=pose(model,{layout,floor:.375,action:{door:{x:.08}}})
      move(1.46,0,yaw,0,1)
      const [left,right]=feet()
      const a=yaw===0?platform:floor,b=yaw===0?floor:platform
      assert.ok(Math.abs(left-a-.003)<1e-5,`${left} at ${a}`)
      assert.ok(Math.abs(right-b-.003)<1e-5,`${right} at ${b}`)
      for(let j=0;j<=16;j++){
        move(1.46+(j-8)*.1,0,yaw,j*.65,1)
        assert.ok(vertices.every(Number.isFinite))
        assert.ok(Math.min(...feet())>Math.min(platform,floor)-.001)
      }
    }
  }
})

test('Carriage passengers stay within the window lining and clear the seat back',()=>{
  for(let k=0;k<12;k++)for(const d of [-1,1]){
    const b=new Batch()
    seatedRider(b,d*.982,0,d*Math.PI/2,k)
    for(let j=0;j<b.p.length;j+=3){
      assert.ok(Math.abs(b.p[j])<1.225)
      assert.ok(b.p[j+1]>=.43)
      assert.ok(b.p[j+2]*d>-.114)
    }
  }
})

test('A station shares one mesh for people and one for the contact shadows, through boarding and LOD changes',()=>{
  const root=new T.Group()
  const update=crowd(root,{shadow:null},{id:'test',index:0,surface:true,pos:0},[5.2,14.8],[{x:6.7,z:4.3,dir:1}])
  const [people,shadows]=root.children
  assert.equal(root.children.length,2)
  assert.ok(shadows.isInstancedMesh)
  const detail=people.geometry.drawRange.count
  const matrices=shadows.instanceMatrix.array.slice()
  update({s:0,time:.2,doors:1,doorMode:'open',dwell:2.5})
  assert.notDeepEqual(shadows.instanceMatrix.array,matrices)
  assert.ok(shadows.instanceMatrix.array.every(Number.isFinite))
  update({s:-114,time:1})
  assert.ok(people.geometry.drawRange.count<detail/2)
  update({s:240,time:2})
  assert.ok(root.children.every(child=>!child.visible))
})

test('Boarding passengers wait at the planned doors without sliding when doors open',()=>{
  for(const [line,vehicles,ids] of [
    ['S2',['S2','2','5'],['k206','08215:210','k231','08215:32704']],
    ['S1',['S1','S12'],['08215:1124','08215:1122','08215:1131','k1115']],
    ['1',['5','2','S12','6','ET2010'],['go','du','kr','ka','eu']],
    ['S1',['2','6','ET2010'],['py','et','ko']],
    ['3',['3','6'],['k3']]
  ])for(const reverse of [false,true])for(const vehicle of vehicles){
    const sim=new Simulation({...route(lines.findIndex(item=>item.id===line),reverse),vehicle})
    for(const id of ids){
      const stop=sim.service.stops.find(s=>s.id===id)
      const side=platformSide(sim.track,stop)
      const doorOffsets=(track,s)=>getDoorOffsets(track,s,side).map(door=>({...door,x:door.x*side}))
      const planned=plannedDoorPositions(sim.track,stop,doorOffsets)
      const centers=doorCentersFor(sim.service)
      const target=stopTarget(sim.track,stop)
      for(const error of [0,-6,6]){
        const samples=[]
        const bounds={minZ:-100,maxZ:100,edge:1.425,outer:5,width:3.575,
          clear:()=>false,obstacles:[],access:[],columns:[]}
        const layout={single:true,filteredDoors:true,bounds:()=>bounds,at:x=>x,doorOffsets,doorPositions:planned,
          project:(x,z,yaw=0)=>{if(x>2.7)samples.push(z);return {x,z,y:0,yaw}}}
        const root=new T.Group()
        const update=crowd(root,{shadow:null},stop,centers,[],layout)
        const perUnit=unitDoorCentersFor(sim.service).length
        const waiting=centers.flatMap((_,i)=>i%perUnit===1||perUnit===4&&i%perUnit===3?
          [planned[i]+1.04]:[])
        for(const z of waiting)assert.ok(samples.some(v=>Math.abs(v-z)<1e-4),id+' initial position')
        samples.length=0
        sim.current=stop.index;sim.s=target+error;sim.v=0
        sim.doorMode='opening';sim.doors=0;sim.dwell=3.5
        update(sim)
        sim.doors=.5
        update(sim)
        for(const z of waiting)assert.ok(samples.some(v=>Math.abs(v-z)<1e-4),id+' opening position')
        assert.ok(samples.every(v=>waiting.some(z=>Math.abs(v-z)<1e-4)),id+' passengers moved before boarding')
        for(const child of root.children){child.geometry.dispose();if(child.material!==undefined)child.material?.dispose()}
      }
    }
  }
})

test('Filtered regional doors keep their original position within each unit',()=>{
  const indices=[0,1,3,4,5,6,8,9],centers=indices.map(i=>i*10),samples=[]
  const root=new T.Group()
  crowd(root,{shadow:null},{id:'filtered',index:0,surface:true,pos:0},centers,[],{
    single:true,doorPositions:centers,doorIndices:indices,unitDoors:5,
    project:(x,z,yaw=0)=>{if(x>2.7)samples.push(z);return {x,z,y:0,yaw}}
  })
  for(const z of [11.04,61.04])assert.ok(samples.some(v=>Math.abs(v-z)<1e-4))
  for(const z of [31.04,81.04])assert.ok(!samples.some(v=>Math.abs(v-z)<1e-4))
  for(const child of root.children){child.geometry.dispose();child.material?.dispose()}
})

test('A supporting shoe stays planted throughout a stride while the other one lifts',()=>{
  const {move,feet,person}=pose(passenger(1,'walking'),{action:{},layout:{}})
  let start,clearance=0
  for(let i=0;i<=12;i++){
    move(3-.568*i/12,.75,0,Math.PI*i/12,1)
    const [moving,planted]=feet()
    start??=person.contact[4]
    assert.ok(Math.abs(start-person.contact[4])<1e-5)
    assert.ok(Math.abs(planted-.003)<1e-5)
    clearance=Math.max(clearance,moving-planted)
  }
  assert.ok(clearance>.05)
})

test('Boarding passengers reach the actual door before crossing the sill',()=>{
  for(const error of [-6,6]){
    const root=new T.Group(),samples=[]
    const stop={id:'sill',index:0,surface:true,pos:0}
    const layout={single:true,minZ:-100,maxZ:100,doorIndices:[1],unitDoors:4,
      doorOffsets:()=>[{x:.08,z:10}],
      project:(x,z,yaw=0)=>{if(x>1.17&&x<1.285+.08)samples.push(z);return {x,z,y:0,yaw}}}
    const update=crowd(root,{shadow:null},stop,[10],[],layout)
    samples.length=0
    for(let i=0;i<100;i++){
      update({time:i/30,s:error,free:false,doorMode:'open',doors:1,dwell:3.5-i/30})
    }
    assert.ok(samples.length>0)
    for(const z of samples)assert.ok(Math.abs(z-(10-error))<1e-5,'sill at '+z)
    for(const child of root.children){child.geometry.dispose();child.material?.dispose()}
  }
})

test('Passengers walk to an open door at an even pace when a tram stops off its board',()=>{
  const centers=[0,7,14,21]
  for(const error of [-6,-3,0,4]){
    const root=new T.Group(),stop={id:'near',index:0,surface:true,pos:0}
    let path=[],last,inside=0
    const layout={single:true,minZ:-100,maxZ:100,unitDoors:4,doorOffsets:()=>centers.map(z=>({x:0,z})),
      project:(x,z,yaw=0)=>{path.push([x,z]);return {x,z,y:0,yaw}}}
    const update=crowd(root,{shadow:null},stop,centers,[],layout)
    for(let i=0;i<=110;i++){
      path=[]
      update({time:0,s:error,free:false,doorMode:'open',doors:1,doorMask:15,dwell:Math.max(0,3.5-i/30)})
      for(const [x,z] of path){
        if(x>1.1&&x<1.28)assert.ok(centers.some(c=>Math.abs(z-(c-error))<.05),`${error}: door at ${z}`)
        if(x<0)inside++
        // 3.3 m/s at most. Drifting passengers reached 8 m/s.
        if(last)assert.ok(last.some(([u,v])=>Math.hypot(x-u,z-v)<.11),`${error}: jump at ${x} ${z}`)
      }
      if(path.length)last=path
    }
    assert.ok(inside>0)
    for(const child of root.children){child.geometry.dispose();child.material?.dispose()}
  }
})
