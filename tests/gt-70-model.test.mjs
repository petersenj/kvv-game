import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeTrain} from '../src/vehicles/train.js'
import {Batch,dispose} from '../src/rendering/geometry.js'
import {doorCentersFor,shortLengths,longLengths} from '../src/vehicles/vehicle-layout.js'
import {gt70Rows,gt70Seats,platformEnd} from '../src/vehicles/models/gt-70-salon.js'
import {surfaceDepth} from '../src/vehicles/models/gt-70-nose.js'
import {gt70Display,singleArm} from '../src/vehicles/models/gt-70-body.js'

function vehicle(id,traffic=false){
  const previous=globalThis.document
  globalThis.document={createElement(){
    const canvas={getContext:()=>new Proxy({canvas},{get:(target,key)=>target[key]??(()=>{}),set:()=>true})}
    return canvas
  }}
  const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
  try{return {mat,train:makeTrain(mat,{id,destination:'Karlsruhe'},traffic)}}
  finally{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  }
}
const highest=(car,mat)=>{
  let top=0
  car.traverse(child=>{
    if(!child.isMesh||child.material!==mat.main)return
    child.geometry.computeBoundingBox()
    top=Math.max(top,child.geometry.boundingBox.max.y)
  })
  return top
}

test('GT6 has 88 seats and GT8 has 123 seats including the folding seats',()=>{
  assert.equal(gt70Seats(3),88)
  assert.equal(gt70Seats(5),123)
})

test('GT seat rows stay inside their section and leave the doorways and platform steps free',()=>{
  for(const [id,lengths] of [['5',shortLengths],['2',longLengths]]){
    const doors=doorCentersFor({id})
    let start=0
    for(const [i,rows] of gt70Rows(lengths.length).entries()){
      const len=lengths[i],local=doors.filter(z=>z>start&&z<start+len).map(z=>z-start)
      for(const [side,z,facing] of rows){
        const lo=Math.min(z-facing*.33,z+facing*.25),hi=Math.max(z-facing*.33,z+facing*.25)
        assert.ok(lo>.05&&hi<len-.05,`${id} section ${i}, z=${z}`)
        if(side>0)for(const door of local)
          assert.ok(hi<door-.72||lo>door+.72,`${id} section ${i}, door ${door}, z=${z}`)
        const edge=i===0?platformEnd:i===lengths.length-1?len-platformEnd:null
        if(edge!==null)assert.ok(hi<=edge+.01||lo>=edge-.01,`${id} step in section ${i}, z=${z}`)
      }
      for(const side of [-1,1]){
        const at=rows.filter(row=>row[0]===side).sort((a,b)=>a[1]-b[1])
        for(let j=1;j<at.length;j++)assert.ok(at[j][1]-at[j-1][1]>.65,`${id} section ${i}, row ${j}`)
      }
      start+=len+.6
    }
  }
})

test('GT pantograph stands on the short section behind the front section only',()=>{
  for(const [id,sections] of [['5',[1]],['1',[1,4]],['2',[1]]])for(const traffic of [false,true]){
    const {train,mat}=vehicle(id,traffic)
    const raised=train.cars.flatMap((car,i)=>highest(car,mat)>4?[i]:[])
    assert.deepEqual(raised,sections,`${id}, traffic=${traffic}`)
    dispose(train.group)
  }
})

test('GT has one exterior mirror, next to the driver\'s door on the right',()=>{
  for(const id of ['5','2'])for(const traffic of [false,true]){
    const {train,mat}=vehicle(id,traffic)
    for(const [i,car] of train.cars.entries()){
      const reach=[0,0]
      car.traverse(child=>{
        if(!child.isMesh||child.material!==mat.main)return
        const p=child.geometry.attributes.position
        for(let j=0;j<p.count;j++){
          reach[0]=Math.min(reach[0],p.getX(j));reach[1]=Math.max(reach[1],p.getX(j))
        }
      })
      assert.ok(reach[0]>-1.4,`${id} left side of section ${i}`)
      assert.equal(reach[1]>1.45,i===0,`${id} right side of section ${i}`)
    }
    dispose(train.group)
  }
})

test('GT side displays sit in the yellow band above the windows',()=>{
  assert.ok(Math.abs(gt70Display(0,12.793,1,[6.7,10.96])-8.83)<1e-9)
  assert.equal(gt70Display(1,2.9,1,[]),null)
  for(const [id,count] of [['5',4],['2',6]])for(const traffic of [false,true]){
    const {train}=vehicle(id,traffic)
    let found=0
    for(const car of train.cars)for(const child of car.children){
      const p=child.isMesh&&child.material.map&&child.geometry.attributes.position
      if(!p)continue
      for(let i=0;i<p.count;i+=4){
        if(Math.abs(Math.abs(p.getX(i))-1.338)>1e-6)continue
        found++
        assert.ok(p.getY(i)>2.6&&p.getY(i+2)<3.05)
      }
    }
    assert.equal(found,count,`${id}, traffic=${traffic}`)
    dispose(train.group)
  }
})

