import * as T from 'three'
import { Batch,S,dispose } from '../../rendering/geometry.js'
import { hasReliefTile,roadDrop } from '../terrain/relief.js'
import { crossings,createCrossingControl,armDrop,amber } from './level-crossings-state.js'

// Barriers, lights, St Andrew's crosses and railings are drawn from general
// German practice. OSM only has the kind of protection.
const red=0xc4222b,white=0xf0f0ea,dark=0x171b1c,zinc=0x8d9896,iron=0x495451
const size=192,range=400
const ground=(x,z)=>11.334-roadDrop(x,z)
const loaded=site=>[...site.masts,...site.arms].every(({at:[x,z]})=>hasReliefTile(Math.floor(x/size),Math.floor(z/size)))

// Local coordinates: x to the right of the road user, z towards them.
function place(batch,first,{at:[x,z],angle},site,y){
  const c=Math.cos(angle),s=Math.sin(angle)
  for(let i=first;i<batch.p.length;i+=3){
    const u=batch.p[i],v=batch.p[i+2]
    batch.p[i]=x-site.x+c*u-s*v
    batch.p[i+1]+=y
    batch.p[i+2]=z-site.z+s*u+c*v
  }
}

const lampAt=(mast,color)=>[0,(mast.cross?1.93:2.36)+(color==='red'?.15:-.15),.135]

function mastModel(b,mast){
  b.box(0,-.12,0,.3,.34,.3,0x848582,S.concrete)
  b.bar([0,0,0],[0,mast.cross?3.02:2.72,0],.045,zinc,S.steel)
  if(mast.cross)for(const d of [-1,1]){
    // Two boards of 1.2 m, white with red ends.
    const c=Math.cos(.62),s=Math.sin(.62)*d,y=2.72,z=.075+(d>0?.02:0)
    const board=(from,to,color)=>{
      const p=(t,w)=>[t*c-w*s,y+t*s+w*c,z]
      b.quad(p(from,-.075),p(to,-.075),p(to,.075),p(from,.075),color,S.paint)
      b.quad(p(from,-.075).with(2,z-.016),p(from,.075).with(2,z-.016),p(to,.075).with(2,z-.016),p(to,-.075).with(2,z-.016),zinc,S.steel)
    }
    board(-.6,-.3,red);board(-.3,.3,white);board(.3,.6,red)
  }
  if(!mast.light)return
  const y=lampAt(mast,'red')[1]-.15
  b.box(0,y,.06,.42,.74,.05,white,S.paint)
  b.box(0,y,.09,.36,.68,.06,dark,S.rubber)
  for(const color of ['red','amber']){
    const [,v]=lampAt(mast,color)
    b.bar([0,v,.118],[0,v,.128],.105,color==='red'?0x471619:0x3b2b14,S.rubber,12)
    // Hood above the lens.
    const arc=d=>Array.from({length:8},(_,i)=>[.12*Math.cos(i/7*Math.PI),v+.12*Math.sin(i/7*Math.PI),.12+d*.16])
    b.loft([arc(0),arc(1)],dark,S.rubber,false)
  }
}

function driveModel(b,arm){
  const w=arm.road?.34:.24
  b.box(0,-.12,0,w+.12,.34,w+.16,0x848582,S.concrete)
  b.box(0,.56,0,w,1.06,w+.04,0xc9ccc8,S.paint)
  b.box(0,1.11,0,w+.05,.05,w+.09,iron,S.steel)
}

const pivot=1
function armModel({length,side,road}){
  const b=new Batch(),z=road?.26:.2,n=Math.max(3,Math.round(length/.55))
  for(let i=0;i<n;i++){
    const a=length*i/n,h=(road?.13:.09)-.035*i/n
    b.box(side*(a+length/n/2),0,z,length/n,h,.045,i%2?white:red,S.paint)
  }
  // Counterweight behind the pivot.
  b.box(-side*.34,0,z,.68,.09,.05,iron,S.steel)
  b.box(-side*.58,-.03,z,.26,.26,.1,dark,S.steel)
  b.bar([0,0,0],[0,0,z+.05],.05,iron,S.steel)
  return b
}

