// Overhead line supports, fences, the noise wall and hedges beside line 2 from
// Wolfartsweier Nord to Gritznerstraße:
//   node scripts/build-wolfartsweier-line.mjs raw-data/wolfartsweier.osm
//
// Barriers come from OpenStreetMap. build-roads.py leaves out everything within
// 7.1 m of a rail, which are the ones right beside the track. Masts and the
// hedges below are not mapped. They were read from the aerial photo DOP20
// (LGL Baden-Württemberg, dl-de/by-2-0) to about half a metre.
import {readFileSync,writeFileSync} from 'node:fs'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {catenaryRoute} from '../src/track/infrastructure/catenary-route.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'

const output='src/data/wolfartsweier-line.json',tile=192
const cm=v=>Math.round(v*100)

// Two masts, one beside each track. Each carries the wire of its own track.
const pairs=[
  [4401.1,2702.7,4412.9,2709.6],[4482.6,2569.6,4489.6,2573.8],[4504.3,2535,4512,2540.9],[4530.5,2504.4,4537.3,2510.3],
  [4549.5,2481.9,4556.7,2487.7],[4566.7,2458.1,4574.4,2462.9],[4581.4,2432.8,4589.2,2436.2],
  [4586.4,2418.4,4595.1,2420.4],[4584.7,2389.9,4593.1,2386.5],[4566.2,2367.9,4571.6,2360.7],
  [4526.3,2343.4,4532.7,2333.5],[4465.8,2295.9,4472.8,2291.4],[4451,2261,4458.6,2257.4],[4439.4,2241.7,4446.2,2236.7],
  [4411.9,2207.2,4418.3,2202.2],[4380.2,2168.2,4386.9,2162.8],[4349.4,2129.5,4355.8,2124.3],
  [4202.2,1986.9,4208.4,1977.6],[4162.2,1963.7,4167.3,1953.8],[4116.7,1940.4,4120.2,1932.5],
  [4069.8,1921,4073.5,1912.5],[4028.6,1901.6,4033,1893.9],[4001.2,1883.4,4006.6,1876.5],[3976.9,1861.5,3983.7,1855.2],
  [3957.5,1835.1,3964.3,1830.6],[3941.6,1806.8,3949.2,1803.4],[3930.9,1775.9,3938.5,1773.9],
  [3924.6,1744.2,3932.6,1743.2],[3921.9,1715,3930.3,1714.5],[3916,1588.5,3924.1,1588.3],[3916.9,1554.5,3924.8,1555.1],
  [3921.6,1520.8,3929.3,1522.2],[3929.5,1476.6,3937.3,1478],[3937.6,1432.3,3945.3,1433.7],[3942,1395.6,3950.9,1396.7],
  [4204.1,1183.7,4205.9,1193.2],[4227.7,1178.7,4230.4,1186.2],[4250.1,1168.6,4253.9,1175.3],
  [4270,1155.1,4275.1,1161.4],[4288,1138.4,4293.9,1144.5],[4320.1,1107,4326.1,1113],
  [4661.3,667.1,4668.9,673.8],[4677.2,650.8,4684.4,657.8],[4694.4,630.5,4702.5,636.8],[4767.2,519.3,4775.1,524.1]
]
// Near the terminus the two masts of a pair do not stand opposite each other.
const halves=[[4441.9,2639],[4451.9,2638.9],[4455.8,2615.5],[4469.4,2607.7]]
// One mast, which carries both wires.
const singles=[
  [4427.8,2662.7],[4596.7,2405.1],[4583.9,2372.3],
  [4492.6,2310.5],[4474.4,2307.3],[4317.6,2091],[4290.7,2061.1],[4262.3,2033.5],[4232.4,2007.2],[3972.9,1306.7],
  [3986.6,1294.2],[4009.2,1278.1],[4049.6,1253.7],[4079.3,1232.4],[4109.8,1213.4],[4132.4,1204],[4155.8,1198.4],
  [4354.7,1086.8],[4375.5,1072.6],[4420.1,1046.6],[4602.7,810.8],[4621.3,767]
]
// Hidden below trees in the photo. Placed at the spacing of their neighbours.
const estimated=[
  [3919.1,1690,3930.9,1689.5],[3917.4,1656.1,3929.2,1655.5],[3916,1622,3927.8,1621.6],[3945.7,1363.8,3954.6,1364.7],[3949.5,1338.4,3958.2,1340.4],
  [4632.8,741],[4644.2,714.6],
  // From Killisfeldstraße to Gritznerstraße at least one of the two is hidden by
  // trees or by the shadow of a house.
  [4710.1,610.7,4717.7,615.8],[4726,585.4,4733.9,590.2],[4741.3,560.8,4749.1,565.6],[4756.6,536.3,4764.4,541.2],
  [4780.7,496.4,4789.8,501.8],[4795.4,472.5,4804.5,478.3],[4810.4,448.3,4818.7,453.6],[4824,427.9,4831.8,432.8]
]
// Between Ostmarkstraße and Killisfeldstraße the masts stand beyond the roads
// on both sides, with a wire across the whole street.
const across=[
  [4437.8,1018.8,4447.1,1030.8],[4458.3,1001.8,4468.4,1013.2],[4474.2,987,4484.8,998],[4495,965.9,4506.2,976.2],
  [4513.2,945,4525.4,955.2],[4533.1,919.3,4545.5,928],[4553.6,890,4565.2,896.8],[4564.7,867,4578.2,873.9],
  [4575.5,844.5,4590,850.9]
]
const hedges=[
  [4341,2105.7,4336,2099.5,4330.8,2093.3],
  [4293.6,2064.5,4287.2,2058.2,4280.8,2051.9],
  [4270.2,2041.4,4264.2,2035.7,4258.1,2030.1,4252.1,2024.5,4246,2019,4239.8,2013.6,4233.5,2008.3,4227.2,2003.2],
  // At the kindergarten.
  [4301.2,1124.1,4306.9,1118.4,4312.6,1112.8,4318.2,1107.1,4323.9,1101.5,4329.6,1095.9,4335.4,1090.3,4341.3,1084.8]
]
// High, untrimmed hedges on both sides between Wolfartsweier Nord and Zündhütle.
// The photo shows the long one beside the road without a shadow. That it is as
// high and rugged as the others is known from the project owner.
const thickets=[
  [4471,2605.5,4475.3,2598,4479.7,2590.5],
  [4481.8,2587,4484.8,2581.9,4487.9,2576.7],
  [4505.9,2533.7,4511.6,2526.6,4517.3,2519.6,4523.1,2512.8,4529,2506.1,4534.8,2499.4,4540.6,2492.7,4546.3,2485.9,
    4551.8,2479.1,4557,2472.2],
  [4490.7,2572,4494.9,2565.3,4499.1,2558.7,4503.5,2552.2,4508,2545.8,4512.7,2539.5,
    4517.6,2533.3,4522.6,2527.3,4527.7,2521.3,4532.9,2515.3,4538.1,2509.4,4543.3,2503.4,
    4548.5,2497.4,4553.7,2491.3,4558.8,2485.2,4563.7,2479,4568.6,2472.6,4573.3,2466.1,
    4577.7,2459.4,4581.8,2452.5,4585.8,2445.6,4589.6,2438.4]
]
// As at Glogauer Straße in Waldstadt. Estimated.
const thicketHeight=3.1

