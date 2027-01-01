import { lines,stations } from './network.js'
import { platformCode } from './platform-codes.js'
import { rightHandTrack } from './berths.js'
import { surfaceAt } from './city-street-rails.js'
import { railStarts, starter, surveyRun, extend, turnRuns, flipRuns, trainLength } from './rail-path.js'

const unnumbered='–'
const number=ref=>ref===unnumbered?'':ref
const cached=new Map()

// Each direction can have different available tracks, particularly in
// terminal stations. A buffer too close to the nose is not a departure.
export function railDirections(id) {
  if(cached.has(id))return cached.get(id)
  const rows=railStarts(id)
  const directions=[]
  for(const reverse of [false,true]){
    const options=[]
    for(const entry of rows){
      const start=starter(entry,reverse)
      if(start)options.push({entry,start})
    }
    if(!options.length)continue
    const name=options[0].start.direction
    directions.push({id,reverse,name,options})
  }
  cached.set(id,directions)
  return directions
}

function boarding(id,pos,ref){
  return {...stations[id],pos,railRef:number(ref),single:true,pattern:'R'}
}
function virtual(id,name,pos){
  return {id,name,pos,surface:true,technical:true,virtual:true,single:true,pattern:'R'}
}
function assemble(base,runs,origin,reverse){
  const rail=surveyRun(runs,origin.pos)
  const end=rail.metres-(rail.buffer?2.45:1.75)
  const stops=[{...origin}]
  for(const q of rail.stops.sort((a,b)=>a.pos-b.pos)){
    if(q.pos>=end-12||stops.at(-1).pos+45>=q.pos)continue
    const label=number(q.ref)
    stops.push(boarding(q.id,q.pos,label))
  }
  const last=rail.open?'Streckengleis':rail.buffer?'Prellbock':'Kartenrand'
  const dest=stops[1]?.name||'Rangierfahrt'
  stops.push(virtual(stops.at(-1).id,last,end))
  for(const [i,s] of stops.entries())s.index=i
  for(const b of rail.branches){
    b.stationIndex=stops.findLastIndex(s=>s.pos<=b.pos)
    b.title='Weiche'
    for(const [i,o] of b.options.entries()){
      const ref=number(o.ref)
      const place=o.stopId&&stations[o.stopId].name
      const name=ref?'Gleis '+ref:place||o.text
      o.name=o.side+(name&&!name.startsWith('Weg ')?' · '+name:'')
      if(b.options.filter(t=>t.side===o.side).length>1)o.name=(i+1)+' · '+o.name
    }
    b.target=b.options[b.index].name
  }
  const ids=stops.map(s=>s.id)
  rail.base=base
  return {rail,id:'R',key:base.key,vehicle:'S4',color:'#f9c431',reverse,first:0,stops,
    branches:rail.branches,curves:[],ramps:[],end,selected:{},patterns:[],ids,
    legs:stops.slice(1).map((s,i)=>({metres:s.pos-stops[i].pos})),lineIndex:-1,
    destination:dest,opposite:origin.name}
}

function departureTrack({id,reverse,options},key){
  if(options.length===2){
    const {entry}=options[0],dir=reverse!==entry.back?-1:1
    return rightHandTrack(id,dir*entry.dx,dir*entry.dz)?.ref
  }
  // A low-numbered track in a yard may terminate at a buffer. Prefer
  // the scheduled platform if its straight route reaches the next stop.
  if(options.length<3)return
  const line=lines.find(l=>l.id===key)
  let through
  for(const path of line?[line.stops,line.back]:[]){
    const i=path.indexOf(id)
    if(i<0||!path[i+1])continue
    const ref=platformCode(id,path[i-1],path[i+1],key)
    for(const o of options){
      const {runs,start}=o.start
      o.nextStop??=surveyRun(runs,start).stops.sort((a,b)=>a.pos-b.pos).find(s=>s.id!==id)?.id||''
      if(o.nextStop!==path[i+1])continue
      if(o.entry.ref===ref)return ref
      through??=o.entry.ref
    }
  }
  return through
}

export function railChoice(direction,ref,key){
  const {id,reverse,options}=direction
  if(!ref)ref=departureTrack(direction,key)
  const {entry,start}=options.find(o=>o.entry.ref===ref)||options[0]
  const origin=boarding(id,start.start,entry.ref)
  const service=assemble({id,key,ref:entry.ref,reverse},start.runs,origin,reverse)
  return {service,refs:options.map(o=>o.entry.ref),selected:entry.ref,mode:5}
}

export function switchRail(service,branch,turn){
  const {rail,stops,reverse}=service
  return assemble(rail.base,turnRuns(rail.runs,branch,turn),stops[0],reverse)
}
export function growRail(service){
  const {rail,stops,reverse}=service
  const runs=extend(rail.runs.slice(),4000)
  return assemble(rail.base,runs,stops[0],reverse)
}
export function reverseRail(service,pos,near){
  const {rail,reverse}=service
  const runs=extend(flipRuns(rail.runs),4200-pos)
  const start=rail.metres-pos+(service.sprint?20:trainLength)
  const origin=near&&!near.virtual?boarding(near.id,start,near.railRef):
    virtual(near?.id||rail.base.id,'Streckengleis',start)
  return assemble(rail.base,runs,origin,!reverse)
}

// A shared metre grid makes the track usable by the cab, player, train
// articulation, streamed scenery, door masks and station cameras. The
// extra 600 m at each end is a virtual tangent only, never a switch.
export function railGrid(service,previous,from){
  const {points,chain,flags,metres}=service.rail
  const n=Math.ceil(metres)+1202,spacing=new Float64Array(n),bed=new Uint32Array(n)
  const x=new Float64Array(n),z=new Float64Array(n),yaw=new Float64Array(n)
  for(let i=0,k=1;i<n;i++){
    const s=i-600
    while(k<chain.length-1&&chain[k]<s)k++
    const a=points[k-1],b=points[k]
    const t=(s-chain[k-1])/(chain[k]-chain[k-1])
    x[i]=a[0]+t*(b[0]-a[0]);z[i]=a[1]+t*(b[1]-a[1])
    bed[i]=surfaceAt(x[i],z[i],flags[k-1])
  }
  const east=x.slice(),north=z.slice()
  for(let i=4;i<n-4;i++){
    let u=0,v=0
    for(let j=-4;j<=4;j++){u+=x[i+j]*(5-Math.abs(j));v+=z[i+j]*(5-Math.abs(j))}
    east[i]=u/25;north[i]=v/25
  }
  if(previous&&Number.isFinite(from)){
    const end=Math.min(n,previous.east.length,Math.floor(from)+608)
    for(let i=0;i<end;i++){
      const factor=Math.max(0,Math.min(1,(i-600-from-1)/7))
      const t=factor*factor*(3-2*factor)
      east[i]=previous.east[i]*(1-t)+east[i]*t
      north[i]=previous.north[i]*(1-t)+north[i]*t
      if(t<.5)bed[i]=previous.bed[i]
    }
  }
  for(let i=0;i<n;i++){
    const a=Math.max(0,i-2),b=Math.min(n-1,i+2)
    yaw[i]=Math.atan2(east[b]-east[a],north[a]-north[b])
  }
  return {east,north,yaw,spacing,bed,begin:0,finish:metres,low:0,high:service.stops.length-1}
}
