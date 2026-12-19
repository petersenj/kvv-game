import * as T from 'three'
import { S } from '../../rendering/geometry.js'
import { StationBatch } from './depot-buildings-finish.js'
import { reliefDrop } from '../../world/terrain/relief.js'

const length=130,logLength=45.15,width=9,halfLength=length/2,logHalfLength=logLength/2
const yaw=.137,eave=5.52,ridge=6.13
const position={x:-2986.68,z:35877.59}

function facade(batch,side){
  const x=side*width/2
  const face=x+side*.055
  const count=58,pitch=(length-2.2)/count,windowWidth=1.62
  const bottom=3.72,top=4.98,red=0x9b3031
  batch.box(x,1.67,0,.2,3.34,length,0xe5e2d9,S.concrete)
  batch.box(x,3.48,0,.2,.3,length,0xddd8ce,S.concrete)
  batch.box(x,5.19,0,.2,.42,length,0xe5e2d9,S.concrete)
  batch.box(x,5.4+(eave-5.4)/2,0,.2,eave-5.4,length,0xe5e2d9,S.concrete)
  for(let i=0;i<count;i++){
    const z=-halfLength+1.1+(i+.5)*pitch
    const left=z-windowWidth/2,right=z+windowWidth/2
    batch.quad([face,bottom,left],[face,bottom,right],[face,top,right],[face,top,left],
      i%4===0?0x71878b:0x536d76,S.window)
    for(const q of [left-.07,(left+right)/2,right+.07]){
      batch.box(x+side*.12,4.35,q,.12,1.55,.105,red,S.matte)
    }
    batch.box(x+side*.12,bottom-.06,z,.12,.12,windowWidth+.21,red,S.matte)
    batch.box(x+side*.12,top+.06,z,.12,.12,windowWidth+.21,red,S.matte)
    const pier=(pitch-windowWidth)/2
    if(i<count-1)batch.box(x,4.35,z+pitch/2,.2,1.56,pier,0xe6e1d7,S.concrete)
  }
}

function addFacadeDetails(batch,side){
  const x=side*(width/2+.18)
  batch.box(x,1.43,-14,.12,2.52,1.52,0x9e302e,S.matte)
  batch.box(x+side*.07,1.43,-14,.035,2.21,1.23,0x4c3733,S.matte)
  batch.box(x+side*.1,1.43,-14.51,.045,2.14,.045,0x202c2e,S.matte)
  batch.box(x+side*.1,1.43,-13.49,.045,2.14,.045,0x202c2e,S.matte)
  batch.box(x+side*.13,1.42,-13.39,.11,.08,.08,0xb5a98e,S.matte)
  for(const [z,color] of [[-8,0x406d72],[-5,0xa7a28f],[-2,0x355d71],[1,0x79745e],[4,0x4b725f]]){
    batch.box(x,2.48,z,.09,.82,1.48,0xd1cabe,S.concrete)
    batch.box(x+side*.055,2.48,z,.04,.68,1.34,color,S.window)
  }
}

function shedShell(root,mat){
  const batch=new StationBatch(),z=halfLength+.28
  facade(batch,1)
  facade(batch,-1)
  for(const side of [-1,1]){
    batch.quad([side*(width/2+.3),eave-.12,-z],[0,ridge,-z],[0,ridge,z],
      [side*(width/2+.3),eave-.12,z],0x625d56,S.steel)
    batch.bar([side*(width/2+.24),eave-.19,-z],[side*(width/2+.24),eave-.19,z],
      .085,0x4c4945,S.steel,8)
  }
  batch.bar([0,ridge+.015,-z],[0,ridge+.015,z],.075,0x5c5751,S.steel,8)
  for(let z0=-halfLength+5;z0<halfLength;z0+=8){
    for(const side of [-1,1]){
      batch.bar([side*(width/2+.24),eave-.19,z0],[0,ridge,z0],.085,0x4c4945,S.steel,8)
    }
  }
  addFacadeDetails(batch,-1)
  batch.assemble(mat,root)
  root.children[0].name='Forbach station shed · structure'
  root.children[1].name='Forbach station shed · glazing'
}

function log(root,mat){
  const group=new T.Group()
  group.name='Forbach · 45.15 m log'
  const batch=new StationBatch(),side=-1,x=side*(width/2+.57),y=3.3
  const a=[x,y,-logHalfLength],b=[x,y,logHalfLength]
  batch.bar(a,b,.38,0x76513a,S.matte,18,.24)
  for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    const dx=Math.cos(angle)*.29,dy=Math.sin(angle)*.29
    batch.bar([x+dx,y+dy,-logHalfLength+.35],[x-.09+dx*.7,y+.06+dy*.7,logHalfLength-.35],
      .032,0x513b2e,S.matte,6,.02)
  }
  for(let i=0;i<7;i++){
    const z=-18+i*6
    const clampX=x-side*.02
    batch.bar([side*(width/2+.12),y-.04,z],[x-side*.22,y-.04,z],.06,0x55595a,S.steel,8)
    batch.bar([clampX,y-.39,z],[clampX,y+.39,z],.045,0x55595a,S.steel,8)
    batch.bar([clampX,y+.39,z],[side*(width/2+.15),y+.39,z],.045,0x55595a,S.steel,8)
  }
  batch.assemble(mat,group)
  group.children[0].name='45.15 m timber'
  root.add(group)
}

export function buildForbachShed(mat){
  const root=new T.Group()
  root.name='Forbach (Schwarzwald) · trainshed and largest log'
  root.position.set(position.x,11.3-reliefDrop(position.x,position.z),position.z)
  root.rotation.y=yaw
  shedShell(root,mat)
  log(root,mat)
  root.userData.x=position.x
  root.userData.z=position.z
  return root
}
