// Level crossings whose paving follows the road instead of ending square to
// the track: node scripts/build-slanted-crossings.mjs
//
// To slant another crossing, add a point on it below and run the script. The
// line and width of the road come from the road data, the rails from the rail
// graph, so there is nothing to measure by hand.
import {writeFileSync} from 'node:fs'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'

const sites=[
  ['Haid-und-Neu-Straße, Abzweig Hagsfeld',3608,-2184],
  ['Haid-und-Neu-Straße am Hauptfriedhof',2493,-1218]
]
const size=192,graph=getRailGraph(),cm=v=>Math.round(v*100)
// Half the width of a track, and the metres of road beyond the crossing in
// which its height returns to the road (`fade` in src/network/slanted-crossings.js).
const track=1.7,fade=12
const near=(x,z,d)=>graph.nearby(x,z,d).filter(e=>e.flags&1).map(e=>({e,...graph.project(e,x,z)}))
const result=sites.map(([name,x,z])=>{
  const seen=new Set(),streets=[]
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const s of deckStreets(Math.floor(x/size)+i,Math.floor(z/size)+j)){
    const key=[s.x,s.z,s.dx,s.dz].map(v=>v.toFixed(1)).join()
    if(s.raised||s.street.kind>34||Math.hypot(s.x-x,s.z-z)>190||seen.has(key))continue
    seen.add(key);streets.push(s)
  }
  const away=s=>{
    const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
    return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)
  }
  const [first]=streets.sort((a,b)=>away(a)-away(b))
  if(!first||away(first)>first.street.width/2)throw Error(name+': no road at this point')
  const half=first.street.width/2
  // Follow the road in both directions, whichever way its pieces point.
  const line=[[first.x,first.z],[first.x+first.dx*first.length,first.z+first.dz*first.length]]
  for(const end of [0,1])for(let length=0;length<90;){
    const [a,b]=end?[line.at(-1),line.at(-2)]:[line[0],line[1]]
    const u=a[0]-b[0],v=a[1]-b[1],l=Math.hypot(u,v)
    const next=streets.flatMap(s=>{
      const p=[s.x,s.z],q=[s.x+s.dx*s.length,s.z+s.dz*s.length]
      return [[p,q,s],[q,p,s]]
    }).filter(([p,q])=>Math.hypot(p[0]-a[0],p[1]-a[1])<.5&&
      ((q[0]-p[0])*u+(q[1]-p[1])*v)/l/Math.hypot(q[0]-p[0],q[1]-p[1])>.8)
      // Where the road divides or widens, its own lanes come first.
      .sort((a,b)=>Math.abs(a[2].street.width-2*half)-Math.abs(b[2].street.width-2*half))[0]
    if(!next)break
    length+=Math.hypot(next[1][0]-a[0],next[1][1]-a[1])
    if(end)line.push(next[1]);else line.unshift(next[1])
  }
  // One point per metre, and only the part with a track on the road.
  const points=[]
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[c,d]=line[i],n=Math.ceil(Math.hypot(c-a,d-b))
    for(let k=i>1?1:0;k<=n;k++)points.push([a+(c-a)*k/n,b+(d-b)*k/n])
  }
  const at=points.map(([u,v])=>near(u,v,half+track).length>0)
  // Walk outwards from the named point, across the gap between two tracks.
  let from=points.reduce((m,p,i)=>Math.hypot(p[0]-x,p[1]-z)<Math.hypot(points[m][0]-x,points[m][1]-z)?i:m,0),to=from
  const on=i=>at.slice(Math.max(0,i-2),i+3).some(Boolean)
  while(from>0&&on(from-1))from--
  while(to<points.length-1&&on(to+1))to++
  from-=fade;to+=fade
  const part=points.slice(from,to+1)
  if(from<0||to>points.length-1)throw Error(name+': no end of the crossing')
  console.log(name+':',2*half+' m wide,',part.length-1+' m long')
  return {name,half:cm(half),line:part.flat().map(cm)}
})
writeFileSync('src/data/slanted-crossings.json','[\n'+result.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n')
