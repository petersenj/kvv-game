// Place the cross-span wires between Ebertstraße and Kaiserplatz and between
// Durlacher Tor and Poststraße, those from Hauptfriedhof to Durlacher Tor and
// those of Pfinztalstraße in Durlach, on the facades beside the track, and
// those of Kapellenstraße, from Kriegsstraße to Tullastraße and
// of Durlacher Allee, Gymnasiumstraße (B 3), Hengstplatz and Turmberg on masts: node scripts/build-wall-anchors.mjs [--check]
//
// These streets have no mapped catenary masts. The wires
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
import {catenaryRoute} from '../src/track/infrastructure/catenary-route.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {railWidening} from '../src/world/roads/street-rail-road.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'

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
for(let ix=2;ix<=8;ix++)for(let iz=-5;iz<=5;iz++)addWalls(ix,iz)
for(let ix=7;ix<=12;ix++)for(let iz=-7;iz<=-3;iz++)if(ix>8||iz<-5)addWalls(ix,iz)
for(let ix=25;ix<=30;ix++)for(let iz=1;iz<=3;iz++)addWalls(ix,iz)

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
// up is the height of the rails above the city tramway. Anchors count from there.
function facade(x,z,dx,dz,up=0){
  const first=wallAt(x,z,dx,dz,carrier+1+up)
  if(first.d>reach||first.square<.5)return
  const height=Math.min(9,Math.max(6.9,carrier+.12*first.d))
  const hit=wallAt(x,z,dx,dz,height+up),above=wallAt(x,z,dx,dz,height+.7+up)
  if(Math.abs(hit.d-first.d)>.3||Math.abs(above.d-first.d)>.3)return
  return {x:x+dx*hit.d,z:z+dz*hit.d,d:hit.d,h:height}
}
// The eastern streets are wider. A mast may not stand on a carriageway, cycle
// lane or platform there.
const paths=new Map()
function onStreet(x,z){
  for(let i=Math.floor(x/192)-1;i<=Math.floor(x/192)+1;i++)for(let j=Math.floor(z/192)-1;j<=Math.floor(z/192)+1;j++){
    const key=i+','+j
    if(!paths.has(key))paths.set(key,deckStreets(i,j))
    for(const s of paths.get(key)){
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      if(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)<s.reach+.25)return true
    }
  }
  return false
}
const northern=new Track(route(lines.findIndex(l=>l.id==='4')))
const platforms=[[track,['k3','k80','k85','k83','k84','k98']],[northern,['k402','k401']]].flatMap(([track,ids])=>
  track.route.stops.filter(s=>ids.includes(s.id)).flatMap(s=>Object.values(stationProfiles(track,s,false)).filter(p=>p?.outer!==undefined).map(p=>{
    const rows=[]
    for(let d=p.minZ-p.frontRamp-1;d<p.maxZ+p.backRamp+1;d++)rows.push(track.frame(s.pos-d))
    return {from:Math.min(p.edge,p.outer)-.4,to:Math.max(p.edge,p.outer)+.4,rows}
  })))
function onPlatform(x,z){
  return platforms.some(({from,to,rows})=>rows.some(f=>{
    const u=(x-f.x)*f.c+(z-f.z)*f.b
    return u>from&&u<to&&Math.abs((x-f.x)*f.b-(z-f.z)*f.c)<1
  }))
}
// The nearest free place for a mast on an open side, clear of every rail.
function mast(x,z,dx,dz,open,up=0){
  if(open)for(let d=5;d<=24;d+=.5){
    const u=x+dx*d,v=z+dz*d
    if(getRailGraph().nearby(u,v,2.6).length||onStreet(u,v)||onPlatform(u,v))continue
    if(wallAt(x,z,dx,dz,3+up).d<d+1)return
    return {x:u,z:v,d,h:carrier+1.3,mast:1}
  }
  for(let d=9;d<=14;d+=.5){
    const u=x+dx*d,v=z+dz*d
    if(getRailGraph().nearby(u,v,3.2).length||open&&(onStreet(u,v)||onPlatform(u,v)))continue
    if(wallAt(x,z,dx,dz,3+up).d<d+1)return
    return {x:u,z:v,d,h:carrier+1.3,mast:1}
  }
}

