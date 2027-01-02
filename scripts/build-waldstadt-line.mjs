// Overhead line supports, fences, low noise walls and footpaths beside line 4
// from Europäische Schule to Hauptfriedhof:
//   node scripts/build-waldstadt-line.mjs raw-data/waldstadt.osm
//
// Barriers come from OpenStreetMap. build-roads.py leaves out everything within
// 7.1 m of a rail, which are the ones right beside the track. Masts are
// mapped only between Fächerbad and Sinsheimer Straße. The others were read from
// the aerial photo DOP20 (LGL Baden-Württemberg, dl-de/by-2-0) to about half a metre. The photo is older than the platforms
// of 2026. The masts there now stand at the back edge, see the plan approval of
// 28 February 2022, so the script moves them off the platform. From Hauptfriedhof
// on, span wires carry the line, see build-wall-anchors.mjs.
import {readFileSync,writeFileSync} from 'node:fs'
import {lines,route} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {catenaryRoute} from '../src/track/infrastructure/catenary-route.js'
import {deckStreets} from '../src/world/roads/road-decks-layout.js'
import {stationProfiles} from '../src/stations/tram/station-profile.js'

const output='src/data/waldstadt-line.json',tile=192
const cm=v=>Math.round(v*100)

// One mast between the two tracks with an arm to either side.
const central=[
  [3590.9,-4425.8],[3636.2,-4405.8],[3681.8,-4385.7],[3727.7,-4365.6],[3773.8,-4344.3],[3817.7,-4322.9],
  [3862.6,-4299.8],[3892.1,-4169.7],[3857.1,-4135.4],[3819.1,-4102.1],[3781.2,-4069.1],[3743.7,-4036.5],
  [3705.9,-4003.7],[3612.3,-3747.5],[3584.6,-3706.3],
  // Sinsheimer Straße to Hirtenweg. The first two are OSM nodes 12817800544 and 12817800545.
  [3431.82,-1947.15],[3396.31,-1902.87],[3358.1,-1857.7],[3319.5,-1815.8],[3279.7,-1775],[3238.4,-1735.9],
  [3194.8,-1697.8],[3150.2,-1662.3]
]
// Two masts, one beside each track. Each carries the wire of its own track.
const pairs=[
  [3902.5,-4281.5,3897.2,-4274.8],[3911.9,-4272.9,3905.4,-4267.1],[3919.6,-4262.4,3912,-4258],
  [3925,-4251.1,3916.5,-4248.2],[3928,-4238.7,3919.1,-4237.4],[3928.5,-4225.8,3919.6,-4226.3],
  [3926.7,-4213.4,3917.9,-4215.7],[3922.3,-4201.3,3914,-4205.3],[3915.8,-4190.4,3908.3,-4195.6],
  [3636.6,-3884.3,3627.5,-3882.5],[3644.8,-3856.5,3635.4,-3853.6],[3650.6,-3831.2,3641.5,-3830.3],
  [3650.5,-3815.2,3641.6,-3816.1],[3643.9,-3788,3636,-3791.5],[3638.2,-3777.7,3631.2,-3781.9],
  [3560.9,-3662.2,3553.4,-3667.2],[3538.4,-3627.8,3529.9,-3633.6],
  [3397.4,-3420.1,3390.1,-3425],[3370,-3379.3,3362.7,-3384.2],[3341.7,-3337.1,3334.1,-3342.2],
  [3313.1,-3294.8,3305.7,-3299.8],[3285,-3253,3277.6,-3258.1],[3257.4,-3211.6,3249.9,-3216.6],
  [3206.1,-3065.5,3199.5,-3061.4],[3215.6,-3054.1,3209.4,-3047.8],[3226.8,-3044.9,3222,-3037.3],
  [3239.5,-3038.4,3236.2,-3030.4],[3258.6,-3032.2,3256.4,-3024.1],[3354.9,-3007.4,3352.9,-2999.4],
  [3607,-2927.3,3601.2,-2920.7],[3622.7,-2914.3,3615.1,-2906.3],[3671.4,-2868,3663.9,-2860.2],
  [3694,-2843.5,3687.5,-2837.6],[3705.9,-2829.5,3697.7,-2824],[3721,-2794,3711.1,-2792],
  [3723.1,-2774.9,3713.1,-2774.8],[3720.5,-2756.9,3712.5,-2758],[3717.3,-2737.3,3708.6,-2738.9],
  [3707.8,-2688.3,3699.5,-2689.8],[3689.3,-2590.4,3680.7,-2592],[3679.9,-2541.4,3671.3,-2542.9],
  [3642.9,-2343.9,3633.9,-2345.6],
  // Mapped as nodes 12817800530 and 12817800529, 1.5 m further to the side. One of
  // the two would stand on the rail there, so this pair follows the photo.
  [3602.0,-2185.3,3595.0,-2188.5],
  [3018.5,-1564.2,3024.3,-1557.2]
]
// At least one of the two is hidden by trees in the photo. It is placed opposite
// the other, or at the spacing of its neighbours.
const estimated=[
  // Waldstadt Zentrum: the old masts stood 5 to 11 m further south.
  [3453.6,-3502.7,3445.9,-3507.9],
  [3647.8,-3799.3,3638.9,-3801.8],[3509.7,-3586.2,3501.9,-3591.4],[3482.1,-3545,3474.2,-3550.3],
  [3424.9,-3461,3417.7,-3465.9],[3209.8,-3138.5,3201.3,-3143.5],[3306.6,-3019.8,3304.6,-3011.8],
  [3403.4,-2995.4,3401.2,-2986.9],[3451.7,-2983,3449.4,-2973.7],[3500.2,-2970.8,3498,-2962],
  [3542.6,-2960,3540.3,-2951.3],[3570.2,-2950.8,3566.8,-2943.1],[3588.6,-2941,3583.9,-2933.7],
  [3647.2,-2890.7,3639.9,-2883.1],[3715.4,-2812.5,3705.9,-2808.6],[3698.3,-2639.1,3689.9,-2640.7],
  [3671.4,-2492.5,3663.1,-2494],[3662.9,-2444.1,3653.7,-2445.9],[3653.1,-2394.4,3644,-2396.1]
]
// Two masts that do not stand opposite each other.
const halves=[
  [3236.7,-3180.7],[3222.4,-3175.5],[3198,-3115.8],[3187.8,-3108.3],[3187.4,-3091.7],[3198.3,-3093.8],
  [3189.5,-3075.5],[3200.7,-3075.3]
]
// One mast beside the track, which carries both wires.
const singles=[
  [3575.7,-4568.1],[3564.5,-4535.1],[3549.2,-4486.7],[3546.2,-4442.5],[3667.7,-3975.6],[3646.2,-3957.4],
  [3638.1,-3945.1],[3630.8,-3929.2],[3626.9,-3914],[3625.4,-3898.1],[3625.9,-3775],
  // Fächerbad to Sinsheimer Straße. Except for the first, OSM nodes
  // 12817800527, 528, 531, 532 and 540 to 543.
  [3624.3,-2295.5],[3616.23,-2246.1],[3604.33,-2208.05],[3584.53,-2164.4],[3570.08,-2142.32],[3543.9,-2106.3],
  [3517.24,-2070.2],[3489.89,-2032.82],[3459.92,-1991.91],
  // Hirtenweg to Hauptfriedhof. The eight on the left stand up to half a metre closer
  // to the track than in the photo, because the road beside them is drawn wider.
  [3063.1,-1599.7],[3053.8,-1581.2],[2979.7,-1531],[2840.6,-1417.5],[2818,-1402.9],[2792.7,-1386.9],[2691.6,-1314.8],
  [2662.8,-1296.8],[2636.4,-1280.4],[2583,-1253.6],[2464.2,-1209.2],[2433.7,-1196.7],[2404,-1184.8],[2371.1,-1172.8],[2524.5,-1238.2],
  // Hidden by trees or shadow in the photo, placed at the spacing of the neighbours.
  [3103.8,-1632.5],[2944.9,-1500.9],[2913.2,-1473.5],[2877.7,-1444.4],[2765.5,-1370],[2746.8,-1349.1],[2719.6,-1332.2],
  [2609.8,-1265.7],[2555.2,-1242.3],[2494,-1222.8]
]

