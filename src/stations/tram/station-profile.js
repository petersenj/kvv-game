import { kronenLayout } from './station-kronenplatz.js'
import { friedrichstalLayout } from './station-friedrichstal.js'
import { rheinbergLayout,rheinbergRow } from './station-rheinberg.js'
import { streetProfiles } from './station-street.js'
import { tivoliLayout } from './station-tivoli.js'
import { weinbrennerLinks } from './station-weinbrenner.js'
import { junctionFan } from '../station-fans.js'
import { mappedPlatforms } from './station-data.js'
import { surveyedFace,waldstadtPlatforms } from './station-renewals.js'
import { hasRegionalPlatforms } from '../regional/regional-platforms-data.js'
import { platformWalls,albtalColumns } from '../station-frontages.js'
import { frontageWidth } from '../station-clearance.js'
import { albtalProfiles,albtalSpans } from './station-albtal.js'
import { yorckProfiles } from './station-yorck.js'
import { terminalSiding,turmbergProfiles } from './station-siding.js'
import { crossoverSite } from './station-crossovers.js'
import { platformWall } from './station-wall.js'
import { trackWallNear } from '../../world/track-walls-data.js'
import { pyramidWall } from '../tunnel/station-tunnel-plan.js'
import { biomeAt } from '../../network/network.js'
import { tramStopBoards } from '../../data/tram-stop-boards.js'
import { ebertstrasseLayout } from './station-ebertstrasse.js'
import { poststrasseLayout } from './station-poststrasse.js'
import { reliefDrop } from '../../world/terrain/relief.js'
import { streetDrop } from '../../network/street-rails.js'
import { clamp, smooth } from '../../shared/math.js'

// Trains stop at a mapped position well ahead of the anchor here. Moving the
// platform under the anchor would pull it away from the crossing at its end.
const mappedEnds=new Set(['k11'])
// OSM grass areas intersect the mapped tram alignment at these stops.
const lawnStops=new Set(['au','go','k13','k203','k204','k205','k206','k238','k239','k240','k3017','k310','k313','k314','k4494','k4495','k5','k5003','k621','k6218','k622','k623','k624','k626','k64','k65','k7003','k71','k8'])
const stairsByStop={du:[-19,36],kr:[-27,49],ka:[-15,37],eu:[-25,40],py:[-22,34],et:[-24,45],ko:[-15,38]}
const [,grashofEndX,grashofEndZ]=tramStopBoards.find(row=>row[0]===1627140145)
// Endpoints of the raised platform edges in OSM; Kronenplatz is estimated
// from its separate low-floor and regional stop positions.
const tunnelSections={
  du:[[[1333.831,-625.906],[1352.692,-622.009]],[[1406.430,-599.134],[1426.313,-595.024]]],
  kr:[[[838,-663.9],[851,-663.2]],[[918,-655.0],[931,-654.0]]],
  ka:[[[267.53,-707.65],[280.92,-706.54]],[[340.95,-694.29],[358.55,-692.84]]],
  eu:[[[-330.17,-752.36],[-320.39,-751.60]],[[-261.90,-741.10],[-248.02,-740.02]]],
  py:[[[391.96,-567.44],[392.09,-585.06]],[[399.87,-647.14],[399.80,-635.23]]],
  et:[[[371.27,-200.76],[370.10,-186.04]],[[384.50,-284.42],[383.26,-269.49]]],
  ko:[[[341.63,142.09],[342.69,126.96]],[[354.18,52.81],[355.76,30.31]]]
}
const flatRoofs=new Set(['k61e','k71','k621','k622','k7n','k237','k238','k239','k240','08121:23','08121:24'])
const plainPaving=new Set(['k61e','k71','k503','k504','k505','k237','k238','k239','k240','08121:23','08121:24'])
// The mapped outline includes the sloping ends. Behind them the turnouts of
// the junctions begin, so no ramp may be added outside the outline.
const outlinedRamps=new Set(['k61','k62']),outlinedRamp=6.2
// The northern tips of the northbound platforms swing away from the straight
// rail and leave room for the track turning east. [platform, shift, length].
// The tram halts beside the pavement. OSM maps a sign or a line along the
// kerb here, not the outline of a platform.
const kerbStops=new Set(['k16','k304','k505'])
const bentTips={k61:['3',.6,10.5],k62:['3',.95,14]}
// Platform 1 at Hirtenweg is raised only behind the switch of the turning loop.
// Ahead of it the loop crosses the paving at street level. Ends of the raised
// part on the middle line, read from the aerial photo DOP20, LGL
// Baden-Württemberg, dl-de/by-2-0.
const raisedPart={k403:['1',[2985.1,-1529.2],[2957,-1505.2]]}
const site=stop=>stop.id.replace(/^(k\d+)[wens]$/,'$1')

