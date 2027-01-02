import { bridgeHouse } from './station-kronenplatz.js'
import { friedrichstalPlatforms } from './station-friedrichstal.js'
import { rheinbergReserve } from './station-rheinberg.js'
import { weinbrennerStops } from './station-weinbrenner-details.js'
import { drawTivoliPark } from './station-tivoli.js'
import { streetDetails } from './station-street-details.js'
import { S } from '../../rendering/geometry.js'
import { clamp } from '../../shared/math.js'
import { bench, tactile, wasteBin, ticketMachine, platformClock } from '../station-furniture.js'
import { chainPitch,fenceChain,fencePanel,fencePitch,fencePost } from '../platform-fence.js'
import { polePlate,streetPole } from '../station-pole.js'
import { islandPlatform } from './station-island.js'
import { durlachCanopy } from './station-durlach.js'
import { ebertstrasseCrossing } from './station-ebertstrasse.js'
import { narrowKerb } from './station-poststrasse.js'
import { yorckCrossing } from './station-yorck.js'
import { drawStreetRails } from './station-street-links.js'
import { drawCrossovers } from './station-crossovers.js'
import { trackNumber } from '../../rendering/signage.js'

const steel=0x94a2a9,ink=0x253644,slate=0x52636c
const reverse=k=>k===1?0:Math.PI
// The concrete skirt reaches under the lower verge of a banked street.
// On a bridge retain the thinner deck above the water or road.
const foundation=p=>p.bridgeDeck ? .629 : 1.16

// Retain the exposed track heads and a dark drainage channel at either side.
export function lawn(b,{platforms,separation,single}) {
  const start=Math.min(...platforms.map(p=>p.minZ))-3,end=Math.max(...platforms.map(p=>p.maxZ))+3
  for(const x of single?[0]:[0,-separation]){
    for(const [a,d] of [[-1.27,-.825],[-.685,.685],[.825,1.27]]){
      b.quad([x+a,.034,start],[x+d,.034,start],[x+d,.034,end],[x+a,.034,end],0x76924f,S.lawn)
    }
    for(const s of [-1,1])b.box(x+s*.755,.014,(start+end)/2,.174,.011,end-start,0x353934,S.rubber)
  }
  if(!single)b.box(-separation/2,.01,(start+end)/2,separation-2.54,.039,end-start,0x76924f,S.lawn)
}

