// Open river beds beneath bridges and across survey artefacts. The height
// survey partly contains the decks, or is too coarse for a narrow channel, so
// that a river crossed a dam at road level with water painted on top.
// Run after build-ground.py, build-roads.py or build-river-bridges.py:
// node scripts/build-river-beds.mjs
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {zlibSync} from 'fflate'
import roads from '../src/data/roads-data.json' with {type:'json'}
import beds from '../src/data/river-beds.json' with {type:'json'}
import {reader} from '../src/world/roads/roads-reader.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {applyStreetGrade} from '../src/track/street-grades.js'
import {hasReliefTile,reliefDrop,reliefTile} from '../src/world/terrain/relief.js'
import {regionalBuildings,forbachTownBuildings} from '../src/world/buildings/region.js'
import {riverBridgeAt} from '../src/world/bridges/river-bridges-data.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

const size=192,step=2,n=97,WATER=12,STREAM=39
// A deck further below the open water than this has no reliable height.
export const deepest=2.5
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const isDeck=s=>s.raised&&s.street.kind>=48&&s.street.kind<=54
export const isStreet=s=>!s.raised&&s.street.kind>=32&&s.street.kind<STREAM
export const isStream=s=>s.street.kind===STREAM
// Construction depth of a road deck in road-decks.js, plus air above the water.
export const deckDepth=s=>s.street.kind-16>34?.483:clamp(.52+(s.right-s.left)*.038,.62,1.14)
export const freeboard=width=>width<3?.35:.6

export const segments=new Map()
for(const key of Object.keys(roads)){
  if(!/^-?\d+,-?\d+$/.test(key))continue
  segments.set(key,deckStreets(...key.split(',').map(Number)).filter(s=>s.length>.05))
}
export const around=(x,z,r)=>{
  const rows=[]
  for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
    for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++)rows.push(...segments.get(i+','+j)||[])
  return rows
}
const local=(s,x,z)=>({along:(x-s.x)*s.dx+(z-s.z)*s.dz,cross:(z-s.z)*s.dx-(x-s.x)*s.dz})
const distance=(s,x,z)=>{
  const {along}=local(s,x,z),d=clamp(along,0,s.length)
  return Math.hypot(x-s.x-s.dx*d,z-s.z-s.dz*d)
}
export function crossing(a,b){
  const d=a.dx*b.dz-a.dz*b.dx
  if(Math.abs(d)<.17)return null
  const t=((b.x-a.x)*b.dz-(b.z-a.z)*b.dx)/d,u=((b.x-a.x)*a.dz-(b.z-a.z)*a.dx)/d
  return t>=0&&t<=a.length&&u>=0&&u<=b.length?{t,u,sine:Math.abs(d),x:a.x+a.dx*t,z:a.z+a.dz*t}:null
}

// Height of the deck surface, from the same profile as the asphalt.
const grades=new Map()
export function deckHeight(s,x,z){
  let path=grades.get(s.street)
  if(!path){
    const {ix,iz}=s.street
    path=[]
    s.street.path.forEach((p,i,all)=>{
      if(i)for(let j=1,m=Math.ceil(all[i-1].distanceTo(p)/2.15);j<m;j++)path.push(all[i-1].clone().lerp(p,j/m))
      path.push(p.clone())
    })
    applyStreetGrade({ix,iz},path,s.street.kind-16,true)
    path=path.map(p=>[ix*size+p.x,iz*size+p.y,11.334-p.drop])
    grades.set(s.street,path)
  }
  let best=Infinity,y
  for(let i=1;i<path.length;i++){
    const [a,b,h]=path[i-1],[c,d,k]=path[i],u=c-a,v=d-b,t=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v||1),0,1)
    const r=Math.hypot(x-a-t*u,z-b-t*v)
    if(r<best){best=r;y=h+t*(k-h)}
  }
  return y
}

// Water areas, cut at the tile borders like in the map.
const areas=new Map()
export function waterAreas(key){
  if(areas.has(key))return areas.get(key)
  const rows=[],[ix,iz]=key.split(',').map(Number),raw=roads[key]
  if(raw){
    const r=reader(raw)
    r.byte()
    while(r.more()){
      const k=r.byte()
      if(k<32){
        const holes=r.count(),rings=[]
        for(let i=0;i<=holes;i++){
          if(k===WATER)rings.push(r.path().map(p=>[ix*size+p.x,iz*size+p.y]))
          else r.skip(3*r.count())
        }
        if(k===WATER)rows.push(rings)
      }else if(k<64){r.byte();r.byte();r.skip(3*r.count())}
      else if(k===80)r.skip(144)
      else r.skip(k===71||k===72||k===75?4:5)
    }
  }
  areas.set(key,rows)
  return rows
}
const inside=(ring,x,z)=>{
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i]
    if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))odd=!odd
  }
  return odd
}
export const inWater=(x,z)=>waterAreas(Math.floor(x/size)+','+Math.floor(z/size))
  .some(rings=>rings.reduce((odd,ring)=>odd!==inside(ring,x,z),false))
