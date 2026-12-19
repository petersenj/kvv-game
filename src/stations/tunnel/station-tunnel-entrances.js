import * as T from 'three'
import { Batch,S,canvas } from '../../rendering/geometry.js'
import { streetStairs } from './station-tunnel-street-stairs.js'
import { stationMotion,liftPhase } from './station-tunnel-motion.js'
import { makeSigns } from '../../rendering/signage.js'
import { stations } from '../../network/network.js'
import { entrances,liftHouses } from './station-tunnel-entrance-data.js'

const tiles=new Map()
for(const [kind,rows] of [['stairs',entrances],['lift',liftHouses]]){
  for(const row of rows){
    const [,osm,x,z,a,b]=row
    const ix=Math.floor((kind==='stairs'?(x+a)/2:x)/192)
    const iz=Math.floor((kind==='stairs'?(z+b)/2:z)/192)
    const key=ix+','+iz
    if(!tiles.has(key))tiles.set(key,[])
    // Keep the open end fixed to the footway at Europaplatz. The tactile
    // ramp and railing of the raised tram stop need 45 cm at the far end.
    const trim=osm===1012825281?Math.atan2(.45,Math.hypot(a-x,b-z)):0
    const yaw=kind==='stairs'?Math.atan2(a-x,b-z)+trim:Math.PI*(90-a)/180
    tiles.get(key).push({kind,row,yaw,osm})
  }
}
export const hasTunnelEntrances=(ix,iz)=>tiles.has(ix+','+iz)
// This one lift house at Kronenplatz is also present in the city survey.
export function suppressTunnelEntrance(o){
  return o.ix===4&&o.iz===-4&&o.style===9&&o.seed===11&&Math.hypot(o.x-915.58,o.z+645.29)<1
}

const steel=0xb9c0c2,dark=0x32383d,stone=0xc6beb1,cap=0xe0dace
const level=11.437
const blueGlass=new WeakMap()
function liftGlass(mat){
  if(blueGlass.has(mat))return blueGlass.get(mat)
  const {vertexShader,fragmentShader,uniforms}=mat.glazing
  const glass=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
    transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide,
    defines:{GLAZING:1,HALL_LIFT:1}})
  mat.shared.add(glass)
  blueGlass.set(mat,glass)
  return glass
}

// Bridge the height difference between the tiled landings and the lower
// footway with a continuous sloping pavement, including the tactile strip.
function apron(b,start,length,r,width,guide){
  const p=(u,t,y=0)=>[u,.003-.125*t+y,start+length*t]
  b.quad(p(-r,0),p(r,0),p(width,1),p(-width,1),0xc9c3b9,S.concrete)
  for(const s of [-1,1]){
    b.fan([p(r*s,0),p(width*s,1),p(r*s,0,-.153)],0x908e87,S.concrete)
  }
  if(guide==null)return
  for(let i=-3;i<=3;i++){
    const x=guide+i*.044
    b.quad(p(x-.012,0,.013),p(x+.012,0,.013),p(x+.012,1,.013),p(x-.012,1,.013),0xf3efe7)
  }
}

function legend(id,house){
  const {name,sub}=stations[id]
  const title=name+(sub&&id!=='eu'?' ('+sub+')':'')
  if(house)return canvas(640,224,g=>{
    g.font='565 147px Inter'
    g.fillStyle='#ffcb13'
    g.fillText('U',0,127)
    g.font='535 42px Inter'
    g.shadowColor='#182538';g.shadowBlur=2.5
    g.fillStyle='#fffcf2'
    g.fillText(title,6,197,625)
  })
  const label=title.replace(/[()]/g,'').toUpperCase()
  return canvas(960,62,(g,w,h)=>{
    g.font='520 41px Inter'
    g.textBaseline='middle'
    g.fillStyle='#9b1d21'
    const gap=5
    const width=g.measureText(label).width+gap*(label.length-1)
    g.scale(w/width,1)
    let x=0
    for(const c of label){
      g.fillText(c,x,h/2)
      x+=g.measureText(c).width+gap
    }
  })
}

