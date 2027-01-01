import {levelCrossing} from '../tunnels/walled-cuttings.js'
import { clampToStart as clamp } from '../../shared/math.js'
import { S } from '../../rendering/geometry.js'
import { tunnels,projection } from '../tunnels/line-tunnels-path.js'
import { tunnelGrade } from '../tunnels/line-tunnels-grade.js'
import { riverBridges,bridgePath } from '../bridges/river-bridges-data.js'
import { bridgeGrade } from '../bridges/river-bridges-grade.js'
import { fitRoadEntrance } from './road-tunnels-profile.js'
import { fitUpperWalk } from './road-tunnels-walk.js'

// The raster at a portal follows the lower railway, even where an OSM
// road crosses its roof. Identify the upper ways by a point on their
// surveyed centre lines. This leaves lower roads, parallel paths and
// the open cut outside each portal at their own elevations.
const crossings=[
  [4283152,34,-2968.43,32517.88], // w100308081 Füllentunnel
  [4283129,33,-2948.05,35419.77], // w3811417 Gausbacher Tunnel
  [4283129,36,-2951.95,35420.91], // w525387981
  [4283129,36,-2985.30,35581.30], // w58692133
  [4283129,34,-2981.00,35585.50], // w58692136
  [4283129,34,-2987.68,35581.48], // w842326885
  [4283129,34,-2960.13,35419.00], // access to Murgtalstraße
  [4283136,33,-2920.20,35090.98], // w23053597 Hackentunnel
  [4283150,34,-3159.06,33064.80], // w293703971 Harttunnel
  [4281502,36,-1403.91,45281.42], // w3812629 Mähderbuckeltunnel
  [4283138,35,-2907.44,34775.47], // w3811416 Rappentunnel
  [4283113,34,-3822.86,40387.59], // w28994758 Spielraintunnel
  [4283113,34,-3812.63,40387.70], // w345573117
  [4283113,34,-3805.28,40372.38,false,.182], // short northern approach
  [4283113,38,-3831.06,40392.59], // southern forestry track
  [4283140,35,-2948.95,34699.95], // w3811416 Stiehltunnel
  [30695009,36,-10701.95,-5868.37,true], // w32735829 Wörth steps
  [30695009,34,-10710.30,-5808.04], // w43082812
  [30695009,33,-10710.69,-5800.96], // w88363977 Mozartstraße
  [30695009,36,-10706.81,-5870.47], // w820234933
  [30695009,36,-10696.79,-5836.62,true], // w1169596102
  [30695009,36,-10698.98,-5838.23], // w1169596103
  [30695009,36,-10716.31,-5809.75], // w1178595632
  [98241445,36,2832.78,-193.50], // w437019936, either side of the tile seam
  [98241445,36,2831.87,-190.50]
]
const markers=new Map()
for(const [id,kind,x,z,stairs,limit]of crossings){
  const tube=tunnels.find(t=>t.ways.includes(id))
  const ix=Math.floor(x/192),iz=Math.floor(z/192),key=ix*65536+iz
  if(!markers.has(key))markers.set(key,[])
  markers.get(key).push({tube,kind,x:x-ix*192,z:z-iz*192,stairs,limit})
}

const maxau=riverBridges.find(q=>q.road),rhine=bridgePath(maxau.road.axis)
const neckar=riverBridges.find(q=>q.quay)
function fix(p,level){
  p.drop=11.3-level
  p.fixedDrop=true
}
function near(path,x,z){
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.y-a.y
    const t=clamp(((x-a.x)*dx+(z-a.y)*dz)/(dx*dx+dz*dz),0,1)
    if((a.x+t*dx-x)**2+(a.y+t*dz-z)**2<.09)return true
  }
  return false
}

// Mitres coincide with the road strip, including its limit at switchbacks.
function across(path,i){
  const a=path[Math.max(0,i-1)],p=path[i],q=path[Math.min(path.length-1,i+1)]
  const v=p.distanceTo(a),w=p.distanceTo(q)
  const s=v?(p.x-a.x)/v:(q.x-p.x)/w,t=v?(p.y-a.y)/v:(q.y-p.y)/w
  const u=w?(q.x-p.x)/w:s,r=w?(q.y-p.y)/w:t
  const m=Math.max(.69,1+s*u+t*r)
  return [-(t+r)/m,(s+u)/m]
}

