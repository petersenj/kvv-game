import {strFromU8} from 'fflate'
import {decodeBase64, inflateBytes} from '../shared/packed-data.js'
import { runningRef } from '../network/berths.js'
import { platformCode } from '../network/platform-codes.js'
import feed from '../data/timetable-data.json' with {type:'json'}

// Service time is local civil time, independent of the browser's clock or
// time zone. A new simulation starts on the day of this KVV feed release.
const origin=8*60+12
const parent=id=>id?.replace(/^(k\d+)[wens]$/,'$1')
const minutes=time=>origin+Math.floor(time/60)
export const timetableTime=sim=>sim?.timetableTime??sim?.time??0
export function nextNightTime(time){
  const day=Math.ceil((origin*60+time-2*3600)/86400)
  return day*86400+2*3600-origin*60
}
export const timetableVersion=feed.version
export const lineColours=key=>feed.colours?.[key]||['#2c6073','#ffffff']
export function timetableDate(time=0){
  const day=feed.initial+Math.floor(minutes(time)/1440)
  if(day<0||day>=feed.days)return ''
  return new Date(Date.parse(feed.start+'T00:00:00Z')+day*86400000).toISOString().slice(0,10)
}
function clock(at){
  const m=(at%1440+1440)%1440
  return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
}
export const timetableClock=(time=0)=>clock(minutes(time))
const secondsPart=time=>String((Math.floor(time)%60+60)%60).padStart(2,'0')
export const preciseClock=time=>timetableClock(time)+':'+secondsPart(time)
export const countdown=time=>Math.floor(time/60)+':'+secondsPart(time)
export const punctuality=delay=>delay===0?'pünktlich':countdown(Math.abs(delay))+(delay>0?' spät':' früh')

// GTFS platform codes and the numbered track are not always identical.
// Only resolve a numeric code. Keep suffixes such as 2b on the timetable
// and do not assign a rail to a departure with no recorded boarding code.
const displayTrack=(id,code)=>/^\d+$/.test(code)?runningRef(id,code)||code:code

let index
function unpack(){
  if(index)return index
  const data=JSON.parse(strFromU8(inflateBytes(feed.payload)))
  data.masks=data.masks.map(decodeBase64)
  // Resolve each pattern stop once. Store indices and one track string
  // instead of copying a full event object for each operating day.
  const visits=new Map(data.stations.map(key=>[key,[]]))
  const byIndex=[...visits.values()]
  for(const [i,[line,path]] of data.groups.entries()){
    for(let j=0;j<path.length;j+=4)if(path[j+3]!==-1){
      const id=data.stations[path[j]]
      let code=displayTrack(id,data.refs[path[j+1]])
      // Wörth Bahnhof has one feed stop ID for both S5 directions.
      if(!code&&id==='07334:1731')
        code=platformCode(id,data.stations[path[j-4]],data.stations[path[j+4]],line)
      byIndex[path[j]].push(i,j,code)
    }
  }
  index={...data,visits}
  return index
}

function platformMatch(ref,code){
  if(!ref||!code)return false
  const b=String(code).toLowerCase()
  return String(ref).toLowerCase().split(/\s*[/,;]\s*/).some(a=>a===b ||
    (a.replace(/[ab]$/,'')===b.replace(/[ab]$/,'') && (/^\d+$/.test(a)||/^\d+$/.test(b))))
}

