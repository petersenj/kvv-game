import { S,canvas } from '../../rendering/geometry.js'
import { signMesh } from './gt-70-body.js'
import { passengerDisplayText } from '../train-salon.js'

// Interior of the GT6-70D/N and GT8-70D/N. Colours and fittings follow a photo
// taken from the rear platform of a GT8-70D/N, with the red seats that were
// retrofitted for tunnel service:
// https://commons.wikimedia.org/wiki/File:KarlsruheTram2.jpg
// There is no published floor plan. The rows are fitted to the windows and
// doors and add up to the published 88 and 123 seats.
const cream=0xddd2ae,creamShade=0xc9bd98,post=0xe9e6da,dark=0x24292d
const fabric=0xb52630,fabricEdge=0x7d1a23,shell=0x1d2226,plinth=0x4a565d
export const lowFloor=.43,rise=.27
// The floor is raised above the powered bogies, from the outer doors to the ends.
export const platformEnd=5.88

// [side, z, facing, seats]. Side -1 is the wall without doors, facing -1 is
// towards the cab. The first seat of a row is next to the window.
const both=(z,facing)=>[[-1,z,facing,2],[1,z,facing,2]]
const run=(side,from,to,count,facing)=>Array.from({length:count},(_,i)=>
  [side,from+(to-from)*i/(count-1),facing,2])
const front=[...both(2.14,1),...both(3.5,-1),...both(4.17,1),...both(5.53,-1),
  ...both(8.1,1),...both(9.55,-1),[-1,12.24,-1,2]]
const short=[...both(.5,1),...both(2.4,-1)]
const rear=[...run(-1,.52,6.5,9,-1),[1,.55,-1,2],...run(1,3.1,4.78,3,-1),
  ...both(7.27,1),...both(8.03,1),...both(9.5,-1),...both(10.25,-1),...both(11,1)]
const middle=[...run(-1,.48,5.46,8,-1).map((row,i)=>i===3?[-1,row[1],-1,1]:row),
  ...run(1,.48,1.22,2,-1),...run(1,4.06,5.46,3,-1)]
const folding=[6.38,6.92,10.64,11.18]
// Two seats on each side face the aisle at the rear window, see gt-70-nose.js.
export const rearSeats=4
export const gt70Rows=sections=>sections===3?[front,short,rear]:
  [[...front,[1,12.24,-1,2]],short,middle,short,rear]
export const gt70Seats=sections=>rearSeats+folding.length+
  gt70Rows(sections).flat().reduce((sum,row)=>sum+row[3],0)

// Upholstered shell with a black grab loop on the aisle corner. All parts
// are relative to the floor, so the same seat fits the raised platforms.
export function gt70Seat(b,x,z,d,floor=lowFloor,aisle=0){
  const lift=floor-lowFloor
  const at=(u,y,v)=>[x+u,y+lift,z+d*v]
  const surface=(w,profile,c)=>b.loft(profile.map(([y,v])=>[at(-w,y,v),at(w,y,v)]),c,S.cab,false)
  const cushion=[[.752,.225],[.8,.243],[.838,.225],[.848,.17],[.822,-.12],[.87,-.165],[1.05,-.185],[1.3,-.235],[1.38,-.258],[1.4,-.285]]
  const back=[[.752,.225],[.74,-.18],[.8,-.25],[1.3,-.315],[1.385,-.318],[1.4,-.285]]
  surface(.205,cushion,fabric)
  surface(.212,back,shell)
  const edge=[...cushion,...back.slice(1,-1).reverse()]
  for(const s of [-1,1])b.fan(edge.map(([y,v])=>at(s*.212,y,v)),fabricEdge,S.cab)
  if(!aisle)return
  // Three-sided closed tubes keep the many small loops inexpensive.
  const loop=(u,r,points)=>{
    const cy=points.reduce((s,p)=>s+p[1],0)/points.length,cv=points.reduce((s,p)=>s+p[0],0)/points.length
    const rings=points.map(([v,y])=>{
      const k=r/Math.hypot(v-cv,y-cy)
      return [at(u-r,y,v),at(u+r,y,v),at(u,y+(y-cy)*k*1.8,v+(v-cv)*k*1.8)]
    })
    b.loft([...rings,rings[0]],0x15191c,S.rubber)
  }
  loop(aisle*.18,.014,[[-.345,1.37],[-.235,1.37],[-.225,1.53],[-.255,1.58],[-.325,1.58],[-.355,1.53]])
  loop(aisle*.226,.014,[[-.2,1.04],[.07,1.05],[.09,.82],[-.14,.8]])
}