// Project the platform centre onto the curved alignment. A tangent at the
// stopping point can be on a different street at a junction or a loop.
function locate(track,stop,x,z) {
  let along=0,dist=Infinity
  const point=d=>{
    const f=track.frame(stop.pos-d)
    const gap=f.offset??track.railOffset?.(stop.pos-d)??1.875
    const u=x-f.x+gap*f.c,v=z-f.z+gap*f.b
    return {f,gap,u,v}
  }
  for(let d=-144;d<=144;d+=12){
    const {u,v}=point(d)
    const r=u*u+v*v
    if(r<dist){dist=r;along=d}
  }
  for(let i=0;i<4;i++){
    const {f,u,v}=point(along)
    const step=v*f.c-u*f.b
    if(Math.abs(step)<.01)break
    along=clamp(along+step,-148,148)
  }
  const {f,gap,u,v}=point(along)
  return {f,gap,along,lateral:u*f.c+v*f.b}
}

function candidates(track,stop) {
  const list=waldstadtPlatforms[stop.id]||mappedPlatforms[stop.id]||mappedPlatforms[site(stop)]||[]
  return list.map(row=>{
    const [x,z,bearing,length,width,cm,raised,flags,ref='',shelters=[],machines=[],displays=[],crossings=[],stairs=[],lifts=[],benches=[],detail={}]=row
    const {f,gap,along,lateral}=locate(track,stop,x,z)
    const a=bearing*Math.PI/180
    const dot=Math.cos(a)*f.b-Math.sin(a)*f.c
    const sign=dot>0?-1:1
    return {...detail,x,z,length,width,cm,raised,flags,ref,shelters,machines,displays,crossings,stairs,lifts,benches,dot,
      lateral,along,sign,gap,score:62*(1-Math.abs(dot))+Math.max(0,Math.abs(along)-length*.5)*.51+(flags&512?12:0)}
  })
}