function deck(b,glass,profile) {
  const {minZ,maxZ,frontRamp,backRamp,at,width,edge,outer,flags,access,dir,regional}=profile
  const length=maxZ-minZ
  if(profile.signOnly)return
  const paving=flags&128?0x73797b:flags&64?0x9b9f9e:0x999fa1
  const surface=flags&128?S.asphalt:S.pavers
  // The paving runs up to a wall behind the platform.
  const start=b.idx.length
  for(const {a,c,first:u,last:v}of profile.wall?.strips(minZ-frontRamp,maxZ+backRamp)||[])
    b.quad([at(outer),.375,a],[at(outer+u),.375,a],[at(outer+v),.375,c],[at(outer),.375,c],paving,surface)
  if(profile.active&&b.idx.length>start)(b.deckRanges??=[]).push([start,b.idx.length])
  const depth=foundation(profile)
  for(const [a,c] of [[minZ-frontRamp,minZ],[minZ,maxZ],[maxZ,maxZ+backRamp]]){
    const len=c-a,z=(a+c)/2
    if(len<.01)continue
    b.box(at(edge+width/2),.3635-depth*.5,z,width,depth,len,0x828684,S.concrete)
    const first=b.idx.length
    b.quad([at(edge),.375,a],[at(outer),.375,a],[at(outer),.375,c],[at(edge),.375,c],paving,surface)
    // A transfer platform can pass through several heights and a public
    // crossing. Its walkable surface follows the actual top of each slab.
    if(profile.active)(b.deckRanges??=[]).push([first,b.idx.length])
    b.box(at(edge+.079),.369,z,.166,.024,len,0xc0c1ba,S.concrete)
    if(!profile.point)b.box(at(edge+.008),.227,z,.026,.234,len,0xa8aaa3,S.concrete)
    if(!profile.wall)b.box(at(outer-.068),.379,z,.134,.021,len,0xb6b8b2,S.concrete)
    if(a!==minZ&&!profile.low){
      // Low end rails mark the sloping entrance at both ends.
      for(const x of [edge+.12,outer-.121]){
        b.box(at(x),1.322,z,.053,.054,len,steel,S.steel)
        b.box(at(x),.817,z,.035,.041,len,slate,S.steel)
        for(let i=0;i<4;i++)b.box(at(x),.855,a+len*i/3,.052,.995,.064,slate,S.steel)
      }
    }
  }
  if(profile.squareAt){
    const count=Math.ceil(length/4),far=outer+3
    const y=z=>.375+profile.squareAt(at(far),z)-profile.height(z)
    for(let i=0;i<count;i++){
      const a=minZ+i*length/count,c=minZ+(i+1)*length/count
      b.quad([at(outer),.375,a],[at(far),y(a),a],[at(far),y(c),c],[at(outer),.375,c],paving,surface)
    }
  }
  // The newer boulevards have a single ribbed line. Other platforms have a
  // pair of anthracite bands flanking the light-coloured guidance strip.
  if(!(flags&256)){
    const path=profile.splitPath
    const strips=path==null?[[minZ,maxZ]]:[[minZ,path-1.4],[path+1.4,maxZ]]
    for(const [a,c] of strips){
      if(!profile.plain)b.box(at(edge+.712),.38,(a+c)/2,.752,.009,c-a,0x40474c,S.concrete)
      b.box(at(edge+.712),.387,(a+c)/2,.3,.009,c-a,0xdadcd8,S.tactile)
      for(const z of [a+.49,c-.49])tactile(b,at,z,outer-.185)
    }
    for(const z of access)tactile(b,at,z,outer-.185)
  }
  const n=Math.ceil(length/1.53)
  for(let i=0;i<n;i++){
    const z=minZ+i*length/n
    b.box(at(edge+.079),.383,z,.166,.005,.012,0x626968)
    b.box(at(edge-.006),.225,z,.005,.24,.012,0x525b5b,S.concrete)
    if(profile.shield){
      const span=length/n
      b.box(at(edge-.002),.013,z+span*.5,.014,.162,span-.188,0x393e3d,S.concrete)
      b.box(at(edge-.015),.095,z+span*.5,.031,.023,span-.161,0x666c68,S.concrete)
    }
  }
  // Surveyed roadside fences end at paths, stops and entrances. Only infill
  // the characteristic grey splash guards on the busier divided avenues.
  const panels=(profile.shield||profile.panels)&&!profile.rail
  const spans=profile.railway?[]:profile.fences.length?profile.fences:
    profile.shield||!profile.surveyed&&!profile.low&&!profile.modern?[[minZ,maxZ]]:[]
  const x=at(outer-.075)
  for(const [a,c] of spans){
    const count=Math.ceil((c-a)/(profile.chain?chainPitch:fencePitch)),span=(c-a)/count
    const point=(s,h,u)=>[x-dir*u,.375+h,s]
    let start=true
    for(let i=0;i<count;i++){
      const z=a+span*(i+.5)
      if(profile.walled(z)||access.some(q=>Math.abs(q-z)<1.08+span*.5)||profile.columns.some(q=>Math.abs(q-z)<span*.5+.15)){
        start=true
        continue
      }
      if(start)fencePost(b,point,z-span*.5)
      fencePost(b,point,z+span*.5)
      start=false
      if(panels){
        fencePanel(b,point,z-span*.5,z+span*.5,i)
        continue
      }
      if(profile.chain){
        fenceChain(b,point,z-span*.5,z+span*.5)
        continue
      }
      b.box(x,1.415,z,.069,.061,span+.024,steel,S.steel)
      if(!profile.rail){
        b.box(x,.492,z,.053,.052,span,steel,S.steel)
        const u=z-span*.5+.02,v=z+span*.5-.02
        glass.quad([x,.513,u],[x,1.393,u],[x,1.393,v],[x,.513,v],0x7d939a,S.window)
      }else{
        b.box(x,.863,z,.051,.041,span+.024,slate,S.steel)
        if(regional)b.box(x,1.163,z,.035,.033,span+.023,slate,S.steel)
      }
    }
  }
  for(const z of access) {
    // At a step-free entrance continue the paving through the fence. Stairs
    // are separate OSM ways and have their own nosings and sloping rails.
    const height=profile.height(z)+.127,steps=Math.max(2,Math.ceil(height/.158))
    if(!profile.steps.some(q=>Math.abs(q-z)<1.2)){
      const a=at(outer),c=at(outer+1.316),h=.375-height
      b.quad([a,.375,z-1.071],[c,h,z-1.071],[c,h,z+1.071],[a,.375,z+1.071],paving,surface)
      for(const d of [-1,1]){
        const v=z+d*1.07
        b.quad([a,h,v],[a,.375,v],[c,h,v],[c,h-.034,v],0x868986,S.concrete)
        b.bar([a,.386,v],[c,h+.011,v],.035,0xbbbdbb,S.concrete,5)
      }
      continue
    }
    for(let i=0;i<steps;i++){
      const top=.375-(i+1)*height/steps
      b.box(at(outer+.148+i*.295),top-.149,z,.296,.298,2.284,0x939995,S.concrete)
      b.box(at(outer+.276+i*.295),top+.003,z,.036,.008,2.235,0xdbdad2)
    }
    for(const d of [-1,1]){
      const a=z+d*1.117
      b.bar([at(outer),1.389,a],[at(outer+steps*.295),1.389-height,a],.028,steel,S.steel,7)
      b.box(at(outer+.11),.889,a,.054,.934,.054,slate,S.steel)
      b.box(at(outer+steps*.295),.889-height,a,.054,.967,.054,slate,S.steel)
    }
  }
}