// Keep the surveyed polyline as an unbroken support slab. Horizontal
// treads sit on the grade and share their nosing with the next riser.
function stairFlight(ctx,path,width){
  const {b}=ctx,r=width*.5
  let prev
  for(let i=0;i<path.length;i++){
    const p=path[i],[nx,nz]=across(path,i)
    const section=(d,y)=>[p.x+nx*d,y,p.y+nz*d]
    const h=.031-p.drop
    for(const d of [-r+.054,r-.054])b.bar(section(d,h),section(d,h+.986),.024,0x596566,S.steel,5)
    if(prev){
      const {at,level}=prev,n=Math.max(1,Math.round(Math.abs(h-level)/.17))
      const point=(d,k,y)=>{
        const a=at(d,y),end=section(d,y)
        return [a[0]+(end[0]-a[0])*k/n,y,a[2]+(end[2]-a[2])*k/n]
      }
      for(let k=0;k<n;k++){
        const low=level+k*(h-level)/n,high=level+(k+1)*(h-level)/n
        const top=Math.max(low,high),edge=low<high?k:k+1
        b.quad(point(-r,k,top),point(r,k,top),point(r,k+1,top),point(-r,k+1,top),0xbab9af,S.concrete)
        b.quad(point(-r,edge,low),point(r,edge,low),point(r,edge,high),point(-r,edge,high),0x777976,S.concrete)
        for(const d of [-r,r])b.quad(point(d,k,top),point(d,k+1,top),
          point(d,k+1,high-.236),point(d,k,low-.236),0x95978f,S.concrete)
      }
      b.quad(at(-r,level-.236),at(r,level-.236),section(r,h-.236),section(-r,h-.236),0x656a67,S.concrete)
      for(const d of [-r+.054,r-.054]){
        b.bar(at(d,level+.986),section(d,h+.986),.031,0x899490,S.steel,6)
        b.bar(at(d,level+.518),section(d,h+.518),.014,0x667071,S.steel,4)
      }
    }
    prev={at:section,level:h}
  }
}

// Retaining walls behind a raised verge. The short part over the
// lining itself ends at the soffit, never down in the train corridor.
function support(ctx,path,width,flags,tube){
  const {ix,iz,b}=ctx
  const sides=[-width*.5-(flags&8?1.95:0),width*.5+(flags&16?1.95:0)]
  const grade=tube&&tunnelGrade(tube)
  let prev
  for(let i=0;i<path.length;i++){
    const a=path[i-1],p=path[i],[nx,nz]=across(path,i)
    const row=sides.map(d=>{
      d=Math.min(d,p.edgeLimit??Infinity)
      const x=p.x+nx*d,z=p.y+nz*d
      const top=.014-p.drop
      let foot=-.12-ctx.drop(x,z)
      if(tube){
        const c=projection(tube,ix*192+x,iz*192+z)
        const apron=tube.underpass&&c.s<0?8.6:2.6
        if(c.depth>-apron&&Math.abs(c.cross)<tube.half+2.6)
          foot=Math.max(foot,.25+grade(c.s)+tube.height)
      }
      const rim=(lift,offset)=>[x+nx*offset*Math.sign(d),top+lift,z+nz*offset*Math.sign(d)]
      return [rim(0,0),[x,Math.min(top-.037,foot),z],rim]
    })
    if(prev&&(p.fixedDrop||a.fixedDrop)){
      for(let j=0;j<2;j++){
        const [l,h,from]=prev[j],[k,e,to]=row[j]
        b.quad(l,h,e,k,(i>>1)%2?0x858379:0x817f75,S.concrete)
        if(!tube||Math.min(l[1]-h[1],k[1]-e[1])<.46)continue
        // Pale concrete coping and narrow recessed panel joints.
        b.quad(from(.065,-.075),from(.065,.083),to(.065,.083),to(.065,-.075),0xbbbaaf,S.concrete)
        b.quad(from(.065,.083),from(-.133,.083),to(-.133,.083),to(.065,.083),0x9e9d94,S.concrete)
        if(i%3===0){
          const u=from(-.131,.015),v=from(h[1]-l[1],.015)
          b.bar(u,v,.018,0x5b5d57,S.concrete,4)
        }
      }
      b.quad(prev[0][0],prev[1][0],row[1][0],row[0][0],0x6a6862,S.concrete)
    }
    prev=row
  }
}