function sideProfile(track,stop,dir,row,regional,biome,separation,active,siding=null) {
  row=surveyedFace(stop,row,active)
  const prev=track.route.stops[stop.index-1],next=track.route.stops[stop.index+1]
  const surface=stop.surface,island=!!stop.island
  const flags=row?.flags||0
  const point=!!(flags&2048)
  // Kirchplatz has a bus stop pole facing the shelter across one track.
  // Only the active side gets a boardable edge.
  const kerb=stop.id==='k304'&&!active&&point
  const signOnly=kerbStops.has(stop.id)
  const railway=stop.id==='k802'
  // Only the boarding side needs the full door envelope at ±7 m stopping
  // tolerance. Opposite platforms can be staggered across an intersection.
  const length=surface?clamp(row?.length||(point?48:regional?79:61),active&&!row?.extra&&!row?.outlined?48:32,136):106
  const centre=row?.along??11
  // Share the space between neighbouring stops and leave both ramp ends clear.
  const reach=stop.id==='k4494'?196:149
  const front=next&&!next.technical?Math.min(reach,(next.pos-stop.pos)*.5-8.5):reach
  const rear=prev&&!prev.technical?Math.min(reach,(stop.pos-prev.pos)*.5-8.5):reach
  let extra=row?.extra
  const z0=!surface?12:extra||mappedEnds.has(stop.id)?centre:active?clamp(centre,40.5-length*.5,length*.5-7.5):
    clamp(centre,Math.min(length*.5,front)-front,rear-Math.min(length*.5,rear))
  let minZ=Math.max(-front,Math.min(z0-length*.5,extra?extra.along-extra.length*.5:Infinity))
  let maxZ=Math.min(rear,Math.max(z0+length*.5,extra?extra.along+extra.length*.5:-Infinity))
  if(active&&extra){
    minZ=Math.min(-7.5,minZ)
    maxZ=Math.max(40.5,maxZ)
  }
  if((outlinedRamps.has(stop.id)||row?.outlined)&&row){
    minZ=Math.min(centre-length*.5,extra?extra.along-extra.length*.5:Infinity)+(row.outlined||outlinedRamp)
    maxZ=Math.max(centre+length*.5,extra?extra.along+extra.length*.5:-Infinity)-(row.outlined||outlinedRamp)
  }
  // Doors also open along the flush part.
  let boarding
  if(raisedPart[stop.id]?.[0]===row?.ref&&row){
    const [a,b]=raisedPart[stop.id].slice(1).map(p=>locate(track,stop,...p).along).sort((a,b)=>a-b)
    boarding={minZ:Math.min(centre-length*.5,a),maxZ:Math.max(centre+length*.5,b)}
    minZ=a;maxZ=b
  }
  if(stop.id==='k37w'&&row){
    // Retain the machines and bins at the outer ends of Kaiserstraße.
    minZ=Math.max(-front,Math.min(minZ,centre-length*.5))
    maxZ=Math.min(rear,Math.max(maxZ,centre+length*.5))
  }
  if(stop.id==='k41'&&row?.ref==='2'){
    // At Yorckstraße the survey already includes the west ramp to the
    // crossing. Stop it ahead of the points instead of extending past it.
    if(dir===1)maxZ=Math.min(maxZ,42.8)
    else minZ=Math.max(minZ,-42.8)
  }
  if(stop.id==='mu'&&stop.north&&['3','4'].includes(row?.ref)){
    const end=locate(track,stop,grashofEndX/100,grashofEndZ/100).along
    if(end<centre)minZ=Math.max(-front,Math.min(minZ,end-1))
    else maxZ=Math.min(rear,Math.max(maxZ,end+1))
  }
  if(row?.apron){
    // At a staggered stop the shelter can be beyond the ends of the train.
    // Retain its surveyed centre, including the paved approach on both ends.
    for(const [offset,len] of row.shelters){
      const z=centre+offset*row.sign
      minZ=Math.max(-front,Math.min(minZ,z-len*.5-2.85))
      maxZ=Math.min(rear,Math.max(maxZ,z+len*.5+2.85))
    }
  }
  const edge=surface?1.425:1.382
  if(siding){
    separation=siding.offset(0)
    if(stop.id==='k4500')maxZ=Math.min(maxZ,siding.last-2)
  }
  const measured=2*(dir*(row?.lateral||0)-(siding?separation:row?.gap||0)-edge)
  const width=stop.id==='k18'&&stop.loop&&row?.ref==='2'?1.24:
    island?Math.max(1.58,2*track.railOffset(stop.pos)-2*edge):
    surface?clamp(row?.width||(point?1.82:measured>1.3&&measured<3.6?measured:regional?3.14:2.56),1.58,4.62):6.26
  const outer=edge+width
  const at=x=>dir===1?x:-separation-x
  // On the 30–40 metre stops the outer doors may line up with a ramp.
  // Preserve the full door envelope without lengthening the high kerb.
  const short=row?.listedLength<48&&!extra
  const lipStart=short?centre-row.listedLength*.5:minZ
  const lipEnd=short?centre+row.listedLength*.5:maxZ
  const hall=stop.id==='k1201'
  const columns=hall?albtalColumns.map(([x,z])=>locate(track,stop,x,z))
    .filter(p=>p.lateral*dir-p.gap>edge-.45&&p.lateral*dir-p.gap<outer+.45)
    .map(p=>p.along):[]
  const limit=surface&&frontageWidth(track,stop,platformWalls[stop.id],dir,!separation,edge,width,minZ,maxZ,siding?.offset)
  const clear=(z,r=0)=>{
    if(short&&(z-r<lipStart||z+r>lipEnd))return false
    if(row?.splitPath!=null&&Math.abs(z-row.splitPath)<r+9.57)return false
    if(columns.some(a=>Math.abs(a-z)<r+.54))return false
    if(!limit)return true
    for(let d=-r;d<=r;d+=.5)if(limit(z+d)<width-.12)return false
    return true
  }
  // Avoid threading an entrance between a building and the swept train.
  // Beyond the doors shorten only the part that has no walkable width.
  if(limit&&stop.id!=='k80'){
    for(let z=minZ;z<-8;z+=.5)if(limit(z)<1.07)minZ=Math.min(-8,z+1)
    for(let z=maxZ;z>40;z-=.5)if(limit(z)<1.07)maxZ=Math.max(40,z-1)
  }
  const wall=surface&&!island&&!siding?platformWall(track,stop,dir,!separation,edge,width,minZ,maxZ,limit):null
  const shape=wall?(x,z)=>at(wall.fit(at(x),z)):island?(x,z)=>{
    const local=at(x)
    if(local<=edge)return x
    const span=Math.max(.56,2*(track.railOffset(stop.pos-z)-edge))
    return at(edge+(local-edge)*span/width)
  }:limit?(x,z)=>{
    const local=at(x)
    if(local<=edge)return x
    return at(edge+(local-edge)*Math.max(.39,limit(z))/width)
  }:null
  // The Kirchplatz roof and the facade behind it run at an angle to the
  // rails. Skew the waiting area only, preserving the straight kerb.
  const tip=bentTips[stop.id]
  const fit=siding?(x,z)=>(shape?shape(x,z):x)+separation-siding.offset(z):
    row?.bus?(x,z)=>{
      const d=(z-centre)*row.sign
      return (shape?shape(x,z):x)+dir*clamp((at(x)-edge)/width,0,1)*smooth((d-33)/3)
    }:
    row?.apron?.skew?(x,z)=>x+dir*(z-centre)*row.sign*row.apron.skew*clamp((at(x)-outer)/3,0,1):
    tip&&tip[0]===row?.ref?(x,z)=>{
      const beyond=active?minZ-outlinedRamp+tip[2]-z:z-(maxZ+outlinedRamp-tip[2])
      const t=clamp(beyond/tip[2],0,1)
      return (shape?shape(x,z):x)+dir*tip[1]*t*(2-t)*clamp((at(x)-edge)*20+1,0,1)
    }:shape
  const physicalZ=offset=>centre+offset*(row?.sign||1)
  const near=arr=>(arr||[]).map(physicalZ).filter(z=>z>minZ+3&&z<maxZ-3)
  const parts=[row,extra].filter(Boolean)
  const fixtures=key=>parts.flatMap(part=>(part[key]||[]).map(d=>part.along+d*part.sign))
    .filter((z,i,list)=>z>minZ+1&&z<maxZ-1&&!list.slice(0,i).some(d=>Math.abs(d-z)<.7))
  const fences=parts.flatMap(part=>(part.fence||[]).map(range=>
    range.map(d=>clamp(part.along+d*part.sign,minZ,maxZ)).sort((a,b)=>a-b)))
    .filter(([a,b])=>b-a>.45)
  // A wall right behind the platform takes the place of the fence.
  const walled=z=>{
    const [x,,v]=track.at(stop.pos-z,at(outer))
    return trackWallNear(x,v,2.4)
  }
  const cm=signOnly?0:row?.cm||(point?10:34)
  // Board at rail level on street stops. The shelter and pole still stand
  // on the actual pavement, which can be set back several metres.
  const base=signOnly?.07:surface?clamp(cm*.01+.07,.12,.62):.375
  const rail=signOnly&&track.frame(stop.pos)
  const sidewalk=signOnly?(row?.apron?.rise??0)-.173+streetDrop(rail.x,rail.z):undefined
  const hump=cm<=40&&(row?.raised||!surface)
  const humpLength=clamp(Math.abs(row?.raised||15),6,29)
  const sign=surface&&row?.raised?-Math.sign(row.raised*row.sign):active?1:-1
  const leading=sign===1?minZ:maxZ
  const raisedEnd=surface?leading+sign*humpLength:active?(regional?9:Math.min(leading+humpLength,-4)):Math.max(leading-humpLength,34)
  const raisedStart=active&&regional?Math.max(minZ-3,raisedEnd-humpLength):leading-sign*3
  const section=extra?Math.sign(extra.along-centre):0
  const lo=centre+section*length*.5,hi=extra?extra.along-section*extra.length*.5:0
  const transition=.5*(lo+hi),slope=Math.max(4,(hi-lo)*section)
  const extraLevel=extra?.cm ? .01*extra.cm+.07 : .62
  const splitPath=row?.splitPath
  let tunnelRaised
  if(tunnelSections[stop.id]&&row){
    const distance=points=>Math.abs(row.lateral-locate(track,stop,
      (points[0][0]+points[1][0])*.5,(points[0][1]+points[1][1])*.5).lateral)
    tunnelRaised=[...tunnelSections[stop.id]].sort((a,b)=>distance(a)-distance(b))[0]
      .map(([x,z])=>locate(track,stop,x,z).along).sort((a,b)=>a-b)
  }
  const level=z=>{
    if(tunnelRaised){
      const [a,b]=tunnelRaised
      return base+(.62-base)*smooth((z-a)*.22+.5)*smooth((b-z)*.22+.5)
    }
    if(railway){
      // Durlach 11 and 12 still have a 15 cm lip on the southwestern
      // 30 m and 38 cm on the longer northeastern part. The 34/55 cm
      // replacement and lifts are planned for 2027.
      const west=(z-centre)*row.sign+length*.5
      return .22+(base-.22)*clamp((west-28)/4,0,1)
    }
    if(short){
      const over=Math.max(lipStart-z,z-lipEnd,0)
      return base-(base-.016)*clamp(over/6.6,0,1)
    }
    if(splitPath!=null){
      // The public crossing in Starckstraße separates the 34 and 55 cm
      // faces. Each of the two ramps reaches its own surveyed platform.
      const d=(z-splitPath)*section
      const span=d<0?(splitPath-lo)*section:(hi-splitPath)*section
      return .02+((d<0?base:extraLevel)-.02)*clamp((Math.abs(d)-1.4)/Math.max(1,span-1.4),0,1)
    }
    if(extra?.within){
      // The mapped area is the raised part alone. Slopes lead up to it on
      // either side, unless it reaches the end of the platform.
      const past=Math.abs(z-extra.along)-extra.length*.5
      return base+(extraLevel-base)*smooth(1-past/4)
    }
    return base+(extra?(extraLevel-base)*smooth((z-transition)*section/slope+.5):
      hump?(.62-base)*smooth((raisedEnd-z)*sign*.22+.5)*smooth((z-raisedStart)*sign*.22+.5):0)
  }
  const ramps=signOnly?0:surface?Math.min(7.5,Math.max(level(minZ),level(maxZ))*15):1
  const ramp=(z,d)=>{
    if(stop.id==='k606')return 0
    if(short)return Math.max(.41,6.6-Math.max(lipStart-z,z-lipEnd,0))
    if(siding&&stop.id==='k4500'&&d>0)return Math.min(ramps,Math.max(0,siding.last-z))
    if(limit)for(let i=.25;i<=ramps;i+=.25)if(limit(z+i*d)<.64)return Math.max(0,i-.25)
    return ramps
  }
  const frontRamp=ramp(minZ,-1),backRamp=ramp(maxZ,1)
  const bridgeDeck=stop.id==='k606'||stop.id==='k307'
  // Sample the street at the foot of the ramp, not at the cab. The outer
  // pavement and the rail can already be on different gradients there.
  // Bridge decks have a separate walkway above the underlying terrain.
  let frontY,backY
  // The platform towards Turmberg is the edge of the square, OSM area
  // 158184813. Its surface meets the paving behind the platform.
  const square=stop.id==='k17'&&row?.z>508
  const squareAt=(x,z)=>{
    const f=track.frame(stop.pos-z)
    return 11.334-reliefDrop(f.x+x*f.c,f.z+x*f.b)-f.y
  }
  function landing(z){
    if(!surface||bridgeDeck)return -.128
    const f=track.frame(stop.pos-z)
    if(f.level==null)return -.128
    const local=at(edge+width*.5)
    const x=(fit?fit(local,z):local)+(dir===1||!separation?0:separation-2*f.offset)
    const ground=11.30-reliefDrop(f.x+x*f.c,f.z+x*f.b)
    return clamp(ground+.048-f.y,-.52,-.065+streetDrop(f.x,f.z))
  }
  const height=z=>{
    if(signOnly||stop.id==='k606')return base
    if(z<minZ)return level(minZ)+((frontY??=landing(minZ-frontRamp))-level(minZ))*clamp((minZ-z)/frontRamp,0,1)
    if(z>maxZ)return level(maxZ)+((backY??=landing(maxZ+backRamp))-level(maxZ))*clamp((z-maxZ)/backRamp,0,1)
    return level(z)
  }
  const crossings=island||railway||square?[]:fixtures('crossings').filter(z=>z>minZ+2&&z<maxZ-2&&clear(z,1.3))
  const roofs=[]
  const apron=row?.apron||dir===1&&stop.loop&&({
    k18:row?.ref==='1'&&{x:3.89,machine:3.86,gable:true},
    k4500:{x:6.97},
    '08215:32296':{x:6.47,machine:6.99,rise:.3}
  })[stop.id]
  const fitRoof=(z,l,w,h,lateral,known=true)=>{
    const span=clamp(l||6.5,3.55,Math.min(railway?48:37,(maxZ-minZ)*.74))
    const half=span*.5
    let mid=clamp(z,minZ+half+.95,maxZ-half-.95)
    if(!known){
      for(let i=0;i<136;i++){
        const q=mid+Math.ceil(i*.5)*(i%2?.5:-.5)
        if(q-half<minZ+1||q+half>maxZ-1||!clear(q,half))continue
        if(active&&q-half<2.8&&q+half>-9.7)continue
        if(crossings.some(v=>Math.abs(v-q)<half+1.24))continue
        mid=q
        break
      }
    }
    if(mid+half>maxZ-.8||!clear(mid,half)||roofs.some(q=>Math.abs(mid-q.z)<(span+q.length)*.5+.07))return
    const depth=clamp(w||1.82,1.18,width-.17)
    const back=lateral===undefined?outer:clamp(edge+(width+depth)*.5+lateral+.02,edge+depth+.13,outer)
    const roof={z:mid,length:span,depth,back,height:h||0}
    if(apron){
      roof.depth=w||2.19
      roof.back=apron.x+roof.depth*.5
      roof.apron=apron
    }
    if(railway){
      // These two roofs also cover the pedestrian tunnel stairs and the
      // widened landing beyond the platform. Keep their surveyed depth.
      roof.depth=w
      roof.back=outer+3.45
      roof.stair=physicalZ(row.stairs[0])
      roof.slope=row.sign
    }
    roofs.push(roof)
  }
  if(surface&&!hall){
    for(const part of parts)for(const [offset,l,w,h,x] of part.shelters)fitRoof(part.along+offset*part.sign,l,w,h,x)
    // Without a platform of its own the stop has only the shelters mapped there.
    if(!roofs.length&&!signOnly&&!(flags&8))fitRoof(active?14:0,regional?10.8:7.78,regional?2.45:1.66,0,undefined,false)
  }
  // Some mapped paths terminate under the roof, not behind its back wall.
  // Approach through the nearer open end and leave space to turn a stroller.
  const access=[]
  for(const z of crossings){
    const roof=roofs.find(q=>Math.abs(z-q.z)<q.length*.5+1.26)
    const choices=roof?[roof.z-roof.length*.5-1.27,roof.z+roof.length*.5+1.27]
      .sort((a,b)=>Math.abs(a-z)-Math.abs(b-z)):[z]
    const v=choices.find(a=>a>minZ+1.4&&a<maxZ-1.4&&clear(a,1.3)&&
      !roofs.some(q=>Math.abs(a-q.z)<q.length*.5+1.26)&&!access.some(q=>Math.abs(q-a)<2.3))
    if(v!==undefined)access.push(v)
  }
  const stairs=near(row?.stairs)
  const [frontStairs,rearStairs]=stairsByStop[stop.id]||[-19,36]
  const stairFront=clamp((stairs.find(v=>v<-17)??frontStairs-5)+5,-28,-14)
  const stairRear=clamp((stairs.find(v=>v>26)??rearStairs+5)-5,31,51)
  let ref=row?.ref||''
  if(!surface){
    const tangent=track.frame(stop.pos)
    if(['du','ka','kr','eu'].includes(stop.id))ref=tangent.b*dir<0?'1':'2'
    if(stop.id==='py')ref=tangent.c*dir<0?'3':'4'
  }
  const code=siding?ref:stop.loop&&(stop.id==='k611'||stop.id==='k18')?row?.ref:
    active?(stop.railRef||stop.platformCode):stop.oppositeCode
  if(code&&(!extra||!ref||String(code).toLowerCase()===ref.toLowerCase()))ref=String(code)
  if(stop.id==='k7'&&extra){
    // Both 1a/1b and the separate 1/3 (2/4) numbering occur in GTFS.
    // Each high section has its own display under either naming scheme.
    if(/^[12][ab]$/i.test(code)&&code[0]===ref){
      ref=code[0]+'a'
      extra={...extra,ref:code[0]+'b'}
    }
    if(extra.flags&32&&!extra.displays.length)extra={...extra,displays:[-19]}
    parts[1]=extra
  }
  const boulevard=stop.id==='k85'&&['1','2'].includes(ref)
  const modern=island||flatRoofs.has(stop.id)||boulevard
  const plain=island||plainPaving.has(stop.id)||boulevard||!!(flags&128)
  const low=cm<24||!!(flags&256)&&!railway
  const poleX=point||signOnly?(flags&128?outer-.297:clamp(dir*(row?.lateral||0)-(row?.gap||0),edge+.82,signOnly?10:outer-.284)):null
  const shield=stop.id==='mu'&&!!extra||['k7','k11','go','k503','k504'].includes(stop.id)
  return {dir,at,active,width,edge,outer,minZ,maxZ,boarding,height,frontRamp,backRamp,fit,clear,
    roofs,access,base,ref,flags,biome,regional,extra,centre,hall,columns,island,splitPath,
    farRef:stop.oppositeCode||row?.farRef,panels:!!row?.panels,chain:!!row?.chain,
    modern,plain,low,shield,fences,rail:!!row?.rail,surveyed:!!row,
    railway,point,signOnly,sidewalk,squareAt:square?squareAt:null,poleX,siding,kerb,bridgeDeck,bridgeStop:stop.id==='k606',
    busBay:stop.id==='k7009'&&extra?{letter:ref==='1'?'A':'B',z:extra.along,route:track.route,stop}:null,
    splitSign:extra?.ref&&ref!==extra.ref?{route:track.route,stop,other:!active}:null,
    lamps:fixtures('lamps'),bins:fixtures('bins'),boards:fixtures('boards'),
    clocks:fixtures('clocks'),steps:fixtures('steps'),red:fixtures('red'),
    displays:fixtures('displays'),machines:fixtures('machines'),benches:fixtures('benches'),
    stairs:[[stairFront,-1],[stairRear,1]],lifts:near(row?.lifts),walled,wall}
}

