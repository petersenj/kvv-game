import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makeTrain} from '../src/vehicles/train.js'
import {dispose} from '../src/rendering/geometry.js'
import {Simulation,lines,route} from '../src/simulation/simulation.js'
import {stopTarget} from '../src/simulation/boarding.js'
import {counterFits,vehicleLength,doorCentersFor,shortLengths,shortLength,longLengths,longLength,longPitch} from '../src/vehicles/vehicle-layout.js'
import {canWalk} from '../src/simulation/walk.js'
import {vehicleDrawing} from '../src/ui/wayfinding.js'
import {coverHalf,coverInset,face} from '../src/vehicles/models/gt8-100c-2s.js'
import {gt70Wiper} from '../src/vehicles/models/gt-70-nose.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'

function approach(id,stop,remaining,free=true,reverse=false){
  const sim=new Simulation(route(lines.findIndex(l=>l.id===id),reverse),free)
  const i=sim.service.stops.findIndex(s=>s.id===stop)
  assert.ok(i>0,stop)
  sim.current=i-1
  sim.s=sim.next.pos-remaining
  sim.doors=0
  sim.doorMode='closed'
  return sim
}

// The distance counts from where the front should halt, not from the platform.
function early(stop,remaining,free){
  const sim=approach('1',stop,0,free)
  sim.s=sim.stopTarget(sim.next)-remaining
  return sim
}

test('Free driving allows a 15 m early stop with only the doors beside the kerb',()=>{
  const sim=early('k19',15)
  const pos=sim.s
  sim.toggleDoors()
  assert.equal(sim.s,pos)
  assert.equal(sim.here.id,'k19')
  assert.equal(sim.doorMode,'opening')
  sim.doors=1
  sim.doorMode='open'
  assert.equal(sim.doorMask,0b00111111)
  assert.ok(sim.partialRelease)
  assert.ok(canWalk(sim))
  sim.doorMode='closed'
  sim.doors=0
  sim.toggleDoors()
  assert.equal(sim.doorMode,'opening')
  assert.equal(sim.s,pos)
  for(const [distance,free,v] of [[15.01,true,0],[8,false,0],[-7.01,true,0],[15,true,.1]]){
    const outside=early('k19',distance,free)
    outside.v=v
    outside.toggleDoors()
    assert.equal(outside.doorMode,'closed')
  }
})

test('S5 releases both units on a long platform and only aligned doors at Badallee',()=>{
  for(const [stop,offset,mask] of [['07334:1731',15,255],['07334:1739',0,15],['07334:1739',15,3]]){
    const sim=approach('S5',stop,offset)
    sim.toggleDoors()
    assert.equal(sim.doorMode,'opening')
    sim.doors=1
    assert.equal(sim.doorMask,mask)
    assert.equal(sim.partialRelease,mask!==255)
  }
  const short=approach('S4','08125:1565',15)
  const pos=short.s
  short.toggleDoors()
  assert.equal(short.doorMode,'closed')
  assert.equal(short.next.id,'08125:1565')
  assert.equal(short.s,pos)
})

test('The opposing train needs double track and a valid route under its rear unit',()=>{
  const track={route:{stops:[{pos:0},{pos:200}]},low:0,high:1,singleAt:s=>s>=60&&s<=66}
  assert.ok(counterFits(track,0,37))
  assert.ok(!counterFits(track,0,75.3))
  assert.ok(!counterFits(track,125,75.3))
  assert.ok(counterFits(track,100,75.3))
})

// Only the display canvases need a DOM. Use real meshes, transforms and door drives.
function vehicle(id,mat,traffic=false){
  const prev=globalThis.document
  globalThis.document={createElement(){
    const canvas={text:[],getContext:()=>({canvas,save(){},restore(){},fillRect(){},fillText(text){canvas.text.push(text)},transform(){},
      beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},fill(){},arc(){}})}
    return canvas
  }}
  try{return makeTrain(mat,{id,destination:'Karlsruhe'},traffic)}
  finally{
    if(prev===undefined)delete globalThis.document
    else globalThis.document=prev
  }
}

test('Player and traffic variants of each vehicle model construct their carriages',()=>{
  for(const id of ['3','5','2','S4','S31'])for(const traffic of [false,true]){
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),doorLight:()=>{}}
    const train=vehicle(id,mat,traffic)
    for(const car of train.cars)
      assert.ok(car.children.some(child=>child.isMesh),`missing carriage geometry for ${id}, traffic=${traffic}`)
    dispose(train.group)
  }
})