// The next grid point on the bank as well, or water climbs the last slope.
const nearWater=(x,z)=>[[0,0],[step,0],[-step,0],[0,step],[0,-step]].some(([a,b])=>inWater(x+a,z+b))

function build(){
  // Measure the survey itself, not the result of an earlier run.
  for(const key of Object.keys(beds.tiles))delete beds.tiles[key]
  // Outside the surveyed corridor there is no height to compare with.
  const known=(x,z)=>hasReliefTile(Math.floor(x/size),Math.floor(z/size))
  const height=(x,z)=>known(x,z)?11.3-reliefDrop(x,z):Infinity
  const targets=new Map()
  const stats={humps:0,bridges:0,areas:0}
  // Keep the ground below streets, paths, tracks and houses beside the river.
  const graph=getRailGraph(),fixed=new Map(),houses=new Map()
  const building=(x,z)=>{
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const ix=Math.floor(x/size)+i,iz=Math.floor(z/size)+j,key=ix+','+iz
      if(!houses.has(key))houses.set(key,[...regionalBuildings(ix,iz),...forbachTownBuildings(ix,iz)].map(([,c])=>{
        const ring=[]
        for(let k=0;k<c.length;k+=2)ring.push([ix*size+c[k],iz*size+c[k+1]])
        return ring
      }))
      for(const ring of houses.get(key)){
        if(!ring.some(([a,b])=>Math.abs(a-x)<60&&Math.abs(b-z)<60))continue
        if(inside(ring,x,z)||ring.some(([a,b],k)=>{
          const [c,d]=ring.at(k-1),u=c-a,v=d-b,t=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v||1),0,1)
          return Math.hypot(x-a-t*u,z-b-t*v)<1
        }))return true
      }
    }
    return false
  }
  const keep=(x,z)=>{
    const key=x+','+z
    if(fixed.has(key))return fixed.get(key)
    // One grid cell beyond the kerb still shapes the ground at the kerb.
    // Lengthways a street ends at the joint of its bridge.
    const near=around(x,z,14),decks=near.filter(isDeck)
    const joint=(a,b)=>decks.some(s=>Math.hypot(s.x-a,s.z-b)<.3||Math.hypot(s.x+s.dx*s.length-a,s.z+s.dz*s.length-b)<.3)
    const street=near.some(s=>{
      if(!isStreet(s))return false
      const {along,cross}=local(s,x,z)
      if(cross<=s.left-2.2||cross>=s.right+2.2)return false
      // A path takes its height from this ground. A road has its own profile.
      const end=s.street.kind>34?.7:.3
      if(along<-end)return along>-2.2-s.reach&&!joint(s.x,s.z)
      if(along>s.length+end)return along<s.length+2.2+s.reach&&!joint(s.x+s.dx*s.length,s.z+s.dz*s.length)
      return true
    })
    const value=street||!riverBridgeAt(x,z,2)&&graph.nearby(x,z,5).length>0||building(x,z)
    fixed.set(key,value)
    return value
  }
  const lower=(x,z,h)=>{
    if(!known(x,z)||h>=height(x,z)-.049||keep(x,z))return
    const key=x+','+z
    targets.set(key,Math.min(h,targets.get(key)??Infinity))
  }
  // A level bed as wide as the water, then a bank of 45 degrees. Higher
  // ground than the dam itself is the natural side of the valley. Within the
  // width of the water nothing may stand.
  function carve(x,z,half,h){
    const top=height(x,z)+1,r=half+1+clamp(top-h,0,8)
    for(let a=Math.ceil((x-r)/step)*step;a<=x+r;a+=step)for(let b=Math.ceil((z-r)/step)*step;b<=z+r;b+=step){
      const d=Math.hypot(a-x,b-z)
      if(d<=r&&height(a,b)<(d<half+1?h+12:top))lower(a,b,h+Math.max(0,d-half-1))
    }
  }

  // Join the watercourses again, which the map cuts at every tile border.
  const pieces=[],ends=new Map()
  for(const rows of segments.values()){
    for(const street of new Set(rows.filter(isStream).map(s=>s.street))){
      const points=street.path.map(p=>[street.ix*size+p.x,street.iz*size+p.y])
      const piece={points,width:street.width}
      pieces.push(piece)
      for(const p of [points[0],points.at(-1)]){
        const key=p.map(v=>Math.round(v*4))+''
        if(!ends.has(key))ends.set(key,[])
        ends.get(key).push(piece)
      }
    }
  }
  const used=new Set(),chains=[]
  const next=(piece,p,q)=>{
    let best=.2,found
    const [kx,kz]=p.map(v=>Math.round(v*4)),l=Math.hypot(p[0]-q[0],p[1]-q[1])||1
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const other of ends.get((kx+i)+','+(kz+j))||[]){
      if(used.has(other)||other===piece)continue
      for(const points of [other.points,[...other.points].reverse()]){
        const [a,b]=points
        if(!b||Math.hypot(a[0]-p[0],a[1]-p[1])>.3)continue
        const m=Math.hypot(b[0]-a[0],b[1]-a[1])||1
        const dot=((b[0]-a[0])*(p[0]-q[0])+(b[1]-a[1])*(p[1]-q[1]))/l/m-(other.width===piece.width?0:.15)
        if(dot>best){best=dot;found={other,points}}
      }
    }
    return found
  }
  for(const piece of pieces){
    if(used.has(piece))continue
    used.add(piece)
    let points=[...piece.points]
    for(let turn=0;turn<2;turn++){
      let last=piece
      for(let found;points.length>1&&(found=next(last,points.at(-1),points.at(-2)));){
        used.add(found.other);last=found.other
        points.push(...found.points.slice(1))
      }
      points.reverse()
    }
    if(points.length>1)chains.push({points,width:piece.width})
  }

  const window=24
  for(const {points,width} of chains){
    const half=width/2,line=[]
    let rest=0
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[c,d]=points[i],l=Math.hypot(c-a,d-b)
      if(l<.01)continue
      const u=(c-a)/l,v=(d-b)/l
      for(;rest<l;rest+=step)line.push({x:a+u*rest,z:b+v*rest,u,v})
      rest-=l
    }
    const m=line.length,reach=window/step
    if(m<3)continue
    // The mapped axis can lie a little beside the surveyed channel.
    for(const p of line){
      p.h=Infinity
      for(const w of [-half-1.5,-half*.6,0,half*.6,half+1.5])p.h=Math.min(p.h,height(p.x-w*p.v,p.z+w*p.u))
    }
    // Morphological opening: removes rises shorter than twice the window,
    // while weirs and the fall of the river stay.
    const low=line.map((_,i)=>{let h=Infinity;for(let j=Math.max(0,i-reach);j<=Math.min(m-1,i+reach);j++)h=Math.min(h,line[j].h);return h})
    const open=line.map((_,i)=>{let h=-Infinity;for(let j=Math.max(0,i-reach);j<=Math.min(m-1,i+reach);j++)h=Math.max(h,low[j]);return h})
    const bed=line.map(p=>p.h),active=new Uint8Array(m)
    const hump=i=>line[i].h-open[i]>.15
    const remove=(i,limit)=>{
      if(!hump(i)||active[i])return false
      let a=i,b=i,top=0
      while(a>0&&hump(a-1))a--
      while(b<m-1&&hump(b+1))b++
      for(let j=a;j<=b;j++)top=Math.max(top,line[j].h-open[j])
      if(top>limit)return false
      for(let j=a;j<=b;j++){active[j]=1;bed[j]=open[j]}
      return true
    }
    // Without a bridge the map is only reliable enough on the larger rivers.
    if(width>=5)for(let i=0;i<m;i++)if(line[i].h-open[i]>.6&&remove(i,4))stats.humps++
    for(let i=0;i<m;i++){
      const p=line[i],a={x:p.x,z:p.z,dx:p.u,dz:p.v,length:step}
      for(const s of around(p.x,p.z,step)){
        if(!isDeck(s))continue
        const c=crossing(a,s)
        if(!c)continue
        const r=Math.ceil(((s.right-s.left)/2/c.sine+2)/step)
        let found=false
        for(let j=Math.max(0,i-r);j<=Math.min(m-1,i+r);j++)found=remove(j,10)||found
        // Where the survey has no channel at all, dig one that fades out over 90 m.
        const need=deckHeight(s,c.x,c.z)-deckDepth(s)-freeboard(width)
        const dig=open[i]-need
        if(dig>.02&&dig<deepest)for(let j=Math.max(0,i-r-45);j<=Math.min(m-1,i+r+45);j++){
          const h=Math.abs(j-i)<=r?Math.min(need,open[j]):Math.max(Math.min(need,open[j]),open[j]-dig*(1-(Math.abs(j-i)-r)/45))
          if(h<bed[j]-.02){bed[j]=h;active[j]=1;found=true}
        }
        if(found)stats.bridges++
      }
    }
    for(let i=0;i<m;i++)if(active[i])carve(line[i].x,line[i].z,half,bed[i])
    // Lead back into the survey with a ramp. Its channel can run beside the
    // mapped one, so that half of the water would end at a step.
    for(let i=0;i<m;i++)if(active[i])for(const way of [-1,1])for(let k=1;k<=12;k++){
      const j=i+way*k
      if(j<0||j>=m||active[j])break
      carve(line[j].x,line[j].z,half,Math.max(bed[i],open[j])+.12*step*k)
    }
  }

  // Wider rivers are mapped as areas. Continue the open water level beneath the deck.
  for(const rows of segments.values())for(const s of rows){
    if(!isDeck(s))continue
    let found=false
    for(let t=1;t<s.length;t+=2){
      const x=s.x+s.dx*t,z=s.z+s.dz*t
      if(!inWater(x,z))continue
      const levels=[],deck=deckHeight(s,x,z),top=Math.max(deck,height(x,z))+1
      for(const side of [-1,1])for(const d of [8,12,16,20,24]){
        const w=side*(d+(s.right-s.left)/2),a=x-w*s.dz,b=z+w*s.dx
        if(inWater(a,b)&&!around(a,b,8).some(q=>isDeck(q)&&distance(q,a,b)<q.reach+3))known(a,b)&&levels.push(height(a,b))
      }
      const need=deck-deckDepth(s)-freeboard(9)
      levels.sort((a,b)=>a-b)
      const open=levels[Math.floor(levels.length/2)]??height(x,z)
      const level=Math.min(open,Math.min(open,height(x,z))-need<deepest?need:Infinity)
      if(height(x,z)-level>10)continue
      const r=s.reach+24
      for(let a=Math.ceil((x-r)/step)*step;a<=x+r;a+=step)for(let b=Math.ceil((z-r)/step)*step;b<=z+r;b+=step){
        const along=Math.abs((a-x)*s.dx+(b-z)*s.dz)
        if(along>2||height(a,b)>top||!nearWater(a,b))continue
        const across=Math.abs((b-z)*s.dx-(a-x)*s.dz)
        // The deck leaves shoulders in the survey. Farther out only the digging fades.
        const d=Math.max(0,across-s.reach-3)
        const h=d?Math.min(level+d*.5,Math.max(level,height(a,b)-Math.max(0,open-level)*Math.max(0,1-d/21))):level
        if(h<height(a,b)-.15)found=true
        lower(a,b,h)
      }
    }
    if(found)stats.areas++
  }

  // Both tiles store the vertices on a common border.
  const tiles=new Map()
  let cut=0
  for(const [key,h] of targets){
    const [x,z]=key.split(',').map(Number),drop=Math.round((11.3-h)*20)
    cut=Math.max(cut,height(x,z)-h)
    for(const ix of new Set([Math.floor(x/size),Math.ceil(x/size)-1]))for(const iz of new Set([Math.floor(z/size),Math.ceil(z/size)-1])){
      if(!reliefTile(ix,iz))continue
      const tile=ix+','+iz
      if(!tiles.has(tile))tiles.set(tile,[])
      tiles.get(tile).push([(z-iz*size)/step*n+(x-ix*size)/step,drop])
    }
  }
  const lines=[...tiles].sort(([a],[b])=>a<b?-1:1).map(([key,rows])=>{
    const bytes=new Uint8Array(rows.length*4),view=new DataView(bytes.buffer)
    rows.sort((a,b)=>a[0]-b[0]).forEach(([k,d],i)=>{view.setUint16(4*i,k,true);view.setInt16(4*i+2,d,true)})
    return `"${key}":"${Buffer.from(zlibSync(bytes,{level:9})).toString('base64')}"`
  })
  writeFileSync(new URL('../src/data/river-beds.json',import.meta.url),'{"tiles":{\n'+lines.join(',\n')+'\n}}\n')
  console.log(stats,targets.size,'heights in',tiles.size,'tiles, up to',cut.toFixed(1),'m')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)build()