export function stationProfiles(track,stop,regional) {
  if(stop.albtalPair){
    const profiles=albtalProfiles(track,stop)
    profiles.active.crossovers=crossoverSite(track,stop)
    return profiles
  }
  const ranked=candidates(track,stop)
  const next=track.route.stops[stop.index+1],prev=track.route.stops[stop.index-1]
  const biome=stop.surface?biomeAt(stop,next||{pos:stop.pos*2-(prev?.pos??stop.pos)}):'city'
  const street=streetProfiles(track,stop,ranked,
    (dir,row,active)=>sideProfile(track,stop,dir,row,regional,biome,0,active))
  if(street)return street
  if(stop.id==='k41')return yorckProfiles(track,stop,ranked,
    (dir,row,active)=>sideProfile(track,stop,dir,row,regional,biome,0,active))
  if(stop.id==='k18'&&stop.loop)return turmbergProfiles(track,stop,ranked,
    (row,active)=>sideProfile(track,stop,1,row,regional,biome,0,active))
  // An island is a single physical deck between two running tracks. Its
  // far edge, tactile paving and roof span both travel directions.
  const single=!!(stop.surface&&(stop.island||stop.single||track.singleAt?.(stop.pos)))
  const side=single&&stop.platformSide===-1?-1:1
  const separation=single?0:stop.surface?2*(track.railOffset?.(stop.pos)??1.875):3.75
  const siding=single&&side===1?terminalSiding(track,stop):null
  const forSide=dir=>{
    if(stop.island){
      const row=ranked.filter(p=>!(p.flags&512)).sort((a,b)=>a.score+Math.abs(a.lateral)-b.score-Math.abs(b.lateral))[0]
      if(!row)return
      const edges=ranked.filter(p=>p.flags&512).sort((a,b)=>b.lateral-a.lateral)
      return {...row,ref:edges[0]?.ref||'',farRef:edges.at(-1)?.ref||''}
    }
    if(stop.id==='k991')return ranked.find(p=>p.lateral*dir>0)
    if(stop.id==='k107'){
      const code=dir===side?stop.platformCode:stop.oppositeCode
      return rheinbergRow(ranked,code||(dir===side?'1':'2'),(x,z)=>locate(track,stop,x,z).along)
    }
    if(stop.id==='k605'&&stop.loop)return ranked.find(p=>p.ref==='3')
    if(stop.id==='k84')return ranked.find(p=>p.ref===(stop.loop?'3':dir===1?stop.platformCode:stop.oppositeCode))
    if(stop.id==='k62'){
      // The two low southern extensions continue the 34 cm platforms
      // along Karlstraße. The unsuffixed eastern extension has no OSM ref.
      const main=ranked.find(p=>p.cm===34&&p.lateral*dir>0)
      const extra=ranked.find(p=>p.cm===15&&p.lateral*dir>0)
      if(main&&extra)return {...main,extra:{...extra,ref:main.ref}}
    }
    if(stop.id==='k611'&&single){
      // Two short, separately equipped stops on opposite sides of the
      // turning loop. The departure stop shares a ticket machine with buses.
      const f=track.frame(stop.pos-17)
      const distance=p=>Math.hypot(p.x-f.x,p.z-f.z)
      return ranked.slice().sort((a,b)=>distance(a)-distance(b))[0]
    }
    const harmony=stop.id==='08121:23'||stop.id==='08121:24'
    const cost=row=>row.score+Math.abs(row.lateral*dir-(row.gap+1.425+(row.width||2.45)*.5))+
      (harmony&&row.cm===55?35:0)
    // At staggered stops the platform in the other direction may be over
    // 100 m away. Exclude candidates on the wrong side before comparing.
    const [row]=ranked.filter(p=>!stop.surface||Math.abs(p.lateral)<=16&&p.lateral*dir>=-.65)
      .sort((a,b)=>cost(a)-cost(b))
    if(!row||!stop.surface)return row
    // OSM can show the raised part of a longer platform at street level as
    // an area of its own on top of it.
    const inside=(p,q)=>p.cm&&!q.cm&&!((p.flags|q.flags)&512)&&p.length<q.length*.8&&Math.abs(p.lateral-q.lateral)<2.5&&
      Math.abs(p.along-q.along)+p.length*.5<q.length*.5+1.5
    const whole=ranked.find(p=>inside(row,p))||row,raised=ranked.find(p=>inside(p,whole))
    if(raised)return {...whole,extra:{...raised,within:true}}
    if(stop.id==='k507'||stop.id==='k7009'){
      // Lessingstraße has adjacent 34 and 15 cm sections. The two
      // accessible faces at Heidehof extend into shared bus bays A/B.
      const code=String((dir===side?stop.platformCode:stop.oppositeCode)||row.ref)
      const sections=ranked.filter(p=>p.ref===code)
      const main=sections.find(p=>p.shelters.length)
      const extra=sections.find(p=>p!==main)
      if(main&&extra)return {...main,extra}
    }
    if(stop.id==='k101'||stop.id==='k105'){
      const number=(dir===side?stop.platformCode:stop.oppositeCode)||row.ref
      const low=ranked.find(p=>p.ref===number[0]+'a')
      const high=ranked.find(p=>p.ref===number[0]+'b')
      if(high?.flags&32&&!high.displays.length)high.displays=[-19]
      if(low&&high)return {...low,extra:high,
        splitPath:stop.id==='k101'?locate(track,stop,-3316.51,-1483.13).along:null}
    }
    // At Mühlburger Tor, Tullastraße and Heilbronn Harmonie each street
    // platform continues at 55 cm. Retain the position of both sections.
    if(stop.id==='mu'||site(stop)==='k7'||harmony){
      // The stop marker may be on either half. Always build the low part
      // as the datum and attach the higher part on its measured end.
      const peer=ranked.find(p=>(p.cm===55)!==(row.cm===55)&&Math.abs(p.lateral-row.lateral)<1.9&&
        Math.abs(p.dot)>.96&&Math.abs(Math.abs(p.along-row.along)-(row.length+p.length)*.5)<12)
      if(peer)return row.cm===55?{...peer,extra:row}:{...row,extra:peer}
    }
    return row
  }
  const right=sideProfile(track,stop,1,forSide(1),regional,biome,separation,side===1)
  const left=sideProfile(track,stop,-1,forSide(-1),regional,biome,separation,side===-1,siding)
  const active=side===1?right:left
  // Two independently mapped boarding faces, one on each side of the
  // same track. Some are staggered across a crossing or around a bend.
  const bothSides=['k305','08215:1153','08215:1154','08215:213','08215:217',
    '08215:219','08215:32031','08215:32743'].includes(stop.id)
  const sharedBypass=stop.id==='k603'&&stop.single
  if(!sharedBypass)active.crossovers=crossoverSite(track,stop)
  const platforms=single&&!bothSides&&!siding&&!left.kerb&&!right.kerb&&!sharedBypass?[active]:[left,right]
  if(stop.id==='k84')tivoliLayout(track,stop,active,platforms,(x,z)=>locate(track,stop,x,z))
  else active.branch=junctionFan(track,stop)
  // The bus bay at Waldstadt Zentrum is low, wide and free of fittings. Trams
  // stop at the end of the raised platform, so the signs and signal stand there.
  if(stop.id==='k408')for(const p of platforms)if(p.extra){
    const towards=Math.sign(p.extra.along-p.centre),end=p.centre+towards*33
    p.stopEnd=end-towards*2.7
    if(p.active)p.signalZ=end-towards*1.18
  }
  if(stop.id==='k605'&&stop.loop){
    // Position 3 on the outside of loop 161074838. At the two pedestrian
    // crossings the walking surface slopes down to the surrounding paths.
    active.signalZ=-2.41
    active.markerZ=-1.263
    active.stopEnd=6.7
    active.access=[1.84,68.12]
    active.lamps=[9.42,32.96,56.84]
    active.poleX=3.102
  }
  if(stop.id==='k91')ebertstrasseLayout(platforms,(x,z)=>locate(track,stop,x,z).along,ranked,
    (dir,row)=>({...sideProfile(track,stop,dir,row,regional,biome,separation,false),site:{route:track.route,stop}}))
  if(stop.id==='k98')poststrasseLayout(track,stop,platforms,locate)
  if(stop.id==='k80')kronenLayout(track,stop,active,platforms,(x,z)=>locate(track,stop,x,z))
  if(stop.id==='08215:32704')friedrichstalLayout(track,stop,active,platforms)
  if(stop.id==='k107')rheinbergLayout(track,stop,active,platforms,ranked,
    row=>sideProfile(track,stop,1,row,regional,biome,0,false))
  if(stop.id==='k603'){
    active.branch=weinbrennerLinks(track,stop,active.branch)
    if(!stop.background)active.northStops=track.frame(stop.pos)
  }
  const fit=(right.fit||left.fit)?(x,z)=>(x>0?right:left).fit?.(x,z)??x:null
  // Signs turn with a wall that is not quite parallel to the track.
  if(fit&&(right.wall||left.wall))fit.turn=(x,z)=>{
    if(!(x>0?right:left).wall)return 0
    const slope=fit(x,z+.5)-fit(x,z-.5)
    return Math.abs(slope)<.1?Math.atan(slope):0
  }
  const baySide=stop.id==='py'?Math.sign(track.frame(stop.pos).c)||1:0
  const height=(x,z,y=0)=>{
    const side=x>0?right:left
    if(x<1.28&&x>-separation-1.28)return 0
    if(side.signOnly)return side.base+(side.sidewalk-side.base)*smooth((side.at(x)-1.44)/1.07)-.375
    if(stop.surface)return side.height(z)-.375
    // Keep the upper hall level while extending the boarding height to the wall.
    if(y>1.8)return 0
    const local=side.at(x)
    if(tunnelSections[stop.id]){
      const rise=side.height(z)-.375
      return side.dir===baySide?rise*clamp((pyramidWall+.5-local)*2,0,1):rise
    }
    return (side.height(z)-.375)*clamp((side.outer-local)/side.width,0,1)
  }
  const at=(x,dir)=>{
    const p=dir===1?right:left
    if(p.signOnly)return p.at(Math.max(p.edge+.6,p.poleX-1.28)+clamp(x-2.95,-.35,.32))
    const near=Math.min(1.028,p.width*.45)
    return p.at(p.edge+near+clamp((x-2.6)/1.1,0,1)*clamp(p.width-1.18-near,.05,1.15))
  }
  const bed=track.bed?.[Math.round(stop.pos)+600]||0
  const grass=(lawnStops.has(site(stop))||stop.id==='k61e'||stop.id==='mu'&&!!active.extra)&&!(bed&(8192|4096|16))
  return {right,left,side,single,separation,active,platforms,height,fit,at,grass}
}