test('GT ends have glazing above the light bumper at both ends',()=>{
  for(const id of ['5','2'])for(const traffic of [false,true]){
    const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),
      glazing:new T.MeshBasicMaterial({side:T.DoubleSide}),flare:new T.Texture()}
    const train=vehicle(id,mat,traffic)
    train.move({at:s=>[0,0,s]},100,0,0,false,1,-1)
    for(const [car,tail] of [[train.cars[0],false],[train.cars.at(-1),true]]){
      const cab=tail?car.children.find(child=>child.isGroup&&Math.abs(child.rotation.y-Math.PI)<.001):car
      cab.updateWorldMatrix(true,true)
      const meshes=[]
      cab.traverse(child=>{if(child.isMesh&&(child.material===mat.main||child.material===mat.glazing))meshes.push(child)})
      const hits=y=>new T.Raycaster(new T.Vector3(0,y,-1).applyMatrix4(cab.matrixWorld),
        new T.Vector3(0,0,1).transformDirection(cab.matrixWorld),0,1.8).intersectObjects(meshes)
      const window=hits(2)
      const pane=window.find(hit=>hit.object.material===mat.glazing)
      assert.ok(pane,`${id} windscreen, traffic=${traffic}, tail=${tail}`)
      assert.ok(!window.some(hit=>hit.object.material===mat.main&&hit.distance<pane.distance+.04),
        `${id} opaque windscreen, traffic=${traffic}, tail=${tail}`)
      assert.ok(hits(.7).some(hit=>hit.object.material===mat.main),`${id} nose, traffic=${traffic}, tail=${tail}`)
    }
    dispose(train.group)
  }
})

test('GT windscreen wiper sweeps and returns to its original position',()=>{
  const car=new T.Group(),mat={main:new T.MeshBasicMaterial()}
  const wipe=gt70Wiper(car,mat),position=car.children[0].geometry.attributes.position
  const rest=position.array.slice()
  wipe(1)
  assert.notDeepEqual(position.array,rest)
  assert.ok(position.array.every(Number.isFinite))
  wipe(0)
  assert.deepEqual(position.array,rest)
  dispose(car)
})

test('GT red side band continues across sections and the upper doors',()=>{
  for(const id of ['5','2'])for(const traffic of [false,true]){
    let leaves=[]
    const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),
      glazing:new T.MeshBasicMaterial({side:T.DoubleSide}),flare:new T.Texture(),
      doorLight:doors=>{leaves=doors}}
    const train=vehicle(id,mat,traffic)
    train.move({at:s=>[0,0,s]},100,0,0,false,1,-1)
    train.group.updateMatrixWorld(true)
    const color=(mesh,origin,direction)=>{
      const hit=new T.Raycaster(origin,direction,0,1.9).intersectObjects(mesh)[0]
      assert.ok(hit,`${id}, traffic=${traffic}`)
      const tone=hit.object.geometry.attributes.tone,i=hit.face.a
      return [tone.getX(i),tone.getY(i),tone.getZ(i)]
    }
    const expectColor=(actual,expected,context)=>actual.forEach((value,i)=>
      assert.ok(Math.abs(value-expected[i]/255)<.001,`${context}: ${actual} expected ${expected}`))
    for(const car of train.cars)for(const side of [-1,1]){
      const meshes=[]
      car.traverse(child=>{if(child.isMesh&&child.material===mat.main)meshes.push(child)})
      for(const z of [car===train.cars.at(-1)?2.9:1.25,...(car===train.cars[0]&&side===1?[6.9]:[])]){
        const doorway=car===train.cars[0]&&side===1&&z===6.9
        const lower=doorway?[0x6a,0x75,0x79]:[0xb9,0x14,0x1f]
        for(const [y,expected] of [[.22,lower],[.32,lower],[.43,[0xb9,0x14,0x1f]],
          [.55,[0xb9,0x14,0x1f]],[.63,[0xb9,0x14,0x1f]],[.72,[0xff,0xae,0x08]]]){
          const origin=new T.Vector3(side*3,y,z).applyMatrix4(car.matrixWorld)
          const direction=new T.Vector3(-side,0,0).transformDirection(car.matrixWorld)
          expectColor(color(meshes,origin,direction),expected,`${id}, traffic=${traffic}, section=${train.cars.indexOf(car)}, side=${side}, z=${z}, y=${y}`)
        }
      }
    }
    if(!traffic){
      for(const openness of [0,1]){
        train.move({at:s=>[0,0,s]},100,openness,0,false,1,-1)
        train.group.updateMatrixWorld(true)
        for(const {leaf} of leaves){
          const meshes=[]
          leaf.traverse(child=>{if(child.isMesh&&child.visible&&child.material===mat.main)meshes.push(child)})
          for(const y of [.43,.55,.63]){
            const origin=new T.Vector3(1,y,0).applyMatrix4(leaf.matrixWorld)
            const direction=new T.Vector3(-1,0,0).transformDirection(leaf.matrixWorld)
            expectColor(color(meshes,origin,direction),[0xb9,0x14,0x1f],`${id}, openness=${openness}, y=${y}`)
          }
          const origin=new T.Vector3(1,.974,0).applyMatrix4(leaf.matrixWorld)
          const direction=new T.Vector3(-1,0,0).transformDirection(leaf.matrixWorld)
          expectColor(color(meshes,origin,direction),[0xff,0xae,0x08],`${id}, door panel`)
          for(const mesh of meshes){
            mesh.geometry.computeBoundingBox()
            assert.ok(mesh.geometry.boundingBox.min.y>=.42,`${id} door extends below floor`)
          }
        }
      }
    }
    dispose(train.group)
  }
})

