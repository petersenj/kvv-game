import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Group,Mesh,Sphere,Vector3} from 'three'
import {Batch,S,tint,random} from '../rendering/geometry.js'
import {writePose} from '../passengers/passengers.js'
import {personModel,promenade} from '../stations/hbf/plaza-people.js'
import {reliefDrop} from './terrain/relief.js'
import {scenes} from './street-scenes-data.js'

// Market stalls, café terraces and people in the street. The furniture of a
// tile is one mesh, the people are one mesh for every 32 m of street. The people and the goods on
// display are only built with the graphics option "Straßenleben", and are gone
// at night.
const size=192,street=11.3
const wood=0x8a6446,steel=0x737a7c,iron=0x33393a,white=0xe4e1d8
const furnitureRange=260,peopleRange=150,nearRange=30,group=32
export const groundAt=(x,z)=>street-reliefDrop(x,z)

class Scene {
  constructor(ix,iz){
    this.x=ix*size;this.z=iz*size
    this.solid=new Batch();this.goods=new Batch();this.people=new Map()
  }
  // Build around the origin, then turn and stand the parts on the ground.
  // The front of a part is its local +z side, yaw 0 is towards the south.
  put(x,z,yaw,build){
    const parts=[this.solid,this.goods],starts=parts.map(b=>b.p.length),c=Math.cos(yaw),s=Math.sin(yaw)
    build()
    const y=groundAt(x,z)-street
    for(const [i,{p}] of parts.entries())for(let k=starts[i];k<p.length;k+=3){
      const u=p[k],v=p[k+2]
      p[k]=x-this.x+u*c+v*s;p[k+1]+=y;p[k+2]=z-this.z+v*c-u*s
    }
  }
  // Someone looking in the direction of yaw, which is measured as above.
  person(x,z,yaw,k,pose='idle'){
    const model=personModel(k%12,pose),n=model.position.length,cell=Math.floor(x/group)
    if(!this.people.has(cell))this.people.set(cell,Object.assign(new Batch(),{far:[]}))
    const people=this.people.get(cell),first=people.p.length/3
    const attributes={position:{array:new Float32Array(n)},normal:{array:new Float32Array(n)}}
    writePose({model,offset:0,scale:.93+k*37%11/100,floor:groundAt(x,z)-street+.036},attributes,x-this.x,z-this.z,yaw+Math.PI/2)
    for(const v of attributes.position.array)people.p.push(v)
    for(const v of model.tone)people.attr.push(v)
    for(const i of model.index)people.idx.push(first+i)
    for(const i of model.far)people.far.push(first+i)
  }
}

// An eight-sided lump, enough for a fruit or a flower.
function lump(b,x,y,z,r,color){
  const n=b.p.length/3
  for(const v of [[x,y+r,z],[x,y-r,z],[x+r,y,z],[x,y,z+r],[x-r,y,z],[x,y,z-r]])b.vertex(v,color,S.matte)
  for(let i=0;i<4;i++){
    const a=n+2+i,c=n+2+(i+1)%4
    b.idx.push(n,c,a,n+1,a,c)
  }
}

const produce=[0xb8322a,0xd98a2b,0x6f9440,0xe0b93c,0x8a3a5c,0x4f7434,0xc9633a,0xd8d2b0]
const flowers=[0xd45a7a,0xe8c84a,0xf0ece0,0xb23a3a,0x9a6ab8,0xe89048]
function crate(scene,x,y,z,color,rand,bloom){
  const {solid,goods}=scene
  solid.box(x,y+.07,z,.56,.14,.4,wood)
  if(bloom){
    for(let i=0;i<9;i++){
      const u=x+(i%3-1)*.18,v=z+((i/3|0)-1)*.13,h=.3+rand()*.14
      goods.box(u,y+.12+h/2,v,.07,h,.07,0x5c7d3c)
      lump(goods,u,y+.14+h,v,.075,flowers[rand()*6|0])
    }
    return
  }
  for(let i=0;i<12;i++)lump(goods,x+(i%4-1.5)*.13+rand()*.02,y+.16+rand()*.03,z+((i/4|0)-1)*.12,.075,tint(color,.88+rand()*.24))
}

