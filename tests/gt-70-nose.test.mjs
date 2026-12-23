import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch,dispose} from '../src/rendering/geometry.js'
import {gt70Front,gt70Wiper,surfaceDepth} from '../src/vehicles/models/gt-70-nose.js'

function nose(tail,traffic){
  const previous=globalThis.document
  globalThis.document={createElement(){
    const canvas={text:[],getContext(){
      return {canvas,transform(){},beginPath(){},moveTo(){},lineTo(){},fill(){},
        fillText(text){canvas.text.push([text,this.fillStyle])}}
    }}
    return canvas
  }}
  const group=new T.Group(),body=new Batch(),glass=new Batch()
  const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),
    glazing:new T.MeshBasicMaterial({side:T.DoubleSide}),flare:new T.Texture()}
  try{
    gt70Front(body,glass,group,mat,new T.Texture(),'238',tail,traffic,()=>{})
    body.mesh(mat.main,group)
    glass.mesh(mat.glazing,group)
  }finally{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  }
  group.updateMatrixWorld(true)
  const hit=(x,y,material)=>{
    const meshes=group.children.filter(child=>child.isMesh&&child.material===material)
    return new T.Raycaster(new T.Vector3(x,y,-1),new T.Vector3(0,0,1),0,1.8)
      .intersectObjects(meshes)[0]
  }
  return {group,mat,hit}
}

test('GT windscreen and projecting bumper curve across the front with recessed lamps',()=>{
  for(const tail of [false,true])for(const traffic of [false,true]){
    const {group,mat,hit}=nose(tail,traffic)
    const centre=hit(0,2,mat.glazing),edge=hit(.75,2,mat.glazing)
    assert.ok(centre&&edge)
    assert.ok(edge.point.z-centre.point.z>.03)
    const lip=hit(.90,1.10,mat.main),lamp=hit(.90,.98,mat.main)
    assert.ok(lip&&lamp)
    assert.ok(lamp.point.z-lip.point.z>.035)
    if(!tail){
      const band=hit(.4,.30,mat.main)
      assert.ok(band)
      const tone=band.object.geometry.attributes.tone,vertex=band.face.a
      for(const [actual,expected] of [[tone.getX(vertex),0xc2/255],[tone.getY(vertex),0x1b/255],[tone.getZ(vertex),0x24/255]])
        assert.ok(Math.abs(actual-expected)<.001)
    }
    dispose(group)
  }
})

test('GT lower bumper projects beneath the lights and curves across its wider face',()=>{
  for(const traffic of [false,true]){
    const {group,mat,hit}=nose(false,traffic)
    const centre=hit(0,.60,mat.main),left=hit(-.9,.60,mat.main),right=hit(.9,.60,mat.main)
    const outerLeft=hit(-1.12,.60,mat.main),outerRight=hit(1.12,.60,mat.main)
    const upper=hit(0,1.10,mat.main),skirt=hit(0,.30,mat.main)
    assert.ok(centre&&left&&right&&outerLeft&&outerRight&&upper&&skirt)
    assert.ok(centre.point.z<upper.point.z-.035)
    assert.ok(skirt.point.z<.015)
    assert.ok(left.point.z-centre.point.z>.06)
    assert.ok(Math.abs(left.point.z-right.point.z)<.001)
    assert.ok(outerLeft.point.z-left.point.z>.12&&outerRight.point.z-right.point.z>.12,'bevelled ends')
    dispose(group)
  }
})

test('GT red band widens from the nose onto both sides',()=>{
  for(const tail of [false,true])for(const traffic of [false,true]){
    const {group,mat,hit}=nose(tail,traffic)
    if(!tail){
      const front=hit(.75,.55,mat.main)
      const tone=front.object.geometry.attributes.tone,i=front.face.a
      assert.ok(Math.abs(tone.getX(i)-1)<.001&&Math.abs(tone.getY(i)-0xbd/255)<.001)
    }
    const body=group.children.find(child=>child.isMesh&&child.material===mat.main)
    for(const side of [-1,1]){
      const edge=new T.Raycaster(new T.Vector3(side*3,.55,.99),new T.Vector3(-side,0,0),0,1.9)
        .intersectObject(body)[0]
      assert.ok(edge)
      const tone=body.geometry.attributes.tone,i=edge.face.a
      assert.ok(Math.abs(tone.getX(i)-0xc2/255)<.001&&Math.abs(tone.getY(i)-0x1b/255)<.001)
    }
    dispose(group)
  }
})