test('GT steps extend only for released right-side doors and retract on closing',()=>{
  for(const [id,count] of [['5',4],['1',8],['2',5]]){
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
    const train=vehicle(id,mat),track={at:s=>[0,0,s],get route(){throw Error('GT steps must not read platform data')}}
    const steps=[]
    train.group.traverse(child=>{if(child.name==='Schiebetritt')steps.push(child)})
    assert.equal(steps.length,count,id)
    const reach=step=>step.position.x+step.scale.x*.409/2
    for(const step of steps){
      step.geometry.computeBoundingBox()
      const top=step.geometry.boundingBox.max.y+step.position.y
      assert.ok(top>.42&&top<.43,`${id} step height: ${top}`)
      assert.equal(step.position.y,-.2)
    }
    for(const [open,side,mask] of [[0,1,-1],[.1,1,1],[1,1,1],[1,1,1<<(count-1)],[1,-1,-1],[0,1,-1]]){
      train.move(track,100,open,0,false,side,mask)
      for(const [i,step] of steps.entries()){
        const enabled=side===1&&!!(mask&(1<<i))
        if(enabled&&open===1)assert.ok(Math.abs(reach(step)-1.35)<.00001,`${id} step ${i}`)
        else if(enabled&&open>0)assert.ok(reach(step)>1.1985&&reach(step)<1.35,`${id} step ${i}`)
        else assert.ok(Math.abs(reach(step)-1.1985)<.00001,`${id} step ${i}`)
      }
    }
    dispose(train.group)
    const traffic=vehicle(id,mat,true),trafficSteps=[]
    traffic.group.traverse(child=>{if(child.name==='Schiebetritt')trafficSteps.push(child)})
    assert.equal(trafficSteps.length,0,id)
    dispose(traffic.group)
  }
})

test('GT step ends just short of the Durlacher Tor underground platform',()=>{
  const sim=new Simulation(route(lines.findIndex(line=>line.id==='1')))
  const stop=sim.service.stops.find(s=>s.id==='du')
  const edge=stationProfiles(sim.track,stop,false).active.edge
  const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
  const train=vehicle('5',mat)
  train.move(sim.track,stopTarget(sim.track,stop),1)
  const step=train.cars.flatMap(car=>car.children).find(child=>child.name==='Schiebetritt')
  const reach=step.position.x+step.scale.x*.409/2
  assert.ok(edge-reach>.02&&edge-reach<.04,`gap: ${edge-reach} m`)
  dispose(train.group)
})