// Pitched canvas roof on four posts, with goods on two stepped tables.
function stall(scene,{colors=[0x3f8f86,white],goods='fruit',seed=5}){
  const b=scene.solid,rand=random(seed*911),w=3.4,d=2.4
  for(const x of [-w/2+.08,w/2-.08])for(const z of [-d/2+.08,d/2-.08])b.box(x,1.1,z,.05,2.2,.05,steel,S.steel)
  const n=8,rise=[[-d/2-.15,2.12],[0,2.72],[d/2+.45,2.14]]
  for(let i=0;i<n;i++){
    const l=-w/2-.1+i*(w+.2)/n,r=l+(w+.2)/n,c=colors[i%colors.length]
    for(let j=0;j<2;j++){
      const [z,y]=rise[j],[v,h]=rise[j+1]
      b.quad([l,y,z],[l,h,v],[r,h,v],[r,y,z],c)
      b.quad([l,y-.02,z],[r,y-.02,z],[r,h-.02,v],[l,h-.02,v],tint(c,.62))
    }
    const [z,y]=rise[2]
    b.quad([l,y-.24,z],[r,y-.24,z],[r,y,z],[l,y,z],tint(c,.94))
    b.quad([l,y-.24,z-.01],[l,y,z-.01],[r,y,z-.01],[r,y-.24,z-.01],tint(c,.62))
  }
  // Cloth at the back and around the table.
  b.box(0,1.15,-d/2+.06,w-.2,1.9,.02,tint(colors[0],.8))
  b.box(0,.42,.62,w-.25,.84,.72,tint(colors[0],.7))
  b.box(0,.86,.62,w-.15,.05,.85,wood)
  b.box(0,1.02,.24,w-.15,.28,.05,wood)
  for(let i=0;i<5;i++){
    const x=(i-2)*.62
    if(goods==='bread'){
      for(let j=0;j<3;j++)scene.goods.box(x,.96+j*.02,.42+j*.2,.46,.13,.15,tint([.62,.39,.2],.85+rand()*.4))
    }else for(const [y,z] of [[.89,.82],[1.0,.42]])crate(scene,x,y,z,produce[(i*3+(z>.5?0:2)+seed)%8],rand,goods==='flowers')
  }
  for(const x of [-1,1])crate(scene,x*1.1,0,1.3,produce[(seed+x+8)%8],rand,goods==='flowers')
}

// Sales van with a raised hatch along its front side.
function van(scene,{color=0x9c2f2c}){
  const b=scene.solid,w=4.6,d=2.1
  b.box(0,.72,0,w,.5,d,color)
  b.box(0,2.32,0,w,.26,d,white)
  b.box(0,1.5,-d/2+.04,w,1.4,.08,white)
  for(const x of [-1,1])b.box(x*(w/2-.15),1.5,0,.3,1.4,d,white)
  b.box(0,1.05,d/2+.12,w-.6,.06,.46,0xb9bcb8,S.steel)
  b.box(0,1.2,.2,w-.7,.36,.7,0x9fb0b2,S.steel)
  b.quad([-w/2+.3,2.36,d/2],[-w/2+.3,2.62,d/2+1.1],[w/2-.3,2.62,d/2+1.1],[w/2-.3,2.36,d/2],white)
  b.quad([-w/2+.3,2.33,d/2],[w/2-.3,2.33,d/2],[w/2-.3,2.59,d/2+1.1],[-w/2+.3,2.59,d/2+1.1],tint(white,.7))
  // Driver's cab
  b.box(w/2+.55,.85,0,1.1,.76,d-.05,white)
  b.quad([w/2+1.1,1.2,-d/2+.08],[w/2+.4,2.1,-d/2+.15],[w/2+.4,2.1,d/2-.15],[w/2+1.1,1.2,d/2-.08],0x222a2f,S.matte)
  for(const s of [-1,1]){
    b.fan(s>0?[[w/2,1.2,s*(d/2-.06)],[w/2+1.1,1.2,s*(d/2-.06)],[w/2+.4,2.1,s*(d/2-.13)],[w/2,2.1,s*(d/2-.13)]]:
      [[w/2,2.1,s*(d/2-.13)],[w/2+.4,2.1,s*(d/2-.13)],[w/2+1.1,1.2,s*(d/2-.06)],[w/2,1.2,s*(d/2-.06)]],0x2c353a)
    for(const x of [-w/2+.9,w/2+.35])b.bar([x,.33,s*(d/2-.2)],[x,.33,s*(d/2+.02)],.33,0x1c1e20,S.rubber,10)
  }
  b.box(w/2+.2,2.11,0,.44,.05,d-.3,white)
  const rand=random(77)
  for(let i=0;i<12;i++)scene.goods.box((i-5.5)*.31,1.44,.2+rand()*.15,.22,.12,.3,tint([[.63,.3,.25],[.88,.74,.42],[.78,.52,.42]][i%3],.85+rand()*.3))
}