// The pavement beside a road: just outside the kerb and clear of the rails.
// A road with rails in its outer lane is drawn wider than mapped.
function roadEdge(x,z){
  let best=Infinity
  for(let i=Math.floor(x/192)-1;i<=Math.floor(x/192)+1;i++)for(let j=Math.floor(z/192)-1;j<=Math.floor(z/192)+1;j++)
    for(const s of deckStreets(i,j)){
      if(s.raised||s.street.kind>34)continue
      const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
      const u=s.x+t*s.dx,v=s.z+t*s.dz,half=s.street.width/2,d=Math.hypot(x-u,z-v)-half
      if(d<best+7)best=Math.min(best,d-(railWidening(u,v,s.dx,s.dz,half)||0))
    }
  return best
}
function pavement(x,z,dx,dz,up){
  const wall=wallAt(x,z,dx,dz,3+up).d
  for(let d=2.6;d<=20&&d<wall-.4;d+=.1){
    const u=x+dx*d,v=z+dz*d
    if(roadEdge(u,v)<.5||getRailGraph().nearby(u,v,2.6).length)continue
    return {x:u,z:v,d,h:carrier+1.3,mast:1}
  }
}

// Masts south of Durlacher Allee which the aerial photo DOP20 (LGL Baden-
// Württemberg, dl-de/by-2-0) shows by their shadows, to about a metre.
const photographed=[[4766.5,380.3],[4805.5,392]]
// The far pavement of a road which runs beside the tracks. The mast stands
// behind it, or on it with onPavement.
function farPavement(x,z,dx,dz,up,square,onPavement){
  if(square)for(const [u,v] of photographed){
    const d=(u-x)*dx+(v-z)*dz
    if(d>0&&d<27&&Math.abs((u-x)*dz-(v-z)*dx)<.4&&roadEdge(u,v)>.2)return {x:u,z:v,d,h:carrier+1.3,mast:1,seen:1}
  }
  const wall=wallAt(x,z,dx,dz,3+up).d
  let crossed=false
  for(let d=4;d<=27&&d<wall-.4;d+=.1){
    const u=x+dx*d,v=z+dz*d,edge=roadEdge(u,v)
    if(edge<0)crossed=true
    if(crossed&&edge>=.5&&(onPavement||!onStreet(u,v)))return {x:u,z:v,d,h:carrier+1.3,mast:1}
  }
}