test('GT open entrances have no red band across the opening, including partial releases',()=>{
  for(const id of ['5','2']){
    let leaves=[]
    const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),
      glazing:new T.MeshBasicMaterial({side:T.DoubleSide}),flare:new T.Texture(),
      doorLight:doors=>{leaves=doors}}
    const train=vehicle(id,mat),track={at:s=>[0,0,s]}
    for(const [openness,mask] of [[0,-1],[1,-1],[1,1]]){
      train.move(track,100,openness,0,false,1,mask)
      train.group.updateMatrixWorld(true)
      for(const {leaf,z,sgn,locked} of leaves){
        if(sgn<0)continue
        const car=leaf.parent,meshes=[]
        car.traverse(child=>{if(child.isMesh&&child.visible&&child.material===mat.main)meshes.push(child)})
        for(const y of [.46,.55,.63]){
          const origin=new T.Vector3(1.6,y,z+.15).applyMatrix4(car.matrixWorld)
          const direction=new T.Vector3(-1,0,0).transformDirection(car.matrixWorld)
          const hit=new T.Raycaster(origin,direction,0,.4).intersectObjects(meshes)[0]
          assert.equal(!!hit,!openness||locked,`${id}, door=${z}, y=${y}, mask=${mask}`)
        }
      }
    }
    dispose(train.group)
  }
})

test('GT side panels have no VBK decals while NET side logos remain',()=>{
  for(const [id,expected] of [['5',false],['2',false],['3',true]]){
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
    const train=vehicle(id,mat)
    let sideLogo=false
    train.group.traverse(child=>{
      if(child.isMesh&&Math.abs(Math.abs(child.rotation.y)-Math.PI/2)<.001&&
        child.material.map?.image?.text?.includes('VBK'))sideLogo=true
    })
    assert.equal(sideLogo,expected,id)
    dispose(train.group)
  }
})

test('GT door windows match the height of the adjacent side windows',()=>{
  for(const id of ['5','2'])for(const traffic of [false,true]){
    let leaves=[]
    const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),
      glazing:new T.MeshBasicMaterial({side:T.DoubleSide}),flare:new T.Texture(),
      doorLight:doors=>{leaves=doors}}
    const train=vehicle(id,mat,traffic)
    train.move({at:s=>[0,0,s]},100,0,0,false,1,-1)
    const car=train.cars[0]
    const glass=car.children.find(child=>child.isMesh&&child.material===mat.glazing)
    const pos=glass.geometry.attributes.position
    const bounds=(min,max)=>{
      const ys=[]
      for(let i=0;i<pos.count;i++)if(Math.abs(pos.getX(i)-(traffic?1.285:1.315))<.0001&&
        pos.getZ(i)>=min-.0001&&pos.getZ(i)<=max+.0001)ys.push(pos.getY(i))
      assert.ok(ys.length,`${id}, traffic=${traffic}, ${min}-${max}`)
      return [Math.min(...ys),Math.max(...ys)]
    }
    const window=bounds(2.29,3.9)
    if(traffic){
      const door=bounds(5.97,7.43)
      for(let i=0;i<2;i++)assert.ok(Math.abs(door[i]-window[i])<.0001)
    }else{
      for(const {leaf} of leaves){
        const pane=leaf.children.find(child=>child.isMesh&&child.material===mat.glazing)
        const p=pane.geometry.attributes.position,ys=[]
        for(let i=0;i<p.count;i++)ys.push(p.getY(i))
        const door=[Math.min(...ys),Math.max(...ys)]
        for(let i=0;i<2;i++)assert.ok(Math.abs(door[i]-window[i])<.0001)
      }
    }
    dispose(train.group)
  }
})

test('GT6 and GT8 short sections have one wide window per side, including counter traffic',()=>{
  for(const [id,sections] of [['1',[1,4]],['2',[1,3]]])for(const traffic of [false,true]){
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
    const train=vehicle(id,mat,traffic)
    for(const section of sections){
      const car=train.cars[section]
      const glass=car.children.find(child=>child.isMesh&&child.material===mat.glazing)
      const position=glass.geometry.attributes.position
      assert.equal(position.count,traffic?8:40,`${id} section ${section}`)
      for(const side of [-1,1]){
        const z=[]
        for(let i=0;i<position.count;i++)if(Math.sign(position.getX(i))===side)z.push(position.getZ(i))
        assert.ok(Math.abs(Math.min(...z)-.31)<.05)
        assert.ok(Math.abs(Math.max(...z)-2.59)<.05)
      }
    }
    dispose(train.group)
  }
})

test('GT6 and GT8 short-section windows have the same dimensions',()=>{
  const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
  const gt6=vehicle('5',mat),gt8=vehicle('2',mat)
  const glass=car=>car.children.find(child=>child.isMesh&&child.material===mat.glazing).geometry.attributes.position.array
  assert.deepEqual(glass(gt6.cars[1]),glass(gt8.cars[1]))
  dispose(gt6.group);dispose(gt8.group)
})