// Beside the northbound track from Killisfeldstraße towards Gritznerstraße. OSM
// way 1288114738 is the southern part of this wall. The photo shows it for
// another 60 m, up to 4717.4,615.8. Shadows hide the rest, which follows the
// report of the project owner.
const walls=[
  [4689.5,652.1,4695.6,645,4701.3,637.9,4706.8,630.7,4712.2,623.3,4717.4,615.8,4722.4,608.2,
    4727.2,600.5,4731.9,592.9,4736.6,585.2,4741.4,577.6,4746.1,570,4750.8,562.3,4755.6,554.7,4760.3,547.1,
    4765.1,539.5,4769.9,531.9,4774.7,524.2]
]
// Estimated from the length of its shadow.
const wallHeight=1.8,mappedWall=1288114738
// A fence with solid panels between the southbound track and the footway, from
// the end of the platform Killisfeldstraße to the street before Gritznerstraße.
// Trees hide it in the photo, so this follows the report of the project owner.
// As metres from Wolfartsweier Nord and from the middle of the track. The fence
// on the platform is part of the station.
const panels=[[2829,-4.4],[2933,-4.4]]

const services=['2','8'].flatMap(id=>[false,true].map(back=>new Track(route(lines.findIndex(l=>l.id===id),back))))
const routes=services.map(catenaryRoute),track=services[0]
const halts=['k4500','k4492','k4496','k4493','k4494','k4495','k4497','k4499'].map(id=>track.route.stops.find(s=>s.id===id))
const from=-40,to=halts.at(-1).pos+75
const line=[]
for(let s=from;s<to;s+=.25){
  const f=track.frame(s)
  line.push({s,f,x:f.x-f.offset*f.c,z:f.z-f.offset*f.b})
}
const beside=(x,z)=>{
  let best,d=Infinity
  for(const p of line){const q=Math.hypot(p.x-x,p.z-z);if(q<d){d=q;best=p}}
  return {...best,d,side:Math.sign((x-best.x)*best.f.c+(z-best.z)*best.f.b)}
}
// Both tracks as distances from the middle. At Wolfartsweier Nord the other one
// is not a part of the route, so look it up.
const graph=getRailGraph(),found=new Map()
function rails(f){
  if(f.offset>1.3)return [-f.offset,f.offset]
  if(!found.has(f)){
    let left=f.offset
    for(let l=-4;l<f.offset-1.8&&left===f.offset;l+=.05)
      if(graph.nearby(f.x+(l-f.offset)*f.c,f.z+(l-f.offset)*f.b,.06).length)left=l+.05
    found.set(f,[left,f.offset])
  }
  return found.get(f)
}
// The profile belongs to one platform. Both are open to the track between them.
const platforms=halts.flatMap(halt=>stationProfiles(track,halt,false).platforms.map(p=>{
  const rows=[]
  for(let d=p.minZ-p.frontRamp-1;d<p.maxZ+p.backRamp+1;d++)rows.push(track.frame(halt.pos-d))
  return {dir:p.dir,from:Math.min(p.edge,p.outer)-.35,to:Math.max(p.edge,p.outer)+.35,rows}
}))
const onPlatform=(x,z)=>platforms.some(({dir,from,to,rows})=>rows.some(f=>{
  // The left platform counts from the other track.
  const u=dir*((x-f.x)*f.c+(z-f.z)*f.b-(dir<0?rails(f)[0]-f.offset:0))
  return u>from&&u<to&&Math.abs((x-f.x)*f.b-(z-f.z)*f.c)<1
}))

