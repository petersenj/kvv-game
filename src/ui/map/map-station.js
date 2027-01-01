// Plan view of the same metre grid as the driving scene. Keep these functions
// independent of the canvas and of any already loaded 3D meshes.
import berths from '../../data/berths.json' with {type:'json'}
import {normalizeRef,surveyedRef} from '../../network/berths.js'
import { Track } from '../../track/track.js'
import {makeService} from '../../network/network.js'
import {alignedSurvey,boardingEdge,faceDimensions} from '../../stations/regional/regional-platforms-data.js'
import {stationProfiles} from '../../stations/tram/station-profile.js'
import {tramDimensions} from '../../stations/tram/station-dimensions.js'
import {counterpart} from '../../track/counterpart.js'
import {fromPlan,localZ,plazaSurvey,toPlan} from '../../stations/hbf/plaza-survey.js'
import {plazaSections,plazaOutline,plazaRaised,plazaHalfPlate,plazaRamp} from '../../stations/hbf/plaza-platforms.js'
import {tunnelPlan,half,bayRear} from '../../stations/tunnel/station-tunnel-plan.js'
import {marketRoutes,armPoint,gateDistance} from '../../stations/tunnel/market-layout.js'
import {baySide,bayEnd,joint,turnout,crossing} from '../../track/pyramid.js'
import {regionalVehicle,vehicleLength} from '../../vehicles/vehicle-layout.js'
import {stopTarget} from '../../simulation/boarding.js'
import {getRailGraph,railTileSize} from '../../network/sidetracks-graph.js'
import {stationAccess} from './map-access.js'

const point=(f,x=0)=>[f.x+x*f.c,f.z+x*f.b]
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const span=(a,b,project,step=2)=>{
  const n=Math.max(1,Math.ceil(Math.abs(b-a)/step))
  return Array.from({length:n+1},(_,i)=>project(a+(b-a)*i/n))
}
function offset(points,side){
  return points.map(([x,z],i)=>{
    const a=points[i-1]||points[i],b=points[i+1]||points[i]
    const w=side/(distance(a,b)||1)
    return [x-(b[1]-a[1])*w,z+(b[0]-a[0])*w]
  })
}
const refKey=ref=>String(ref||'')
const section=(ref,points)=>({ref:refKey(ref),points})
function deck(plan,ring,edges,active=false){
  plan.platforms.push({ring,edges,active})
}
function rail(plan,points,ref=''){
  plan.rails.push(points)
  if(ref)plan.tracks.push(section(ref,points))
}

// On mainline stations a single island often has two track numbers and a
// single number can span several islands. The boarding survey gives the
// actual *track* next to each face, including platforms without a number.
function regional(plan,track,stop,record){
  const [ox,oz]=record.origin
  const toWorld=([x,z])=>[x+ox,z+oz]
  const normal=ref=>normalizeRef(stop.id,ref)
  const boarding=boardingEdge(track,stop)
  if(!plan.selected)plan.selected=normal(boarding?.ref)
  plan.dimensions=faceDimensions(boarding)
  for(const p of record.platforms){
    const ring=p.outline.map(toWorld)
    const edges=p.edges.map(([i,ref])=>section(normal(ref),[ring[i],ring[(i+1)%ring.length]]))
    deck(plan,ring,edges,p===boarding?.platform)
    for(const [x,z,u,v,width] of p.stairs||[]){
      const a=toWorld([x,z]),b=toWorld([u,v])
      if(width>0&&distance(a,b)>1)plan.stairs.push([...offset([a,b],-width/2),...offset([b,a],-width/2)])
    }
    for(const [x,z,w,l] of p.lifts||[]){
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
      plan.lifts.push([[-w,-l],[w,-l],[w,l],[-w,l]].map(([u,v])=>
        toWorld([x+.5*(c*u+s*v),z+.5*(c*v-s*u)])))
    }
  }
  for(const [raw,points] of berths[stop.id]||[]){
    const ref=surveyedRef(stop.id,points[Math.floor(points.length/2)],raw)
    if(ref)plan.tracks.push(section(ref,points))
  }
}