function seat(b,profile,z,benchSpots,shadow) {
  if(profile.width<2.08)return
  const {at,dir,outer}=profile,x=at(outer-.69)
  const red=profile.red.some(d=>Math.abs(d-z)<1.86)
  if(profile.heilbronn){
    bench(b,x,z,dir,0x777e83)
    benchSpots.push({x,z,dir})
    shadow(x,z,1.63,4.4)
    return
  }
  bench(b,x,z,dir,red?0xb11829:undefined)
  if(!red)for(let i=-2;i<=2;i++)b.box(x+.335*dir,1.119+i*.077,z,.071,.068,2.77,0x986c47+i*0x030403)
  for(const d of [-1,1]){
    b.box(x+dir*.39,.95,z+d*1.104,.041,.656,.077,ink,S.steel)
    b.box(x+dir*.21,.711,z+d*1.104,.443,.071,.075,ink,S.steel)
  }
  benchSpots.push({x,z,dir})
  shadow(x,z,1.628,4.4)
}

function caseBoard(b,signs,profile,texture,z,free=false) {
  const {at,dir,outer}=profile,x=at(outer-.281)
  if(free)for(const d of [-1,1])b.box(x,.959,z+d*.478,.068,1.151,.072,slate,S.steel)
  b.box(x,1.656,z,.086,1.91,1.24,ink,S.steel)
  b.box(x-.048*dir,1.656,z,.024,1.856,1.189,steel,S.steel)
  signs.add(texture,[x-.066*dir,1.656,z],1.132,1.795,-dir*Math.PI/2)
  b.box(x-.108*dir,2.599,z,.113,.024,1.161,0xfffcf6,S.light)
}

// The older Karlsruhe shelters have a barrel-vaulted translucent roof. Model
// the aluminium ribs separately so the platform remains daylit from above.
function vault(b,glass,at,roof,roofX,h,rise,bays){
  const {z,depth,length}=roof
  const r=depth*.5,count=12
  const arc=(i,u,d=0)=>{
    const a=i*Math.PI/count
    return [at(roofX-(r+d)*Math.cos(a)),h+.048+(rise+d)*Math.sin(a),u]
  }
  const a=z-length*.5,c=z+length*.5
  for(let i=0;i<count;i++){
    glass.quad(arc(i,a),arc(i+1,a),arc(i+1,c),arc(i,c),0x92acb2,S.window)
  }
  for(let i=0;i<=bays;i++){
    const u=a+.042+i*(length-.084)/bays
    const rib=Array.from({length:count+1},(_,i)=>[
      arc(i,u-.034,.015),arc(i,u+.034,.015),arc(i,u+.034,-.042),arc(i,u-.034,-.042)
    ])
    b.loft(rib,0x899398,S.steel)
  }
  for(const d of [-1,1]){
    const x=at(roofX+r*d)
    b.box(x,h-.087,z,.092,.259,length+.023,0x758087,S.steel)
    b.box(x+d*.048,h-.096,z,.01,.154,length-.134,0xb8bec0,S.steel)
    const u=z+(length-.064)*.5*d
    b.box(at(roofX),h-.092,u,depth,.267,.082,0x738084,S.steel)
    for(let i=-1;i<=1;i++)b.box(at(roofX+i*depth*.292),h-.095,u+d*.044,depth*.265,.164,.015,0xced0ce,S.steel)
  }
}

