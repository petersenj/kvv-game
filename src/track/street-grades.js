import { inflateBytes } from '../shared/packed-data.js'
import {fitWildbadStreet} from '../world/roads/wildbad-streets.js'
import {elevationNear} from './gradients.js'
import {durlachRoadDrop} from '../world/roads/durlach-underpass.js'
import {fitHirschstrasse} from '../world/bridges/hirschbruecke.js'
import {fitPoststrasse} from '../world/roads/poststrasse.js'
import {fitBridgeStairs} from '../world/bridges/rueppurr-stairs.js'
import survey from '../data/street-grades.json' with {type:'json'}

// Match the surveyed road by tile-relative endpoints, layer and length.
// Paths use integral sixteenths of a metre before the renderer adds bends.
const profiles=new Map()
const endpoint=p=>Math.round(p.x*16)+4096*Math.round(p.y*16)
const id=(a,b)=>a*16777216+b
function decode(ix,iz){
  const key=ix*65536+iz
  let table=profiles.get(key)
  if(table)return table
  const raw=survey.tiles[ix+','+iz]
  if(!raw)return null
  const bytes=inflateBytes(raw)
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const point=i=>bytes[i]+256*bytes[i+1]+65536*bytes[i+2]
  table=new Map()
  for(let i=0;i<bytes.length;){
    const row=id(point(i),point(i+3))
    const kind=bytes[i+6],length=data.getUint16(i+7,true)*.1
    const n=data.getUint16(i+9,true)
    let h=data.getInt32(i+11,true)
    i+=15
    const grades=new Int32Array(n)
    grades[0]=h
    for(let j=1;j<n;j++)grades[j]=h+=data.getInt8(i++)
    table.set(row,{kind,length,grades,next:table.get(row)})
  }
  if(profiles.size>=90)profiles.delete(profiles.keys().next().value)
  profiles.set(key,table)
  return table
}

// Exact centimetre values at shared endpoints. The lanes, traffic and
// sidewalks all use the same interpolated cross sections between them.
export function applyStreetGrade(ctx,points,kind,elevated){
  if(!elevated&&kind>34)return
  const table=decode(ctx.ix,ctx.iz)
  const row=id(endpoint(points[0]),endpoint(points.at(-1)))
  const code=elevated?kind+16:kind
  let total=0
  for(let i=0;i<points.length;i++){
    const p=points[i]
    if(i)total+=p.distanceTo(points[i-1])
    p.start=total
  }
  let profile
  for(let rec=table?.get(row);rec;rec=rec.next){
    if(rec.kind===code&&Math.abs(rec.length-total)<.061){profile=rec.grades;break}
  }
  for(const p of points){
    // Identically flat paths are omitted from the packed file.
    if(!profile){p.drop=0;continue}
    const s=p.start/total*(profile.length-1)
    const j=Math.min(profile.length-2,Math.floor(s))
    p.drop=-.01*(profile[j]+(s-j)*(profile[j+1]-profile[j]))
  }
  fitHirschstrasse(ctx,points,kind)
  if(!elevated)fitPoststrasse(ctx,points,kind)
  if(elevated&&kind===36)fitBridgeStairs(ctx,points)
  if(!elevated&&ctx.ix>=19&&ctx.ix<=20&&ctx.iz>=-1&&ctx.iz<=0){
    for(const p of points)p.drop+=durlachRoadDrop(ctx.ix*192+p.x,ctx.iz*192+p.y,11.334-p.drop)
  }
  // The Durlach highway bridge shares a deck with the tramway. The fitted
  // road survey incorrectly puts its two carriageways above the rails.
  if(ctx.ix>=19&&ctx.ix<=20&&ctx.iz===0){
    const a=points[0],b=points.at(-1),length=Math.hypot(b.x-a.x,b.y-a.y)
    if(length&&Math.abs(((b.x-a.x)*.967+(b.y-a.y)*.255)/length)>.98){
      for(const p of points){
        const x=ctx.ix*192+p.x-3768.94,z=p.y-76.77
        const along=x*.967+z*.255,cross=z*.967-x*.255
        if(Math.abs(cross)>15||along< -65||along>130)continue
        let t=Math.max(0,Math.min(1,(along+65)/60,(130-along)/60))
        t=t*t*(3-2*t)
        const h=elevationNear(x+3768.94,z+76.77,.967,.255,18,NaN)
        if(!Number.isFinite(h))throw Error('Missing tram height at the Durlach highway bridge')
        p.drop+=(-.1-h-p.drop)*t
        p.fixedDrop=true
      }
    }
  }
  if(ctx.ix===56&&ctx.iz>=145&&ctx.iz<=147&&kind===33)fitWildbadStreet(ctx,points,elevated)
}