test('GT6 and GT8 end-section windows follow the reference proportions',()=>{
  const expected=[[1.048,1.87],[2.29,3.9],[4.08,5.68],[7.68,9.97],[11.96,12.72]]
  for(const id of ['5','2'])for(const traffic of [false,true]){
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
    const train=vehicle(id,mat,traffic),car=train.cars[0]
    const pos=car.children.filter(child=>child.isMesh&&child.material===mat.glazing).at(-1).geometry.attributes.position
    const vertices=traffic?4:20,x=traffic?1.285:1.315
    const right=[]
    for(let i=0;i<pos.count;i++)if(Math.abs(pos.getX(i)-x)<.0001)right.push(pos.getZ(i))
    for(const [i,[start,end]] of expected.entries()){
      const z=right.slice(i*vertices,(i+1)*vertices)
      assert.equal(z.length,vertices,`${id} window ${i+1}`)
      assert.ok(Math.abs(Math.min(...z)-start)<.05,`${id} window ${i+1}`)
      assert.ok(Math.abs(Math.max(...z)-end)<.05,`${id} window ${i+1}`)
    }
    dispose(train.group)
  }
})

test('GT6 and GT8 have doors only on their right side, including counter traffic',()=>{
  for(const [id,doors] of [
    ['5',[[0,6.7],[0,10.96],[2,1.833],[2,6.093]]],
    ['1',[[0,6.7],[0,10.96],[2,1.833],[2,6.093],[3,6.7],[3,10.96],[5,1.833],[5,6.093]]],
    ['2',[[0,6.7],[0,10.96],[2,2.95],[4,1.833],[4,6.093]]]
  ])for(const traffic of [false,true]){
    let leaves
    const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),glazing:new T.MeshBasicMaterial({side:T.DoubleSide}),
      flare:new T.Texture(),doorLight:doors=>{leaves=doors}}
    const train=vehicle(id,mat,traffic)
    train.move({at:s=>[0,0,s]},100,0,0,false,1,-1)
    train.group.updateMatrixWorld(true)
    const hits=(car,side,z)=>{
      const meshes=[]
      car.traverse(child=>{if(child.isMesh&&(child.material===mat.main||child.material===mat.glazing))meshes.push(child)})
      const origin=new T.Vector3(side*3,1.65,z-.02).applyMatrix4(car.matrixWorld)
      const direction=new T.Vector3(-side,0,0).transformDirection(car.matrixWorld)
      return new T.Raycaster(origin,direction,0,1.81).intersectObjects(meshes,false)
    }
    for(const [section,z] of doors){
      const car=train.cars[section],left=hits(car,-1,z),right=hits(car,1,z)
      assert.ok(left.some(hit=>hit.object.material===mat.glazing),`${id} left window ${section}, traffic=${traffic}`)
      assert.ok(!left.some(hit=>hit.object.material===mat.main),`${id} left door ${section}, traffic=${traffic}`)
      assert.ok(right.some(hit=>hit.object.material===mat.main),`${id} right door ${section}, traffic=${traffic}`)
    }
    if(!traffic){
      assert.ok(leaves.every(({leaf})=>leaf.position.x>0),id)
      train.move({at:s=>[0,0,s]},100,1,0,false,-1,-1)
      assert.ok(leaves.every(({leaf,locked})=>leaf.position.x>0&&locked),id)
    }
    dispose(train.group)
  }
})

test('GT6 and GT8 do not release doors at left-side platforms',()=>{
  for(const id of ['1','2'])for(const free of [false,true]){
    const service=route(lines.findIndex(line=>line.id===id))
    service.stops[0].platformSide=-1
    const sim=new Simulation(service,free)
    assert.equal(sim.doorMode,'closed',id)
    assert.ok(sim.events.some(event=>event.type==='hint'&&event.detail.includes('nur rechts')))
    sim.s=stopTarget(sim.track,sim.next)
    sim.next.platformSide=-1
    sim.auto=true
    sim.toggleDoors()
    assert.equal(sim.auto,false,id)
    assert.equal(sim.doorMode,'closed',id)
    assert.equal(sim.current,0,id)
    sim.doors=1
    assert.equal(sim.doorMask,0,id)
    sim.doors=0
    sim.next.platformSide=1
    sim.toggleDoors()
    assert.equal(sim.doorMode,'opening',id)
  }
  const sim=new Simulation(route(lines.findIndex(line=>line.id==='3')))
  sim.s=stopTarget(sim.track,sim.next);sim.doors=0;sim.doorMode='closed'
  sim.next.platformSide=-1
  sim.toggleDoors()
  assert.equal(sim.doorMode,'opening')
})

