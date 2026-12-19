import * as T from 'three'
import {S} from '../../rendering/geometry.js'
import {StationBatch} from '../../stations/regional/depot-buildings-finish.js'
import {reliefDrop} from '../terrain/relief.js'

const position={x:-3338.37,z:35847.01}
const yaw=-1.631+Math.PI

function sideWindow(batch,side,z){
  const x=side*9.58,base=6.15,top=11.25,width=1.68
  batch.quad([x,base,z-width/2],[x,base,z+width/2],[x,top,z+width/2],[x,top,z-width/2],
    0x4a5a60,S.window)
  batch.fan([[x,top,z-width/2],[x,top,z+width/2],[x,top+1.25,z]],
    0xb39473,S.concrete)
  batch.box(x+side*.08,(base+top)/2,z,.16,top-base,.1,0x98795e,S.concrete)
  batch.box(x+side*.08,base-.1,z,.2,.2,width+.28,0xc0a07e,S.concrete)
}

function tower(batch,x,z){
  const stone=0xb87558,trim=0xc89470,roof=0x4e5050
  batch.box(x,14, z,7.1,28,7.1,stone,S.concrete)
  batch.box(x,29.6,z,6.3,3.2,6.3,trim,S.concrete)
  for(const side of [-1,1]){
    batch.box(x+side*3.35,14,z,.42,27.7,.42,trim,S.concrete)
    batch.box(x,14,z+side*3.35,6.7,27.7,.42,trim,S.concrete)
  }
  for(const y of [15.8,22.4]){
    batch.quad([x-.72,y,z+3.61],[x+.72,y,z+3.61],[x+.72,y+3.2,z+3.61],
      [x-.72,y+3.2,z+3.61],0x3e4d53,S.window)
    batch.fan([[x-.72,y+3.2,z+3.61],[x+.72,y+3.2,z+3.61],
      [x,y+4.05,z+3.61]],trim,S.concrete)
  }
  const corners=[[-3.15,-3.15],[3.15,-3.15],[3.15,3.15],[-3.15,3.15]]
    .map(([dx,dz])=>[x+dx,31.2,z+dz])
  const apex=[x,46.5,z]
  for(let i=0;i<corners.length;i++){
    batch.fan([corners[i],corners[(i+1)%corners.length],apex],roof,S.steel)
  }
  batch.bar([x,46.5,z],[x,49.1,z],.085,0x756648,S.steel,6)
  batch.bar([x-.52,47.9,z],[x+.52,47.9,z],.065,0x756648,S.steel,6)
}

export function buildForbachChurch(mat){
  const root=new T.Group()
  root.name='Forbach · St. Johannes der Täufer'
  root.position.set(position.x,11.3-reliefDrop(position.x,position.z),position.z)
  root.rotation.y=yaw

  const batch=new StationBatch(),stone=0xb68b70,roof=0x555353
  const halfWidth=9.5,halfLength=25.8,eave=14.5,ridge=21
  batch.box(0,eave/2,0,19,eave,halfLength*2,stone,S.concrete)
  for(const side of [-1,1]){
    batch.quad([side*(halfWidth+.35),eave,-halfLength],[0,ridge,-halfLength],
      [0,ridge,halfLength],[side*(halfWidth+.35),eave,halfLength],roof,S.steel)
    batch.bar([side*(halfWidth+.3),eave-.08,-halfLength],
      [side*(halfWidth+.3),eave-.08,halfLength],.13,0x817765,S.steel,8)
    for(let i=0;i<8;i++){
      const z=-19.4+i*5.45
      sideWindow(batch,side,z)
      batch.box(side*9.82,3.1,z+2.72,.82,6.2,1.05,0xc29d7c,S.concrete)
    }
  }
  for(const end of [-1,1]){
    const z=end*(halfLength+.01)
    batch.fan([[-halfWidth,eave,z],[halfWidth,eave,z],[0,ridge,z]],stone,S.concrete)
  }
  batch.bar([0,ridge+.05,-halfLength],[0,ridge+.05,halfLength],.16,0x817765,S.steel,8)

  batch.box(0,5.4,-28.3,13.2,10.8,7.3,0xb48a6f,S.concrete)
  for(const side of [-1,1]){
    batch.quad([side*6.9,10.8,-32.2],[0,15.2,-32.2],[0,15.2,-24.4],
      [side*6.9,10.8,-24.4],roof,S.steel)
  }

  const front=halfLength+.16
  batch.quad([-1.85,.35,front],[1.85,.35,front],[1.85,4.6,front],[-1.85,4.6,front],
    0x493f3a,S.concrete)
  batch.fan([[-2.15,4.4,front],[2.15,4.4,front],[0,6.6,front]],0xc29d7c,S.concrete)
  const rose=[]
  for(let i=0;i<16;i++){
    const a=2*Math.PI*i/16
    rose.push([1.2*Math.cos(a),11.1+1.2*Math.sin(a),front-.02])
  }
  batch.fan(rose,0xc29d7c,S.concrete)
  batch.fan(rose.map(([x,y,z])=>[x*.72,11.1+(y-11.1)*.72,z-.03]),
    0x4d5c61,S.window)

  tower(batch,-5.05,25.2)
  tower(batch,5.05,25.2)
  batch.assemble(mat,root)
  root.children[0].name='Forbach church · masonry and roof'
  root.children[1].name='Forbach church · windows'
  root.userData.x=position.x
  root.userData.z=position.z
  return root
}