function railingModel(b,site,[[x,z],[u,v]]){
  const a=[x-site.x,z-site.z],d=[u-site.x,v-site.z],y=ground(x,z)-.02,t=ground(u,v)-.02
  for(const [p,h] of [[a,y],[d,t]])b.bar([p[0],h-.25,p[1]],[p[0],h+1.05,p[1]],.03,zinc,S.steel)
  for(const h of [.55,1.05])for(let i=0;i<5;i++){
    const p=k=>[a[0]+(d[0]-a[0])*k/5,y+(t-y)*k/5+h,a[1]+(d[1]-a[1])*k/5]
    b.bar(p(i),p(i+1),.028,i%2?white:red,S.paint)
  }
}

function lampModel(site,color,mat){
  const root=new T.Group(),b=new Batch(),pos=[],uv=[],idx=[]
  const tone=color==='red'?0xff2521:0xffb71a
  for(const mast of site.masts)if(mast.light){
    const [,y,z]=lampAt(mast,color),first=b.p.length,base=ground(...mast.at)
    b.fan(Array.from({length:14},(_,i)=>[.098*Math.cos(i*Math.PI/7),y+.098*Math.sin(i*Math.PI/7),z]),tone,S.light)
    place(b,first,mast,site,base)
    const glow=new Batch()
    glow.quad([-.45,y-.45,z+.03],[.45,y-.45,z+.03],[.45,y+.45,z+.03],[-.45,y+.45,z+.03],tone)
    place(glow,0,mast,site,base)
    const n=pos.length/3
    pos.push(...glow.p);uv.push(0,0,1,0,1,1,0,1);idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  if(!pos.length)return root
  b.mesh(mat.main,root)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(idx)
  root.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map:mat.flare,color:tone,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,opacity:.61})))
  return root
}

export function crossingModel(site,mat){
  const root=new T.Group(),b=new Batch(),arms=[]
  root.name='Bahnübergang '+site.name
  root.position.set(site.x,0,site.z)
  for(const [items,build] of [[site.masts,mastModel],[site.arms,driveModel]])for(const item of items){
    const first=b.p.length
    build(b,item)
    place(b,first,item,site,ground(...item.at))
  }
  for(const railing of site.railings)railingModel(b,site,railing)
  b.mesh(mat.main,root)
  for(const arm of site.arms){
    const [x,z]=arm.at,turn=new T.Group(),beam=new T.Group()
    turn.position.set(x-site.x,ground(x,z)+pivot,z-site.z)
    turn.rotation.y=-arm.angle
    armModel(arm).mesh(mat.main,beam)
    turn.add(beam);root.add(turn)
    arms.push({beam,side:arm.side})
  }
  const lamps={red:lampModel(site,'red',mat),amber:lampModel(site,'amber',mat)}
  root.add(lamps.red,lamps.amber)
  root.userData.show=t=>{
    const open=(1-armDrop(t))*1.5
    for(const {beam,side} of arms)beam.rotation.z=side*open
    lamps.amber.visible=t>0&&t<=amber
    lamps.red.visible=t>amber
  }
  root.userData.show(0)
  return root
}

export function buildLevelCrossings(mat){
  const group=new T.Group(),models=new Map(),control=createCrossingControl()
  group.name='Bahnübergänge'
  group.userData.update=sim=>{
    const clocks=control(sim),{x,y,z,level=y}=sim.track.frame(sim.s)
    let ring=0
    for(const site of crossings){
      const d=Math.hypot(site.x-x,site.z-z),t=clocks[site.index]
      let model=models.get(site)
      if(d>range+70||level<4){
        if(model){dispose(model,mat.shared);models.delete(site)}
        continue
      }
      // The web version loads the terrain by district.
      if(!model&&d<range&&loaded(site)){
        model=crossingModel(site,mat)
        group.add(model);models.set(site,model)
      }
      model?.userData.show(t)
      if(site.bell&&control.closing.has(site.index))ring=Math.max(ring,Math.min(1,14/Math.max(14,d))-.05)
    }
    sim.crossingBell=ring
  }
  return group
}