// Footpaths from the new crossings to the existing paths and to Glogauer
// Straße, as [width,x,z,...]. Estimated like the crossings.
const paths=[
  [4,3458.4,-3512.3,3461.4,-3510.4],[4,3452.7,-3516.1,3446.2,-3520.4],
  [3,3404,-3431.7,3414.3,-3424.7],[3,3398.3,-3435.5,3394.5,-3438.1],
  [3,3255.5,-3211.1,3258.9,-3208.8],
  [4,3207,-3137.9,3210.6,-3135.9],[4,3201.1,-3141.2,3199.4,-3142.2],[2.5,3199.9,-3142.4,3190.6,-3125.4],
  [3,3601.1,-2930.4,3606.3,-2936.6],[3,3596.7,-2925.1,3591.2,-2918.5],
  [4,3663,-2872.1,3669.9,-2879.3],[4,3658.3,-2867.2,3655.1,-2863.8],
  [3,3640.7,-2372.6,3634.2,-2373.8]
]

const services=[false,true].map(back=>new Track(route(lines.findIndex(l=>l.id==='4'),back)))
const routes=services.map(catenaryRoute),track=services[0]
const halts=['k3012','k411','k3017','k409','k408','k407','k406','k405','k404','k403','k402'].map(id=>track.route.stops.find(s=>s.id===id))
const from=-95,to=halts.at(-1).pos+75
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
// Both tracks as distances from the middle. Towards Europäische Schule the
// other one is not a part of the same route, so look it up.
const graph=getRailGraph(),found=new Map()
function rails(f){
  if(f.offset>1.7)return [-f.offset,f.offset]
  if(!found.has(f)){
    let left=f.offset
    for(let l=-6;l<f.offset-1.8&&left===f.offset;l+=.05)
      if(graph.nearby(f.x+(l-f.offset)*f.c,f.z+(l-f.offset)*f.b,.06).length)left=l+.05
    found.set(f,[left,f.offset])
  }
  return found.get(f)
}
const platforms=halts.flatMap(halt=>stationProfiles(track,halt,false).platforms.map(p=>{
  const rows=[]
  for(let d=p.minZ-p.frontRamp-1;d<p.maxZ+p.backRamp+1;d++)rows.push(track.frame(halt.pos-d))
  return {dir:p.dir,from:Math.min(p.edge,p.outer)-.2,to:Math.max(p.edge,p.outer)+.2,rows}
}))
const onPlatform=(x,z)=>platforms.some(({dir,from,to,rows})=>rows.some(f=>{
  // The left platform counts from the other track.
  const u=dir*((x-f.x)*f.c+(z-f.z)*f.b+(dir<0?2*f.offset:0))
  return u>from&&u<to&&Math.abs((x-f.x)*f.b-(z-f.z)*f.c)<1
}))
const carriageways=new Map()
// lane: how far a mast may stand on the drawn edge of a service lane.
const onRoad=(x,z,lane=0)=>[-1,0,1].some(i=>[-1,0,1].some(j=>{
  const ix=Math.floor(x/tile)+i,iz=Math.floor(z/tile)+j,key=ix+','+iz
  if(!carriageways.has(key))carriageways.set(key,deckStreets(ix,iz).filter(s=>s.street.kind<=34&&!s.raised))
  return carriageways.get(key).some(s=>{
    const t=Math.max(0,Math.min(s.length,(x-s.x)*s.dx+(z-s.z)*s.dz))
    return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)<s.street.width/2+(s.street.kind===34?-lane:lane?-1:.25)
  })
}))