function chair(b,x,z,s,color){
  for(const u of [-.18,.18]){
    b.box(x+u,.21,z-s*.17,.025,.42,.025,iron)
    b.box(x+u,.42,z+s*.18,.025,.84,.025,iron)
  }
  b.box(x,.39,z,.42,.035,.4,color)
  b.box(x,.7,z+s*.19,.42,.24,.025,color)
}
function table(scene,x,z,color,seats,rand){
  const b=scene.solid
  b.box(x,.015,z,.42,.03,.42,iron)
  b.box(x,.37,z,.05,.7,.05,iron)
  b.box(x,.735,z,.7,.03,.7,tint([.86,.82,.75],1))
  for(const s of seats)chair(b,x,z+s*.62,s,color)
  for(let i=0;i<seats.length;i++)scene.goods.box(x+rand()*.36-.18,.79,z+rand()*.36-.18,.075,.08,.075,i%2?0xf2efe6:0x8a5a34)
  scene.goods.box(x+.02,.79,z,.06,.1,.06,0x5b7f49)
}
function parasol(b,x,z,color,r=1.45){
  b.box(x,.05,z,.55,.1,.55,0x6a6c6b,S.concrete)
  b.box(x,1.3,z,.05,2.6,.05,steel,S.steel)
  const rim=[[-r,-r],[r,-r],[r,r],[-r,r]]
  for(let i=0;i<4;i++){
    const [u,v]=rim[i],[p,q]=rim[(i+1)%4],c=tint(color,i%2?.94:1.02)
    b.fan([[x,2.95,z],[x+p,2.42,z+q],[x+u,2.42,z+v]],c)
    b.fan([[x,2.93,z],[x+u,2.4,z+v],[x+p,2.4,z+q]],tint(color,.66))
    b.quad([x+u,2.26,z+v],[x+u,2.42,z+v],[x+p,2.42,z+q],[x+p,2.26,z+q],c)
    b.quad([x+p,2.26,z+q],[x+p,2.42,z+q],[x+u,2.42,z+v],[x+u,2.26,z+v],tint(c,.8))
  }
}
// Two planks on folding legs with a bench on either side.
function beerTable(scene,x,z,rand){
  const b=scene.solid,plank=0xb98a52
  b.box(x,.74,z,2,.045,.6,plank)
  for(const u of [-.75,.75])b.box(x+u,.36,z,.05,.72,.46,iron)
  for(const v of [-.62,.62]){
    b.box(x,.395,z+v,2,.04,.27,tint(plank,.9))
    for(const u of [-.75,.75])b.box(x+u,.19,z+v,.05,.38,.2,iron)
  }
  for(let i=0;i<4;i++)scene.goods.box(x+(i-1.5)*.45+rand()*.16,.835,z+(i%2?.17:-.17),.075,.15,.075,i%3?0xd9962c:0xf2efe6)
}
// Low wall of sandstone blocks below a coping, along a line which leaves out
// the gates. Short lengths follow the slope of the ground.
function stoneWall(scene,{points,height=1,courses=3,thick=.36,seed=1}){
  const rand=random(seed*313),t=thick,h=height/courses
  for(let i=1;i<points.length;i++){
    const [a,c]=points[i-1],[p,q]=points[i],length=Math.hypot(p-a,q-c)
    if(points[i].gate)continue
    const n=Math.ceil(length/1.5),w=length/n
    for(let j=0;j<n;j++){
      const f=(j+.5)/n
      scene.put(a+(p-a)*f,c+(q-c)*f,Math.atan2(c-q,p-a),()=>{
        const b=scene.solid
        b.box(0,-.12,0,w,.26,t,0x85705f,S.concrete)
        for(let k=0;k<courses;k++){
          const cut=w*(.3+rand()*.4)
          for(const [l,r] of [[-w/2,cut-w/2],[cut-w/2,w/2]]){
            b.box((l+r)/2,(k+.5)*h,0,r-l,h,t-rand()*.04,tint(0xa98d78,.8+rand()*.34),S.concrete)
          }
        }
        b.box(0,height+.04,0,w+.02,.09,t+Math.min(.1,t*.2),0xb7a594,S.concrete)
      })
    }
  }
}
// Grass behind a stone kerb, a little above the ground around it. The corners
// run from the north-west over the south.
function bed(scene,o){
  const [a,b,c,d]=o.points,n=10,m=3
  stoneWall(scene,{...o,height:.16,courses:1,thick:.24,points:[a,b,c,d,a]})
  const at=(i,j)=>{
    const u=i/n,v=j/m,[x,z]=[0,1].map(k=>(a[k]*(1-v)+b[k]*v)*(1-u)+(d[k]*(1-v)+c[k]*v)*u)
    return [x-scene.x,groundAt(x,z)-street+(i%n&&j%m?.25:.19),z-scene.z]
  }
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)
    scene.solid.quad(at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j),0x7f9450,S.lawn)
}
// Cloth on two arms along the wall behind a terrace.
function awning(b,w,back,front,color){
  const l=-w/2,r=w/2,high=2.95,low=2.4,under=tint(color,.62)
  b.quad([l,high,back],[l,low,front],[r,low,front],[r,high,back],color)
  b.quad([l,high-.02,back],[r,high-.02,back],[r,low-.02,front],[l,low-.02,front],under)
  b.quad([l,low-.2,front],[r,low-.2,front],[r,low,front],[l,low,front],tint(color,.94))
  b.quad([l,low-.2,front-.01],[l,low,front-.01],[r,low,front-.01],[r,low-.2,front-.01],under)
  for(const x of [l+.1,0,r-.1])b.bar([x,2.45,back],[x,low-.03,front-.05],.02,steel,S.steel,5)
}
function planter(scene,x,z,seed){
  scene.solid.box(x,.24,z,.9,.48,.36,0x70695f)
  const rand=random(seed*131+7)
  for(let i=0;i<9;i++)lump(scene.solid,x+(i%5-2)*.17,.56+rand()*.12,z+(rand()-.5)*.2,.15,tint([.36,.5,.25],.8+rand()*.5))
  for(let i=0;i<7;i++)lump(scene.goods,x+(rand()-.5)*.75,.68+rand()*.1,z+(rand()-.5)*.3,.05,flowers[(seed+i%2)%6])
}