// Shared footprint for clipping the extra OSM sidings around a street stop.
// Track.at measures from the running rail, not from the centre of both rails.
export function tramPlatformSpans(track,stop) {
  if(stop.technical||!stop.surface||stop.id==='k89'||hasRegionalPlatforms(stop))return []
  const {platforms,single,active}=stationProfiles(track,stop,/^S/.test(track.route.id))
  if(active.street){
    const spans=albtalSpans(stop,platforms)
    for(const {points} of active.street.links){
      for(let i=1;i<points.length;i++){
        spans.push({world:[...points[i-1],...points[i]],radius:.38})
      }
    }
    return spans
  }
  if(stop.albtalPair||stop.id==='k18'&&stop.loop)return albtalSpans(stop,platforms)
  if(stop.id==='k41'){
    const spans=albtalSpans(stop,platforms)
    if(platforms[0].crossing?.turn){
      for(const dir of [0,-2])spans.push({start:stop.pos-83,end:stop.pos+83,
        offset:s=>dir*track.railOffset(s),radius:1.04})
    }
    return spans
  }
  const spans=platforms.flatMap(p=>p.bus?[p,p.bus]:[p]).filter(p=>!p.signOnly&&!p.siding).map(p=>{
    const mid=p.edge+p.width*.5
    const [front,rear]=p.deck||[p.minZ-p.frontRamp,p.maxZ+p.backRamp]
    return {start:stop.pos-rear,end:stop.pos-front,
      offset:s=>p.dir===1?mid:-mid-(single?0:2*(track.railOffset?.(s)??1.875)),
      radius:p.width*.5+(stop.id==='k603'?1.21:1.025)}
  })
  for(const {points} of active.branch?.links||[]){
    for(let i=1;i<points.length;i++){
      spans.push({world:[...points[i-1],...points[i]],radius:.045})
    }
  }
  return spans
}