// Supports are about 30 m apart and never over 46 m. On the wider streets in
// the east the schematic masts may take over where neither side has a place.
function hang(from,to,wide,track,relief=false,kerb=''){
  const candidates=[]
  for(let s=from;s<=to;s++){
    const f=track.frame(s),x=f.x-f.offset*f.c,z=f.z-f.offset*f.b,up=relief?track.height(s)-11.5:0
    // Try oblique wires only where the shortest one is not already clear.
    for(const skew of [0,4,-4,8,-8,12,-12,16,-16,20,-20,24,-24,28,-28,32,-32,36,-36]){
      if(skew&&candidates.at(-1)?.s===s&&candidates.at(-1).cost<=Math.abs(skew)*.35)break
      const t=skew*Math.PI/180,dx=f.c*Math.cos(t)-f.b*Math.sin(t),dz=f.b*Math.cos(t)+f.c*Math.sin(t)
      if(kerb==='far'||kerb==='across'){
        const [a,b]=[-1,1].map(k=>farPavement(x,z,k*dx,k*dz,up,Math.abs(skew)<5,kerb==='across'))
        if(a&&b&&a.d+b.d<46)candidates.push({s,f,a,b,dx,dz,cost:Math.abs(skew)*.35+.5*(a.d+b.d)-(a.seen||b.seen?60:0)})
        continue
      }
      if(kerb){
        const a=pavement(x,z,-dx,-dz,up),b=kerb==='both'?pavement(x,z,dx,dz,up):facade(x,z,dx,dz,up)
        if(a&&b&&a.d+b.d<34)candidates.push({s,f,a,b,dx,dz,cost:Math.abs(skew)*.35+.5*(a.d+b.d)})
        continue
      }
      let a=facade(x,z,-dx,-dz,up),b=facade(x,z,dx,dz,up)
      // Pillars of the bridge over Kronenplatz are not a facade.
      if(wide&&a?.d<8)a=null
      if(wide&&b?.d<8)b=null
      let cost=Math.abs(skew)*.35
      if(!a){a=mast(x,z,-dx,-dz,wide,up);cost+=60}
      if(!b){b=mast(x,z,dx,dz,wide,up);cost+=60}
      if(!a||!b||wide&&a.d+b.d>56)continue
      cost+=.35*Math.max(0,a.d+b.d-26)
      candidates.push({s,f,a,b,dx,dz,cost})
    }
  }
  // Shortest chain of supports.
  const best=new Map()
  for(const c of candidates){const old=best.get(c.s);if(!old||c.cost<old.cost)best.set(c.s,c)}
  const nodes=[...best.values()].sort((a,b)=>a.s-b.s)
  for(const node of nodes){
    node.total=node.s-from<20?node.cost+node.s-from:Infinity
    for(const prev of nodes){
      const gap=node.s-prev.s,far=wide&&gap>=58&&gap<140
      if(gap<16||gap>46&&!far)continue
      const total=prev.total+node.cost+(far?160+gap:.12*(gap-spacing)**2+4)
      if(total<node.total){node.total=total;node.prev=prev}
    }
  }
  let end=nodes.filter(n=>to-n.s<20).sort((a,b)=>a.total+to-a.s-b.total-to+b.s)[0]
  const chain=[]
  for(;end;end=end.prev)chain.unshift(end)
  if(!chain.length)throw Error('No chain of supports')
  return chain
}
// Pfinztalstraße from Auer Straße to Hengstplatz. OSM has no catenary mast here
// and the aerial photo shows none. Masts do stand on both roads beyond.
const durlach=new Track(route(lines.findIndex(l=>l.id==='1'),true)),durlachAt=x=>{
  let s=durlach.route.stops.find(s=>s.id==='k11').pos
  while(durlach.frame(s).x>x)s--
  while(durlach.frame(s).x<x)s++
  return s
}
const chains=[hang(stop('k91')+95,stop('k37w')+286,false,track),hang(stop('k3')+58,stop('k98')-68,true,track),
  hang(durlachAt(4925),durlachAt(5600),false,durlach,true)]
// Around Turmberg the supports follow what a local reports: masts on both
// pavements of Gymnasiumstraße (B 3), wall mounts on both sides of Badener
// Straße, and at Hengstplatz masts on the left and wall mounts on the right on
// the way to Turmberg. OSM has none of them, and trees and shadows hide the
// masts in the aerial photo, so they are spaced like the other supports.
const home=new Track(route(lines.findIndex(l=>l.id==='1'),false)),turmberg=durlach.route.stops.find(s=>s.id==='k18').pos
chains.push(hang(84,232,false,home,true,'both'),hang(312,398,false,home,true),
  hang(turmberg-229,turmberg-120,false,durlach,true,'left'))
// Durlacher Allee from the junction at Auer Straße to the bridge over the
// railway: masts on the far pavements, with the wires across the whole street.
chains.push(hang(durlachAt(4574),durlachAt(4860),false,durlach,true,'far'))
// The Turmberg stop: masts on the pavements beyond the roads on both sides, as
// a local reports. The wires cross both tracks and their platforms.
const loop=hang(turmberg-72,turmberg+42,false,durlach,true,'across')
for(const node of loop)node.second=true
chains.push(loop)
// Line 4 from the junction at Hauptfriedhof to Durlacher Tor. The aerial photo
// shows no mast beside this track, and the shadow of a cross-span at Rintheimer Straße.
const stop4=id=>northern.route.stops.find(s=>s.id===id).pos
chains.push(hang(stop4('k402')-52,stop4('k3')-4,true,northern))
const chain=chains.flat()