function forecourt(plan){
  for(const ref of Object.keys(plazaSurvey.platforms)){
    const ring=plazaOutline(ref),rows=plazaSections(ref)
    const face=rows.filter(([,a,b])=>Math.abs(a-b)>.72).map(([x,z])=>fromPlan([x,z]))
    plan.rails.push(plazaSurvey.tracks[ref].map(fromPlan))
    deck(plan,ring.map(fromPlan),[section(ref,face)],ref===plan.selected)
    const center=plazaRaised[ref]
    if(center){
      for(const d of [-1,1]){
        const [u,a,b]=rows.find(([u])=>u===center+d*(plazaHalfPlate+plazaRamp))
        const [v,c,e]=rows.find(([u])=>u===center+d*plazaHalfPlate)
        plan.ramps.push([[u,a],[v,c],[v,e],[u,b]].map(fromPlan))
      }
    }
    const path=span(rows[0][0],rows.at(-1)[0],u=>fromPlan([u,localZ(ref,u)]))
    plan.tracks.push(section(ref,path))
  }
  for(const roof of plazaSurvey.roofs)plan.roofs.push(roof.map(fromPlan))
}

// The Z coordinate in stationProfiles is a distance behind the cab. The
// separation of the two rails changes around islands and terminal loops.
// Use the same variable cross sections as stationFrame and surfacePlatform.
function surface(plan,track,stop){
  const profiles=stationProfiles(track,stop,regionalVehicle(track.route))
  if(!stop.counterpart)plan.dimensions=tramDimensions(stop,plan.selected||stop.platformCode||profiles.active.ref)
  for(const p of profiles.platforms){
    const {dir,edge,outer,minZ,maxZ}=p
    const end=p.signOnly?maxZ:maxZ+p.backRamp
    const start=p.signOnly?minZ:minZ-p.frontRamp
    const at=(z,r)=>{
      const f=track.frame(stop.pos-z)
      // A platform can taper to its kerb before the last doors.
      let x=p.at(p.depth&&r>edge?Math.min(r,edge+p.depth(z)):r)
      if(p.fit)x=p.fit(x,z)
      if(profiles.separation && x<-profiles.separation*.5)x+=profiles.separation-2*f.offset
      return point(f,x)
    }
    const line=(r,a=start,b=end)=>span(a,b,z=>at(z,r))
    const near=line(edge),far=line(outer)
    const ref=refKey(p.ref||p.active&&stop.platformCode)
    const active=p.active&&!stop.counterpart
    const edges=[]
    function side(name,r,sign,a=minZ,b=maxZ){
      const path=line(r,a,b)
      edges.push(section(name,path))
      if(name)plan.tracks.push(section(name,offset(path,sign*edge)))
    }
    if(p.extra?.ref&&p.extra.ref!==ref){
      const joint=Math.max(minZ,Math.min(maxZ,(p.centre+p.extra.along)*.5))
      const extraFirst=p.extra.along<p.centre
      side(extraFirst?p.extra.ref:ref,edge,dir,minZ,joint)
      side(extraFirst?ref:p.extra.ref,edge,dir,joint,maxZ)
    }else side(ref,edge,dir)
    if(p.island)side(p.farRef,outer,-dir)
    if(!p.signOnly)deck(plan,near.concat(far.reverse()),edges,active)
    else if(!p.kerb)plan.poles.push(at(p.centre,p.poleX??edge))
    for(const {z,length,depth,back} of p.roofs){
      const a=z-length*.5,b=z+length*.5
      plan.roofs.push(line(back,a,b).concat(line(back-depth,b,a)))
    }
  }
  for(const line of profiles.active.crossovers?.lines||[])plan.rails.push(line)
  for(const {points,a,b} of profiles.active.street?.links||[]){
    plan.rails.push(points)
    if(a)plan.fit.push(points[0])
    if(b)plan.fit.push(points.at(-1))
  }
}