// The local +z axis points down the stair or out of the lift door. Bake
// the small above-ground elements into shared tile meshes after assembly.
function frame(scene,item){
  const {b,glass,signs,text}=scene,{row,kind,yaw}=item
  const [id,,x,z]=row
  const ox=x-scene.x,oz=z-scene.z
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const pt=(u,y,v)=>[ox+c*u+s*v,y,oz-s*u+c*v]
  const mark=(u,y,v,w,h,angle)=>{
    const key=id+kind
    if(!text.has(key))text.set(key,legend(id,kind==='lift'))
    signs.add(text.get(key),pt(u,y,v),w,h,angle+yaw)
  }
  const spans=[[b,b.p.length],[glass,glass.p.length]]
  function finish(){
    for(const [{p},start] of spans){
      for(let i=start;i<p.length;i+=3){
        const u=p[i],v=p[i+2]
        p[i]=ox+c*u+s*v
        p[i+2]=oz-s*u+c*v
      }
    }
  }
  return {...scene,...item,pt,mark,finish}
}

// Stone retaining walls, a dark shadow joint under the projecting cap
// and engraved red letters on both sides. At KIT the walls are splayed.
function parapet(f){
  const {row,b,mark}=f
  const [id,,x,z,a,v,w,lanes,tail=w]=row
  const run=Math.hypot(a-x,v-z)
  const h=1.258,thickness=.181
  for(const side of [-1,1]){
    const drift=side*(tail-w)*.5
    const start=side*w*.5
    const u=q=>start+drift*q/run
    const slab=(y0,y1,r,color,surface=S.concrete)=>{
      const offset=b.p.length
      b.box(0,(y0+y1)/2,run*.5,2*r,y1-y0,run,color,surface)
      for(let i=offset;i<b.p.length;i+=3)b.p[i]+=u(b.p[i+2])
    }
    slab(-.155,.145,thickness,0x928e88)
    slab(.139,h-.257,thickness,stone)
    slab(h-.262,h-.223,thickness+.004,0x787671)
    slab(h-.223,h,thickness+.023,cap)
    const n=Math.max(2,Math.round(run/2.09))
    for(let i=1;i<n;i++)b.box(u(run*i/n),h-.109,run*i/n,thickness*2+.047,.216,.009,0x8c877f)
    const width=Math.min(run-1.6,(stations[id].name.length+stations[id].sub.length)*.128+.13)
    for(const sign of [-1,1]){
      const q=run*.5
      mark(u(q)+sign*(thickness+.035),h-.11,q,width,.197,
        sign*Math.PI*.5+Math.atan2(drift,run))
    }
  }
  b.box(0,(h-.396)*.5,run,tail+.36,h-.086,.35,stone,S.concrete)
  b.box(0,h-.108,run,tail+.41,.216,.403,cap,S.concrete)
  const u=w*.5-thickness
  b.box(0,-.077,.486,u*2,.154,.972,cap,S.concrete)
  const lane=lanes.indexOf('s'),step=Math.min(1.727,u*2*.396)
  const guide=lane<0?null:step*(lane-(lanes.length-1)*.5)
  apron(b,0,-2.14,u,u+.19,guide)
  b.box(0,.004,.099,u*2,.007,.117,0x737779,S.steel)
  for(let j=-Math.floor(u/.067);j<=Math.floor(u/.067);j++)
    b.quad([j*.067-.007,.01,.05],[j*.067+.007,.01,.05],[j*.067+.007,.01,.14],[j*.067-.007,.01,.14],dark)
  return {run,w,tail,thickness}
}

