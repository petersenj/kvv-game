import { S } from '../../rendering/geometry.js'
import { smooth } from '../../shared/math.js'
import { streetLine } from './street-line.js'
import register from '../../data/inner-city-trees.json' with {type:'json'}

// Rüppurrer Straße between Baumeisterstraße and Tivoli. Trams, cars and
// bicycles share one asphalt surface at the level of the rails. White lines
// mark the cycle lanes. Cars park at right angles between the plane trees in
// the east and along the kerb in the west.
// Axis, parking and side streets © OpenStreetMap contributors, 2026-12-26,
// ODbL 1.0 (ways 159195052, 250800733, 159234676 and 171742538). Trees: Stadt
// Karlsruhe, Baumkataster, see scripts/build-inner-city-trees.mjs. Widths
// follow a street-level photo; the parked cars are made up.
const size=192,street=.034,ramp=7
const inner=2.6,kerb=5.75,line=3.95
// v is positive in the east. Openings are [side, from, to], and bays are
// [side, from, to, right angle?], all in metres along the axis. Small
// buildings stand between the eastern bays at built.
const parts=[{
  axis:[[881.1,4],[881.15,44],[882.6,106.7],[883.65,141.3],[885.4,192.3],[886.1,213.8],[888.35,250],[889.9,273]],
  wall:[14.2,19.2],
  openings:[[1,25.4,34],[-1,38,42.4],[1,98,107],[-1,98.4,107.4],[-1,138,144.4],[1,196.3,205.5],[-1,196.8,206]],
  built:[[215.5,223.5]],
  bays:[[1,5,182,1],[-1,8,182,0],[1,212,262,0],[-1,212,262,0]]
},{
  axis:[[892.35,376],[892.7,399],[892.8,418],[894.9,485.6],[897.65,568.5],[899.65,629],[900,640]],
  wall:[13.4,21.4],
  openings:[[1,37,47],[1,105,115],[-1,104.6,116],[-1,187.6,199]],
  built:[[93,100]],
  bays:[[1,50,250,1],[-1,32,250,0]]
}].map(part=>({...part,...streetLine(part.axis)}))

const depth=(side,u,part)=>{
  const bay=part.bays.find(([s,a,b])=>s===side&&u>a&&u<b)
  return !bay?0:bay[3]?5:2.15
}
const open=(part,side,u,margin=0)=>part.openings.some(([s,a,b])=>s===side&&u>a-margin&&u<b+margin)
const section=[[0,.236],[inner,.236],[kerb,.212],[kerb+.16,.24],[kerb+5,.255],[22,.275]]
function height(part,u,v){
  const d=Math.abs(v),side=Math.sign(v)||1
  let i=1
  while(i<section.length-1&&section[i][0]<d)i++
  const [a,h]=section[i-1],[b,k]=section[i]
  let y=h+(k-h)*Math.min(1,(d-a)/(b-a))
  if(d>kerb&&open(part,side,u)){
    // Side streets come up to the level of the rails.
    const wall=part.wall[side>0?1:0]
    y=.212+(street-.212)*Math.min(1,(d-kerb)/(wall-kerb))
  }
  return street+(y-street)*smooth(Math.min(u,part.total-u)/ramp)
}

// The part of the street at a point, with its position and height there.
export function onRueppurrer(x,z){
  if(x<860||x>925||z<4||z>640)return null
  const part=parts[z<300?0:1],{u,v}=part.local(x,z)
  if(u<=0||u>=part.total||Math.abs(v)>part.wall[v>0?1:0])return null
  return {part,u,v,height:height(part,u,v)}
}
// Mapped traffic crosses at the level of the ordinary roads.
export const rueppurrerLift=(x,z)=>Math.max(0,(onRueppurrer(x,z)?.height??street)-street)

const trees=register.rueppurrer
const placed=trees.map(([x,z])=>onRueppurrer(x,z))
export const rueppurrerTrees=trees
export function rueppurrerCars(){
  const cars=[]
  let seed=11
  for(const part of parts)for(const [side,from,to,right] of part.bays)for(let u=from+1.6;u<to-1;u+=right?2.75:6.1){
    seed=seed*16807%2147483647
    // Most bays stay empty to keep the street quick to draw.
    if(seed%100<(right?76:71)||open(part,side,u,right?3:5.5))continue
    if(side>0&&part.built.some(([a,b])=>u>a-1&&u<b+1))continue
    if(placed.some(p=>p?.part===part&&p.v*side>0&&Math.abs(p.u-u)<(right?2.3:3.2)))continue
    cars.push({part,u,v:side*(kerb+(right?2.75:1.25)),side,right:!!right,flip:seed%7<2})
  }
  return cars
}