// GTFS may record 25:17 as a departure on the preceding service date.
// Service masks already include both added and cancelled calendar dates.
export function scheduledDepartures(id,{time=0,ref='',next,prev,limit=3,horizon=120}={}){
  const {groups,visits,stations,targets,masks}=unpack()
  const stop=parent(id),rows=visits.get(stop)
  if(!rows||limit<1)return []
  next=parent(next);prev=parent(prev)
  const now=minutes(time),last=now+horizon
  const firstDay=Math.max(-feed.initial,Math.floor(now/1440)-1)
  const lastDay=Math.min(feed.days-feed.initial-1,Math.floor(last/1440))
  const result=[],seen=new Set()
  for(let i=0;i<rows.length;i+=3){
    const [line,path,departures]=groups[rows[i]],j=rows[i+1]
    const code=rows[i+2],target=targets[path[j+3]]
    const platform=platformMatch(ref,code)
    if(ref&&code&&!platform)continue
    let before=j-4,after=j+4
    while(before>=0 && path[before]===path[j])before-=4
    while(after<path.length && path[after]===path[j])after+=4
    const from=stations[path[before]],to=stations[path[after]]
    if(!to)continue
    // On unnumbered regional stops require a real common approach or exit.
    // A direction change can occur at a junction on the same numbered track.
    const onward=next&&to===next
    const reverse=prev&&to===prev || next&&from===next
    if(reverse&&!onward)continue
    if(!platform&&!onward&&!(prev&&from===prev)&&(ref||prev||next))continue
    for(let day=firstDay;day<=lastDay;day++){
      const offset=path[j+2]+day*1440
      if(offset+departures.at(-2)<now||offset+departures[0]>last)continue
      const calendar=day+feed.initial,byte=calendar>>3,bit=1<<(calendar&7)
      for(let k=0;k<departures.length;k+=2){
        const minute=offset+departures[k]
        if(minute>last)break
        if(minute<now||!(masks[departures[k+1]][byte]&bit))continue
        const key=minute+'/'+line+'/'+target+'/'+code
        if(seen.has(key))continue
        seen.add(key)
        const wait=minute-now
        const when=wait===0?'jetzt':wait<60?wait+' min':clock(minute)
        result.push({line,target,ref:code,prev:from,next:to,minute,wait,when})
      }
    }
  }
  result.sort((a,b)=>a.minute-b.minute)
  return result.slice(0,limit)
}

// The player's service can be diverted, reverse or use a manually selected
// platform. Its presence comes from the simulation, never from a fake ETA.
export function hasDeparted(sim,stop){
  // Static station previews have no live track or vehicle selection.
  return sim.s>(sim.stopTarget?.(stop)??stop.pos)+8
}

export function departureRows(route,other,stop,ref='',sim={},limit=3){
  if(!stop)return []
  const stops=route?.stops||[]
  const i=stops[stop.index]?.id===stop.id?stop.index:stops.findIndex(s=>s.id===stop.id)
  const current=stops[i]||stop
  const neighbor=dir=>{
    if(i<0)return
    let k=i+dir
    while(stops[k]&&parent(stops[k].id)===parent(stop.id))k+=dir
    return stops[k]?.id
  }
  const prev=neighbor(other?1:-1),next=neighbor(other?-1:1)
  const active=current.railRef||displayTrack(stop.id,current.platformCode)
  const board=ref||(other?displayTrack(stop.id,current.oppositeCode):active)||''
  const correct=!board||!active||platformMatch(board,active)
  const playerTrack=i>=0&&!other&&correct&&!stop.background&&(sim.free||!current.nonstop)
  const left=hasDeparted(sim,current)
  const time=timetableTime(sim)
  const plan=board||next||prev?scheduledDepartures(stop.id,{ref:board,next,prev,time,limit:limit+1}):[]
  // Keep the same-minute duplicate hidden after the train has left the
  // platform as well. legTime starts with the first movement out of a stop.
  const sameMinute=(!sim.here||sim.here.id===stop.id)&&(sim.legTime||0)<=time%60
  if(playerTrack&&(!left||sameMinute)){
    const duplicate=plan.findIndex(q=>q.line===route.id&&q.wait===0)
    if(duplicate>=0)plan.splice(duplicate,1)
  }
  if(!playerTrack||left)return plan.slice(0,limit)
  const first={line:route.id,target:next?route.destination||'Sonderfahrt':'Zug endet hier',
    ref:active||board,own:true,when:next?'jetzt':'Ankunft'}
  return [first,...plan.slice(0,limit-1)]
}
