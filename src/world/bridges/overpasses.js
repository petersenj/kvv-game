import {Group} from 'three'
import survey from '../../data/overpasses-data.json' with {type:'json'}
import {getRailGraph} from '../../network/sidetracks-graph.js'
import {bridgePath} from './river-bridges-data.js'
import {Structure} from './river-bridges-shapes.js'
import {profileAlong} from './river-bridges-grade.js'
import {elevationNear} from '../../track/gradients.js'
import {deckAndSupports} from './overpasses-supports.js'
import {specialSpan} from './overpasses-landmarks.js'

// Bridges are physical parts of the network. A route change, a switch or
// driving underneath one must not change its shape or its rail elevation.
const spans=survey.bridges.map(row=>{
  const xs=row.outline.map(p=>p[0]),zs=row.outline.map(p=>p[1])
  return {...row,...bridgePath(row.axis),id:row.ways[0],
    x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)}
})

// Platform builders use the same projected outline, including an optional
// buffer. A negative margin tests the interior clear of the parapet.
export function overpassAt(x,z,margin=0){
  for(const {x0,z0,x1,z1,outline}of spans){
    if(x<x0-margin||x>x1+margin||z<z0-margin||z>z1+margin)continue
    let inside=false,border=false
    for(let i=0,j=outline.length-1;i<outline.length;j=i++){
      const [a,c]=outline[j],[u,v]=outline[i]
      const dx=u-a,dz=v-c
      if((c>z)!==(v>z)&&x<a+dx*(z-c)/dz)inside=!inside
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz||1)))
      if((x-a-dx*t)**2+(z-c-dz*t)**2<=margin*margin+1e-10){border=true;break}
    }
    if(border?margin>=0:inside)return true
  }
  return false
}

function model(row,material){
  const graph=getRailGraph()
  const axes=row.edges.map(id=>graph.edges[id].points)
  const b=new Structure({...row,axes})
  if(row.id===164525118){
    // At the Heilbronn harbour the surveyed concrete apron continues
    // beyond the end of the tagged bridge railway into a turnout.
    const tail=Math.max(...row.outline.map(p=>row.project(...p).s))
    const rise=profileAlong(row,row.length,tail,f=>
      elevationNear(f.x,f.z,f.b,-f.c,6,b.grade.at(row.length)))
    b.heightAt=(x,z)=>{
      const {s}=row.project(x,z)
      return s>row.length?rise.at(s):b.grade.at(s)
    }
    b.bridge.apron=tail
  }
  const group=new Group()
  group.name=row.name||'Eisenbahnüberführung '+row.id
  group.position.set(b.origin[0],11.32+b.base,b.origin[1])
  group.userData.ways=row.ways
  // The graph and the active route already supply track, wire and ballast.
  // Structure bends all deck and girder vertices to the upper rail profile.
  const depth=deckAndSupports(b)
  specialSpan(b,depth)
  b.mesh(material,group)
  return group
}

export function buildOverpasses(mat){
  const root=new Group(),active=new Map()
  root.name='Eisenbahnüberführungen'
  let lastX=Infinity,lastZ=Infinity
  root.userData.update=sim=>{
    const {x,z}=sim.track.frame(sim.s)
    if((x-lastX)**2+(z-lastZ)**2<64)return
    lastX=x;lastZ=z
    for(const span of spans){
      const dx=Math.max(0,span.x0-x,x-span.x1),dz=Math.max(0,span.z0-z,z-span.z1)
      const distance2=dx*dx+dz*dz
      if(distance2>584*584){
        const group=active.get(span)
        if(!group)continue
        group.removeFromParent()
        for(const mesh of group.children)mesh.geometry.dispose()
        active.delete(span)
      }else if(distance2<506*506&&!active.has(span)){
        const group=model(span,mat.main)
        root.add(group)
        active.set(span,group)
      }
    }
  }
  return root
}