// Distance along the wire to each track it crosses. The two tracks at Turmberg
// are separate one-way tracks, so the route itself only knows its own.
function crossed({a,b,dx,dz}){
  const graph=getRailGraph(),span=a.d+b.d,found=[]
  for(let d=2;d<span-2;d+=.05){
    const x=a.x+dx*d,z=a.z+dz*d
    const near=Math.min(9,...graph.nearby(x,z,.5).map(e=>graph.project(e,x,z).distance))
    if(near>.1)continue
    if(found.length&&d-found.at(-1).d<1){if(near<found.at(-1).near)found[found.length-1]={d,near}}
    else found.push({d,near})
  }
  if(found.length!==2)throw Error(found.length+' tracks below the wire at '+a.x+','+a.z)
  return found.map(q=>cm(q.d))
}

const cm=v=>Math.round(v*100)
// Masts at Durlacher Stachus placed by hand, clear of the curves in both
// directions: [found place, better place]. A pair moves as a whole.
const moved=[[4870.4,384],[4867.8,382],[4856.7,408.5],[4857.2,412.9]]
function place(q){
  for(let i=0;i<moved.length;i+=2)if(Math.hypot(q.x-moved[i][0],q.z-moved[i][1])<1){
    moved[i].used=true
    return {...q,x:moved[i+1][0],z:moved[i+1][1]}
  }
  return q
}
const spans=chain.map(node=>{
  const {f,a,b,dx,dz}=node
  const c=place(a),e=place(b)
  if(c!==a||e!==b){
    // Where the new wire crosses each of the two rails.
    const length=Math.hypot(e.x-c.x,e.z-c.z),u=(e.x-c.x)/length,v=(e.z-c.z)/length
    const rails=[-2,0].map(k=>{
      const x=f.x+k*f.offset*f.c-c.x,z=f.z+k*f.offset*f.b-c.z
      return cm((x*f.c+z*f.b)/(u*f.c+v*f.b))
    }).sort((p,q)=>p-q)
    return [cm(c.x),cm(c.z),cm(c.h),c.mast||0,cm(e.x),cm(e.z),cm(e.h),e.mast||0,Math.round(f.a*1e4),rails]
  }
  // Angle of the track normal and the distance of both rails along the wire.
  const x=f.x-f.offset*f.c,z=f.z-f.offset*f.b,cos=dx*f.c+dz*f.b
  const rails=node.second?crossed(node):[-1,1].map(side=>cm(a.d+side*f.offset/cos))
  return [cm(a.x),cm(a.z),cm(a.h),a.mast||0,cm(b.x),cm(b.z),cm(b.h),b.mast||0,Math.round(f.a*1e4),rails]
})
// Kriegsstraße is too wide for wires between the houses. Pairs of masts stand
// beside the track. West of Mendelssohnplatz they were read from the aerial
// photo DOP20 (LGL Baden-Württemberg, dl-de/by-2-0) to about half a metre.
// Farther east, as far as Tullastraße, they are OSM nodes tagged
// power=catenary_mast. Those of Philipp-Reis-Straße come from the photo again.
const pairs=[
  [-153,-248,-153,-233.5],[-108,-247.9,-108.2,-234],[-58.5,-248,-59.2,-234.4],[-1,-249.6,2.3,-235.7],
  [40.7,-248.7,40.2,-236.8],[82,-248.2,81.7,-237],[111,-248.3,111,-236.3],[138,-245,139.3,-230.3],
  [189.7,-243.3,189.1,-228.2],[229.3,-243.1,229.2,-228],[269.5,-242.7,269,-227.7],[309,-242.6,309.3,-227.7],
  [359.4,-240,357,-226],[395.7,-240.3,395.7,-227.3],[445.3,-238.1,445.1,-228],[500.7,-241,501,-229.3],
  [545.7,-244.3,546.5,-232.5],[588.3,-249,591.2,-237.7],[634,-254,636,-245],[687.3,-263.3,689.3,-254.9],
  [732.5,-270.6,738.3,-260.3],[789.3,-282,788,-269.3],[816,-287,815.5,-274.3],
  [996.7,-296.3,994.5,-278.2],[1034.1,-282.1,1027.8,-265.8],[1074.4,-267.2,1071.7,-259.6],
  [1121.1,-250.6,1118.4,-243.2],[1167.5,-234.1,1165.1,-226.9],[1219.9,-217.8,1216.8,-208.2],
  [1248.2,-209.7,1245.3,-198.9],[1312.8,-185.2,1308.7,-174.2],[1359.1,-169.5,1355,-157.9],
  [1395.3,-156.4,1391.5,-146.5],[1424.8,-146,1421.1,-135.8],[1452.9,-136.4,1450.5,-126.1],
  [1509.6,-116.7,1506,-106.3],[1565.8,-97.3,1561.9,-86.9],[1619.2,-78.9,1615.4,-68.5],
  [1675.7,-59.1,1672.1,-48.6],[1731.4,-39.4,1728.4,-28.8],[1762.5,-29.3,1758.9,-18.8],
  [1816.7,-10.5,1813.2,0],[1862.3,6.8,1859.8,14.8],[1897.2,10.7,1897.7,19.5],[1931.6,2.2,1934.6,9.7],
  [1962,-20.4,1968.4,-6.5],[1987.7,-20.2,1989.2,-12.2],[2013,-21.3,2013.1,-12.9],[2045.9,-21.3,2045.8,-13.6],
  [2070.9,-21.3,2071,-13.4],[2093.9,-23.3,2094,-11.8],[2121,-23.5,2121,-12.1],[2146.7,-23.8,2147,-12.1],
  [2173.7,-22.1,2173.7,-15.2],[2196.3,-24.1,2197.5,-16],[2216.2,-29.3,2218.7,-21.5],[2234.2,-36.5,2237.9,-29.4],
  [2253.9,-45.8,2256.7,-38.7],[2270.9,-55.1,2274.2,-48.7],[2287.9,-66.2,2292.4,-59.5],[2303.8,-81.2,2312.3,-71.4],
  [2317.7,-90.8,2324.4,-85.8],[2327.9,-106.1,2335.5,-101.9],[2334.2,-122.7,2342.4,-120.2],
  [2341.8,-147.7,2349.9,-145.3],[2348.8,-172.6,2357,-170.1],[2354.5,-191.8,2363,-189.3],
  [2358,-203.2,2366.3,-200.8],[2361.4,-215,2369.5,-212.3],[2364.7,-226.4,2372.8,-224],[2367.9,-237.4,2376.2,-235.1]
]
const branch=[
  [929.8,-125.2,929.8,-112.1],[948.5,-126,948.5,-112.4],[968.8,-126.3,968.6,-112.7],[992.5,-126.8,992.3,-113.6],
  [1016.3,-126.8,1016,-117.8],[1039.2,-127.1,1039.4,-117.9],[1064.6,-128.7,1066,-117.8],[1086,-131.6,1088.5,-117],
  [1114,-127.4,1112.9,-119.3],[1133,-122.4,1130.6,-114.5],[1156.3,-112.2,1152.7,-104.4],
  [1174.2,-104.7,1171.6,-96.4],[1196.6,-105.8,1200.2,-97.6],[1205.9,-112.4,1212.2,-106],
  [1220.3,-140.2,1227.4,-137.6],[1226.7,-159.2,1234.3,-156.8],[1229.4,-185.3,1245.3,-176.8]
]
// Kapellenstraße between Kriegsstraße and Durlacher Tor: opposite OSM nodes
// with power=catenary_mast. Masts without a counterpart are left out.
const kapellen=[
  [1005.9,-317.1,1043.7,-308.2],[1015.3,-334.7,1053.3,-325.1],[1034.3,-368.5,1060.9,-348.5],
  [1062.5,-387.5,1081,-363.5],[1092.2,-407.5,1112.3,-384.3],[1142.1,-439.4,1156.2,-413.1],
  [1170,-452.6,1174.5,-428.8],[1191.3,-469.6,1206.7,-456.7],[1201.5,-478.5,1214.8,-462.5],
  [1232.2,-505.4,1246.6,-490.1],[1264.9,-535.2,1279.1,-521.5],[1286.3,-554.1,1301,-541.3],
  [1306.5,-573,1320.9,-557.8],[1333.5,-597.8,1346.6,-585.8],[1348.9,-619.9,1364.3,-600.7]
]
const ride=(line,from,before,to,after)=>{
  const track=new Track(route(lines.findIndex(l=>l.id===line),true)),at=id=>track.route.stops.find(s=>s.id===id).pos
  return {track,from:at(from)-before,to:at(to)+after}
}
const allee=ride('5','k61e',60,'k7',0),arm=ride('17','k621',45,'k622',0),street=ride('3 Lessingstraße','k3',60,'k85',0)
// The game leaves out a pair if one of its masts is too close to a rail. The
// positions are only good to about half a metre, so move such a mast outwards
// along its wire. The margin covers small differences between the services.
const clearance=2.12,shift=.8
const routes=[allee.track,arm.track,street.track,new Track(route(lines.findIndex(l=>l.id==='3 Lessingstraße'))),...['5','17'].map(id=>new Track(route(lines.findIndex(l=>l.id===id))))].map(catenaryRoute)
function clearMast(x,z,dx,dz){
  for(let d=0;d<=shift;d+=.05){
    const post={x:cm(x+d*dx)*.01,z:cm(z+d*dz)*.01,links:[]}
    post.id=post.x+','+post.z
    if(routes.every(r=>r.nearest(post.x,post.z).dist>=clearance&&r.safe(post)))return [post.x,post.z]
  }
  throw Error('No clear place for the mast at '+x+','+z)
}
const poles=[...pairs.map(p=>[p,allee]),...branch.map(p=>[p,arm]),...kapellen.map(p=>[p,street])].map(([[ax,az,bx,bz],{track,from,to}])=>{
  const span=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/span,uz=(bz-az)/span
  ;[ax,az]=clearMast(ax,az,-ux,-uz)
  ;[bx,bz]=clearMast(bx,bz,ux,uz)
  const length=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/length,dz=(bz-az)/length
  let best,miss=Infinity
  for(let s=from;s<to;s+=.1){
    const f=track.frame(s),x=f.x-f.offset*f.c-ax,z=f.z-f.offset*f.b-az,off=Math.abs(x*dz-z*dx)
    if(off<miss&&x*dx+z*dz>0&&x*dx+z*dz<length){miss=off;best={f,d:x*dx+z*dz}}
  }
  const {f,d}=best||{},half=Math.abs(f?.offset/(dx*f?.c+dz*f?.b)),rails=[d-half,d+half]
  // Both tracks have to pass between the masts.
  if(!(miss<.2)||rails[0]<clearance||rails[1]>length-clearance)throw Error('No track between the masts at '+ax+','+az+' '+rails)
  const h=carrier+1.3
  return [cm(ax),cm(az),cm(h),1,cm(bx),cm(bz),cm(h),1,Math.round(f.a*1e4),rails.map(cm)]
})
for(let i=0;i<moved.length;i+=2)if(!moved[i].used)throw Error('No mast found at '+moved[i])
spans.push(...poles)
const text='{"spans":[\n'+spans.map(row=>JSON.stringify(row)).join(',\n')+'\n]}\n'
if(process.argv.includes('--check')){
  if(await readFile(output,'utf8')!==text)throw Error('wall-anchors.json is out of date')
}else await writeFile(output,text)
for(const list of chains){
  const gaps=list.slice(1).map((n,i)=>n.s-list[i].s)
  console.log(list.length+' spans, '+list.reduce((n,q)=>n+(q.a.mast||0)+(q.b.mast||0),0)+' masts, gaps '+Math.min(...gaps)+'-'+Math.max(...gaps)+' m')
}
console.log(poles.length+' pairs of masts')
if(process.argv.includes('--list'))for(const n of chain)console.log(n.s,n.f.x.toFixed(0),n.f.z.toFixed(0),
  n.a.d.toFixed(1)+(n.a.mast?'M':''),n.b.d.toFixed(1)+(n.b.mast?'M':''),'cost',n.cost.toFixed(1))