// The glazed gable at Turmberg is shared with the bus stop. A single
// partition runs beneath the ridge, leaving both eaves open.
function turmbergRoof(b,glass,signs,p,roof,art,benchSpots,shadow){
  const {at}=p,{z,length,depth}=roof,x=at(roof.apron.x)
  const a=z-length*.5,c=z+length*.5,h=2.724,ridge=3.176,d=depth*.5
  for(const s of [-1,1]){
    const u=x+d*s
    glass.quad([x,ridge,a],[u,h,a],[u,h,c],[x,ridge,c],0x8eaaaf,S.window)
    b.bar([u,h,a],[u,h,c],.067,steel,S.steel,9)
    for(let i=0;i<=6;i++){
      const v=a+.046+i*(length-.092)/6
      b.bar([x,ridge,v],[u,h,v],.041,slate,S.steel,5)
    }
    b.box(x+s*.424,2.878,z,.115,.043,length-.251,0xfffcf3,S.light)
  }
  b.box(x,ridge,z,.108,.103,length+.1,slate,S.steel)
  for(const y of [.557,2.354,3.075])b.box(x,y,z,.082,.086,length,slate,S.steel)
  for(let i=0;i<=4;i++){
    const v=a+.052+i*(length-.104)*.25
    b.box(x,1.756,v,.097,2.78,.102,steel,S.steel)
    b.box(x,.467,v,.148,.181,.137,slate,S.steel)
    if(i===4)continue
    const t=v+(length-.104)*.25
    glass.quad([x,.578,v],[x,3.071,v],[x,3.071,t],[x,.578,t],0x91a7a9,S.window)
    for(let j=1;j<=6;j++)b.box(x,1.487,v+j*(t-v)/7,.017,.041,.086,0xdedede)
  }
  b.box(x,2.669,z,.104,.532,2.664,ink,S.steel)
  for(const s of [-1,1])signs.add(art.name,[x+s*.058,2.669,z],2.614,.504,s*Math.PI/2)
  seat(b,{...p,outer:roof.apron.x+.126},z,benchSpots,shadow)
  caseBoard(b,signs,{...p,outer:roof.apron.x+.267},art.map,z-length*.374)
  shadow(x,z,1.48,length+.41)
  return 1
}

