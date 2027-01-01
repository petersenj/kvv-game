import {linePaint} from './line-colors.js'
import {passesStation} from './calls.js'
import {approachOptions} from './points.js'
import {tripPlanner} from './trip-plan.js'
import {bayJunction} from '../track/pyramid.js'
import {routePlatforms,platformJunction} from './platform-routing.js'
import {turnsBack} from './berths.js'
import {grashofPlatform,platformCode} from './platform-codes.js'
import {islands} from '../track/island-stops.js'
import {terminalAt,loopOptions,returnPath,shortTurn} from './terminal-rails.js'
import {albtalPair} from '../track/albtal.js'
import {hasRegionalPlatforms} from '../stations/regional/regional-platforms-data.js'
import {bidirectionalVehicle,regionalVehicle} from '../vehicles/vehicle-layout.js'
import {routeEdges, distance, bends, rampFor} from '../track/alignment.js'
export {distance}
import data from '../data/network-data.json' with {type:'json'}
export const network=data
const hubs={
  go: ['Gottesauer Platz', 'BGV', '#88bd85', true],
  du: ['Durlacher Tor', 'KIT-Campus Süd', '#448bce'],
  kr: ['Kronenplatz', '', '#15aaa1'],
  ka: ['Marktplatz', 'Kaiserstraße', '#c2584c'],
  eu: ['Europaplatz', 'Postgalerie', '#616bd3'],
  mu: ['Mühlburger Tor', '', '#66a46a', true],
  py: ['Marktplatz', 'Pyramide', '#da7744'],
  et: ['Ettlinger Tor', 'Staatstheater', '#ad6992'],
  ko: ['Kongresszentrum', '', '#418a98'],
  au: ['Augartenstraße', '', '#92ae58', true]
}
export const stations={}
const graph=new Map()
for(const [id,[name,lat,lon]] of Object.entries(data.stops)){
  const [main,sub='',color='#517daa',surface=false]=hubs[id] || [...split(name),'#517daa',true]
  stations[id]={id,name:main,sub,color,surface,lat,lon,technical:data.technical.includes(id)}
  graph.set(id,new Map())
}
function split(s) {
  const pos=s.indexOf('/')
  return pos>5?[s.slice(0,pos).trim(),s.slice(pos+1).trim()]:[s,'']
}

export function stopName(id) {
  const stop=stations[id]
  return stop.name+(['py','ka'].includes(id)||data.stops[id][0].includes(' / ')?' ('+stop.sub+')':'')
}
export const label = stop => stop.virtual ? stop.name : stopName(stop.id)

export function lineName(key) {
  return lines.find(l=>l.id===key)
}
export const linePath=(line,reverse=false)=>reverse?line.back.slice():line.stops.slice()
export const lines=Object.entries(data.lines).map(([id,path])=>{
  const back=returnPath(path,id)
  for(const route of [path,back]){
    for(let i=1;i<route.length;i++){
      const u=route[i-1],v=route[i]
      const neighbors=graph.get(u)
      if(!neighbors.has(v))neighbors.set(v,[])
      if(!neighbors.get(v).includes(id))neighbors.get(v).push(id)
    }
  }
  const names=data.destinationNames?.[id]
  return {id,...data.serviceOptions?.[id],ends:[names?.forward||stopName(path.at(-1)),names?.reverse||stopName(path[0])],
    stops:path,back,color:linePaint(id).fill}
})
export function bearing(a,b){
  const u=stations[a],v=stations[b]
  return Math.atan2((v.lon-u.lon)*.657,(v.lat-u.lat))
}
const market=['ka','kr','py']
const angle=v=>Math.atan2(Math.sin(v),Math.cos(v))
export function choices(prev,id){
  const choices=[]
  const origin=prev?bearing(prev,id):0
  for(const [to,services] of graph.get(id)){
    if(prev===to || (market.includes(prev)&&market.includes(id)&&market.includes(to)))continue
    let yaw=angle(bearing(id,to)-origin)
    if(market.includes(id)&&market.includes(to)){
      if(id==='py')yaw=to==='ka'?-Math.PI/2:Math.PI/2
      else if(to==='py')yaw=id==='ka'?Math.PI/2:-Math.PI/2
      else yaw=0
    }
    const display=market.includes(to) ? (to==='py'?'Marktplatz (Pyramide)':to==='ka'?'Marktplatz (Kaiserstraße)':stopName(to)) : stopName(to)
    choices.push({id:to,name:display,yaw,services})
  }
  return choices.sort((a,b)=>a.yaw-b.yaw)
}

