// Finds the gaps between the roads and tracks of a street junction with rails,
// such as Durlacher Stachus. They are part of its asphalt, although OSM maps
// only the lines of the roads. Run it after build-roads.py or
// build-street-rails.py. --check compares the stored file.
import {readFileSync,writeFileSync} from 'node:fs'
import {reader} from '../src/world/roads/roads-reader.js'
import {junctionRails} from '../src/network/street-rails.js'

const output='src/data/junction-areas.json'
const roads=JSON.parse(readFileSync('src/data/roads-data.json','utf8'))
const size=192,scale=.5,corridor=3.6
// Larger gaps are blocks of houses or parks.
const largest=450,overlap=2

// One raster for the junctions of a district.
const junctions=[]
for(const s of junctionRails){
  const close=junctions.filter(rails=>rails.some(r=>Math.hypot(r.x-s.x,r.z-s.z)<1500))
  for(const rails of close)junctions.splice(junctions.indexOf(rails),1)
  junctions.push([...close.flat(),s])
}
const rects=junctions.sort((a,b)=>a[0].x-b[0].x).flatMap(gaps)
function gaps(junctionRails){
  const x0=Math.floor(Math.min(...junctionRails.map(s=>s.x))-40),x1=Math.ceil(Math.max(...junctionRails.map(s=>s.x))+40)
  const z0=Math.floor(Math.min(...junctionRails.map(s=>s.z))-40),z1=Math.ceil(Math.max(...junctionRails.map(s=>s.z))+40)
  const w=(x1-x0)/scale,h=(z1-z0)/scale
  const mask=new Uint8Array(w*h)
  function line(x,z,u,v,half){
    const len=Math.hypot(u-x,v-z)||1,dx=(u-x)/len,dz=(v-z)/len
    const col=q=>Math.max(0,Math.min(w-1,Math.floor((q-x0)/scale))),row=q=>Math.max(0,Math.min(h-1,Math.floor((q-z0)/scale)))
    for(let j=row(Math.min(z,v)-half);j<=row(Math.max(z,v)+half);j++)for(let i=col(Math.min(x,u)-half);i<=col(Math.max(x,u)+half);i++){
      const a=x0+(i+.5)*scale-x,b=z0+(j+.5)*scale-z,t=Math.max(0,Math.min(len,a*dx+b*dz))
      if(Math.hypot(a-t*dx,b-t*dz)<=half)mask[j*w+i]=1
    }
  }
  for(const s of junctionRails)line(s.x,s.z,s.x+s.dx*s.len,s.z+s.dz*s.len,corridor)
  for(let ix=Math.floor(x0/size);ix*size<x1;ix++)for(let iz=Math.floor(z0/size);iz*size<z1;iz++){
    if(!roads[ix+','+iz])continue
    const read=reader(roads[ix+','+iz])
    read.byte()
    while(read.more()){
      const kind=read.byte()
      if(kind<32){
        const n=read.count()
        for(let i=0;i<=n;i++)read.path()
      }else if(kind<64){
        const half=read.byte()/20
        read.byte()
        const path=read.path()
        if(kind<=34)for(let i=1;i<path.length;i++)
          line(ix*size+path[i-1].x,iz*size+path[i-1].y,ix*size+path[i].x,iz*size+path[i].y,half)
      }else break
    }
  }
  const fill=new Uint8Array(w*h),seen=mask.slice()
  for(let start=0;start<seen.length;start++){
    if(seen[start])continue
    const gap=[start]
    let open=false,near=false
    seen[start]=1
    for(let k=0;k<gap.length;k++){
      const c=gap[k],i=c%w,j=(c-i)/w
      if(!i||!j||i===w-1||j===h-1){open=true;continue}
      for(const q of [c-1,c+1,c-w,c+w])if(!seen[q]){seen[q]=1;gap.push(q)}
    }
    if(open||gap.length*scale*scale>largest)continue
    near=gap.some(c=>{
      const x=x0+(c%w+.5)*scale,z=z0+(Math.floor(c/w)+.5)*scale
      return junctionRails.some(s=>{
        const u=x-s.x,v=z-s.z,t=Math.max(0,Math.min(s.len,u*s.dx+v*s.dz))
        return Math.hypot(u-t*s.dx,v-t*s.dz)<corridor+1
      })
    })
    // Reach below the neighbouring roads, which hide the steps of the raster.
    if(near)for(const c of gap)for(let j=-overlap;j<=overlap;j++)for(let i=-overlap;i<=overlap;i++)fill[c+j*w+i]=1
  }
  const rects=[]
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    if(!fill[j*w+i])continue
    let a=1,b=1
    while(i+a<w&&fill[j*w+i+a])a++
    while(j+b<h&&fill.subarray((j+b)*w+i,(j+b)*w+i+a).every(Boolean))b++
    for(let k=0;k<b;k++)fill.fill(0,(j+k)*w+i,(j+k)*w+i+a)
    rects.push([x0/scale+i,z0/scale+j,a,b])
  }
  return rects
}
const text=JSON.stringify({source:'© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',scale,rects})+'\n'
if(process.argv.includes('--check')){
  if(readFileSync(output,'utf8').replace(/\r\n/g,'\n')!==text)throw Error(output+' passt nicht zu Straßen und Gleisen')
}else writeFileSync(output,text)
console.log(rects.length,'rectangles',rects.reduce((sum,r)=>sum+r[2]*r[3],0)*scale*scale,'m²')
