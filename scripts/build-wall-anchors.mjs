// Place the cross-span wires between Ebertstraße and Kaiserplatz on the
// facades beside the track: node scripts/build-wall-anchors.mjs [--check]
//
// Karlstraße and Kaiserstraße have no mapped catenary masts here. The wires
// hang between the houses. Their exact positions are estimates: every anchor
// lies on a wall of the city model (city-data.json), high enough above the
// shops and below the eaves. A mast stands in only where a square leaves no
// facade within reach. Coordinates and heights are centimetres.
import {readFile,writeFile} from 'node:fs/promises'
import {ShaderMaterial} from 'three'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildCityTile,hasCityTile} from '../src/world/buildings/city.js'

const output=new URL('../src/data/wall-anchors.json',import.meta.url)
const ground=11.3,carrier=6.2,spacing=30,reach=34
const service=route(lines.findIndex(l=>l.id==='3')),track=new Track(service)
const stop=id=>service.stops.find(s=>s.id===id).pos

// Outer walls as triangles [x,y,z]*3, sorted into 16 m cells.
const cells=new Map(),cell=v=>Math.floor(v/16)
function addWalls(ix,iz){
  if(!hasCityTile(ix,iz))return
  const mesh=buildCityTile(ix,iz,{main:new ShaderMaterial(),shared:new Set(),uniforms:{}}).children[0]
  if(!mesh)return
  const p=mesh.geometry.attributes.position.array,index=mesh.geometry.index.array
  for(let i=0;i<index.length;i+=3){
    const w=[0,1,2].map(k=>{const j=index[i+k]*3;return [p[j]+ix*192,p[j+1]+.2,p[j+2]+iz*192]})
    const [a,b,c]=w,u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k])
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=Math.hypot(...n)
    if(size<.5||Math.abs(n[1])>.05*size)continue
    const xs=w.map(q=>q[0]),zs=w.map(q=>q[2])
    for(let x=cell(Math.min(...xs));x<=cell(Math.max(...xs));x++)for(let z=cell(Math.min(...zs));z<=cell(Math.max(...zs));z++){
      const key=x+','+z
      if(!cells.has(key))cells.set(key,new Set())
      cells.get(key).add(w)
    }
  }
}
for(let ix=-4;ix<=-1;ix++)for(let iz=-5;iz<=4;iz++)addWalls(ix,iz)

// Distance to the first wall at height h above the street.
function wallAt(x,z,dx,dz,h){
  const near=new Set()
  for(let d=0;d<=reach+8;d+=8){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
      for(const w of cells.get((cell(x+dx*d)+i)+','+(cell(z+dz*d)+j))||[])near.add(w)
  }
  let best=Infinity,square=0
  for(const w of near){
    const cut=[]
    for(let k=0;k<3;k++){
      const a=w[k],b=w[(k+1)%3]
      if((a[1]>h)===(b[1]>h))continue
      const t=(h-a[1])/(b[1]-a[1])
      cut.push([a[0]+t*(b[0]-a[0]),a[2]+t*(b[2]-a[2])])
    }
    if(cut.length<2)continue
    const [[a,b],[c,d]]=cut,ex=c-a,ez=d-b,det=dx*ez-dz*ex
    if(Math.abs(det)<1e-6)continue
    const q=((a-x)*ez-(b-z)*ex)/det,r=((a-x)*dz-(b-z)*dx)/det
    if(q>2&&q<best&&r>=0&&r<=1){best=q;square=Math.abs(det)/Math.hypot(ex,ez)}
  }
  return {d:best,square}
}
function facade(x,z,dx,dz){
  const first=wallAt(x,z,dx,dz,carrier+1)
  if(first.d>reach||first.square<.5)return
  const height=Math.min(9,Math.max(6.9,carrier+.12*first.d))
  const hit=wallAt(x,z,dx,dz,height),above=wallAt(x,z,dx,dz,height+.7)
  if(Math.abs(hit.d-first.d)>.3||Math.abs(above.d-first.d)>.3)return
  return {x:x+dx*hit.d,z:z+dz*hit.d,d:hit.d,h:height}
}
// The nearest free place for a mast on an open side, clear of every rail.
function mast(x,z,dx,dz){
  for(let d=9;d<=14;d+=.5){
    const u=x+dx*d,v=z+dz*d
    if(getRailGraph().nearby(u,v,3.2).length)continue
    if(wallAt(x,z,dx,dz,3).d<d+1)return
    return {x:u,z:v,d,h:carrier+1.3,mast:1}
  }
}