// Rows of tables along the local x axis. Every second table has company.
function cafe(scene,row){
  const {x,z,yaw,tables,rows=1,gap=1.75,chairs=0x9c7550,parasols,color=white,seed=1}=row
  const rand=random(seed*577),c=Math.cos(yaw),s=Math.sin(yaw)
  const at=(u,v)=>[x+u*c+v*s,z+v*c-u*s]
  const depth=2.1
  scene.put(x,z,yaw,()=>{
    for(let j=0;j<rows;j++)for(let i=0;i<tables;i++){
      const u=(i-(tables-1)/2)*gap,v=(j-(rows-1)/2)*depth
      if(row.benches)beerTable(scene,u,v,rand)
      else table(scene,u,v,chairs,[-1,1],rand)
    }
    if(parasols)for(let i=0;i<parasols;i++)parasol(scene.solid,(i-(parasols-1)/2)*tables*gap/parasols+(rows>1?0:.45),0,color,row.r)
    if(row.awning)awning(scene.solid,row.awning,-row.wall,.8,color)
    const w=tables*gap/2+.25
    if(row.planters!==false)for(const u of [-w,w])planter(scene,u,0,seed+(u>0))
    // Folding menu board
    menuBoard(scene.solid,w-.1,rows*depth/2+.1)
  })
  for(let j=0;j<rows;j++)for(let i=0;i<tables;i++){
    if((i+j+seed)%3===2)continue
    const u=(i-(tables-1)/2)*gap,v=(j-(rows-1)/2)*depth
    for(const side of [-1,1])for(const [n,seat] of (row.benches?[-.5,.45]:[0]).entries()){
      if(rand()<(row.benches?.35:.22))continue
      const [px,pz]=at(u+seat,v+side*.62)
      scene.person(px,pz,yaw+(side>0?Math.PI:0),(seed*5+i*3+j*7+n*5+(side>0?1:4))%12,'sitting')
    }
  }
}
function menuBoard(b,x,z){
  b.quad([x-.27,.02,z+.2],[x+.27,.02,z+.2],[x+.27,1,z],[x-.27,1,z],0x2b302e)
  b.quad([x+.27,.02,z-.2],[x-.27,.02,z-.2],[x-.27,1,z],[x+.27,1,z],0x2b302e)
  for(let i=0;i<5;i++)b.box(x+(i%2?-.04:0),.8-i*.13,z+.055+i*.027,i%2?.26:.38,.025,.008,0xd8d2be)
}

// The length of a step, and how far it lowers the hips.
const gait=(k,n)=>{
  const swing=.385+((k*7+n)%6)*.011
  return {steps:[{},{}],reach:.81*Math.sin(swing),dip:.81*(1-Math.cos(swing))}
}