// The game leaves out a mast that is too close to a rail, to a platform sign
// or to the signal at a branch. Move such a mast a little. Some roads are
// drawn wider than they are, too.
const clearance=2.12,tries=[]
for(let along=-7;along<=7;along+=.5)for(let out=0;out<=4.5;out+=.1)tries.push([along,out,Math.hypot(along,out)])
// At a platform the mast goes straight back to the rear edge.
tries.sort((a,b)=>Math.hypot(a[0]*3,a[1])-Math.hypot(b[0]*3,b[1]))
function clear(x,z){
  const {f,side,s}=beside(x,z)
  // South of Fächerbad the masts stand at the kerb of the road or of a lane, which
  // are both drawn a little too wide.
  const lane=s>halts.find(h=>h.id==='k405').pos+75?.8:0
  for(const [along,out,moved] of tries){
    const u=x+side*out*f.c+along*f.b,v=z+side*out*f.b-along*f.c
    const post={x:cm(u)*.01,z:cm(v)*.01,links:[]}
    post.id=post.x+','+post.z
    if(!graph.nearby(u,v,clearance).length&&routes.every(r=>r.nearest(post.x,post.z).dist>=clearance&&r.safe(post))&&!onPlatform(u,v)&&!onRoad(u,v,lane)){
      if(moved>1)console.log('moved a mast by '+moved.toFixed(1)+' m at '+x+','+z+', s '+beside(x,z).s)
      return [post.x,post.z]
    }
  }
  throw Error('No clear place for the mast at '+x+','+z)
}
const masts=[],arms=[],reached=[]
const post=(x,z)=>masts.push(clear(x,z).map(cm))-1
// The arm stands square to the track at the mast.
function arm(id,offset){
  const [x,z]=masts[id].map(v=>v/100)
  const {f,side,s,...centre}=beside(x,z)
  reached.push(s)
  const o=rails(f)[(offset??side)<0?0:1]
  arms.push([id,cm(centre.x+o*f.c),cm(centre.z+o*f.b)])
}
for(const [x,z] of central){
  // Exactly halfway between the rails.
  const {x:u,z:v}=beside(x,z),id=masts.push([cm(u),cm(v)])-1
  arm(id,-1);arm(id,1)
}
for(const [ax,az,bx,bz] of [...pairs,...estimated]){arm(post(ax,az));arm(post(bx,bz))}
for(const [x,z] of halves)arm(post(x,z))
for(const [x,z] of singles){
  const id=post(x,z)
  arm(id,-1);arm(id,1)
}
// The widest spans, at Sinsheimer Straße, are 57 m long.
reached.sort((a,b)=>a-b)
const gaps=reached.slice(1).map((s,i)=>s-reached[i])
if(Math.max(...gaps)>60)throw Error('Gap between the supports: '+Math.max(...gaps))