function canopy(b,glass,signs,p,roof,art,benchSpots,shadow) {
  if(p.railway){
    durlachCanopy(b,glass,signs,p,roof,art,shadow)
    const landing={...p,outer:p.outer+3.12}
    const high=roof.stair+roof.slope*12.01
    seat(b,landing,p.benches[0]??high,benchSpots,shadow)
    const board=roof.stair-roof.slope*11.77
    caseBoard(b,signs,p,art.map,board,true)
    caseBoard(b,signs,p,art.print,board-roof.slope*1.41,true)
    return 2
  }
  const profile={...p,outer:roof.back,width:roof.back-p.edge}
  const {at,dir,outer,biome,regional}=profile
  const {z,length,depth}=roof
  if(roof.apron){
    // At these stops the waiting shelter is set back on a wider
    // paved area. Keep the narrow edge itself free for boarding.
    const r=roof.apron,back=outer+.245,span=length+5.68
    const edge=p.kerb?Math.min(p.outer,p.poleX-.47):p.outer,m=(edge+back)*.5
    const foot=foundation(profile)
    b.box(at(m),.371-foot*.5,z,back-edge,foot,span,0x939694,S.concrete)
    const a=at(edge-.015),c=at(back),u=z-span*.5,v=z+span*.5
    b.quad([a,.375,u],[a,.375,v],[c,.375,v],[c,.375,u],0x9c9f9e,S.pavers)
    b.box(c,.381,z,.164,.022,span,0xb7bbb9,S.concrete)
    for(const d of [u,v])b.box(at(m),.378,d,back-edge,.018,.116,0xb7bbb9,S.concrete)
    if(r.machine&&p.machines.length){
      const machine=Math.min(r.machine,outer-.56)
      ticketMachine(b,signs,art.machine,x=>at(x+machine-6.794),p.machines[0],dir)
      shadow(at(machine),p.machines[0],1.61,2.14)
    }
    if(r.gable)return turmbergRoof(b,glass,signs,p,roof,art,benchSpots,shadow)
  }
  const timber=!p.modern&&!p.shield&&!roof.height&&(biome==='forest'||biome==='country')
  const arched=!!roof.apron?.rise||!p.modern&&!timber&&length<16
  const edge=timber?0x375146:regional?0x39516c:0x315563
  const support=timber?0x88664f:arched?0x869298:slate
  const rise=roof.apron?.rise??(arched?Math.min(.571,depth*.258):0)
  const h=clamp((roof.height|| (length>18?3.84:3.36))-rise,roof.apron?2.7:2.911,4.27)
  const x=outer-.175,roofX=outer-depth*.5-.02,front=outer-depth-.03
  const n=Math.max(3,Math.round((length-.39)/(length>17?3.145:1.757)))
  const span=(length-.39)/n,start=z-(length-.39)*.5
  const thick=length>16?.206:.12
  if(arched)vault(b,glass,at,roof,roofX,h,rise,n)
  else{
    b.box(at(roofX),h,z,depth,thick,length,edge,S.steel)
    b.box(at(roofX),h-thick*.54,z,depth-.08,.043,length-.112,timber?0xaf8e6e:0xc2cacc)
    b.box(at(front),h,z,.038,thick+.027,length+.018,edge,S.steel)
    b.box(at(front-.024),h-.018,z,.013,.028,length,art.color)
  }
  b.box(at(front+.219),h-.197,z,.123,.038,length-.402,0xfffce9,S.light)
  if(timber)for(let i=0;i<Math.floor(depth/.161);i++){
    b.box(at(front+.101+i*.16),h-.093,z,.148,.019,length-.151,0x966d50+(i%4)*0x050603)
  }
  for(const d of [-1,1]){
    if(!arched)b.box(at(roofX),h,z+d*length*.5,depth,.181,.045,edge,S.steel)
    b.box(at(x),h-.132,z+d*length*.48,.139,.123,.125,ink,S.steel)
  }
  for(let i=0;i<=n;i++){
    const u=start+i*span
    b.box(at(x),(h+.26)/2,u,.099,h-.456,.098,support,timber?S.matte:S.steel)
    b.box(at(x),.477,u,.144,.204,.156,0x485860,S.steel)
    b.box(at(roofX),h-.137,u,depth-.094,.12,.074,support,S.steel)
    if(Math.abs(u-z)>1.49)b.bar([at(x),h-.579,u],[at(x-depth*.59),h-.184,u],.031,support,S.steel,5)
    if(i===n)continue
    const a=u+.035,v=u+span-.035,mid=(a+v)*.5
    b.box(at(x),.59,mid,.057,.051,span-.083,steel,S.steel)
    b.box(at(x),h-.355,mid,.057,.049,span-.083,steel,S.steel)
    glass.quad([at(x),.615,a],[at(x),h-.378,a],[at(x),h-.378,v],[at(x),.615,v],0x728a94,S.window)
    for(const y of [1.451,1.559])for(let j=0;j<10;j++){
      const p=a+(j+.5)*(v-a)/10,r=Math.min(.058,(v-a)/28)
      b.quad([at(x-.012),y-.019,p-r],[at(x-.012),y+.019,p-r],[at(x-.012),y+.019,p+r],[at(x-.012),y-.019,p+r],0xdeebed)
    }
  }
  // Short returns protect the ends from wind. The long panels remain open
  // towards the train so a rider has an unobstructed view along the platform.
  for(const d of [-1,1]){
    const zz=z+d*(length-.39)*.5,depth0=Math.min(depth-.36,profile.width-1.76)
    if(depth0<.12||roof.apron?.machine&&Math.abs(zz-p.machines[0])<.72)continue
    const tip=at(x-depth0)
    glass.quad([at(x),.627,zz],[at(x),h-.376,zz],[tip,h-.376,zz],[tip,.627,zz],0x7e99a1,S.window)
    b.box(tip,(h+.254)*.5,zz,.059,h-.953,.059,support,S.steel)
    for(const y of [.611,h-.36])b.box(at(x-depth0/2),y,zz,depth0,.054,.053,steel,S.steel)
  }
  b.box(at(x-.066),h-.536,z,.083,.583,2.857,ink,S.steel)
  signs.add(art.name,[at(x-.122),h-.536,z],2.789,.548,-dir*Math.PI/2)
  const inside=v=>Math.abs(v-z)<length*.5+.4
  const positions=profile.benches.filter(inside)
  if(!positions.length&&!(p.flags&1024)){
    positions.push(z)
    if(length>13)positions.push(z+length*.274,z-length*.274)
  }
  const occupied=roof.apron?.machine&&p.machines.length?[[p.machines[0],.665]]:[]
  const place=(v,r)=>{
    const a=clamp(v,z-length*.5+r+.22,z+length*.5-r-.22)
    if(occupied.some(([q,w])=>Math.abs(a-q)<r+w))return
    occupied.push([a,r])
    return a
  }
  for(const target of positions){
    let q=place(target,1.42)
    if(q===undefined&&roof.apron?.machine){
      q=place(p.machines[0]+(p.machines[0]<target?2.12:-2.12),1.42)
    }
    if(q!==undefined)seat(b,profile,q,benchSpots,shadow)
  }
  const cases=profile.boards.filter(inside)
  if(length>=6.15)cases.push(z-length*.5+1.013,z+length*.5-1.013)
  let count=0
  for(const target of cases){
    const q=place(target,.638)
    if(q===undefined)continue
    caseBoard(b,signs,profile,count===0?art.map:art.print,q)
    if(++count===2)break
  }
  shadow(at(x),z,1.14,length+.73)
  return count
}