// Passers-by on closed walks. One mesh for a tile, posed 30 times a second.
function walkers(scene,plan){
  const people=[]
  for(const {points,speed=1.2,who} of plan){
    const path=promenade(points.map(([x,z])=>[x-scene.x,z-scene.z]),speed,(x,z)=>groundAt(x+scene.x,z+scene.z)-street+.036)
    for(const [at,k,side=0] of who)people.push({model:personModel(k,'walking'),path,side,scale:.93+k*37%11/100,
      start:path.length*at,...gait(k,people.length)})
  }
  let total=0
  for(const p of people){p.offset=total;total+=p.model.position.length}
  const g=new BufferGeometry(),tone=new Float32Array(total/3*4),near=[],far=[]
  for(const {model,offset} of people){
    tone.set(model.tone,offset/3*4)
    for(const i of model.index)near.push(i+offset/3)
    for(const i of model.far)far.push(i+offset/3)
  }
  g.setIndex(near.concat(far))
  g.setAttribute('tone',new BufferAttribute(tone,4))
  for(const key of ['position','normal'])g.setAttribute(key,new BufferAttribute(new Float32Array(total),3).setUsage(DynamicDrawUsage))
  g.boundingSphere=new Sphere(new Vector3(size/2,0,size/2),size)
  let last=-1
  return {geometry:g,near:near.length,pose(time){
    const frame=Math.floor(time*30)
    if(frame===last)return
    last=frame
    for(const p of people){
      p.path.pose(p,time)
      writePose(p,g.attributes,p.x,p.z,p.yaw,p.pace,1)
    }
    g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true
  }}
}

const builders={stall,van,parasol:(scene,{color=white,r})=>parasol(scene.solid,0,0,color,r)}
// The plan of a tile, also used by the tests: everything with its place.
export const scenePlan=(ix,iz)=>scenes.filter(o=>Math.floor(o.x/size)===ix&&Math.floor(o.z/size)===iz)

export function buildStreetScene(ix,iz,mat){
  const everything=scenePlan(ix,iz),plan=everything.filter(o=>o.kind!=='walk'),walks=everything.filter(o=>o.kind==='walk')
  if(!plan.length)return null
  const scene=new Scene(ix,iz),root=new Group()
  root.name='Straßenleben'
  root.position.set(scene.x,street,scene.z)
  let ready=false,centre,reach,solid,crowd
  const groups=[]
  function build(full){
    for(const o of plan){
      if(o.kind==='people'){if(full)scene.person(o.x,o.z,o.yaw,o.k,o.pose)}
      else if(o.kind==='cafe')cafe(scene,o)
      else if(o.kind==='wall')stoneWall(scene,o)
      else if(o.kind==='bed')bed(scene,o)
      else if(o.kind==='planter')scene.put(o.x,o.z,o.yaw,()=>planter(scene,0,0,o.seed))
      else scene.put(o.x,o.z,o.yaw,()=>builders[o.kind](scene,o))
    }
  }
  build(false)
  solid=scene.solid.mesh(mat.main,root)
  solid.geometry.computeBoundingSphere()
  ;({center:centre,radius:reach}=solid.geometry.boundingSphere)
  root.userData.update=(x,z,settings,time=0,night=false)=>{
    const d=Math.max(0,Math.hypot(centre.x+scene.x-x,centre.z+scene.z-z)-reach)
    root.visible=d<furnitureRange
    const show=!!settings.scenery&&!night&&d<peopleRange
    if(show&&!ready){
      ready=true
      scene.solid=new Batch();scene.goods=new Batch();scene.people=new Map()
      build(true)
      for(const b of scene.people.values()){
        // Two index ranges share the vertices, near and far.
        const near=b.idx.length
        for(const i of b.far)b.idx.push(i)
        const mesh=b.mesh(mat.main,root),{geometry}=mesh
        geometry.computeBoundingSphere()
        groups.push({mesh,near,geometry})
      }
      scene.shown=[...groups.map(g=>g.mesh),scene.goods.mesh(mat.main,root)].filter(Boolean)
      if(walks.length){
        crowd=walkers(scene,walks)
        const mesh=new Mesh(crowd.geometry,mat.main)
        root.add(mesh)
        scene.shown.push(mesh)
      }
      scene.solid=scene.goods=scene.people=null
    }
    for(const mesh of scene.shown||[])mesh.visible=show
    const detail=(geometry,near,close)=>close?geometry.setDrawRange(0,near):geometry.setDrawRange(near,Infinity)
    if(show)for(const {geometry,near} of groups){
      const {center}=geometry.boundingSphere
      detail(geometry,near,Math.hypot(center.x+scene.x-x,center.z+scene.z-z)<nearRange)
    }
    if(show&&crowd){
      crowd.pose(time)
      detail(crowd.geometry,crowd.near,d<nearRange)
    }
  }
  scene.solid=scene.goods=scene.people=null
  return root
}