// The game adds no schematic mast within 26 m of a support, measured square to
// its arm. In bends that misses the other end of a span, so close those gaps.
const ends=arms.map(([id,x,z])=>{
  const [a,b]=masts[id],length=Math.hypot(x-a,z-b)
  return {x:x/100,z:z/100,dx:(x-a)/length,dz:(z-b)/length}
}),cover=[]
for(const t of services)for(let s=t.begin;s<t.finish;s+=2){
  const f=t.frame(s),b=beside(f.x,f.z)
  if(b.d>7||b.s<reached[0]||b.s>reached.at(-1)||(f.level??f.y)<4)continue
  if(ends.some(p=>Math.abs((f.x-p.x)*p.dz-(f.z-p.z)*p.dx)<24&&Math.abs((f.x-p.x)*p.dx+(f.z-p.z)*p.dz)<2.1))continue
  ends.push({x:f.x,z:f.z,dx:f.c,dz:f.b})
  cover.push([cm(f.x),cm(f.z),Math.round(Math.atan2(f.b,f.c)*1e4)])
}

// Barriers as [kind,height,x,z,x,z,...] in centimetres, cut at the tile edges.
const FENCE=1,WALL=2,HEDGE=3,RAILING=5,THICKET=7
const heights={[FENCE]:1.29,[WALL]:1.32,[HEDGE]:1.53,[RAILING]:.93}
const kinds={fence:FENCE,wall:WALL,hedge:HEDGE,railing:RAILING}
// "In front of the main entrance" of the shopping centre, a railing separates
// the forecourt from the track. Length estimated.
// Behind the platforms of Osteroder Straße, Sinsheimer Straße, Hirtenweg and
// Hauptfriedhof. The station draws them already.
const platformFences=[537235714,537235715,350184699,317567303,642949790,642949787,642949791,300213750]
const railings=[[3462.5,-3532.3,3453.9,-3519.4]]
// The wall behind the southern platform of Osteroder Straße touches the platform
// in the game. Keep it as mapped.
const platformWalls=['1599266754','667949651','667949650']
// High, untrimmed hedges and shrubs, as [height,metres from Europäische Schule,
// metres from the middle of the track (left is negative),...]. The first is OSM
// way 667949648, the others were read from the aerial photo. Heights are estimates.
const thickets=[
  [3.2,268,4.95,293,5.05,300,5.4,464,5.4,491,5.2],
  [3.1,2031,-5.9,2044,-5.6,2104,-5.4,2146,-5.2,2158,-5.4,2214,-5.6,2250,-5.3,2290,-5.4,2420,-5.4,2454,-5.9],
  [2.3,2548,-6.2,2575,-6,2600,-6.8,2626,-7.6,2650,-9,2695,-9.6,2712,-10.6,2725,-9,2745,-10,2770,-9.2,2790,-8.2,
    2812,-9.2,2835,-10.2,2855,-9.4,2875,-8.4,2900,-9,2924,-9],
  [2.6,2549,5.3,2700,5.1,2850,5.2,2866,6.9,2905,6.9,2926,8.6]
]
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
  const kind=kinds[tags.barrier]
  if(!kind||platformFences.includes(+id)||tags.tunnel||tags.covered==='yes')continue
  const points=[...body.matchAll(/<nd ref="(\d+)"/g)].map(m=>nodes.get(m[1])).filter(Boolean)
  ways.push({id,kind,height:parseFloat(tags.height)||heights[kind],points})
}
const railAt=(x,z)=>Math.min(99,...graph.nearby(x,z,8).map(e=>graph.project(e,x,z).distance))
// The train runs on a smoothed line, which cuts the tight curve of the loop by
// up to 1.5 m. Keep the fences off this line as well, with some more room for
// the overhang of the vehicles.
const loop=[],loopRoom=2.6
{
  const end=services[1].route.stops.at(-1).pos
  for(let d=-20;d<=230;d+=.25){const f=services[1].frame(end+d);loop.push([f.x,f.z])}
}
const loopAt=(x,z)=>loop.reduce((best,p)=>{const d=Math.hypot(p[0]-x,p[1]-z);return d<best[0]?[d,p]:best},[99])
const tiles={},used=new Map()
function put(kind,height,points,surveyed=false){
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
  for(let p of fine){
    const b=beside(...p),low=height<.5
    let d=railAt(...p)
    if(!low&&d>1.4&&d<2.2){
      // Some mapped fences are a few decimetres too close to the track.
      const c=graph.nearby(...p,d+.01).map(e=>graph.project(e,...p)).sort((a,b)=>a.distance-b.distance)[0]
      const q=[p[0]+(p[0]-c.x)*(2.2-d)/d,p[1]+(p[1]-c.z)*(2.2-d)/d]
      if(railAt(...q)>d){p=q;d=railAt(...q)}
    }
    const [near,c]=loopAt(...p)
    if(!low&&near>.5&&near<loopRoom){
      p=c.map((v,i)=>v+(p[i]-v)*loopRoom/near)
      d=railAt(...p)
    }
    const drop=!surveyed&&(d<(low?1.45:1.97)||onPlatform(...p)||onRoad(...p)||
      // The loop at Europäische Schule swings up to 75 m away from this route.
      (b.s<30?b.d>75:b.d>9||b.s>=to-1))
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
  for(const part of near)if(part.length>1)length+=put(kind,height,part,platformWalls.includes(id))
  if(length)used.set(id,[kind,Math.round(length)])
}
for(const row of railings)put(RAILING,1.1,Array.from({length:row.length/2},(_,i)=>[row[2*i],row[2*i+1]]))
const along=row=>{
  const points=[]
  for(let i=1;i<row.length;i++){
    const [s,l]=row[i-1],[t,m]=row[i],n=Math.ceil((t-s)/3)
    for(let j=i>1?1:0;j<=n;j++){
      const f=track.frame(s+(t-s)*j/n),u=l+(m-l)*j/n-f.offset
      points.push([f.x+u*f.c,f.z+u*f.b])
    }
  }
  return points
}
for(const [height,...row] of thickets)
  put(THICKET,height,along(Array.from({length:row.length/2},(_,i)=>[row[2*i],row[2*i+1]])),true)
writeFileSync(output,'{\n  "masts":'+JSON.stringify(masts)+',\n  "central":'+central.length+',\n  "arms":'+JSON.stringify(arms)+
  ',\n  "cover":'+JSON.stringify(cover)+',\n  "paths":'+JSON.stringify(paths)+',\n  "barriers":{\n'+Object.entries(tiles).sort().map(([k,r])=>'    "'+k+'":'+JSON.stringify(r)).join(',\n')+'\n  }\n}\n')
console.log(masts.length+' masts, widest gap '+Math.max(...gaps)+' m; barriers (way: kind, metres)',JSON.stringify([...used]))
