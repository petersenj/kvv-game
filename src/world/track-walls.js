import { Group } from 'three'
import { complete } from '../shared/steps.js'
import { walls } from './track-walls-data.js'
import { wallGraffiti } from './track-walls-graffiti.js'
import { decorate } from './tunnels/graffiti.js'
import { Batch,S,dispose,tint } from '../rendering/geometry.js'
import { elevationNear } from '../track/gradients.js'
import { wornWalls } from './track-walls-worn.js'
import { hedges } from './track-walls-data.js'

// Walls along the tramway and the Rhine valley railway in Hagsfeld and
// Friedrichstal, from
// scripts/build-track-walls.py. OSM gives no height for some of them. They
// then get the height mapped on the others in this row.
const usual=2.5,step=2,ground=-.2,half=.12
const colours={brown:0x937a61,'#CCCC66':0xaeb58a,gray:0x8b918f,green:0x5d7659,'#C0C0C0':0xb4b9b8}
const looks={
  concrete:{colour:0xb3b4ad},
  stone:{colour:0x8b7a66,posts:true},
  metal:{colour:0x937a61,posts:true,ribs:true},
  glass:{colour:0x8fa6a0,posts:true,glass:true},
  worn:{colour:0xa5a69e}
}

// Cross sections up to two metres apart, with their normal and rail height.
// The normal is lengthened at bends, so that both faces keep their distance.
function sections(points){
  const legs=[]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,length=Math.hypot(dx,dz)
    if(length>.05)legs.push({x,z,dx:dx/length,dz:dz/length,length})
  }
  const runs=[]
  let rows
  for(const [i,leg]of legs.entries()){
    const before=legs[i-1],after=legs[i+1],n=Math.ceil(leg.length/step)
    // Two separate walls meet at a sharp corner.
    const joins=q=>q&&q.dx*leg.dx+q.dz*leg.dz>.7
    if(!joins(before))runs.push(rows=[])
    for(let k=joins(before)?1:0;k<=n;k++){
      const s=leg.length*k/n,x=leg.x+s*leg.dx,z=leg.z+s*leg.dz
      let nx=-leg.dz,nz=leg.dx
      if(k===n&&joins(after)){
        const u=nx-after.dz,v=nz+after.dx,scale=2/(u*u+v*v)
        nx=u*scale;nz=v*scale
      }
      rows.push({x,z,nx,nz,rail:11.5+elevationNear(x,z,0,0,12)})
    }
  }
  return runs
}

export const trackWalls=walls.map(({id,row,place,wall,material,colour,height,points})=>{
  // The far side of the railway is weathered, with panes in between.
  const worn=row==='railway'&&material!=='glass'
  const kind=worn?'worn':material in looks?material:wall==='noise_barrier'?'metal':'concrete'
  return {id,row,place,kind,metal:material==='metal',...looks[kind],...colours[colour]&&{colour:colours[colour]},
    // The wall in Hagsfeld is painted white.
    ...worn&&!place&&{colour:0xfffdf4},height:height??usual,runs:sections(points)}
})

// A hedge as high as the wall next to it takes over at its northern end.
const hedge=hedges.map(({points})=>({kind:'hedge',height:3.4,runs:sections(points)}))
const inHagsfeld=[...trackWalls.filter(w=>!w.place),...hedge],inFriedrichstal=trackWalls.filter(w=>w.place)