test('GT6 and GT8 windows have openings through the body on both sides',()=>{
  for(const [id,windows] of [['5',[[0,3.095],[1,1.45],[2,9.698]]],
    ['2',[[0,3.095],[1,1.45],[2,1.18],[3,1.45],[4,9.698]]]])for(const traffic of [false,true]){
    const mat={main:new T.MeshBasicMaterial({side:T.DoubleSide}),glazing:new T.MeshBasicMaterial({side:T.DoubleSide}),flare:new T.Texture()}
    const train=vehicle(id,mat,traffic)
    train.group.updateMatrixWorld(true)
    const hits=(car,side,z)=>new T.Raycaster(
      new T.Vector3(side*3,1.85,z),new T.Vector3(-side,0,0),0,1.81
    ).intersectObjects(car.children.filter(child=>child.isMesh&&
      (child.material===mat.main||child.material===mat.glazing)),false)
    for(const [section,z] of windows)for(const side of [-1,1]){
      const found=hits(train.cars[section],side,z)
      assert.ok(found.some(hit=>hit.object.material===mat.glazing),`${id} glass ${section} ${side}`)
      assert.ok(!found.some(hit=>hit.object.material===mat.main),`${id} blocked ${section} ${side}, traffic=${traffic}`)
    }
    for(const side of [-1,1]){
      const pillar=hits(train.cars[0],side,3.99).find(hit=>hit.object.material===mat.main)
      assert.ok(pillar,`${id} window pillar ${side}`)
      const tone=pillar.object.geometry.getAttribute('tone'),vertex=pillar.face.a
      const color=[0x11,0x17,0x1c]
      assert.ok([tone.getX(vertex),tone.getY(vertex),tone.getZ(vertex)]
        .every((value,i)=>Math.abs(value-color[i]/255)<1e-6),`${id} window pillar color ${side}`)
    }
    dispose(train.group)
  }
})

test('GT6 and GT8 short sections have no roof grilles protruding into the joints',()=>{
  for(const [id,sections] of [['1',[1,4]],['2',[1,3]]]){
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture()}
    const train=vehicle(id,mat)
    const hasVent=car=>car.children.some(child=>{
      if(!child.isMesh||child.material!==mat.main)return false
      const tone=child.geometry.getAttribute('tone')
      if(!tone)return false
      for(let i=0;i<tone.count;i++)
        if(Math.abs(tone.getX(i)-0x5a/255)<1e-6&&Math.abs(tone.getY(i)-0x64/255)<1e-6&&
          Math.abs(tone.getZ(i)-0x68/255)<1e-6)return true
      return false
    })
    for(const section of sections)assert.ok(!hasVent(train.cars[section]),`${id} section ${section}`)
    assert.ok(hasVent(train.cars[0]),`${id} end section`)
    dispose(train.group)
  }
})

test('GT6 and GT8 door locations and rendered consist lengths match the simulation',()=>{
  for(const id of ['5','1','S2','2']){
    let leaves
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),
      doorLight:doors=>{leaves=doors}}
    const train=vehicle(id,mat),service={id},centers=doorCentersFor(service)
    train.move({at:s=>[0,0,s]},100,0,0,false,1,-1)
    train.group.updateMatrixWorld(true)
    assert.equal(train.length,vehicleLength(service),id)
    assert.equal(leaves.length,centers.length*2,id)
    for(let i=0;i<centers.length;i++){
      const a=leaves[2*i].leaf.getWorldPosition(new T.Vector3())
      const b=leaves[2*i+1].leaf.getWorldPosition(new T.Vector3())
      assert.ok(Math.abs((a.z+b.z)/2-(100-centers[i]))<1e-6,`${id} door ${i+1}`)
    }
    dispose(train.group)
  }
})