const candidates=[]
const from=stop('k91')+95,to=stop('k37w')+286
for(let s=from;s<=to;s++){
  const f=track.frame(s),x=f.x-f.offset*f.c,z=f.z-f.offset*f.b
  // Try oblique wires only where the shortest one is not already clear.
  for(const skew of [0,4,-4,8,-8,12,-12,16,-16,20,-20,24,-24,28,-28,32,-32,36,-36]){
    if(skew&&candidates.at(-1)?.s===s&&candidates.at(-1).cost<=Math.abs(skew)*.35)break
    const t=skew*Math.PI/180,dx=f.c*Math.cos(t)-f.b*Math.sin(t),dz=f.b*Math.cos(t)+f.c*Math.sin(t)
    let a=facade(x,z,-dx,-dz),b=facade(x,z,dx,dz)
    let cost=Math.abs(skew)*.35
    if(!a){a=mast(x,z,-dx,-dz);cost+=60}
    if(!b){b=mast(x,z,dx,dz);cost+=60}
    if(!a||!b)continue
    cost+=.35*Math.max(0,a.d+b.d-26)
    candidates.push({s,f,a,b,dx,dz,cost})
  }
}
// Shortest chain of supports, about 30 m apart and never over 46 m.
const best=new Map()
for(const c of candidates){const old=best.get(c.s);if(!old||c.cost<old.cost)best.set(c.s,c)}
const nodes=[...best.values()].sort((a,b)=>a.s-b.s)
for(const node of nodes){
  node.total=node.s-from<20?node.cost+node.s-from:Infinity
  for(const prev of nodes){
    const gap=node.s-prev.s
    if(gap<16||gap>46)continue
    const total=prev.total+node.cost+.12*(gap-spacing)**2+4
    if(total<node.total){node.total=total;node.prev=prev}
  }
}
let end=nodes.filter(n=>to-n.s<20).sort((a,b)=>a.total+to-a.s-b.total-to+b.s)[0]
const chain=[]
for(;end;end=end.prev)chain.unshift(end)

const cm=v=>Math.round(v*100)
const spans=chain.map(({f,a,b,dx,dz})=>{
  // Angle of the track normal and the distance of both rails along the wire.
  const x=f.x-f.offset*f.c,z=f.z-f.offset*f.b,cos=dx*f.c+dz*f.b
  const rails=[-1,1].map(side=>cm(a.d+side*f.offset/cos))
  return [cm(a.x),cm(a.z),cm(a.h),a.mast||0,cm(b.x),cm(b.z),cm(b.h),b.mast||0,Math.round(f.a*1e4),rails]
})
const text='{"spans":[\n'+spans.map(row=>JSON.stringify(row)).join(',\n')+'\n]}\n'
if(process.argv.includes('--check')){
  if(await readFile(output,'utf8')!==text)throw Error('wall-anchors.json is out of date')
}else await writeFile(output,text)
const gaps=chain.slice(1).map((n,i)=>n.s-chain[i].s)
console.log(spans.length+' spans, '+spans.reduce((n,r)=>n+r[3]+r[7],0)+' masts, gaps '+Math.min(...gaps)+'-'+Math.max(...gaps)+' m')
if(process.argv.includes('--list'))for(const n of chain)console.log(n.s-from,n.f.x.toFixed(0),n.f.z.toFixed(0),
  n.a.d.toFixed(1)+(n.a.mast?'M':''),n.b.d.toFixed(1)+(n.b.mast?'M':''),'cost',n.cost.toFixed(1))
