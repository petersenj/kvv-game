import {lines,network,makeService} from '../network/network.js'
import {passesStation} from '../network/calls.js'

export const stationName=id=>network.stops[id][0]
export const stationList=Object.keys(network.stops).sort((a,b)=>stationName(a).localeCompare(stationName(b),'de'))
function normalize(s){
  return s.toLocaleLowerCase('de').trim().replace(/ß/g,'ss').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue')
    .replace(/\b(?:bf|bhf)\b\.?/g,'bahnhof').replace(/\bhbf\b\.?/g,'hauptbahnhof')
    .replace(/[·()/.\s-]+/g,' ').trim()
}

const aliases=new Map()
for(const id of stationList){
  const name=stationName(id)
  for(const alias of [name.split('/')[0],name.split(' (')[0],name.replace(/ Bahnhof$/,'')]){
    const key=normalize(alias)
    if(aliases.has(key)&&aliases.get(key)!==id)aliases.set(key,null)
    else aliases.set(key,id)
  }
}
for(const [id,names] of Object.entries({
  k89:['Bahnhofsvorplatz','Bahnhofplatz','Hbf Vorplatz','Karlsruhe Hbf Vorplatz','Karlsruhe Bahnhofsvorplatz'],
  k90:['Karlsruhe Hbf','Karlsruhe Bahnhof','Karlsruhe Hauptbahnhof DB'],
  k801:['Durlach DB','Karlsruhe Durlach Bf'],k802:['Durlach Tram','Durlach Straßenbahn'],
  k3:['Durlacher Tor oberirdisch'],k80:['Kronenplatz oberirdisch'],
  '08215:1551':['Bretten','Bretten Hbf']
})){
  for(const name of names)aliases.set(normalize(name),id)
}
// Exact stop names always win. Both the surface stop and the tunnel stop
// must remain selectable even when their names differ only by "(U)".
for(const id of ['du','kr','ka','py','ko','eu','et']){
  const short=stationName(id).split(/[/(]/)[0].trim()
  if(id!=='py')aliases.set(normalize(short),id)
  aliases.set(normalize(short+' U'),id==='py'?'ka':id)
}
for(const id of stationList)aliases.set(normalize(stationName(id)),id)
export const matchStation=str=>aliases.get(normalize(str))
const words=stationList.map(id=>({id,name:normalize(stationName(id)),aliases:[]}))
for(const [name,id] of aliases)if(id)words.find(w=>w.id===id).aliases.push(name)
export function searchStations(str,limit=9){
  const query=normalize(str)
  if(!query)return stationList.slice(0,limit)
  const exact=aliases.get(query),terms=query.split(' ')
  const scores=[]
  for(const {id,name,aliases} of words){
    const value=exact===id?0:name.startsWith(query)?1:aliases.some(v=>v.startsWith(query))?2:
      name.includes(query)?3:terms.every(t=>name.includes(t))?4:aliases.some(v=>v.includes(query))?5:6
    if(value<6)scores.push({value,id})
  }
  return scores.sort((a,b)=>a.value-b.value).slice(0,limit).map(s=>s.id)
}

// Retain the whole incoming track. Station geometry and optional platform
// routes depend on how the train got here, including at a reversing stop.
export function departures(id,preferred){
  const seen=new Set(),out=[]
  for(const line of lines)for(const reverse of [false,true]){
    const ids=reverse?line.back:line.stops
    for(let i=0;i<ids.length-1;i++){
      if(ids[i]!==id||(id!=='k309'&&passesStation(line.id,id)))continue
      let j=i+1
      while(j<ids.length-1&&passesStation(line.id,ids[j]))j++
      const code=line.id.split(' ')[0],next=ids[j],end=ids.at(-1)
      const group=[code,next,end].join('/')
      const score=(line.id===preferred?-8:0)+(line.id.includes(' ')?2:0)+(i?0:1)
      out.push({ids,first:i,key:line.id,code,next,end,group,reverse,score})
    }
  }
  return out.sort((a,b)=>a.score-b.score).filter(d=>{
    if(seen.has(d.group))return false
    seen.add(d.group)
    return true
  })
}

export function boardingChoice(trip,ref){
  const {ids,first,key,reverse}=trip
  const service=makeService(ids,key,first,reverse,ref?{[first]:ref}:{})
  const stop=service.stops[first]
  const branch=service.branches.find(b=>b.kind==='platform'&&b.stationIndex===first)
  const selected=stop.railRef||stop.platformCode
  const refs=stop.streetTracks?.refs||stop.loopTracks?.refs|| (branch?branch.options.map(o=>o.id):selected?[selected]:[])
  return {service,selected,refs,mode:stop.surface?5:0}
}