test('GT6 and GT8 drawings show the correctly sized short-section windows',()=>{
  for(const [model,lengths,total,sections] of [
    ['GT6-70D/N',shortLengths,shortLength,[1]],['GT8-70D/N',longLengths,longLength,[1,3]]
  ]){
    const drawing=vehicleDrawing(model)
    const band=drawing.indexOf('<path d="M-10 28.5H501" stroke="#14212a" stroke-width="16"/>')
    assert.ok(band>=0&&band<drawing.indexOf('fill="#334b5b"'),model)
    const panes=[...drawing.matchAll(/<rect x="([^"]+)" y="22\.4" width="([^"]+)"[^>]+fill="#334b5b"/g)]
      .map(([,x,width])=>[Number(x),Number(width)])
    for(const section of sections){
      const start=lengths.slice(0,section).reduce((a,b)=>a+b,0)+section*longPitch
      const left=10+start*468/total,right=left+lengths[section]*468/total
      const found=panes.filter(([x,width])=>x+width/2>left&&x+width/2<right)
      assert.equal(found.length,1,`${model} section ${section}`)
      assert.ok(Math.abs(found[0][1]-2.28*468/total)<1e-6)
    }
  }
})

test('GT8-100C/2S renders its doors where the simulation expects them and opens either side',()=>{
  const curve={at:s=>[40*Math.cos(s/40),s*.03,-40*Math.sin(s/40)]}
  let leaves
  const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),
    doorLight:doors=>{leaves=doors}}
  const train=vehicle('S31',mat),centers=doorCentersFor({id:'S31'})
  assert.equal(train.model,'GT8-100C/2S')
  assert.equal(train.cars.length,3)
  assert.equal(train.length,vehicleLength({id:'S31'}))
  for(const side of [-1,1]){
    train.move({at:s=>[0,0,s]},100,1,0,false,side,-1)
    train.group.updateMatrixWorld(true)
    assert.equal(leaves.length,8)
    assert.ok(leaves.every(leaf=>!leaf.locked&&Math.sign(leaf.leaf.position.x)===side))
    centers.forEach((center,i)=>{
      const [a,b]=[0,1].map(k=>leaves[2*i+k].leaf.getWorldPosition(new T.Vector3()).z)
      assert.ok(Math.abs((a+b)/2-(100-center))<1e-6,`door ${i+1}`)
    })
    train.move(curve,150,1,0,side<0,side,-1)
    train.group.updateMatrixWorld(true)
    train.group.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
  }
  dispose(train.group)
})

test('GT8-100C/2S slides its extra step out 40 cm above the rail at released doors only',()=>{
  const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),doorLight:()=>{}}
  const train=vehicle('S31',mat),steps=[],track={at:s=>[0,0,s]}
  train.group.traverse(o=>{if(o.name==='Schiebetritt')steps.push(o)})
  assert.equal(steps.length,4)
  const bounds=step=>new T.Box3().setFromObject(step)
  train.move(track,100,0,0,false,1,-1);train.group.updateMatrixWorld(true)
  for(const step of steps){
    const box=bounds(step)
    assert.ok(Math.abs(box.max.y-.4)<.01)
    assert.ok(Math.max(Math.abs(box.min.x),Math.abs(box.max.x))<1.27,'retracted behind the skirt')
  }
  train.move(track,100,1,0,false,1,0b0001);train.group.updateMatrixWorld(true)
  const reach=steps.map(step=>Math.max(Math.abs(bounds(step).min.x),Math.abs(bounds(step).max.x)))
  assert.ok(reach[0]>1.35)
  assert.ok(reach.slice(1).every(x=>x<1.27))
  dispose(train.group)
})

