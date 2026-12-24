// List every place where the driven track leaves the mapped rails. This is
// an overview, not a test: it changes no track data and always succeeds.
//   npm run check:alignment            limit 0.5 m
//   npm run check:alignment -- 1       limit 1 m
// The complete list is written to TRACK-ALIGNMENT-STATUS.md.
import {writeFile} from 'node:fs/promises'
import {lines,route,chooseBranch,stations} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

const limit=Number(process.argv[2]??.5)
if(!(limit>0&&limit<8))throw Error('The limit must be between 0 and 8 metres')
const step=4,reach=8,size=16,file='TRACK-ALIGNMENT-STATUS.md'

// Mapped rail spans by square. A span is listed in every square it can
// be measured from, so each lookup reads a single square.
const cells=new Map(),cell=(x,z)=>Math.floor(x/size)*1e5+Math.floor(z/size)
for(const {points} of getRailGraph().edges)for(let i=1;i<points.length;i++){
  const [a,b]=points[i-1],[u,v]=points[i],length=Math.hypot(u-a,v-b)
  if(!length)continue
  const span=[a,b,(u-a)/length,(v-b)/length,length]
  for(let x=Math.floor((Math.min(a,u)-reach)/size);x<=Math.floor((Math.max(a,u)+reach)/size);x++)
    for(let z=Math.floor((Math.min(b,v)-reach)/size);z<=Math.floor((Math.max(b,v)+reach)/size);z++){
      const key=x*1e5+z
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push(span)
    }
}
// Distance to the nearest rail in the same direction. Rails that cross do
// not count. Infinity means that nothing is mapped within reach.
function deviation(x,z,yaw){
  const dx=Math.sin(yaw),dz=-Math.cos(yaw)
  let best=Infinity
  for(const [a,b,u,v,length] of cells.get(cell(x,z))||[]){
    if(Math.abs(u*dx+v*dz)<.9)continue
    const t=Math.max(0,Math.min(length,(x-a)*u+(z-b)*v))
    best=Math.min(best,Math.hypot(x-a-t*u,z-b-t*v))
  }
  return best<=reach?best:Infinity
}

const found=new Map()
let samples=0
function inspect(track,from,to,line){
  const {stops}=track.route
  // One continuous stretch per rail, also for a rail seen on many lines.
  const run=[0,0]
  for(let s=Math.max(Math.ceil(from),stops[track.low].pos);s<=Math.min(to,stops[track.high].pos);s+=step){
    const f=track.frame(s)
    // Tunnels and their ramps are modelled separately.
    if(f.level<11.46){run.fill(0);continue}
    const other=track.singleAt(s)?null:track.opposite.at(s)
    for(const [side,p] of [[f.x,f.z],other&&[other[0],other[2]]].entries()){
      if(!p){run[side]=0;continue}
      samples++
      const d=deviation(...p,f.a)
      if(d<=limit){run[side]=0;continue}
      run[side]+=step
      const key=Math.round(p[0]/5)+','+Math.round(p[1]/5)
      const old=found.get(key)||{x:p[0],z:p[1],d:0,length:0,lines:new Set(),driven:false,opposite:false}
      if(d>old.d){
        const leg=track.leg(s)
        Object.assign(old,{x:p[0],z:p[1],d,a:stops[leg].id,b:stops[leg+1]?.id})
      }
      old.length=Math.max(old.length,run[side])
      old[side?'opposite':'driven']=true
      old.lines.add(line)
      found.set(key,old)
    }
  }
}

const seen=new Set()
for(const [i,line] of lines.entries())for(const reverse of [false,true]){
  const service=route(i,reverse)
  let track=new Track(service)
  for(;;){
    inspect(track,0,service.end,line.id)
    if(track.high>=service.stops.length-1)break
    track=new Track(service,null,undefined,track.high)
  }
  // Every other setting of the points along the way.
  for(const branch of service.branches)for(const [k,option] of branch.options.entries()){
    if(k===branch.index)continue
    const j=branch.stationIndex,ids=service.ids
    const key=[line.id.split(' ')[0],ids[j-1],ids[j],ids[j+1],branch.kind||'',option.id].join(' ')
    if(seen.has(key))continue
    seen.add(key)
    const next=chooseBranch(service,branch,k-branch.index)
    const start=Math.max(0,j-(branch.pos<service.stops[j].pos?1:0))
    const end=next.stops[Math.min(j+1,next.stops.length-1)]
    inspect(new Track(next,null,undefined,start),branch.pos-20,end.pos,line.id)
  }
}

// Local metres to WGS 84, by the inverse transverse Mercator series.
function geographic(x,z){
  const a=6378137,e=.00669438002290,q=e/(1-e),k=.9996,deg=180/Math.PI
  const m=(5428000-z)/k,mu=m/(a*(1-e/4-3*e*e/64-5*e**3/256))
  const r=(1-Math.sqrt(1-e))/(1+Math.sqrt(1-e))
  const p=mu+(1.5*r-27*r**3/32)*Math.sin(2*mu)+(21*r*r/16-55*r**4/32)*Math.sin(4*mu)+
    151*r**3/96*Math.sin(6*mu)
  const sin=Math.sin(p),cos=Math.cos(p),t=(sin/cos)**2,c=q*cos*cos
  const n=a/Math.sqrt(1-e*sin*sin),w=a*(1-e)/(1-e*sin*sin)**1.5
  const d=(x+456000-500000)/(n*k)
  return [(p-n*sin/cos/w*(d*d/2-(5+3*t+10*c-4*c*c-9*q)*d**4/24))*deg,
    9+(d-(1+2*t+c)*d**3/6+(5-2*c+28*t-3*c*c+8*q+24*t*t)*d**5/120)/cos*deg]
}

