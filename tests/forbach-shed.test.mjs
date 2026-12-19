import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial} from 'three'
import {buildForbachShed} from '../src/stations/regional/depot-buildings-forbach.js'
import {Track,lines,route} from '../src/simulation/simulation.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

test('The Forbach trainshed covers active tracks and the log faces the S8 track',()=>{
  const main=new MeshBasicMaterial()
  const mat={main,uniforms:{},shared:new Set([main])}
  const shed=buildForbachShed(mat)
  const service=route(lines.findIndex(line=>line.id==='S8'))
  const stop=service.stops.find(stop=>stop.id==='08216:32191')
  const frame=new Track(service).frame(stop.pos)
  const group=shed.getObjectByName('Forbach · 45.15 m log')
  const trunk=group?.children.find(mesh=>mesh.name==='45.15 m timber')
  assert(trunk)
  trunk.geometry.computeBoundingBox()
  const bounds=trunk.geometry.boundingBox
  assert.ok(Math.abs(bounds.max.z-bounds.min.z-45.15)<1e-4)
  assert.ok(bounds.max.x<0)
  assert.ok(shed.position.x>frame.x)
  assert.ok(Math.hypot(shed.position.x-frame.x,shed.position.z-frame.z)<15)
  const toTrack=[frame.x-shed.position.x,frame.z-shed.position.z]
  const facing=[-Math.cos(shed.rotation.y),Math.sin(shed.rotation.y)]
  assert.ok(toTrack[0]*facing[0]+toTrack[1]*facing[1]>0)
  const structure=shed.getObjectByName('Forbach station shed · structure')
  structure.geometry.computeBoundingBox()
  const footprint=structure.geometry.boundingBox
  assert.ok(footprint.max.z-footprint.min.z>=130)
  assert.ok(footprint.max.x-footprint.min.x>=9)
  assert.ok(footprint.max.x-footprint.min.x<10)
  const c=Math.cos(shed.rotation.y),s=Math.sin(shed.rotation.y)
  const deadEndTracks=new Set(),platformTracks=new Set()
  for(const edge of getRailGraph().nearby(shed.position.x,shed.position.z,90)){
    for(let i=1;i<edge.points.length;i++){
      const [x0,z0]=edge.points[i-1],[x1,z1]=edge.points[i]
      const steps=Math.ceil(Math.hypot(x1-x0,z1-z0)/2)
      for(let j=0;j<=steps;j++){
        const t=j/steps,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t
        const dx=x-shed.position.x,dz=z-shed.position.z
        const localX=c*dx-s*dz,localZ=s*dx+c*dz
        if(Math.abs(localZ)>65)continue
        if(edge.ref==='2'||edge.ref==='3'){
          assert.ok(Math.abs(localX)>6.5,`Platform ${edge.ref} enters the shed`)
          platformTracks.add(edge.ref)
        }else if(!edge.ref){
          assert.ok(Math.abs(localX)<2.5,`Dead-end track ${edge.id} is outside the shed`)
          deadEndTracks.add(edge.id)
        }
      }
    }
  }
  assert.deepEqual([...platformTracks].sort(),['2','3'])
  assert.equal(deadEndTracks.size,2)
  assert.ok(Number.isFinite(shed.position.y))
  shed.traverse(object=>{
    if(!object.isMesh)return
    object.geometry.dispose()
    if(object.material!==main)object.material.dispose()
  })
  main.dispose()
})