function tunnel(plan,track,stop,primary=true){
  const layout=tunnelPlan(track,stop,stationProfiles(track,stop,regionalVehicle(track.route)))
  for(const s of layout.sides){
    const at=(d,r=0)=>point(track.frame(stop.pos-layout.z(d)),s.at(r))
    const through=s.bay?'4':stop.id==='py'?'3':s.profile.ref
    const end=s.bay?s.bayEdge:s.wall
    const edges=[section(through,[at(-half,s.edge),at(half,s.edge)])]
    if(s.bay)edges.push(section('5',[at(-38.2,end),at(bayEnd,end)]))
    const south=s.bay?[at(half,s.wall),at(bayEnd,s.wall),at(bayEnd,end)]:[at(half,end)]
    const north=s.bay?[at(bayRear,end),at(bayRear,s.wall),at(-half,s.wall)]:[at(-half,end)]
    const ring=[at(-half,s.edge),at(half,s.edge),...south,...north]
    deck(plan,ring,edges,primary&&edges.some(e=>e.ref===plan.selected))
    if(primary)plan.fit.push(...ring)
    for(const {d,rise,lanes,inside,run,drift} of s.flights){
      let r=inside
      for(const lane of lanes){
        const w=lane==='e'?1.38:2.49,to=d+rise*run
        plan.stairs.push([at(d,r),at(to,r+drift),at(to,r+drift+w),at(d,r+w)])
        r+=w
      }
    }
    for(const [d,r] of s.lifts)plan.lifts.push([at(d-1.18,r-1.1),at(d+1.18,r-1.1),
      at(d+1.18,r+1.1),at(d-1.18,r+1.1)])
    const path=[at(-half),at(half)]
    rail(plan,path,through)
    if(s.bay){
      const bay=span(-38.2,joint,d=>at(d,turnout(d)*baySide),1)
      plan.rails.push(bay)
      if(primary)plan.fit.push(bay.at(-1))
      plan.tracks.push(section('5',[bay[0],at(bayEnd,baySide)]))
      plan.buffers.push(bay.slice(0,2))
      const cross=span(158,198,d=>at(d,-crossing(d)*3.75),1)
      plan.rails.push(cross)
      plan.switches.push(bay.at(-1),cross[0],cross.at(-1))
    }
  }
}

// The tunnel junction is separate from the street rail graph. Display all
// three arms of the wye even when the chosen line only passes through two.
function market(plan){
  for(const route of marketRoutes){
    for(const side of [-1.875,1.875])rail(plan,offset(route.points,side))
  }
  for(const id of ['ka','kr','py']){
    const d=gateDistance(id)
    for(const side of [-1.875,1.875]){
      const p=armPoint(id,d,side)
      plan.switches.push(p)
      plan.fit.push(p)
      if(id==='kr')rail(plan,[p,armPoint(id,-half,side)])
    }
  }
  // The neighbouring hall has its own direction, platform numbers and lifts.
  const key=plan.id==='ka'?'py':'ka'
  const service=key==='py'?makeService(['et','py','kr'],'S4',1):makeService(['eu','ka','kr'],'1',1)
  const track=new Track(service),stop=service.stops[1]
  tunnel(plan,track,stop,false)
  for(const s of [0,-3.75])rail(plan,span(-410,-65,d=>point(track.frame(stop.pos+d),s)))
}