// Join neighbouring squares into places. Rows stay local, because a long
// stretch is divided wherever another station becomes the nearest one.
const stops=Object.values(stations).filter(s=>s?.name&&Number.isFinite(s.lat))
const points=[...found.values()].map(p=>{
  const [lat,lon]=geographic(p.x,p.z),scale=Math.cos(lat*Math.PI/180)
  let near,distance=Infinity
  for(const stop of stops){
    const d=111200*Math.hypot(stop.lat-lat,(stop.lon-lon)*scale)
    if(d<distance){distance=d;near=stop}
  }
  const angle=Math.atan2((lon-near.lon)*scale,lat-near.lat)*4/Math.PI
  return {...p,lat,lon,near,distance,unmapped:p.d===Infinity,
    compass:['N','NE','E','SE','S','SW','W','NW'][(Math.round(angle)+8)%8]}
})
const index=new Map()
for(const p of points){
  const key=cell(p.x,p.z)
  if(!index.has(key))index.set(key,[])
  index.get(key).push(p)
}
const places=[]
for(const first of points){
  if(first.used)continue
  first.used=true
  const group=[first]
  for(const p of group)for(const dx of [-size,0,size])for(const dz of [-size,0,size])
    for(const q of index.get(cell(p.x+dx,p.z+dz))||[]){
      if(q.used||q.near.name!==p.near.name||q.unmapped!==p.unmapped||Math.hypot(p.x-q.x,p.z-q.z)>14)continue
      q.used=true;group.push(q)
    }
  const worst=group.reduce((a,b)=>b.d>a.d?b:a)
  const xs=group.map(p=>p.x),zs=group.map(p=>p.z)
  places.push({...worst,length:Math.min(Math.max(...group.map(p=>p.length)),
      Math.ceil(Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs)))+step),
    lines:new Set(group.flatMap(p=>[...p.lines])),
    driven:group.some(p=>p.driven)})
}
places.sort((a,b)=>(a.unmapped?b.length-a.length:b.d-a.d)||b.length-a.length)

const name=id=>stations[id]?.name||'?'
const short=set=>{
  const ids=[...new Set([...set].map(id=>id.split(' ')[0]))].sort((a,b)=>a.localeCompare(b,'de',{numeric:true}))
  return ids.length>8?ids.slice(0,8).join(', ')+' +'+(ids.length-8):ids.join(', ')
}
const between=p=>p.b?name(p.a)+' – '+name(p.b):name(p.a)
const where=p=>p.near.name+', '+Math.round(p.distance)+' m '+p.compass
const groups=[
  ['More than 2 m',p=>!p.unmapped&&p.d>2],
  ['1 to 2 m',p=>!p.unmapped&&p.d>1&&p.d<=2],
  [limit+' to 1 m',p=>!p.unmapped&&p.d<=1],
  ['No mapped rail within '+reach+' m',p=>p.unmapped]
].map(([title,test])=>[title,places.filter(test)]).filter(([,list])=>list.length)

const stationsHit=new Map()
for(const p of places){
  const s=stationsHit.get(p.near.name)||{count:0,length:0,d:0}
  s.count++;s.length+=p.length;if(!p.unmapped)s.d=Math.max(s.d,p.d)
  stationsHit.set(p.near.name,s)
}
const top=[...stationsHit].sort((a,b)=>b[1].length-a[1].length).slice(0,25)
const text=['# Track alignment status','',
  'Generated by `npm run check:alignment`. Do not edit by hand.','',
  `Places where a drawn track is more than ${limit} m from the nearest mapped OpenStreetMap rail in the same direction. `+
  'Tunnels and ramps are not included. **Track** says whether the driven track is off, or only the opposite one beside it. '+
  'A track drawn exactly on the wrong neighbouring rail is not detected. '+
  '**Length** is the whole stretch over the limit, and **Deviation** its worst point.','',
  'Long stretches at about 2 m usually have one cause: between a railway and a tramway station, '+
  'a standard pair 3.75 m apart is centred on a single mapped rail, so both tracks run beside it.','',
  '| Deviation | Places | Total length |','|---|---:|---:|',
  ...groups.map(([title,list])=>`| ${title} | ${list.length} | ${list.reduce((n,p)=>n+p.length,0)} m |`),'',
  '## Stations with the longest affected stretches','',
  '| Station | Places | Total length | Largest deviation |','|---|---:|---:|---:|',
  ...top.map(([id,s])=>`| ${id} | ${s.count} | ${s.length} m | ${s.d?s.d.toFixed(1)+' m':'not mapped'} |`),'']
for(const [title,list] of groups){
  text.push('## '+title,'','| Nearest station | Between | Deviation | Length | Track | Lines | Map |','|---|---|---:|---:|---|---|---|')
  for(const p of list){
    const at=p.lat.toFixed(5)+'/'+p.lon.toFixed(5),[lat,lon]=at.split('/')
    text.push(`| ${where(p)} | ${between(p)} | ${p.unmapped?'–':p.d.toFixed(1)+' m'} | ${p.length} m | ${p.driven?'driven':'opposite'} | ${short(p.lines)} | [map](https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=19/${at}) |`)
  }
  text.push('')
}
await writeFile(file,text.join('\n'))

console.log(`${samples} samples, ${places.length} places more than ${limit} m from the mapped rails`)
console.table(groups.map(([title,list])=>({deviation:title,places:list.length,metres:list.reduce((n,p)=>n+p.length,0)})))
console.log('Largest deviations:')
console.table(places.filter(p=>!p.unmapped).slice(0,20).map(p=>({near:where(p),between:between(p),
  metres:+p.d.toFixed(1),length:p.length,lines:short(p.lines)})))
console.log('Complete list: '+file)
