import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch} from '../src/rendering/geometry.js'
import {passenger,writePose,seatedRider,crowd} from '../src/passengers/passengers.js'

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