export function gt70Pole(b,x,z,floor=lowFloor,validator=false){
  b.bar([x,floor,z],[x,2.67,z],.018,post,S.cab,8)
  b.bar([x,2.64,z],[x,2.672,z],.036,post,S.cab,8)
  b.box(x,floor+.99,z,.055,.11,.055,dark,S.cab)
  if(!validator)return
  b.box(x-.02,floor+.8,z,.13,.24,.15,0xe39a2b,S.cab)
  b.box(x-.088,floor+.84,z,.008,.05,.09,0x1b2024,S.rubber)
  b.box(x-.088,floor+.77,z,.008,.014,.08,0x3a2a14,S.rubber)
}

// One-line red LED display. It shows the next stop, like the original.
export function gt70PassengerDisplay(service){
  const panel=canvas(1280,160,()=>{}),g=panel.image.getContext('2d')
  let previous
  function update(stop,code,doors,destination=service.destination){
    const terminal=passengerDisplayText(service,stop)
    const text=stop?terminal:code+' '+(destination||'')
    if(text===previous)return
    previous=text
    g.fillStyle='#120505';g.fillRect(0,0,1280,160)
    g.fillStyle='#ff3a26';g.textAlign='center';g.textBaseline='middle'
    g.font='600 132px Barlow'
    g.fillText(text,640,84,1230)
    g.fillStyle='rgba(18,5,5,.5)'
    for(let i=0;i<1280;i+=9)g.fillRect(i,0,2,160)
    for(let i=0;i<160;i+=9)g.fillRect(0,i,1280,2)
    panel.needsUpdate=true
  }
  update(service.stops?.[service.first??0],service.id,true)
  return {panel,update}
}

function ticker(b,tickers,z,faces){
  b.box(0,2.575,z,1.12,.17,.09,0x14181b,S.cab)
  for(const f of faces)tickers.push([[0,2.575,z+f*.047],1.02,.1275,f>0?0:Math.PI])
}

function ticketMachine(b,x,z){
  const d=Math.sign(x)
  b.box(x,1.13,z,.42,1.4,.5,0x59646a,S.cab)
  b.box(x-d*.214,1.5,z,.012,.3,.36,0x172a33,S.cab)
  b.box(x-d*.222,1.51,z,.006,.22,.28,0x7fa9b5,S.light)
  b.box(x-d*.214,1.2,z,.012,.16,.36,0xe39a2b,S.cab)
  b.box(x-d*.214,.86,z,.012,.13,.26,0x181d20,S.rubber)
}