function displayMast(b,signs,profile,screen,clock,z) {
  const {at,outer,width,dir}=profile
  const post=outer-.202,span=Math.min(2.51,width-.129)
  const x=at(outer-span*.5-.068),y=3.294
  b.bar([at(post),.38,z],[at(post),3.106,z],.085,ink,S.steel,9)
  b.bar([at(post),.39,z],[at(post),.561,z],.128,slate,S.steel,9)
  b.box(x,2.799,z,span+.027,.156,.172,ink,S.steel)
  b.box(x,y,z,span,.782,.182,0x151d27,S.steel)
  for(const k of [-1,1]){
    b.box(x+k*.31*span,2.859,z,.062,.157,.075,slate,S.steel)
    signs.add(screen,[x,y,z+k*.104],span-.067,.716,reverse(k))
  }
  if(width>3.64)platformClock(b,signs,clock,x-dir*(span*.5+.431),y,z,2.831)
}

function streetLight(b,at,x,z){
  const c=0x52656c
  b.bar([at(x),.375,z],[at(x),5.22,z],.068,c,S.steel,8,.047)
  b.bar([at(x),5.182,z],[at(x-.855),5.411,z],.041,c,S.steel,7)
  b.box(at(x-1.031),5.375,z,.537,.111,.256,c,S.steel)
  b.box(at(x-1.045),5.314,z,.459,.021,.194,0xfff2d9,S.light)
}