function build(b,panes,{kind,colour,posts,ribs,glass,height,runs}){
  // These have a model of their own.
  if(kind==='worn'||kind==='hedge')return
  const top=ground+height
  for(const rows of runs){
    const at=(q,u,y)=>[q.x+u*q.nx,q.rail+y,q.z+u*q.nz]
    const face=(batch,a,c,u,low,high,tone,surface)=>
      batch.quad(at(a,u,low),at(c,u,low),at(c,u,high),at(a,u,high),tone,surface)
    const slab=(a,c,r,low,high,tone,surface)=>{
      for(const u of [-r,r])face(b,a,c,u,low,high,tone,surface)
      b.quad(at(a,-r,high),at(c,-r,high),at(c,r,high),at(a,r,high),tone,surface)
    }
    const end=(q,r,low,high,tone,surface)=>
      b.quad(at(q,-r,low),at(q,r,low),at(q,r,high),at(q,-r,high),tone,surface)
    // The base reaches below the ballast, also where the land falls away.
    const base=posts?.35:top
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],c=rows[i]
      slab(a,c,half,-.7,base,posts?0x92948e:colour,S.concrete)
      if(!posts){
        slab(a,c,half+.04,top,top+.08,0xc4c5be,S.concrete)
        for(const u of [-half-.04,half+.04])b.quad(at(a,0,top),at(c,0,top),at(c,u,top),at(a,u,top),0x8c8e88,S.concrete)
      }else if(glass){
        face(panes,a,c,0,base,top-.05,colour,S.window)
        slab(a,c,.03,top-.05,top,0x5d6663,S.steel)
      }else if(ribs){
        const n=Math.max(1,Math.round((top-base)/.25)),h=(top-base)/n
        for(let k=0;k<n;k++)for(const side of [-1,1]){
          // Each cassette leans out and casts a dark line on the next one.
          const y=base+k*h,[low,high]=[side*.075,side*.05]
          b.quad(at(a,low,y),at(c,low,y),at(c,high,y+h),at(a,high,y+h),tint(colour,k%2?.96:1.04),S.matte)
          b.quad(at(a,high,y+h),at(c,high,y+h),at(c,low,y+h),at(a,low,y+h),tint(colour,.6),S.matte)
        }
        slab(a,c,.09,top,top+.04,tint(colour,.8),S.matte)
      }else slab(a,c,.08,base,top,colour,S.concrete)
    }
    for(const q of [rows[0],rows.at(-1)]){
      end(q,half,-.7,base,posts?0x92948e:colour,S.concrete)
      if(!posts)end(q,half+.04,top,top+.08,0xc4c5be,S.concrete)
      else if(!glass)end(q,.07,base,top,colour,ribs?S.matte:S.concrete)
    }
    if(posts)for(const [i,q]of rows.entries()){
      if(i%2&&i<rows.length-1)continue
      const l=Math.hypot(q.nx,q.nz),n=[q.nx/l,q.nz/l],p=(u,v,y)=>
        [q.x+u*n[0]+v*n[1],q.rail+y,q.z+u*n[1]-v*n[0]]
      for(const [u,v]of [[-.11,0],[.11,0],[0,-.08],[0,.08]]){
        const [x,z]=u?[u,.08]:[.11,v]
        b.quad(p(u||-x,u?-z:v,base-.05),p(u||x,u?z:v,base-.05),p(u||x,u?z:v,top+.07),p(u||-x,u?-z:v,top+.07),0x6d7371,S.steel)
      }
      b.quad(p(-.11,-.08,top+.07),p(.11,-.08,top+.07),p(.11,.08,top+.07),p(-.11,.08,top+.07),0x6d7371,S.steel)
    }
  }
}

export const trackWallModel=(mat,rows=inHagsfeld)=>complete(wallSteps(mat,rows))

function* wallSteps(mat,trackWalls){
  const group=new Group(),b=new Batch(),panes=new Batch()
  const {x,z}=trackWalls[0].runs[0][0]
  wornWalls(group,mat,trackWalls.filter(w=>w.kind==='worn'||w.kind==='hedge'),x,z)
  yield
  group.name='Track walls'
  group.position.set(x,0,z)
  const local=q=>({...q,x:q.x-x,z:q.z-z})
  const drawn=trackWalls.map(wall=>({...wall,runs:wall.runs.map(rows=>rows.map(local))}))
  for(const wall of drawn){build(b,panes,wall);yield}
  b.mesh(mat.main,group)
  panes.mesh(mat.glazing,group)
  wallGraffiti(group,drawn,[x,z],mat)
  return group
}

function bounds(walls){
  const all=walls.flatMap(w=>w.runs.flat())
  return ['x','z'].map(k=>[Math.min(...all.map(q=>q[k])),Math.max(...all.map(q=>q[k]))])
}
const box=bounds(inHagsfeld),far=bounds(inFriedrichstal)

export const friedrichstalWallModel=mat=>trackWallModel(mat,inFriedrichstal)

// Start the geometry outside the view. Upload in the same queue as stations,
// then paint progressively so no frame has to draw every canvas at once.
function streamWalls(mat,scene,prep,key,rows,bounds){
  let model
  return {update({track,s}){
    const f=track.frame(s)
    const distance=Math.hypot(...[f.x,f.z].map((p,i)=>Math.max(bounds[i][0]-p,p-bounds[i][1],0)))
    if(!model&&distance<710){
      model=prep?prep.request(key,distance<600,()=>wallSteps(mat,rows),{later:true}):
        distance<600?trackWallModel(mat,rows):null
      if(model)scene.add(model)
    }
    if(model&&distance>760){dispose(model,mat.shared);model=null}
    if(model)decorate(model,3)
  }}
}

export const buildTrackWalls=(mat,scene,prep)=>streamWalls(mat,scene,prep,'walls/hagsfeld',inHagsfeld,box)
export const buildFriedrichstalWalls=(mat,scene,prep)=>streamWalls(mat,scene,prep,'walls/friedrichstal',inFriedrichstal,far)