test('GT rear has an exposed coupler and passenger seats instead of a cab and lower bumper',()=>{
  for(const traffic of [false,true]){
    const {group,mat,hit}=nose(true,traffic)
    const coupler=hit(0,.60,mat.main),recess=hit(.8,.55,mat.main)
    assert.ok(coupler&&recess)
    assert.ok(coupler.point.z<-.4)
    assert.ok(recess.point.z>.3)
    assert.equal(hit(0,2,mat.main),undefined)
    const body=group.children.find(child=>child.isMesh&&child.material===mat.main)
    const tone=body.geometry.attributes.tone
    for(const side of [-1,1])for(const z of [.78,1.25]){
      const seat=new T.Raycaster(new T.Vector3(0,1.30,z),new T.Vector3(side,0,0),0,1.25)
        .intersectObject(body)[0]
      assert.ok(seat,`rear seat at ${side}, ${z}, traffic=${traffic}`)
      const vertex=seat.face.a
      for(const [actual,expected] of [[tone.getX(vertex),0xb5/255],[tone.getY(vertex),0x26/255],[tone.getZ(vertex),0x30/255]])
        assert.ok(Math.abs(actual-expected)<.001,`seat faces aisle at ${side}, ${z}`)
    }
    dispose(group)
  }
})

test('GT front markings put the dark VBK logo on the bumper and white number on the red band',()=>{
  const {group,mat,hit}=nose(false,true)
  const markings=group.children.filter(child=>child.isMesh&&child.material.map?.image?.text)
  const logo=markings.find(mesh=>mesh.material.map.image.text.some(([text])=>text==='VBK'))
  const number=markings.find(mesh=>mesh.material.map.image.text.some(([text])=>text==='238'))
  assert.equal(logo.material.map.image.text[0][1],'#202b34')
  assert.equal(number.material.map.image.text[0][1],'#f8f8f6')
  logo.geometry.computeBoundingBox()
  number.geometry.computeBoundingBox()
  assert.ok(logo.geometry.boundingBox.min.y>.89)
  assert.ok(number.geometry.boundingBox.max.y<.40)
  assert.ok(number.geometry.boundingBox.max.x<-.7)
  const position=number.geometry.attributes.position
  for(const i of [0,Math.floor(position.count/2),position.count-1]){
    const surface=hit(position.getX(i),position.getY(i),mat.main)
    assert.ok(surface)
    const offset=surface.point.z-position.getZ(i)
    assert.ok(offset>.01&&offset<.03)
  }
  dispose(group)
})

test('GT rear retains the VBK logo and shows the dark number on the yellow lamp bumper',()=>{
  for(const traffic of [false,true]){
    const {group,mat,hit}=nose(true,traffic)
    const markings=group.children.filter(child=>child.isMesh&&child.material.map?.image?.text)
    const logo=markings.find(mesh=>mesh.material.map.image.text.some(([text])=>text==='VBK'))
    const number=markings.find(mesh=>mesh.material.map.image.text.some(([text])=>text==='238'))
    assert.equal(logo.material.map.image.text[0][1],'#202b34')
    assert.equal(number.material.map.image.text[0][1],'#202b34')
    const positions=number.geometry.attributes.position
    for(const i of [0,Math.floor(positions.count/2),positions.count-1]){
      const x=positions.getX(i),y=positions.getY(i),surface=hit(x,y,mat.main)
      assert.ok(y>.70&&y<.89&&x<-.7&&surface)
      const offset=surface.point.z-positions.getZ(i)
      assert.ok(offset>.01&&offset<.03)
    }
    dispose(group)
  }
})

test('GT wiper follows the curved windscreen and returns to rest',()=>{
  const car=new T.Group(),mat={main:new T.MeshBasicMaterial()}
  const wipe=gt70Wiper(car,mat),position=car.children[0].geometry.attributes.position
  const rest=position.array.slice()
  wipe(1)
  assert.notDeepEqual(position.array,rest)
  assert.ok(position.array.every(Number.isFinite))
  for(let i=0;i<rest.length;i+=3){
    const [x,y,z]=rest.slice(i,i+3),u=position.getX(i/3),v=position.getY(i/3)
    if(y>=1.17&&v>=1.17)
      assert.ok(Math.abs(position.getZ(i/3)-z-surfaceDepth(u,v)+surfaceDepth(x,y))<.00001)
  }
  wipe(0)
  assert.deepEqual(position.array,rest)
  dispose(car)
})

test('GT ends taper in plan and lean back progressively above the bumper',()=>{
  for(const tail of [false,true])for(const traffic of [false,true]){
    const {group,mat,hit}=nose(tail,traffic)
    const body=group.children.find(child=>child.isMesh&&child.material===mat.main)
    const width=(side,z,y=.9)=>Math.abs(new T.Raycaster(new T.Vector3(side*3,y,z),new T.Vector3(-side,0,0),0,2.5)
      .intersectObject(body)[0].point.x)
    for(const side of [-1,1]){
      const [front,middle,back]=[.3,.65,1.04].map(z=>width(side,z))
      assert.ok(front<middle-.03&&middle<back-.02&&back-front>.12,`${front}, ${middle}, ${back}`)
      assert.ok(Math.abs(back-1.308)<.01,'flush with the body side')
    }
    const [low,centre,high]=[1.6,2.1,2.6].map(y=>hit(.5,y,mat.glazing).point.z)
    assert.ok(high-centre>1.5*(centre-low),'the lean increases towards the roof')
    assert.ok(hit(0,1.12,mat.main).point.z<low-.15,'the bumper projects in front of the glass')
    dispose(group)
  }
})