export function addGt70Salon(group,b,glass,sign,section,sections,start,end,len,openings,seatedRider,lineMap){
  const car=section===0?0:section===sections-1?2:1,tickers=[]
  const mid=(start+end)/2,size=end-start
  const edge=car===0?platformEnd:len-platformEnd
  const raised=z=>car===0?z<edge:car===2&&z>edge
  const floorAt=z=>raised(z)?lowFloor+rise:lowFloor
  const floors=car===0?[[start,edge,rise],[edge,end,0]]:car===2?[[start,edge,0],[edge,end,rise]]:[[start,end,0]]
  for(const [a,c,h] of floors){
    const z=(a+c)/2,l=c-a,y=lowFloor+h
    b.box(0,y-.067-h*.5,z,2.42,.134+h,l,0x43484b,S.cab)
    // Ribbed rubber covering along the aisle.
    b.box(0,y+.002,z,.66,.004,l,0x383d40,S.cab)
    for(let i=0;i<12;i++)b.box((i-5.5)*.053,y+.006,z,.02,.006,l,0x6a6d6c,S.cab)
  }
  if(car!==1){
    // One intermediate step leads up to the platform.
    const out=car===0?1:-1
    b.box(0,lowFloor+rise*.25,edge+out*.13,.66,rise*.5,.26,0x4b5053,S.cab)
    for(const [y,z] of [[rise*.5,.255],[rise,0]])
      b.box(0,lowFloor+y+.004,edge+out*(z-.015),.66,.014,.035,0xb9b7a6,S.cab)
  }
  b.box(0,2.776,mid,2.42,.155,size,cream,S.cab)
  // Perforated ceiling panels on both sides of the central light channel.
  // The coving ends at the partition behind the cab.
  const coving=car===0?1.77:start
  for(const d of [-1,1]){
    b.box(d*.41,2.69,mid,.53,.018,size,0xa9a38d,S.cab)
    for(let i=0;i<6;i++)b.box(d*(.2+i*.084),2.679,mid,.012,.005,size,0x8f8a77,S.cab)
    b.box(d*.137,2.683,mid,.016,.036,size,0x23282b,S.cab)
    b.quad([d*.69,2.7,coving],[d*.69,2.7,end],[d*1.2,2.42,end],[d*1.2,2.42,coving],cream,S.cab)
    b.box(d*1.19,2.5,(coving+end)/2,.07,.17,end-coving,creamShade,S.cab)
  }
  b.box(0,2.684,mid,.258,.022,size,0x9ba1a3,S.cab)
  b.box(0,2.669,mid,.12,.012,size-.16,0xf7eed9,S.light)
  for(let z=start+1.3;z<end-.4;z+=1.45)b.box(0,2.664,z,1.36,.012,.02,0x5f5d52,S.cab)
  if(lineMap)signMesh(group,lineMap,[-1,1].map(d=>[[d*.955,2.545,mid],1.6,.24,-d*Math.PI/2,.86]))

  for(const z of openings){
    b.box(.92,lowFloor+.004,z,.6,.008,1.42,0x565b5d,S.cab)
    b.box(1.171,lowFloor+.012,z,.09,.014,1.42,0xf4bc2d,S.cab)
    for(const s of [-1,1]){
      // Draught screens keep the entrance clear of the adjoining seats.
      const zz=z+s*.8,floor=floorAt(z+s*1.05)
      b.box(.93,(lowFloor+1.27)/2,zz,.54,1.27-lowFloor,.035,cream,S.cab)
      b.box(.93,1.28,zz,.56,.022,.045,creamShade,S.cab)
      glass.quad([.68,1.29,zz],[.68,2.02,zz],[1.17,2.02,zz],[1.17,1.29,zz],0x9fb3b6,S.glass)
      gt70Pole(b,.655,zz,Math.min(floor,lowFloor),s<0)
      b.bar([1.14,.9,z+s*.735],[1.14,1.75,z+s*.735],.016,post,S.cab,6)
    }
  }
  if(car===0){
    for(const z of folding){
      b.box(-1.13,.93,z,.05,.44,.43,shell,S.cab)
      b.box(-1.098,.94,z,.022,.39,.39,fabric,S.cab)
    }
    for(const z of [7.33,10.2])gt70Pole(b,-.62,z)
  }

  const rows=gt70Rows(sections)[section]
  // Five passengers in total, clear of the passenger camera's seat.
  // Models 0 to 2 are the detailed platform figures, at four times the cost.
  const riders=car===0?[9,11]:car===2?[4,16]:sections===3?[2]:size>4?[1]:[]
  for(const [i,[d,z,facing,count]] of rows.entries()){
    const floor=floorAt(z)
    gt70Seat(b,d*.965,z,facing,floor)
    if(count>1)gt70Seat(b,d*.527,z,facing,floor,-d)
    // Wall-mounted base, clear of the aisle.
    const w=count>1?.72:.3,x=d*(1.15-w/2)
    b.box(x,floor+.155,z-facing*.03,w,.31,.4,plinth,S.cab)
    if(count>1&&i%3===1&&z<len-.4&&z>.4)gt70Pole(b,d*.36,z-facing*.31,floor)
    if(!riders.includes(i))continue
    const p=b.p.length,first=b.attr.length
    seatedRider(b,d*.965,z-facing*.073,facing*Math.PI/2,3+(section*2+riders.indexOf(i))%9)
    for(let j=p+1;j<b.p.length;j+=3)b.p[j]+=floor-lowFloor
    // The saloon's own lights keep passengers visible after a tunnel entry.
    for(let j=first+3;j<b.attr.length;j+=4)if(b.attr[j]===S.matte)b.attr[j]=S.cab
  }
  // The ticket machine stands at the front joint of the GT6 and halfway
  // along the GT8, next to the single seat.
  if(sections===3&&car===0)ticketMachine(b,.95,12.25)
  if(sections===5&&section===2)ticketMachine(b,-.6,rows[3][1])

  for(const z of [start,end]){
    const facing=z===start?1:-1
    if((car===0&&facing===1)||(car===2&&facing===-1))continue
    for(const d of [-1,1]){
      b.box(d*.925,1.505,z+.05*facing,.47,2.177,.06,cream,S.cab)
      b.box(d*.695,1.506,z+.05*facing,.035,2.159,.08,dark,S.cab)
    }
    b.box(0,2.6,z+.02*facing,1.4,.18,.06,dark,S.cab)
  }
  if(car===1)ticker(b,tickers,size>4?1.45:mid,[-1,1])
  if(car===0){
    // Cab partition with a glazed door.
    for(const d of [-1,1])b.box(d*.81,1.6,1.77,.78,2.15,.03,cream,S.cab)
    b.box(0,1.6,1.771,.84,2.12,.038,creamShade,S.cab)
    b.panel(0,1.95,1.796,.66,1.05,.048,0x101924,S.glass)
    b.box(.32,1.35,1.81,.12,.034,.041,0x84949b,S.steel)
    ticker(b,tickers,1.85,[1])
  }
  signMesh(group,sign,tickers)
}