const carriageways=new Map()
const onRoad=(x,z)=>[-1,0,1].some(i=>[-1,0,1].some(j=>{
  const ix=Math.floor(x/tile)+i,iz=Math.floor(z/tile)+j,key=ix+','+iz
  if(!carriageways.has(key))carriageways.set(key,deckStreets(ix,iz).filter(s=>s.street.kind<=34&&!s.raised))
  return carriageways.get(key).some(s=>{
    const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
    return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)<s.street.width/2+(s.street.kind===34?0:.25)
  })
}))

// The game leaves out a mast that is too close to a rail, to a platform sign
// or to the signal at a branch. Move such a mast a little. Some roads are
// drawn wider than they are, too.
const clearance=2.12,tries=[]
for(let along=-7;along<=7;along+=.5)for(let out=0;out<=4.5;out+=.1)tries.push([along,out,Math.hypot(along,out)])
tries.sort((a,b)=>a[2]-b[2])
function clear(x,z){
  const {f,side}=beside(x,z)
  for(const [along,out,moved] of tries){
    const u=x+side*out*f.c+along*f.b,v=z+side*out*f.b-along*f.c
    const post={x:cm(u)*.01,z:cm(v)*.01,links:[]}
    post.id=post.x+','+post.z
    if(!graph.nearby(u,v,clearance).length&&routes.every(r=>r.nearest(post.x,post.z).dist>=clearance&&r.safe(post))&&!onPlatform(u,v)&&!onRoad(u,v)){
      if(moved>1)console.log('moved a mast by '+moved.toFixed(1)+' m at '+x+','+z)
      return [post.x,post.z]
    }
  }
  throw Error('No clear place for the mast at '+x+','+z)
}
const masts=[],arms=[],wires=[],reached=[]
const post=(x,z)=>masts.push(clear(x,z).map(cm))-1
// The arm stands square to the track at the mast.
function arm(id,far){
  const [x,z]=masts[id].map(v=>v/100)
  const {f,side,s,...centre}=beside(x,z)
  reached.push(s)
  const [left,right]=rails(f),offset=(side<0)===!far?left:right
  arms.push([id,cm(centre.x+offset*f.c),cm(centre.z+offset*f.b)])
}
for(const [ax,az,bx,bz] of [...pairs,...estimated.filter(p=>p.length===4)]){
  arm(post(ax,az))
  arm(post(bx,bz))
}
for(const [x,z] of halves)arm(post(x,z))
for(const [x,z] of [...singles,...estimated.filter(p=>p.length===2)]){
  const id=post(x,z)
  arm(id)
  arm(id,true)
}
for(const [ax,az,bx,bz] of across){
  const a=post(ax,az),b=post(bx,bz),[p,q]=[masts[a],masts[b]].map(m=>m.map(v=>v/100))
  const length=Math.hypot(q[0]-p[0],q[1]-p[1]),dx=(q[0]-p[0])/length,dz=(q[1]-p[1])/length
  let best,miss=Infinity
  for(const c of line){
    const off=Math.abs((c.x-p[0])*dz-(c.z-p[1])*dx),d=(c.x-p[0])*dx+(c.z-p[1])*dz
    if(off<miss&&d>0&&d<length){miss=off;best={...c,d}}
  }
  if(!(miss<.3))throw Error('No track below the wire at '+ax+','+az)
  const {f,d}=best,half=Math.abs(f.offset/(dx*f.c+dz*f.b))
  reached.push(best.s)
  wires.push([a,b,Math.round(f.a*1e4),[cm(d-half),cm(d+half)]])
}
// Schematic masts fill any gap wider than this.
reached.sort((a,b)=>a-b)
const gap=Math.max(...reached.slice(1).map((s,i)=>s-reached[i]))
for(const [i,s] of reached.entries())if(s-reached[i-1]>51.8)throw Error('Gap between the supports from '+reached[i-1]+' to '+s)

