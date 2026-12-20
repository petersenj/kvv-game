import {choices,chooseBranch,makeService,viaLine} from './network.js'
import {sample} from '../track/alignment.js'
import {Track} from '../track/track.js'

const cache=new WeakMap()
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

function continuation(service,option){
  const i=service.stops.length-1
  const {key,path}=viaLine(service.ids[i],option.id,service.key)
  const selected={}
  for(const [n,ref] of Object.entries(service.selected))if(+n<i)selected[n]=ref
  const patterns=service.stops.slice(0,i).map(stop=>stop.pattern)
  const next=makeService([...service.ids.slice(0,i),...path],key,service.first,false,
    selected,patterns,service.vehicle)
  if(service.custom)next.custom=true
  return next
}

function forward(service,i){
  const a=service.legs[i-1],b=service.legs[i]
  if(service.stops[i].turnback||!a||!b)return false
  const d=Math.min(110,a.metres,b.metres)
  const x=sample(a,a.metres-d),z=sample(b,d)
  return Math.hypot(x[0]-z[0],x[1]-z[1])>=d*.65
}

// Find a decision point on the shared approach, before either alignment
// diverges. A destination change must not move the rails under the train.
function sharedDecision(track,other,start,end){
  if(end<=start||gap(track.frame(start),other.frame(start))>.6)return
  for(let s=start+5;s<=end;s+=5){
    if(gap(track.frame(s),other.frame(s))>.6)return Math.floor(s-25)
  }
  if(gap(track.frame(end),other.frame(end))>.6)return Math.floor(end-25)
  return Math.floor(end)
}

function endChoice(service,track){
  const i=service.stops.length-1,stop=service.stops[i],prev=service.stops[i-1]
  if(stop.id.startsWith('special:')||prev.id.startsWith('special:'))return
  if(service.through&&service.branches.some(b=>b.stationIndex===i&&
      (b.kind==='loop'||b.kind==='bay')))return
  const options=[],routes=[]
  let pos=stop.pos-60
  for(const option of choices(prev.id,stop.id)){
    if(option.id.startsWith('special:'))continue
    const next=continuation(service,option)
    if(!forward(next,i))continue
    const existing=next.branches.filter(b=>b.stationIndex===i&&
      (b.kind==='loop'||!b.kind)&&b.pos<next.stops[i].pos)
    const limit=Math.min(stop.pos-60,...existing.map(b=>b.pos))
    const point=sharedDecision(track,new Track(next),prev.pos+15,limit)
    if(point==null||point<=prev.pos+10)continue
    pos=Math.min(pos,point)
    const side=existing.find(b=>b.kind==='loop')?.options.find(o=>o.id===option.id)?.side
    options.push(side?{...option,side}:option)
    routes.push(next)
  }
  if(!options.length)return
  const end={id:'end',name:'Endhalt · '+stop.name,yaw:0,services:[]}
  return {kind:'extension',stationIndex:i,pos,title:stop.name,
    options:[end,...options],routes:[service,...routes],index:0,target:end.name}
}

function shortChoice(service,track,branch){
  const i=branch.stationIndex,stop=service.stops[i],prev=service.stops[i-1]
  if(!prev||i>=service.stops.length-1||branch.pos>=stop.pos-10||
      stop.id.startsWith('special:'))return
  const end=makeService(service.ids.slice(0,i+1),service.key,service.first,service.reverse,
    service.selected,service.patterns.slice(0,i+1),service.vehicle)
  if(service.custom)end.custom=true
  const other=new Track(end)
  if(sharedDecision(track,other,prev.pos+15,branch.pos-10)!==Math.floor(branch.pos-10))return
  const routes=branch.options.map((_,j)=>j===branch.index?service:chooseBranch(service,branch,j-branch.index))
  const option={id:'end',name:'Endhalt · '+stop.name,yaw:0,services:[]}
  return {...branch,kind:'extension',options:[...branch.options,option],routes:[...routes,end]}
}

export function freeChoice(service,track,branch,current,s){
  let entry=cache.get(track)
  if(!entry||entry.service!==service){entry={service};cache.set(track,entry)}
  let endpoint
  if(current===service.stops.length-2){
    if(!('endpoint' in entry))entry.endpoint=endChoice(service,track)
    if(entry.endpoint?.pos>s+2)endpoint=entry.endpoint
  }
  if(branch&&!branch.kind&&branch.stationIndex===current+1){
    entry.short??=new Map()
    if(!entry.short.has(branch))entry.short.set(branch,shortChoice(service,track,branch))
    branch=entry.short.get(branch)||branch
  }
  return endpoint&&(!branch||endpoint.pos<branch.pos)?endpoint:branch
}