function overPortal(ctx,path,kind,width,flags,{tube,stairs,limit}){
  const grade=tunnelGrade(tube)
  const margin=width*.5+(flags&24?2.45:.66)
  const ground=path.map(p=>11.3-p.drop)
  const fixed=[]
  const level=path.map((p,i)=>{
    const x=ctx.ix*192+p.x,z=ctx.iz*192+p.y
    const q=projection(tube,x,z)
    // At Wörth the shared cycle path runs beside the open cut for
    // 48 m. Its mapped centre is only 2.75 m from the running rail.
    // Reduce its assumed width on that side only, clear of the train.
    if(tube.underpass==='Wörth'&&kind===36&&width>2&&q.s>tube.length-2&&q.cross>0)
      p.edgeLimit=1.3-.89*clamp((2-q.depth)/5,0,1)*clamp((56+q.depth)/19,0,1)
    const roof=11.5+grade(q.s)+tube.height+(tube.underpass?.637:1.93)
    // OSM junctions shared by a crossing and a short spur. Pin both
    // branches at the same elevation, including where a way ends on the
    // flank of the cutting, beyond the actual width of the railway.
    const at=(u,v)=>Math.abs(x-u)<.08&&Math.abs(z-v)<.08
    if(at(-2959.44,35421.5))fixed.push([i,roof-.15])
    else if(at(-3807.44,40380.31))fixed.push([i,roof-1.11])
    else if(at(-3825.06,40388.63))fixed.push([i,roof-.23])
    else if(at(-10707.62,-5805.62))fixed.push([i,roof])
    else if(at(-3001.62,35577.38)||at(-2983.81,35571.75))fixed.push([i,ground[i]])
    else if(q.depth<-.4||Math.abs(q.cross)>tube.half+margin)return -Infinity
    else return roof
    return fixed.at(-1)[1]
  })
  // Continue the road into both approaches, retaining the original
  // sampling points used by lane markings, traffic and tile boundaries.
  const slope=limit??(kind===38?.245:tube.underpass?.155:kind<=33?.077:kind===34?.119:.164)
  // Use neighbouring undisturbed heights to carry the road across a
  // narrow trench, even when both ridge lines exceed the minimum cover.
  if(!fixed.length&&!stairs){
    const crossing=level.map(Number.isFinite)
    for(let i=0;i<level.length;i++)if(crossing[i]){
      for(const d of [-1,1]){
        let dist=0
        for(let j=i+d;j>=0&&j<path.length;j+=d){
          dist+=path[j-d].distanceTo(path[j])
          if(dist>26)break
          level[j]=Math.max(level[j],ground[j])
        }
      }
    }
  }
  for(let i=1;i<path.length;i++)level[i]=Math.max(level[i],level[i-1]-slope*path[i].distanceTo(path[i-1]))
  for(let i=path.length-2;i>=0;i--)level[i]=Math.max(level[i],level[i+1]-slope*path[i].distanceTo(path[i+1]))
  if(stairs){
    let length=0
    const chain=path.map((p,i)=>length+=i?p.distanceTo(path[i-1]):0)
    const low=ground[0],high=level.at(-1)
    // The Wörth flight reaches a flat landing before crossing the
    // portal wall. Its final metres lie directly on the roof slab.
    const run=length>8?length-2.16:length
    for(let i=0;i<level.length;i++)level[i]=low+(high-low)*Math.min(1,chain[i]/run)
  }
  for(const [at,y]of fixed){
    const change=y-level[at]
    for(let i=0;i<level.length;i++)
      level[i]+=change*Math.max(0,1-path[at].distanceTo(path[i])/8)
  }
  for(let i=0;i<path.length;i++){
    const p=path[i]
    if(level[i]>11.3-p.drop)fix(p,level[i])
  }
  if(stairs)stairFlight(ctx,path,width)
  else support(ctx,path,width,flags,tube)
}