// Barriers as [kind,height,x,z,x,z,...] in centimetres, cut at the tile edges.
const FENCE=1,WALL=2,HEDGE=3,NOISE=4,RAILING=5,PANEL=6,THICKET=7
const heights={[FENCE]:1.29,[WALL]:1.32,[HEDGE]:1.53,[NOISE]:1.3,[RAILING]:.93}
const kinds={fence:FENCE,wall:WALL,hedge:HEDGE,railing:RAILING}
// Mapped as a fence, 1.3 m high. It is the noise barrier of the northbound track
// before Steiermärker Straße, as confirmed by the project owner.
const noiseWall=598383738
function utm(lat,lon){
  const a=6378137,e2=.00669438002290,k0=.9996,r=Math.PI/180,p=lat*r,l=(lon-9)*r
  const n=a/Math.sqrt(1-e2*Math.sin(p)**2),t=Math.tan(p)**2,ep=e2/(1-e2),c=ep*Math.cos(p)**2,A=Math.cos(p)*l
  const m=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+
    (15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p))
  return [500000+k0*n*(A+(1-t+c)*A**3/6+(5-18*t+t*t+72*c-58*ep)*A**5/120),
    k0*(m+n*Math.tan(p)*(A*A/2+(5-t+9*c+4*c*c)*A**4/24+(61-58*t+t*t+600*c-330*ep)*A**6/720))]
}
const xml=readFileSync(process.argv[2],'utf8'),nodes=new Map(),ways=[]
for(const [,id,lat,lon] of xml.matchAll(/<node id="(\d+)" lat="([\d.]+)" lon="([\d.]+)"/g)){
  const [e,n]=utm(+lat,+lon)
  nodes.set(id,[e-456000,5428000-n])
}
for(const [,id,body] of xml.matchAll(/<way id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g)){
  const tags=Object.fromEntries([...body.matchAll(/<tag k="([^"]*)" v="([^"]*)"/g)].map(m=>[m[1],m[2]]))
  const kind=tags.wall==='noise_barrier'||+id===noiseWall?NOISE:kinds[tags.barrier]
  if(!kind||tags.tunnel||tags.covered==='yes')continue
  const points=[...body.matchAll(/<nd ref="(\d+)"/g)].map(m=>nodes.get(m[1])).filter(Boolean)
  ways.push({id,kind,height:parseFloat(tags.height)||(+id===mappedWall?wallHeight:heights[kind]),points})
}
const railAt=(x,z)=>Math.min(99,...graph.nearby(x,z,8).map(e=>graph.project(e,x,z).distance))
const tiles={},used=new Map()
function put(kind,height,points){
  // Resample, so that a barrier follows the ground and can end anywhere.
  const fine=[points[0]]
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[x,z]=points[i],n=Math.ceil(Math.hypot(x-a,z-b)/.5)
    for(let j=1;j<=n;j++)fine.push([a+(x-a)*j/n,b+(z-b)*j/n])
  }
  let length=0,part=[]
  const key=p=>Math.floor(p[0]/tile)+','+Math.floor(p[1]/tile)
  const flush=()=>{
    if(part.length>2){
      const [ix,iz]=key(part[part.length>>1]).split(',').map(Number)
      // Keep the corners and a point every 6 m.
      const keep=part.filter((p,i)=>{
        const a=part[i-1],b=part[i+1]
        return !a||!b||i%12===0||Math.abs((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))>.004
      })
      ;(tiles[ix+','+iz]??=[]).push([kind,cm(height),...keep.flatMap(([x,z])=>[cm(x-ix*tile),cm(z-iz*tile)])])
      length+=(part.length-1)*.5
    }
    part=[]
  }
  for(const p of fine){
    const d=railAt(...p),b=beside(...p)
    const drop=d<1.9||onPlatform(...p)||b.d>9||b.s<=from+1||b.s>=to-1
    if(!drop&&part.length&&key(p)!==key(part.at(-1))){part.push(p);flush()}
    if(drop)flush()
    else part.push(p)
  }
  flush()
  return length
}
for(const {id,kind,height,points} of ways){
  // The rest is part of the road tiles already.
  const near=[]
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[x,z]=points[i],n=Math.max(1,Math.ceil(Math.hypot(x-a,z-b)/.5))
    for(let j=i>1?1:0;j<=n;j++){
      const p=[a+(x-a)*j/n,b+(z-b)*j/n]
      if(railAt(...p)<7.1){if(!near.at(-1)?.open)near.push(Object.assign([],{open:true}));near.at(-1).push(p)}
      else if(near.length)near.at(-1).open=false
    }
  }
  let length=0
  for(const part of near)if(part.length>1)length+=put(kind,height,part)
  if(length)used.set(id,[kind,Math.round(length)])
}
for(const [kind,height,list] of [[HEDGE,1.5,hedges],[THICKET,thicketHeight,thickets],[WALL,wallHeight,walls]])
  for(const row of list)put(kind,height,Array.from({length:row.length/2},(_,i)=>[row[2*i],row[2*i+1]]))
{
  const [[from,offset],[to]]=panels,points=[]
  for(let s=from;s<=to;s+=2){
    const f=track.frame(s),u=offset-f.offset
    points.push([f.x+u*f.c,f.z+u*f.b])
  }
  put(PANEL,1.35,points)
}
const rows=list=>'[\n'+list.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]'
writeFileSync(output,'{\n  "masts":'+JSON.stringify(masts)+',\n  "arms":'+JSON.stringify(arms)+',\n  "wires":'+rows(wires)+
  ',\n  "barriers":{\n'+Object.entries(tiles).sort().map(([k,r])=>'    "'+k+'":'+JSON.stringify(r)).join(',\n')+'\n  }\n}\n')
console.log(masts.length+' masts, widest gap '+gap+' m; barriers (way: kind, metres)',JSON.stringify([...used]))
