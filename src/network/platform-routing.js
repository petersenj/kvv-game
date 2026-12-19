import {terminalAt} from './terminal-rails.js'
import { measure, sample } from '../track/alignment.js'
import { hasRegionalPlatforms } from '../stations/regional/regional-platforms-data.js'
import { platformPaths } from './sidetracks-graph.js'
import { plazaTrack } from '../stations/hbf/plaza-survey.js'
import { platformCode } from './platform-codes.js'
import { connectRunningTracks } from '../track/running-rails.js'
import { fitBerth, closest, runningRef, surveyedRef, validPlatform } from './berths.js'

const cache=new Map()
const sampled=new WeakMap()
function densify(leg){
  if(sampled.has(leg))return sampled.get(leg)
  const {points,chain}=leg
  const out=[points[0]]
  for(let i=1;i<points.length;i++){
    const n=Math.ceil((chain[i]-chain[i-1])/32)
    for(let j=1;j<n;j++)out.push(sample(leg,chain[i-1]+j*(chain[i]-chain[i-1])/n))
    out.push(points[i])
  }
  const result=measure(out)
  sampled.set(leg,result)
  return result
}
function stationPaths(ids,legs,i){
  const before=legs[i-1],after=legs[i]
  const key=[...ids.slice(i-1,i+2),before.metres,after.metres,before.points[0],
    before.points.at(-1),after.points.at(-1)].join('/')
  if(!cache.has(key)){
    const variants=platformPaths(before.points,ids[i],after.points)
      .map(v=>({...v,ref:surveyedRef(ids[i],v.points[v.stopIndex],v.ref)}))
      .filter(v=>v.entry>0 && v.exit<after.points.length-1 && validPlatform(ids[i],v.ref))
      .filter((v,j,arr)=>j===arr.findIndex(q=>q.ref===v.ref))
    cache.set(key,variants)
  }
  return cache.get(key)
}

// Merge only variants with a shared approach and exit. They can be used
// in either direction and never require a jump across unconnected rails.
export function routePlatforms(ids,key,legs,selected,patterns=[]){
  // Select the scheduled running rail before finding shared approaches
  // for optional Q/E diversions on that rail.
  const regional=ids.map((id,i)=>hasRegionalPlatforms({id})&&!terminalAt(ids,i,patterns[i]||key,selected[i]))
  const scheduled=ids.map((id,i)=>regional[i]?
    runningRef(id,platformCode(id,ids[i-1],ids[i+1],patterns[i]||key)):'')
  connectRunningTracks(ids,regional,legs,scheduled)
  for(let i=0;i<legs.length;i++){
    if(regional[i]||regional[i+1])legs[i]=densify(legs[i])
  }
  const data=new Map(),plain=legs.slice()
  const used=new Set()
  for(let i=0;i<ids.length;i++){
    const id=ids[i]
    if(id==='k89'){
      const {ref,east,options}=plazaTrack(ids,i,key,selected[i])
      data.set(i,{ref:String(ref),entry:east?108:103,refs:options.map(String)})
      continue
    }
    if(!i||i===ids.length-1||!hasRegionalPlatforms({id}))continue
    const variants=stationPaths(ids,plain,i)
    if(!variants.length)continue
    const wanted=selected[i]||scheduled[i]
    if(wanted&&validPlatform(id,wanted)&&!variants.some(o=>o.ref===wanted))continue
    const choice=variants.find(o=>o.ref===wanted)||variants[0]
    const {entry,exit,points,stopIndex}=choice
    const a=plain[i-1],b=plain[i]
    if(a.chain[entry]<30 || b.metres-b.chain[exit]<30)continue
    if(used.has(i-1)&&selected[i])continue
    const variantsByRef=variants.map(o=>o.ref).filter(Boolean).sort((a,b)=>a.localeCompare(b,'de',{numeric:true}))
    // Retain shared geometry on both sides, including prior track choices.
    const index=legs[i-1].points.indexOf(a.points[entry])
    if(index<0)continue
    const inPoints=[...legs[i-1].points.slice(0,index),...points.slice(0,stopIndex+1)]
    const outPoints=[...points.slice(stopIndex),...b.points.slice(exit+1)]
    const incoming=measure(inPoints),outgoing=measure(outPoints)
    if(!incoming.metres || !outgoing.metres)continue
    legs[i-1]=incoming;legs[i]=outgoing
    data.set(i,{ref:choice.ref,refs:variantsByRef,anchor:a.points[entry]})
    if(selected[i]&&b.chain[exit]>b.metres*.54)used.add(i)
  }
  for(const [i,id] of ids.entries()){
    if(!regional[i])continue
    const existing=data.get(i)
    const ref=selected[i]||scheduled[i]
    const preferred=(!existing||existing.refs.length<2)&&ref&&validPlatform(id,ref)
    const berth=(preferred&&fitBerth(id,legs,i,{ref}))||fitBerth(id,legs,i,existing)
    if(!existing&&!berth)continue
    const item={refs:[],...existing,...berth}
    if(item.anchor){
      item.entry=legs[i-1].metres-closest(legs[i-1],item.anchor).at
      if(item.entry<36||!item.refs.includes(item.ref))item.refs=[]
    }
    data.set(i,item)
  }
  return data
}

export function platformJunction(stop,item){
  const {ref,refs,entry}=item
  const options=refs.map((id,i)=>({
    id,name:'Gleis '+id,yaw:((refs.length-1)/2-i)*.56,services:[stop.name]
  }))
  const index=refs.indexOf(ref)
  return {kind:'platform',stationIndex:stop.index,pos:stop.pos-entry,
    title:stop.name,target:options[index].name,options,index}
}