// The two three-lane B10 carriageways, cycle tracks and perimeter fences
// share the road bridge's vertical curve. The streets below do not.
function maxauRoad(ctx,path,kind,width,elevated){
  if(kind!==32&&kind!==36&&kind!==41)return
  const a=path[0],p=path.at(-1),d=p.distanceTo(a)
  const f=rhine.frame(0)
  const along=d?Math.abs((p.x-a.x)*f.b-(p.y-a.y)*f.c)/d:0
  const steps=kind===36&&near(path,-6758.12-ctx.ix*192,-3745.89-ctx.iz*192)
  let raised=false
  const grade=bridgeGrade(maxau)
  // The maintenance stairs on the Maximiliansau side turn twice below
  // the cycle path. Only their upper landing belongs to the B10 deck.
  if(kind===36&&width<2&&near(path,-7074.75-ctx.ix*192,-3809.75-ctx.iz*192)){
    const end=11.3-p.drop,top=11.3+grade.at(0)
    let length=0
    const chain=path.map((v,i)=>length+=i?v.distanceTo(path[i-1]):0)
    for(let i=0;i<path.length;i++)fix(path[i],length<6?top:top+(end-top)*chain[i]/length)
    stairFlight(ctx,path,width)
    return
  }
  if(!elevated&&!steps&&along<.69)return
  for(const p of path){
    const x=ctx.ix*192+p.x,z=ctx.iz*192+p.y
    const {s,cross}=rhine.project(x,z),off=Math.abs(cross)
    if(s< -350||s>396||off>30)continue
    if(!elevated){
      if(kind===32&&(off>15||width<9))continue
      if(kind===41&&(off<13||off>29))continue
      if(kind===36&&!steps&&!(s< -176&&cross< -14&&cross> -24||
        s>298&&off>13.5&&width>2.3||s< -34&&s> -85&&cross>23&&width>2.3))continue
    }
    const at=rhine.sample(s)
    const centre=grade.height(...at)
    let target=11.3+centre
    if(s< -178)target-=(-178-s)*(kind===36?.122:.0675)
    if(s>314)target-=(s-314)*.031
    if(s>314&&cross< -22)target-=(off-22)*.301+Math.max(0,off-25.7)*.49
    if(cross>20&&s<0)target-=Math.min(2.26,(cross-20)*.231)
    if(kind===41)target+=.075
    if(kind===36&&s>=4&&s<=298)target+=.095
    if(s< -178||s>314||cross>20&&s<0){
      if(target<=11.3-p.drop)continue
    }
    fix(p,target)
    raised=true
  }
  if(raised&&!elevated&&kind!==41&&!steps)support(ctx,path,width,0)
}

function heilbronnRoad(ctx,path,kind,elevated){
  const grade=bridgeGrade(neckar)
  if(!elevated&&(kind===33||kind===36)){
    // Both banks of the Neckar share the road/tram deck. The street
    // profile follows the scan again beyond the expansion joints.
    for(const [u,v]of [[59672.75,-15315.31],[59668.5,-15326.625],
                      [59769.8125,-15297],[59771.8125,-15306.875]]){
      if(!near(path,u-ctx.ix*192,v-ctx.iz*192))continue
      for(const p of path){
        const x=ctx.ix*192+p.x,z=ctx.iz*192+p.y
        const t=Math.max(0,1-Math.hypot(x-u,z-v)/6)
        if(t>0)fix(p,11.3-p.drop+t*(11.38+grade.height(x,z)-11.3+p.drop))
      }
      return
    }
  }
  if(kind===33&&elevated){
    for(const p of path){
      const q=neckar.project(ctx.ix*192+p.x,ctx.iz*192+p.y)
      if(q.depth>=-3&&Math.abs(q.cross)<8)fix(p,11.38+grade.at(q.s))
    }
  }
  if(kind!==36)return
  for(const {points}of neckar.quay.stairs){
    const [x,z]=points.at(-1)
    if(!near(path,x-ctx.ix*192,z-ctx.iz*192))continue
    for(const p of path)fix(p,11.427+grade.height(ctx.ix*192+p.x,ctx.iz*192+p.y))
    return
  }
}

export function fitRoadProfile(ctx,path,kind,width,flags,elevated){
  const {ix,iz}=ctx
  if(!elevated)fitRoadEntrance(ctx,path,kind,width,stairFlight)
  if(ctx.drop&&!elevated&&kind>=35&&kind<=38)levelCrossing(ix,iz,path)
  if(!elevated&&kind>=35&&kind<=38)fitUpperWalk(ctx,path,width)
  if(kind===42)fitUpperWalk(ctx,path,.18,true)
  if(ix>=-40&&ix<=-35&&iz>=-21&&iz<=-20)maxauRoad(ctx,path,kind,width,elevated)
  else if((ix===310||ix===311)&&iz===-80)heilbronnRoad(ctx,path,kind,elevated)
  else{
    const list=markers.get(ix*65536+iz)
    if(!list)return
    for(const marker of list)if(kind===marker.kind&&near(path,marker.x,marker.z)){
      overPortal(ctx,path,kind,width,flags,marker)
      break
    }
  }
}