export function surfacePlatform(b,glass,signs,p,art,benchSpots,shadow) {
  if(p.branch)drawStreetRails(b,p.branch)
  if(p.park)drawTivoliPark(b,p.park)
  if(p.northStops)weinbrennerStops(b,p.northStops)
  if(p.bridge)bridgeHouse(b,glass,signs,p.bridge)
  if(p.friedrichstal)friedrichstalPlatforms(b,glass,signs,p.friedrichstal,art)
  if(p.reserve)rheinbergReserve(b,glass,signs,art,p.reserve,surfacePlatform)
  if(p.street){
    drawStreetRails(b,p.street)
    streetDetails(b,glass,p.street)
  }
  if(p.crossovers)drawCrossovers(b,p.crossovers)
  if(p.island)return islandPlatform(b,glass,signs,p,art,benchSpots,shadow)
  if(p.crossing)yorckCrossing(b,p.crossing)
  const {at,dir,minZ,maxZ,outer,width,roofs,flags}=p
  deck(b,glass,p.deck?{...p,minZ:p.deck[0],maxZ:p.deck[1],frontRamp:0,backRamp:0}:p.wide?{...p,...p.wide}:p)
  if(p.narrow)narrowKerb(b,p)
  if(p.bus){
    ebertstrasseCrossing(b,p)
    const {route,stop}=p.bus.site,pole=polePlate(route,stop,false,p.bus.ref)
    surfacePlatform(b,glass,signs,p.bus,{...art,pole,screen:null},benchSpots,shadow)
  }
  if(p.siding){
    // Both reserve stops are open, lit platforms. There is no scheduled
    // passenger service, so their signs carry no departures or line maps.
    p.obstacles=[]
    const number=p.ref?trackNumber(p.ref):null
    const x=at(outer-.205)
    for(let z=minZ+5;z<maxZ-2;z+=19.3)if(p.clear(z,.25))streetLight(b,at,outer-.179,z)
    for(const z of [minZ+12,maxZ-12]){
      if(!p.clear(z,1.66))continue
      for(const d of [-1,1])b.box(x,1.628,z+d*1.117,.064,2.5,.072,slate,S.steel)
      b.box(x,2.567,z,.115,.616,3.027,ink,S.steel)
      signs.add(art.name,[x-dir*.063,2.567,z],2.958,.583,-dir*Math.PI/2)
      if(number){
        b.box(x,2.016,z,.127,.483,1.395,ink,S.steel)
        signs.add(number,[x-dir*.072,2.016,z],1.343,.451,-dir*Math.PI/2)
      }
    }
    return
  }
  const reserved=roofs.map(r=>[r.z,r.length*.5+.17,p.railway?.57:outer-r.back+1.36])
  for(const z of p.access)reserved.push([z,1.4,width])
  if(p.active)reserved.push([-5.27,1.07,width])
  // A fixture has a longitudinal footprint and a depth measured from the
  // outside edge. These limits also keep waiting passengers off the seats.
  p.obstacles=reserved
  function free(target,radius,depth=.54,search=6) {
    for(let i=0;i<=Math.ceil(search/.207);i++){
      const z=clamp(target,minZ+radius+.62,maxZ-radius-.62)+(i%2===0?1:-1)*Math.ceil(i*.5)*.414
      if(z<minZ+radius+.56||z>maxZ-radius-.56)continue
      if(!p.clear(z,radius))continue
      // A long sign would bend around the corners of a recessed wall.
      if(radius>1.5&&p.wall&&!p.wall.level(z,radius+2))continue
      if(reserved.some(([p,r])=>Math.abs(z-p)<r+radius))continue
      reserved.push([z,radius,depth])
      return z
    }
  }
  let hasCase=false
  for(const roof of roofs){
    const count=canopy(b,glass,signs,p,roof,art,benchSpots,shadow)
    hasCase||=count>0
  }
  const end=p.active||p.oneWay?minZ:maxZ,inward=p.active||p.oneWay?1:-1
  const stopEnd=p.stopEnd??(p.point?p.centre:art.section?clamp(p.centre-inward*26,minZ+2.7,maxZ-2.7):end+inward*2.7)
  const front=p.signOnly?stopEnd:free(stopEnd,.42,.55,136)
  if(front!==undefined)streetPole(b,signs,art,p,front)
  if(p.busBay){
    const {route,stop,letter,z}=p.busBay
    const mark=free(z,.427,.52,8)
    if(mark!==undefined){
      const pole=polePlate(route,stop,false,letter)
      streetPole(b,signs,{...art,pole},p,mark)
    }
  }
  if(p.point&&flags&128&&front!==undefined){
    // Weighted base and retroreflective bands on the portable stop mast.
    const x=at(p.poleX)
    b.box(x,.428,front,.406,.109,.639,0x353838,S.rubber)
    b.box(x,.497,front,.224,.036,.342,0x595c5c,S.rubber)
    for(let i=0;i<3;i++)b.bar([x,.631+i*.166,front],[x,.711+i*.166,front],.046,0xe6e5dc,S.steel,9)
    shadow(x,front,.845,1.17)
  }
  if(p.signOnly){
    if(front!==undefined&&flags&2)wasteBin(b,at(p.poleX-.127),front+.477,dir)
    // A pavement stop has no deck or default shelter. Retain surveyed
    // furniture behind the boarding area, clear of the running rail.
    const back=Math.max(3.45,p.poleX+.4)
    for(const z of p.machines)ticketMachine(b,signs,art.machine,x=>at(x+back-6.794),z,dir)
    for(const z of p.benches)seat(b,{...p,outer:back+.5},z,benchSpots,shadow)
    return
  }
  const screens=p.displays.length?p.displays:art.screen?[art.section?p.centre-21:end+inward*7.5]:[]
  for(const d of screens) {
    const z=free(d,.39,.374,12)
    if(z===undefined)continue
    const extra=art.extraScreen&&Math.abs(z-p.extra.along)<Math.abs(z-p.centre)
    displayMast(b,signs,p,extra?art.extraScreen:art.screen,art.clock,z)
  }
  if((width>2.12||p.machines.length&&width>=1.74)&&!roofs.some(r=>r.apron?.machine)){
    const machines=p.machines.length?p.machines:!p.surveyed&&p.regional?[end+inward*13.8]:[]
    for(const target of machines){
      const z=free(target,.661,1.01,8)
      if(z===undefined)continue
      ticketMachine(b,signs,art.machine,x=>at(x+outer-7.335),z,dir)
      shadow(at(outer-.559),z,1.56,2.13)
    }
  }
  for(const target of p.clocks) {
    if(width>3.64&&screens.some(d=>Math.abs(d-target)<3.2))continue
    const z=free(target,.265,.4,4.2)
    if(z===undefined)continue
    const x=at(outer-.52)
    b.bar([x,.379,z],[x,2.637,z],.05,slate,S.steel,8)
    platformClock(b,signs,art.clock,x,2.932,z,2.637)
  }
  if(art.section){
    if(p.splitSign){
      const {route,stop,other}=p.splitSign
      const end=free(p.extra.along-inward*26,.42,.55,13)
      if(end!==undefined){
        const pole=polePlate(route,stop,other,p.extra.ref)
        streetPole(b,signs,{...art,pole},p,end)
      }
    }
    const z=free(p.extra.along,.34,.365,17)
    if(z!==undefined){
      const x=at(outer-1.026)
      b.box(at(outer-.232),1.665,z,.087,2.58,.087,slate,S.steel)
      b.box(x,2.916,z,1.767,.603,.126,ink,S.steel)
      for(const d of [-1,1])signs.add(art.section,[x,2.916,z+d*.072],1.732,.568,reverse(d))
    }
  }
  for(const target of p.boards){
    if(roofs.some(r=>Math.abs(target-r.z)<r.length*.5+.4))continue
    const z=free(target,.691,.453)
    if(z!==undefined){
      caseBoard(b,signs,p,hasCase?art.print:art.map,z,true)
      hasCase=true
    }
  }
  if(width>=2.08){
    const seats=p.benches.length?p.benches:!roofs.length&&(flags&1)?[p.centre]:[]
    for(const target of seats){
      if(roofs.some(r=>Math.abs(r.z-target)<r.length*.5+.4))continue
      const z=free(target,1.491,1.36)
      if(z!==undefined)seat(b,p,z,benchSpots,shadow)
    }
  }
  const bins=p.bins.length?p.bins:flags&2||!p.surveyed?[roofs[0]?roofs[0].z+roofs[0].length*.5+.871:9]:[]
  for(const target of bins){
    const z=free(target,.319,.73)
    if(z===undefined)continue
    wasteBin(b,at(outer-.453),z,dir)
    shadow(at(outer-.453),z,1.085,1.092)
  }
  const lamps=p.lamps.slice()
  if(!lamps.length&&!p.low)for(let z=minZ+4;z<maxZ-1;z+=23.3)lamps.push(z)
  if(!p.hall)for(const target of lamps){
    const z=free(target,.208,.26,4.6)
    if(z!==undefined)streetLight(b,at,outer-.179,z)
  }
  if(!hasCase&&!p.low&&!(flags&8)) {
    const z=free(p.centre,1.42,.51,35)
    if(z!==undefined){
      caseBoard(b,signs,p,art.map,z-.659,true)
      caseBoard(b,signs,p,art.print,z+.659,true)
    }
  }
  const secondSign=!p.low&&(!p.surveyed||!roofs.length||maxZ-minZ>73)
  const names=p.bridgeStop?[minZ+9.4,maxZ-9.4]:secondSign?[p.active?maxZ-3.1:minZ+3.1]:[]
  for(const z of names){
    const second=free(z,1.62,.28,p.wall?30:9.5)
    if(second===undefined)continue
    const x=at(outer-.212)
    for(const d of [-1,1])b.box(x,1.54,second+d*1.176,.063,2.332,.079,steel,S.steel)
    b.box(x,2.611,second,.102,.644,3.126,ink,S.steel)
    signs.add(art.name,[x-dir*.063,2.611,second],3.05,.598,-dir*Math.PI/2)
  }
}