let planner
export function shortestPath(start,goal,avoid=null,via=[]) {
  planner??=tripPlanner(lines)
  return planner.path(start,goal,avoid,via)
}
export function plannedService(ids,via=[]){
  planner??=tripPlanner(lines)
  const patterns=planner.patterns(ids)
  // Mixed trips need doors on both sides. A mainline leg also needs a
  // dual-voltage train even when the journey starts on a city tram line.
  const vehicles=[...new Set(patterns)].map(key=>({vehicle:lineName(key)?.vehicle||key.split(' ')[0]}))
  const model=vehicles.length===1?vehicles[0]:vehicles.find(regionalVehicle)||vehicles.find(bidirectionalVehicle)
  return customStops(makeService(ids,patterns[0],0,false,{},patterns,model?.vehicle||'NET2012'),via)
}
function customStops(service,via){
  service.custom=true
  service.via=via.slice()
  let at=0
  for(const id of via){
    at=service.ids.indexOf(id,at+1)
    if(at<0)break
    service.stops[at].nonstop=false
  }
  return service
}
export function viaLine(from,to,preferred){
  const keys=graph.get(from).get(to)
  const paths=keys.map(key=>{
    const line=lineName(key)
    for(const sequence of [line.stops,line.back]){
      const n=sequence.findIndex((k,i)=>k===from&&sequence[i+1]===to)
      if(n!==-1)return {key,path:sequence.slice(n)}
    }
  })
  // Prefer a regular through service over a short special working.
  return paths.find(a=>a.key===preferred) || paths.find(a=>a.path.length>=3) || paths[0]
}
export function makeService(ids,key,first=0,reverse=false,selected={},patterns=[],vehicle=lineName(key)?.vehicle||key.split(' ')[0]){
  if(ids.length<2 || first<0 || first>=ids.length-1)throw Error('Strecke ohne Folgehalt')
  const bidirectional=bidirectionalVehicle({vehicle})
  const legs=routeEdges(ids,key,selected,patterns)
  const platforms=routePlatforms(ids,key,legs,selected,patterns)
  // The track grid extends 600 m behind s=0. Keep 180 m of that
  // approach for the train and its camera before a long turning loop.
  const link=terminalAt(ids,0,patterns[0]||key,selected[0])?.length||0
  let pos=Math.max(0,Math.ceil(link)-420)
  const stops=ids.map((id,index)=>{
    if(index)pos+=legs[index-1].metres
    const stop={...stations[id],pos,index,railRef:platforms.get(index)?.ref,
      pattern:patterns[index]||key,
      platformCode:platformCode(id,ids[index-1],ids[index+1],patterns[index]||key),
      oppositeCode:platformCode(id,ids[index+1],ids[index-1],patterns[index]||key)}
    // At Söllingen the terminating S51 uses the bay tracks via Reetzstraße
    // 3. Through trains pass the same pair of stops on 1 and 2. A majority
    // over the single neighbouring stop cannot distinguish those journeys.
    if((id==='08215:1616'||id==='08215:1617')&&stop.railRef)stop.platformCode=stop.railRef
    stop.single=stop.technical||['k89','k19','k314','k308','k304','k305','08121:24'].includes(id)||hasRegionalPlatforms(stop)
    if(id==='k603'&&(ids[index-1]==='k507'&&ids[index+1]==='k604'||
        ids[index-1]==='k604'&&ids[index+1]==='k507')){
      stop.single=true
      stop.platformSide=1
    }
    if(id==='08121:24')stop.platformSide=ids[index+1]==='08121:31002'||['08121:55','08121:1123'].includes(ids[index-1])?-1:1
    if(id==='08121:23')stop.platformSide=['08121:55','08121:1123'].includes(ids[index+1])||ids[index-1]==='08121:31002'?-1:1
    if(islands[id]){stop.island=true;stop.platformSide=-1}
    if(id==='k58'||id==='k501'||id==='08121:1114'){
      const heilbronn=id==='08121:1114'
      if(heilbronn&&ids[index+1]==='08121:137'){
        const refs=['2','3']
        if(refs.includes(selected[index]))stop.platformCode=selected[index]
        stop.streetTracks={ref:stop.platformCode,refs,entry:124}
      }
      stop.railRef=stop.platformCode
      stop.platformSide=heilbronn&&stop.railRef==='3'?-1:1
      if(id==='k501')stop.oppositeCode=stop.railRef==='1'?'2':'1'
    }
    if(id==='k1201'){
      const {east,ref}=albtalPair(ids,index)
      stop.albtalPair=east?'east':'west'
      stop.railRef=ref;stop.platformSide=1
    }
    if(id==='k19')stop.platformSide=ids[index-1]==='k17'||ids[index+1]==='k18'?-1:1
    if(id==='k314')stop.platformSide=ids[index-1]==='k313'?-1:1
    if(id==='k308')stop.platformSide=ids[index+1]==='k307'?-1:1
    if(id==='py'&&(ids[index-1]==='et'||ids[index+1]==='et')){
      // Trains from the south that terminate here use the bay track if they can
      // reverse there. Others arrive on track 4 and start again from track 3.
      stop.bay=bidirectional&&(!index||index===ids.length-1)
      if(stop.bay){
        stop.railRef=stop.platformCode='5'
        stop.platformSide=index?-1:1
      }else stop.platformCode=ids[index-1]==='et'?'4':'3'
    }
    stop.loop=terminalAt(ids,index,stop.pattern,selected[index])
    if(stop.loop){
      if(id!=='08235:9558'&&id!=='08215:1410')stop.platformSide=1
      stop.single=true
      if(id==='08235:9558')stop.railRef=stop.loop.ref
      stop.loopTracks=loopOptions(id,stop.loop)
      if(stop.loopTracks)stop.railRef=stop.platformCode=stop.loopTracks.ref
    }
    stop.turnback=!!platforms.get(index)?.turnback||turnsBack(legs[index-1],legs[index])
    // A planned through trip also passes the event-only Tierheim stop.
    // It remains available as an explicit endpoint and in free driving.
    stop.nonstop=index>first&&index<ids.length-1&&!stop.turnback&&
      passesStation(patterns.length?null:key,id)
    if(id==='mu'&&grashofPlatform(ids[index-1],ids[index+1],stop.pattern)){
      stop.sub='Grashofstraße'
      stop.north=true
    }
    return stop
  })
  const line=lineName(key)
  const branches=[],curves=[],ramps=[]
  for(let i=0;i<stops.length-1;i++){
    const a=stops[i],b=stops[i+1],prev=i?stops[i-1].id:null
    let turns=choices(prev,a.id).filter(o=>!o.id.startsWith('special:')||o.id===b.id)
    if([prev,a.id,b.id].some(id=>id?.startsWith('special:')))
      turns=turns.filter(o=>o.id===b.id)
    const {options,point}=approachOptions(prev,a.id,b.id,turns,key,ids[i-2])
    const index=options.findIndex(o=>o.id===b.id)
    if(options.length>1 && index>=0 && (!prev?graph.get(a.id).size>2:true)){
      branches.push({stationIndex:i,pos:a.pos+point,title:a.id==='kr'&&point>300?'Marktplatz':stopName(a.id),target:options[index].name,options,index})
    }
    const edge=legs[i]
    if(a.surface!==b.surface)ramps.push(rampFor(a,b,edge))
    curves.push(...bends(edge,a,!a.surface&&!b.surface))
  }
  for(const [i,p] of platforms)if(p.refs.length>=2&&i>0&&i<ids.length-1)branches.push(platformJunction(stops[i],p))
  for(const stop of stops){
    const turn=shortTurn(ids,stop.index,stop.pos)
    if(turn&&turn.pos>stops[stop.index-1].pos+10)branches.push(turn)
    if(stop.loopTracks&&stop.index)branches.push(platformJunction(stop,stop.loopTracks))
    if(stop.streetTracks&&stop.index)branches.push(platformJunction(stop,stop.streetTracks))
    if(bidirectional&&stop.id==='py'&&ids[stop.index-1]==='et'&&(stop.bay||stop.index<ids.length-1))
      branches.push(bayJunction(stop))
  }
  branches.sort((a,b)=>a.pos-b.pos)
  const id=key.split(' ')[0]
  const path=reverse?line?.back:line?.stops
  return {id,key,vehicle,patterns,reverse,first,stops,legs,branches,curves,ramps,end:pos,selected:{...selected},
    ids:[...ids],lineIndex:lines.indexOf(line),color:linePaint(id).fill,
    turnaround:!!line?.turnaround&&!reverse&&ids.at(-1)===line.stops.at(-1),
    destination:path&&ids.at(-1)===path.at(-1)?line.ends[reverse?1:0]:stopName(ids.at(-1)),
    opposite:path&&ids[0]===path[0]?line.ends[reverse?0:1]:stopName(ids[0])}
}
export function route(lineIndex=0,reverse=false,first=0){
  const line=lines[lineIndex]
  const ids=linePath(line,reverse)
  return makeService(ids,line.id,first,reverse)
}
// Index by the player's direction, so a lookup returns only services
// running the other way. Several patterns can share a destination.
const opposingByLeg=new Map()
const conditionalOpposing=new Map()
for(const line of lines){
  if(line.counter===false)continue
  let index=opposingByLeg
  if(line.counter==='same-service'){
    index=new Map()
    conditionalOpposing.set(line.id,index)
  }
  const id=line.id.split(' ')[0]
  for(const [path,destination] of [[line.stops,line.ends[0]],[line.back,line.ends[1]]]){
    const service={id,vehicle:line.vehicle||id,destination}
    if(line.counterWeight)service.weight=line.counterWeight
    for(let i=1;i<path.length;i++){
      const key=path[i]+'>'+path[i-1]
      if(!index.has(key))index.set(key,[])
      const services=index.get(key)
      if(!services.some(q=>q.id===id&&q.destination===destination))services.push(service)
    }
  }
}