test('GT rear section has no LED display and its last row faces the rear',()=>{
  for(const [id,lengths] of [['5',shortLengths],['2',longLengths]]){
    const last=Math.max(...gt70Rows(lengths.length).at(-1).map(row=>row[1]))
    const row=gt70Rows(lengths.length).at(-1).filter(([,z])=>z===last)
    assert.deepEqual(row.map(([side,,facing])=>[side,facing]),[[-1,1],[1,1]])
    const {train}=vehicle(id)
    // Interior displays are the only signs centred on the aisle at this height.
    const shown=train.cars.map(car=>car.children.some(child=>{
      const p=child.isMesh&&child.material.map&&child.geometry.attributes.position
      if(!p)return false
      for(let i=0;i<p.count;i+=4)if(Math.abs(p.getX(i)+p.getX(i+1))<1e-6&&p.getY(i)>2.5&&p.getY(i+2)<2.65&&
        p.getZ(i)>.5&&p.getZ(i)<lengths[train.cars.indexOf(car)]-.02)return true
      return false
    }))
    assert.equal(shown[0],true)
    assert.equal(shown.at(-1),false,id)
    dispose(train.group)
  }
})

test('GT passenger camera sits sideways in the rear section and pans to both ends',()=>{
  for(const [id,section,side] of [['5',2,-1],['1',2,-1],['2',4,1]]){
    const {train,mat}=vehicle(id),cam=new T.PerspectiveCamera()
    train.group.position.set(40,2,-90);train.group.rotation.y=.6
    train.rideCamera(cam)
    const car=train.cars[section],local=car.worldToLocal(cam.position.clone())
    assert.equal(mat.passengerCar,car)
    assert.ok(local.x*side>.6&&local.x*side<1,id)
    // The GT8 seat is next to the last door.
    if(id==='2')assert.ok(Math.abs(local.z-6.093)<1.5)
    // Dragging to the right turns the view to the left.
    const [front,rear]=side<0?[...train.panRange].reverse():train.panRange
    const towards=pan=>{
      train.rideCamera(cam)
      cam.rotateY(pan)
      return cam.getWorldDirection(new T.Vector3()).applyQuaternion(car.getWorldQuaternion(new T.Quaternion()).invert())
    }
    // The initial view crosses the aisle and leads towards the front.
    assert.ok(towards(0).x*side<-.5&&towards(0).z<-.5,id)
    assert.ok(towards(front).z<-.99,id)
    assert.ok(towards(rear).z>.99,id)
    for(const pan of [front,side*.7,rear])assert.ok(Math.abs(towards(pan).y)<1e-6,id)
    dispose(train.group)
  }
})

test('GT destination displays hang behind the glass at both ends',()=>{
  for(const id of ['5','2'])for(const traffic of [false,true]){
    const {train}=vehicle(id,traffic),displays=[]
    train.group.traverse(o=>{if(o.name==='Zielanzeige')displays.push(o)})
    assert.equal(displays.length,2,`${id}, traffic=${traffic}`)
    for(const display of displays){
      // Opaque, so it is drawn before the transparent pane.
      assert.equal(display.material.transparent,false)
      assert.equal(display.renderOrder,0)
      const p=display.geometry.attributes.position
      for(let i=0;i<p.count;i++)assert.ok(p.getZ(i)-surfaceDepth(p.getX(i),p.getY(i))>.04)
    }
    dispose(train.group)
  }
})

// The detailed ET 2010 needs about 155,000 triangles and 142,000 vertices,
// or 23,000 of each in traffic. The GT models stay well below that.
test('GT models stay within their triangle, vertex and draw call budgets',()=>{
  for(const [id,traffic,triangles,vertices,calls] of [
    ['5',false,80000,79000,60],['5',true,12500,15000,20],
    ['2',false,95000,102000,77],['2',true,14500,18000,26]
  ]){
    const {train}=vehicle(id,traffic),geometries=new Set()
    let t=0,v=0,n=0
    train.group.traverse(child=>{
      if(child.isMesh||child.isSprite)n++
      if(!child.isMesh)return
      t+=child.geometry.index.count/3
      if(!geometries.has(child.geometry))v+=child.geometry.attributes.position.count
      geometries.add(child.geometry)
    })
    assert.ok(t<=triangles&&v<=vertices&&n<=calls,`${id}, traffic=${traffic}: ${t} triangles, ${v} vertices, ${n} calls`)
    dispose(train.group)
  }
})

test('GT pantograph lower arm rises above the roof to meet the upper arms',()=>{
  for(const simple of [false,true]){
    const b=new Batch(),top=3.26
    singleArm(b,top,simple)
    for(let i=0;i<b.p.length;i+=3){
      assert.ok(b.p[i+1]>=top-.05,`simple=${simple}: y=${b.p[i+1]} dips below roof`)
      assert.ok(b.p[i+2]>=0&&b.p[i+2]<=3,`simple=${simple}: z=${b.p[i+2]} outside section`)
    }
  }
})

test('GT body panels close the joints up to a narrow gap and stay clear of each other',()=>{
  for(const [id,lengths] of [['5',shortLengths],['2',longLengths]])for(const traffic of [false,true]){
    const {train,mat}=vehicle(id,traffic)
    const reach=(car,side,z,y=.9)=>new T.Raycaster(new T.Vector3(side*3,y,z),new T.Vector3(-side,0,0),0,1.72)
      .intersectObjects(car.children.filter(child=>child.isMesh&&child.material===mat.main),false).length>0
    mat.main.side=T.DoubleSide
    for(const [i,car] of train.cars.entries())for(const side of [-1,1]){
      const before=i>0,after=i<train.cars.length-1,len=lengths[i]
      const context=`${id} section ${i}, side ${side}, traffic=${traffic}`
      if(before)assert.ok(reach(car,side,-.2)&&!reach(car,side,-.3),context)
      if(after)assert.ok(reach(car,side,len+.2)&&!reach(car,side,len+.3),context)
    }
    dispose(train.group)
  }
})