export function stationDiagram(id,{service,selected,refs=[],onTrack}){
  const stop=service?.stops[service.first]
  if(!stop||stop.id!==id)return
  const trainTrack=new Track(service),track=trainTrack.bayMain||trainTrack
  const p=stop.pos
  const plan={id,refs:refs.map(String),selected:refKey(selected),onTrack,underground:!stop.surface,
    access:stop.surface?[]:stationAccess(id),
    rails:[],switches:[],buffers:[],platforms:[],stairs:[],ramps:[],lifts:[],roofs:[],poles:[],tracks:[],fit:[]}
  const station=alignedSurvey(track,stop)
  if(id==='k89')forecourt(plan)
  else if(station)regional(plan,track,stop,station)
  else if(!stop.surface){
    tunnel(plan,track,stop)
    if(id==='py'||id==='ka')market(plan)
  }else if(!stop.technical){
    surface(plan,track,stop)
    const other=counterpart(track,stop)
    if(other)surface(plan,other.track,other.stop)
  }
  const along=d=>{
    const pos=point(trainTrack.frame(p+d))
    // The forecourt has its own surveyed rails, including the western fan.
    // A tangent beyond a terminating service belongs to the camera only.
    if(id==='k89'){
      const [u,v]=toPlan(pos)
      if(u>-116&&u<89&&Math.abs(localZ(plan.selected,u)-v)<3)
        return fromPlan([u,localZ(plan.selected,u)])
    }
    return pos
  }
  const length=vehicleLength(service),target=stopTarget(trainTrack,stop)-p
  plan.train=span(target-length,target,along,1.5)
  plan.nose=along(target)
  const middle=along(target-length*.5)
  plan.origin=middle
  const a=along(target-36),b=plan.nose
  const bearing=Math.atan2(b[1]-a[1],b[0]-a[0])
  plan.angle=bearing-Math.PI*Math.floor((bearing+Math.PI*.5)/Math.PI)
  // Limit the highlighted route to the next stop or the real rail end.
  // Never run the coloured route behind the buffer at Marktplatz.
  const from=Math.max(track.begin-p,-780)
  const to=Math.min(track.finish-p,780,service.stops[service.first+1].pos-p)
  plan.route=span(target,to,along)
  if(!plan.underground){
    if(id!=='k89')rail(plan,span(from,to,along))
    if(!stop.single||stop.id==='k18'){
      let partner=[]
      for(let d=Math.ceil(from);d<=to;d+=2){
        const f=track.frame(p+d)
        if(f.offset>.05)partner.push(point(f,-2*f.offset))
        else if(partner.length){if(partner.length>1)rail(plan,partner);partner=[]}
      }
      if(partner.length>1)rail(plan,partner)
    }
  }else{
    // Do not continue a dummy approach past a portal where the other
    // tracks in the chamber are already supplied by marketRoutes.
    let lo=from,hi=Math.min(track.finish-p,780)
    if(id==='ka'||id==='py'){
      const f=track.frame(p)
      const plus=id==='ka'?f.b>0:f.c>0
      if(plus)hi=41
      else lo=-65
    }
    for(const x of [0,-3.75])rail(plan,span(lo,hi,d=>point(track.frame(p+d),x)))
  }
  if(!plan.underground)plan.fit.push(...plan.platforms.flatMap(s=>s.ring))
  plan.fit.push(...plan.train,along(Math.min(to,target+27)))
  if(!plan.platforms.length)plan.fit.push(along(-60),along(Math.min(to,58)))
  if(stop.bay)plan.fit.push(along(92))
  // Schopfloch has numbered switch paths but no refs on the island. Read
  // each available path from the simulator without guessing which side.
  for(const ref of new Set([...plan.refs,plan.selected])){
    if(!ref||plan.tracks.some(t=>t.ref===ref))continue
    if(service.rail&&ref!==plan.selected)continue
    let path=along,position=target
    if(ref!==plan.selected){
      const {ids,key,first,reverse,selected,patterns,vehicle}=service
      const route=makeService(ids,key,first,reverse,{...selected,[first]:ref},patterns,vehicle)
      const alternate=new Track(route)
      path=d=>point(alternate.frame(route.stops[first].pos+d))
      position=stopTarget(alternate,route.stops[first])-route.stops[first].pos
    }
    plan.tracks.push(section(ref,span(position-37,position+12,path)))
  }
  return plan
}

// Query only tiles within the rotated viewport. A crossing of polylines
// alone is not a switch. Respect the surveyed switch and buffer flags at
// the two ends of each graph edge, even if a tile splits the line in two.
export function nearbyRails(x,z,rx,rz){
  const g=getRailGraph(),tile=v=>Math.floor(v/railTileSize)
  const rails=[],buffers=[],switches=new Map()
  for(let i=tile(x-rx-16);i<=tile(x+rx+16);i++){
    for(let j=tile(z-rz-16);j<=tile(z+rz+16);j++){
      for(const {edge,first,last} of g.ranges(i,j)||[]){
        const {points,flags,from,to}=edge
        rails.push(points.slice(first,last+1))
        if(!first){
          if(flags&256)switches.set(from,points[0])
          if(flags&64)buffers.push(points.slice(0,2))
        }
        if(last===points.length-1){
          if(flags&512)switches.set(to,points.at(-1))
          if(flags&128)buffers.push(points.slice(-2).reverse())
        }
      }
    }
  }
  return {rails,buffers,switches:[...switches.values()]}
}