export function counterServices(service,position){
  const stops=service.stops
  if(stops.length<2||position<stops[0].pos||position>=stops.at(-1).pos)
    return {from:null,to:null,services:[]}
  let lo=0,hi=stops.length-1
  while(lo+1<hi){
    const mid=(lo+hi)>>1
    if(stops[mid].pos<=position)lo=mid
    else hi=mid
  }
  const from=stops[lo].id,to=stops[lo+1].id
  const key=from+'>'+to,regular=opposingByLeg.get(key)??[]
  const special=conditionalOpposing.get(service.key)?.get(key)
  return {from,to,services:special?[...regular,...special]:regular}
}
export function initialRoute(){
  return route(0,false,lines[0].stops.indexOf('du'))
}
export function chooseBranch(service,branch,turn) {
  const {stationIndex:i,options,index}=branch
  const opt=options[(index+turn+options.length)%options.length]
  if(branch.kind==='loop'){
    if(opt.id!=='loop')return service.through
    const end=makeService(service.ids.slice(0,i+1),service.key,service.first,service.reverse,
      service.selected,service.patterns.slice(0,i+1),service.vehicle)
    end.through=service
    end.branches.push({...branch,index:1,target:opt.name})
    end.branches.sort((a,b)=>a.pos-b.pos)
    return end
  }
  if(branch.kind==='bay'){
    if(opt.id==='5'){
      const end=makeService(service.ids.slice(0,i+1),service.key,service.first,service.reverse,
        {...service.selected,[i]:'5'},service.patterns,service.vehicle)
      end.through=service
      return end
    }
    if(service.through)return service.through
    const {key,path}=viaLine('py','ka',service.key)
    return makeService([...service.ids.slice(0,i),...path],key,service.first,false,
      {...service.selected,[i]:'4'},service.stops.slice(0,i).map(s=>s.pattern),service.vehicle)
  }
  if(branch.kind==='platform'){
    const next=makeService(service.ids,service.key,service.first,service.reverse,{...service.selected,[i]:opt.id},service.patterns,service.vehicle)
    return service.custom?customStops(next,service.via):next
  }
  const from=service.stops[i].id
  const {key,path}=viaLine(from,opt.id,service.key)
  const selected={}
  for(const [n,ref] of Object.entries(service.selected))if(+n<=i)selected[n]=ref
  if(service.stops[i].railRef&&branch.pos>=service.stops[i].pos)selected[i]=service.stops[i].railRef
  // A new destination must not move any earlier stop to the high or low
  // part of its platform. This would shift all subsequent chainages.
  const prefix=service.stops.slice(0,i+(branch.pos>=service.stops[i].pos?1:0))
  const patterns=prefix.map(stop=>stop.pattern)
  for(const stop of prefix)if(stop.id==='k89')selected[stop.index]=stop.railRef
  const next=makeService([...service.ids.slice(0,i),...path],key,service.first,false,selected,patterns,service.vehicle)
  // Keep the switch in place when the destination changes stop lengths
  // by a few metres. A second press still addresses the same turnout.
  const shared=next.branches.find(n=>n.stationIndex===i&&!n.kind)
  if(shared){
    shared.pos=branch.pos
    next.branches.sort((a,b)=>a.pos-b.pos)
  }
  return next
}
export function biomeAt(a,b){
  const dist=Math.hypot((a.lat-49.009)*111,(a.lon-8.403)*73)
  if(dist<2.8||/Hauptbahnhof|Hbf|Heilbronn|Pforzheim|Rathaus|Zentrum/.test(a.name))return 'city'
  if(dist<6.2||b.pos-a.pos<810)return 'suburb'
  if((a.lon>8.38&&a.lat<48.95)||/Wald|Wildbad|Murgtal|Enz|Forbach/.test(a.name))return 'forest'
  return 'country'
}