// Glass lift enclosures often called Mundhäuser. The street name and
// yellow U are applied to the glazing, above the steel door surround.
// https://commons.wikimedia.org/wiki/File:Marktplatz_(Kaiserstraße)_U-Bahn_oberirdisch.jpg
function liftHouse(f){
  const {row,b,glass,mark,motion,osm,pt}=f
  const [,,,,,width,depth]=row
  const w=width*.5,d=depth*.5,h=4.863
  const pane=0x84b0bc
  const offset=osm===638704474?.183:0
  const roof=8.535
  motion.lift(0,0,1,roof,liftPhase(osm),(p,start)=>{
    for(let i=start;i<p.length;i+=3){
      const [x,y,z]=pt(p[i]*Math.min(1,w-.27)+offset*.5,p[i+1]-roof+2.742,p[i+2]+d-1.159)
      p[i]=x;p[i+1]=y;p[i+2]=z
    }
  })
  b.box(0,-.057,0,width+.51,.133,depth+.53,0xb3ada0,S.concrete)
  b.box(0,.097,0,width,.19,depth,steel,S.steel)
  b.box(0,.203,0,width-.11,.037,depth-.08,dark,S.steel)
  b.box(0,h-.071,0,width+.115,.142,depth+.115,0xaab8b6,S.steel)
  b.box(0,h-.001,0,width,.028,depth,0xa1c3c0,S.window)
  b.box(0,h-.194,0,width-.11,.126,depth-.13,0x909a9b,S.steel)
  b.box(0,2.528,d-.214,1.751,.038,.13,0xe5f9ff,S.light)
  for(const side of [-1,1]){
    const x=side*w,z=side*d
    b.box(x,h*.5,d,.049,h,.05,steel,S.steel)
    b.box(x,h*.5,-d,.049,h,.05,steel,S.steel)
    b.box(x,.169,0,.057,.044,depth,0xc0caca,S.steel)
    b.box(x,h*.5,0,.021,h,.031,0x607a83,S.steel)
    b.box(0,.17,z,width,.061,.067,steel,S.steel)
    glass.quad([x,.196,-d],[x,.196,d],[x,h-.121,d],[x,h-.121,-d],pane,S.window)
    for(const y of [2.484,h-.272]){
      b.box(0,y,z,width,.029,.037,0x97aaa9,S.steel)
      b.box(x,y,0,.037,.029,depth,0x97aaa9,S.steel)
    }
    for(const y of [.39,2.573,h-.386])for(const end of [-1,1])
      b.bar([x,y,end*(d-.141)],[x+side*.036,y,end*(d-.141)],.027,steel,S.steel,6)
    mark(x+.034*side,h-.727,0,depth-.41,.958,side*Math.PI*.5)
    mark(0,h-.727,z+.034*side,width-.41,.958,side===1?0:Math.PI)
    const inside=x-side*.302
    b.box(inside,h*.5,-d+.308,.063,h-.423,.09,0x545e62,S.steel)
    b.box(inside,h*.5,d-.346,.076,h-.4,.114,0x69787c,S.steel)
    b.box(inside-side*.143,h*.5,-d+.296,.018,h-.38,.018,dark,S.steel)
    b.box(inside,h-.531,0,.096,.105,depth-.46,steel,S.steel)
    b.box(0,h-.53,z-side*.307,width-.52,.11,.099,steel,S.steel)
    const frame=offset+side*.647,door=offset+side*.296
    b.box(frame,1.176,d,.134,2.4,.221,steel,S.steel)
    b.box(door,1.133,d-.034,.581,2.264,.131,0x7d8a8b,S.steel)
    b.box(door,1.19,d+.038,.476,1.892,.015,0x496b77,S.window)
    b.box(door,1.19,d+.047,.48,.034,.01,0xbbcacb)
    b.box(door,.981,d+.047,.48,.019,.01,0xbbcacb)
    glass.quad([offset+side*.712,.192,d],[x,.192,d],[x,2.47,d],[offset+side*.712,2.47,d],pane,S.window)
  }
  glass.quad([-w,.19,-d],[w,.19,-d],[w,h-.125,-d],[-w,h-.125,-d],pane,S.window)
  glass.quad([-w,2.453,d],[w,2.453,d],[w,h-.125,d],[-w,h-.125,d],pane,S.window)
  b.box(offset,2.335,d,1.435,.201,.226,steel,S.steel)
  b.box(offset,2.228,d+.053,1.22,.026,.097,0xd8f6ff,S.light)
  b.box(offset,2.345,d+.122,.272,.108,.026,0x283436,S.rubber)
  b.box(offset,2.346,d+.138,.062,.047,.012,0xf5a151,S.light)
  const button=offset+(offset?-.849:.849)
  b.box(button,1.167,d+.022,.174,.412,.092,0x888f93,S.steel)
  b.bar([button,1.167,d+.062],[button,1.167,d+.088],.037,0x68f9ff,S.light,10)
  b.box(offset,.012,d+.043,1.46,.03,.421,0xbfbeb6,S.steel)
  apron(b,d+.254,2.12,w*.72,w*.786,offset)
}

export function buildTunnelEntrances(ix,iz,mat){
  const root=new T.Group()
  root.name='Stadtbahn · Zugänge'
  root.position.set(ix*192,level,iz*192)
  const b=new Batch(),glass=new Batch(),signs=makeSigns(root)
  const motion=stationMotion()
  const scene={b,glass,signs,motion,mat,root,x:ix*192,z:iz*192,text:new Map()}
  for(const item of tiles.get(ix+','+iz)||[]){
    const local=frame(scene,item)
    if(item.kind==='lift')liftHouse(local)
    else streetStairs(local,parapet(local))
    local.finish()
  }
  b.mesh(mat.main,root)
  motion.finish(mat,root)
  if(glass.p.length)glass.mesh(liftGlass(mat),root)
  signs.finish()
  for(const mesh of root.children){
    const refresh=mesh.material.map?.userData.refresh
    if(refresh)mesh.onBeforeRender=refresh
  }
  return root
}