test('GT8-100C/2S joint panels follow the middle of the joint and stay between rubber and body on bends',()=>{
  const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),doorLight:()=>{}}
  for(const traffic of [false,true]){
    const train=vehicle('S31',mat,traffic),panels=[]
    train.group.traverse(o=>{if(o.name==='Gelenkverkleidung')panels.push(o)})
    assert.equal(panels.length,4)
    for(const r of [Infinity,60,-60,25,-25]){
      const track={at:s=>r===Infinity?[0,0,s]:[r*(1-Math.cos(s/r)),0,r*Math.sin(s/r)]}
      train.move(track,100,0);train.group.updateMatrixWorld(true)
      for(let i=0;i<2;i++){
        const [a,b]=[train.cars[i],train.cars[i+1]],joint=panels[2*i].parent
        const rear=new T.Vector3(0,0,[13.77,9.47][i]).applyMatrix4(a.matrixWorld)
        const mid=rear.add(new T.Vector3().applyMatrix4(b.matrixWorld)).multiplyScalar(.5)
        assert.ok(mid.distanceTo(joint.getWorldPosition(new T.Vector3()))<1e-6)
        const turn=joint.quaternion.angleTo(a.quaternion),half=a.quaternion.angleTo(b.quaternion)/2
        assert.ok(Math.abs(turn-half)<1e-6)
        // Compare the wall under each end of a panel with the panel itself.
        const inverse=joint.matrixWorld.clone().invert()
        for(const panel of panels.slice(2*i,2*i+2)){
          const d=panel===panels[2*i]?-1:1
          for(const [car,from,to] of [[a,[13.77,9.47][i],[13.77,9.47][i]-1],[b,0,1]]){
            const p=new T.Vector3(d*1.31,1.3,from).applyMatrix4(car.matrixWorld).applyMatrix4(inverse)
            const q=new T.Vector3(d*1.31,1.3,to).applyMatrix4(car.matrixWorld).applyMatrix4(inverse)
            const edge=Math.sign(q.z)*coverHalf,t=(edge-p.z)/(q.z-p.z)
            if(t<0||t>1)continue
            const panelX=d*panel.position.x+1.31-coverInset
            for(const wallX of [d*p.x,d*(p.x+(q.x-p.x)*t)])
              assert.ok(panelX<wallX-.02,`radius ${r}: panel ${panelX} outside wall ${wallX}`)
            assert.ok(panelX>1.158,`radius ${r}: panel ${panelX} inside the rubber`)
          }
        }
      }
    }
    dispose(train.group)
  }
})

test('GT8-100C/2S destination displays hang behind the glass at both ends',()=>{
  const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial()}
  for(const traffic of [false,true]){
    const train=vehicle('S31',mat,traffic),displays=[]
    train.group.traverse(o=>{if(o.name==='Zielanzeige')displays.push(o)})
    assert.equal(displays.length,2,`traffic=${traffic}`)
    for(const display of displays){
      // Opaque, so it is drawn before the transparent pane.
      assert.equal(display.material.transparent,false)
      assert.equal(display.renderOrder,0)
      const p=display.geometry.attributes.position
      for(let i=0;i<p.count;i++)assert.ok(p.getZ(i)-face(p.getX(i),p.getY(i))[2]>.04)
    }
    dispose(train.group)
  }
})

test('GT8-100C/2S drawing has four doors, two joints and every passenger window',()=>{
  const drawing=vehicleDrawing('GT8-100C/2S')
  assert.equal(drawing.match(/cx="-4\.2"/g).length,4)
  assert.equal(drawing.match(/fill="#35414b"/g).length,2)
  assert.equal(drawing.match(/y="22\.4"[^>]+fill="#334b5b"/g).length,15)
  assert.ok(!drawing.includes('NaN'))
})

test('GT6, GT8, NET and ET bodies and couplers follow both curves and grades',()=>{
  const curve={at:s=>[40*Math.cos(s/40),s*.03,-40*Math.sin(s/40)]}
  for(const [id,count] of [['5',4],['2',5],['1',8],['S2',8],['S1',10],['S5',8]]){
    let leaves
    const mat={main:new T.MeshBasicMaterial(),glazing:new T.MeshBasicMaterial(),flare:new T.Texture(),
      doorLight:doors=>{leaves=doors}}
    const train=vehicle(id,mat)
    if(id==='2'){
      assert.equal(train.model,'GT8-70D/N')
      assert.equal(train.cars.length,5)
      assert.equal(train.length,39.686)
    }
    if(id==='1'||id==='S2'){
      assert.equal(train.model,'GT6-70D/N')
      assert.equal(train.cars.length,6)
    }
    for(const reverse of [false,true]){
      train.move(curve,150,1,0,reverse,reverse?-1:1,1<<(count-1))
      train.group.updateMatrixWorld(true)
      train.group.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),id))
      assert.equal(leaves.length,count*2)
      assert.ok(leaves.slice(0,-2).every(leaf=>leaf.locked))
      assert.ok(leaves.slice(-2).every(leaf=>leaf.locked===(reverse&&(id==='5'||id==='2'||id==='1'||id==='S2'))))
      const link=train.group.getObjectByName('Kupplung')
      if(id==='5'||id==='2'){assert.equal(link,undefined);continue}
      const rear=new T.Vector3(0,.63,0).applyMatrix4(train.cars[3].matrixWorld)
      const end=new T.Vector3(0,0,1).applyMatrix4(link.matrixWorld)
      assert.ok(end.distanceTo(rear)<1e-6,id)
    }
    dispose(train.group)
  }
})