// kit has the shared models: car(point, angle, lift) and tree(...).
export function addRueppurrer(ctx,kit){
  const {b,d,ix,iz}=ctx
  if(ix!==4||iz<0||iz>3)return
  const west=ix*size,north=iz*size
  const inside=z=>z>=north&&z<north+size
  for(const part of parts){
    const {world,total,chain,openings,bays,wall}=part
    const p=(u,v,y=0)=>{
      const [x,z]=world(u,v)
      return [x-west,height(part,u,v)+y,z-north]
    }
    const face=(u,w,v,k,c,m,lift=0)=>{
      const q=[p(u,v,lift),p(u,k,lift),p(w,k,lift),p(w,v,lift)]
      if(k<v)q.reverse()
      b.quad(...q,c,m)
    }
    const cuts=new Set([0,total,...chain,...openings.flatMap(o=>o.slice(1)),...bays.flatMap(o=>o.slice(1,3))])
    for(let u=1.75;u<ramp;u+=1.75){cuts.add(u);cuts.add(total-u)}
    // A row on each tile edge keeps the halves apart.
    for(let z=size;z<640;z+=size){
      const [x]=part.axis.find(q=>q[1]>=z)||[0]
      if(x&&z>part.axis[0][1])cuts.add(part.local(x,z).u)
    }
    const rows=[...cuts].sort((a,c)=>a-c)
    for(let i=1;i<rows.length;i++){
      const u=rows[i-1],w=rows[i],mid=(u+w)*.5
      if(w-u<.01||!inside(world(mid,0)[1]))continue
      for(const side of [-1,1]){
        const at=v=>v*side,far=wall[side>0?1:0],crossing=open(part,side,mid)
        face(u,w,at(inner),at(kerb),0x8d8a84,S.asphalt)
        if(!crossing&&mid>ramp&&mid<total-ramp)face(u,w,at(line),at(line+.22),0xe6e4da,S.asphalt,.004)
        if(crossing){
          const e=1e-3,q=[p(u+e,at(kerb)),p(u+e,at(far)),p(w-e,at(far)),p(w-e,at(kerb))]
          if(side<0)q.reverse()
          b.quad(...q,0x7f7d79,S.asphalt)
          continue
        }
        const n=depth(side,mid,part),back=kerb+.34+n
        face(u,w,at(kerb-.3),at(kerb-.18),0xe6e4da,S.asphalt,.004)
        face(u,w,at(kerb),at(kerb+.16),0x67635c,S.concrete)
        face(u,w,at(kerb+.16),at(kerb+.34),0xbcb9ae,S.concrete)
        if(n)face(u,w,at(kerb+.34),at(back),0x96928a,S.concrete)
        const first=b.idx.length
        face(u,w,at(back),at(far),0xbeb9b0,S.concrete)
        ;(b.footways??=[]).push([first,b.idx.length])
        const m=Math.ceil((w-u)/4.6)
        for(let j=0;j<m;j++)for(const [v,k,c] of [[kerb+.34,back,0xaaa59b],[back,back+2.1,0xd6d0c4]]){
          if(k-v<.1)continue
          const e=u+(w-u)*j/m,f=u+(w-u)*(j+1)/m
          const q=[p(e,at(v),.004),p(f,at(v),.004),p(f,at(k),.004),p(e,at(k),.004)]
          d.stamp('paving',...(side<0?q:[q[1],q[0],q[3],q[2]]),c,S.asphalt)
        }
      }
    }
    // Kerbs along the mouths of the side streets.
    for(const [side,...ends] of openings)for(const [i,u] of ends.entries()){
      if(!inside(world(u,0)[1]))continue
      const e=i?u+.01:u-.01,q=[p(e,side*kerb),p(e,side*wall[side>0?1:0])],foot=q.map(([x,,z])=>[x,0,z])
      b.quad(q[0],q[1],foot[1],foot[0],0xaaa69c,S.concrete)
      b.quad(q[1],q[0],foot[0],foot[1],0xaaa69c,S.concrete)
    }
    for(let u=30;u<total-20;u+=62)for(const side of [-1,1]){
      if(open(part,side,u,3)||!inside(world(u,0)[1]))continue
      // Riders keep to the right: southbound in the west.
      const v=side*4.8,s=-side*.75,q=[p(u-s,v+s*.6,.005),p(u-s,v-s*.6,.005),p(u+s,v-s*.6,.005),p(u+s,v+s*.6,.005)]
      d.stamp('cycle',...q)
    }
  }
  for(const [i,[x,z,plane]] of trees.entries()){
    const at=placed[i]
    if(!at||!inside(z)||x<west||x>=west+size)continue
    const {part,u,v,height:y}=at,side=Math.sign(v)
    if(depth(side,u,part)>3){
      // A low planted bed separates the bays.
      const [n,f]=[side*(kerb+.4),side*(kerb+5.1)],q=[[u-1.05,n],[u+1.05,n],[u+1.05,f],[u-1.05,f]]
      const low=q.map(([a,c])=>part.world(a,c)).map(([a,c])=>[a-west,y-.02,c-north])
      const top=low.map(([a,,c])=>[a,y+.3,c])
      if(side>0){low.reverse();top.reverse()}
      b.loft([low,top],0x5d7440,S.lawn)
      b.fan(top,0x66803f,S.lawn)
    }else b.bar([x-west,y-.01,z-north],[x-west,y+.012,z-north],.7,0x776b50,S.lawn,8)
    kit.tree(x-west,y,z-north,plane?15.5+i*37%31/10:10+i*37%31/10,plane?8.6+i*13%14/10:5+i*13%9/10)
  }
  for(const {part,u,v,side,right,flip} of rueppurrerCars()){
    const [x,z]=part.world(u,v)
    if(!inside(z))continue
    const [a,c]=part.world(u+1,v),along=Math.atan2(c-z,a-x)
    kit.car(x-west,height(part,u,v),z-north,along+(right?(flip?.5:-.5)*Math.PI:side>0?Math.PI:0))
  }
}
