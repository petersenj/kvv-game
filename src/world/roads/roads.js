import * as T from 'three'
import { reader } from './roads-reader.js'
import data from '../../data/roads-data.json' with {type:'json'}
import { Batch, S, random } from '../../rendering/geometry.js'
import { Details } from '../scenery-atlas.js'
import { roadsideObject, streetCrossing, woodland, barrier, verge, parkTrees, kuehlerKrugTrees } from './roads-objects.js'
import { retainingWalls } from '../tunnels/retaining-walls.js'
import { addTrackWalls } from './track-walls.js'
import { addTrackHedges } from './track-hedges.js'
import { addBridgeStairs } from '../bridges/rueppurr-stairs.js'
import { cutRoadBed } from './road-bed.js'
import { LandCover } from './roads-cover.js'
import { fitRoadProfile } from './roads-portals.js'
import { applyStreetGrade } from '../../track/street-grades.js'
import { fitEbertRoad,flatEbertStairs } from './ebert-stairs.js'
import { poststrasseEdge } from './poststrasse.js'
import { addRoadDeck } from './road-decks.js'
import { isHirschBridge,addHirschBridge,addHirschApproach } from '../bridges/hirschbruecke.js'
import { deckStreets } from './road-decks-layout.js'
import { addRoadTunnels } from './road-tunnels.js'
import { isStairwell } from './underpass-stairs-layout.js'
import { registerRoad } from '../traffic/traffic-roads.js'
import { reliefDrop,roadDrop,reliefTile,hasReliefTile } from '../terrain/relief.js'
import { medianObjects,rueppurrerStreet } from './roads-objects.js'
import { addKaiserstrasse } from './kaiserstrasse.js'
import { junctionGround,insideJunction,fitStreetRails,streetRailCross,findCrossings,stoneStreet,endAtFrontage,widenForRails } from './street-rail-road.js'
import { outsideRoads } from './road-mouths.js'
import { waldstadtTrackside } from './waldstadt-trackside.js'
import { karlWilhelmPlatz } from './karl-wilhelm-platz.js'
import { slantedCrossingSurfaces } from './slanted-crossings.js'
import { streetAsphalt as asphalt,oldPavers,oldKerb,oldGravel } from './road-colors.js'
import { nearStones,squareSurface } from '../../network/street-rails.js'
import { sett } from '../../rendering/cobbles.js'

export { reader }

const size=192
const WATER=12,PLAZA=13,PARKING=14,CARRIAGEWAY=16,RAILWAY=17
const LOCAL=33,ACCESS=34,PAVERS=35,CYCLE=37,DIRT=38,STREAM=39,ARROW=43
const markings=0xe7e2d3, edging=0xbcb9ae

// Height in metres above the tile datum, display colour and surface shader.
// The order agrees with the polygon codes in scripts/build-roads.py. Areas
// overlap in OSM, so small features and pavements sit above the broad land use.
const land=[
  [0,0x939765,S.lawn],            // Open ground
  [.0015,0xb7af9e,S.asphalt],     // Residential blocks
  [.003,0x99978f,S.asphalt],      // Commercial and industrial
  [.004,0xc0ad66,S.lawn],         // Arable
  [.005,0xa0ad68,S.lawn],         // Meadow
  [.006,0x92a05e,S.lawn],         // Orchards and allotments
  [.007,0x8ea85f,S.lawn],         // Park
  [.008,0x697b46,S.lawn],         // Woodland
  [.009,0x7d904f,S.lawn],         // Scrub
  [.010,0x96a95a,S.lawn],         // Grass
  [.011,0x7fa860,S.lawn],         // Playing fields
  [.012,0xcbb492,S.asphalt],      // Earth and sand
  [.013,0x4d8c99,S.asphalt],      // Water
  [.016,0xc9c0ad,S.concrete],     // Plazas
  [.017,0x8f8e89,S.asphalt],      // Parking
  [.026,0xc2bdb2,S.concrete],     // Traffic islands
  [.031,asphalt,S.asphalt],       // Mapped carriageway areas
  [.0035,0x77736a,S.ballast],     // Railway land
  [.025,0xa96250,S.asphalt],      // Cycle path at a cutting
  [.023,0xbfb9ad,S.asphalt],      // Footpath at a cutting
  [.018,0x93928d,S.asphalt]       // Surveyed parking bay
]

// Squares and streets take the stone mapped for them.
const stoneCover={sett:[sett,S.sett],pavers:[oldPavers,S.pavers],gravel:[oldGravel,S.asphalt]}

function polygon(b,kind,read,ix,iz) {
  let [y,color,surface]=land[kind]
  const n=read.count(),outline=read.path(),holes=[]
  for(let i=0;i<n;i++){
    const ring=read.path()
    if(ring.length>2)holes.push(ring)
  }
  if(outline.length<3)return
  const indices=T.ShapeUtils.triangulateShape(outline,holes)
  if((kind===PLAZA||kind===CARRIAGEWAY)&&indices.length){
    const [p,q,r]=indices.reduce((best,t)=>{
      const [a,c,d]=t.map(i=>[outline,...holes].flat()[i])
      const area=Math.abs((c.x-a.x)*(d.y-a.y)-(d.x-a.x)*(c.y-a.y))
      return area>best.area?{area,at:[a,c,d]}:best
    },{area:-1}).at
    const stone=squareSurface(ix*size+(p.x+q.x+r.x)/3,iz*size+(p.y+q.y+r.y)/3)
    if(stone)[color,surface]=stoneCover[stone]
  }
  const base=b.p.length/3
  for(const ring of [outline,...holes])for(const point of ring)b.vertex([point.x,y,point.y],color,surface)
  for(const [a,c,d] of indices)b.idx.push(base+a,base+d,base+c)
  if(kind===20 && outline.length===4){
    for(let i=0;i<4;i++){
      const a=outline[i],p=outline[(i+1)%4]
      const len=p.distanceTo(a)
      if(len<3.6 || len>7.5)continue
      const dx=(p.y-a.y)*.04/len,dz=(a.x-p.x)*.04/len
      b.quad([a.x+dx,.041,a.y+dz],[a.x-dx,.041,a.y-dz],
        [p.x-dx,.041,p.y-dz],[p.x+dx,.041,p.y+dz],markings,S.asphalt)
    }
  }
}

// The right-hand edge follows the bisector of each bend. Limit the miter at
// very sharp corners so a folded footpath cannot throw a spur across a street.
function frames(points,prev,following) {
  let travelled=0
  for(let i=0;i<points.length;i++){
    const p=points[i],next=points[i+1]
    let right=following||prev
    if(next){
      const dx=next.x-p.x,dz=next.y-p.y
      p.lengthToNext=Math.hypot(dx,dz)
      right=[-dz/p.lengthToNext,dx/p.lengthToNext]
    }
    if(!prev)prev=right
    const scale=1/Math.max(.69,1+prev[0]*right[0]+prev[1]*right[1])
    p.nx=(prev[0]+right[0])*scale
    p.nz=(prev[1]+right[1])*scale
    p.start=travelled
    travelled+=p.lengthToNext || 0
    prev=right
  }
  return travelled
}
// A road widens to take in rails at its edge, the middle stays in place.
const spread=(p,offset)=>p.wide?offset+Math.sign(offset)*Math.min(1,Math.abs(offset)/p.half)*p.wide:offset
const at=(p,offset,y)=>{
  offset=spread(p,offset)
  offset=Math.min(offset,p.edgeLimit??Infinity)
  return [p.x+p.nx*offset,y-(p.drop||0)+offset*p.cross,p.y+p.nz*offset]
}

function strip(b,points,left,right,y,c,m=S.asphalt) {
  let j=b.p.length/3
  for(let i=0;i<points.length;i++,j+=2){
    const p=points[i]
    // The coverage atlas rasterises streets in plan view. Its Y values
    // identify materials and must not include physical road gradients.
    const point=o=>{
      if(!b.layers)return at(p,o,y)
      o=spread(p,o)
      return [p.x+p.nx*o,y,p.y+p.nz*o]
    }
    b.vertex(point(left),c,m)
    b.vertex(point(right),c,m)
    if(i)b.idx.push(j-2,j-1,j,j,j-1,j+1)
  }
}

function cap(b,p,r,y,c,m) {
  if(p.square || p.roadTunnelEnd || !p.x || !p.y || p.x===size || p.y===size)return
  const corners=[]
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    const u=r*Math.cos(a),v=-r*Math.sin(a)
    corners.push([p.x+u,y-(p.drop||0)+(u*p.nx+v*p.nz)*p.cross,p.y+v])
  }
  b.fan(corners,c,m)
}

function pavement({b,d,ix,iz},points,edge,side) {
  const middle=points[points.length>>1]
  const old=nearStones(ix*size+middle.x,iz*size+middle.y)
  const outer=edge+side*1.95,lip=edge+side*.185
  const first=b.idx.length
  strip(b,points,edge,outer,.021,old?oldPavers:0xbeb9b0,old?S.pavers:S.concrete)
  ;(b.footways??=[]).push([first,b.idx.length])
  strip(b,points,edge,lip,.027,old?oldKerb:edging)
  strip(b,points,lip,lip+.038*side,.028,0x827b71)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i],n=Math.ceil(a.lengthToNext/4.6)
    const q=(j,offset,y)=>{
      const t=j/n,u=offset+(spread(a,offset)-offset)*(1-t)+(spread(p,offset)-offset)*t
      const fall=((a.drop||0)-a.cross*u)*(1-t)+((p.drop||0)-p.cross*u)*t
      return [a.x+(p.x-a.x)*t+u*(a.nx+(p.nx-a.nx)*t),y-fall,
        a.y+(p.y-a.y)*t+u*(a.nz+(p.nz-a.nz)*t)]
    }
    for(let j=0;j<n;j++){
      if(!old)d.stamp('paving',q(j,lip,.022),q(j+1,lip,.022),
        q(j+1,outer,.022),q(j,outer,.022),0xd6d0c4,S.asphalt)
      if(j%6===3){
        const u=edge-side*.11,v=edge-side*.42
        d.stamp('grille',q(j,u,.041),q(j+.13,u,.041),q(j+.13,v,.041),q(j,v,.041),0xada99d,S.steel)
      }
    }
  }
}

// Parts of a cycle lane or kerb outside the junctions with rails.
function outsideJunctions(ctx,points,offset){
  const runs=[]
  let run=[]
  for(const p of points){
    if(insideJunction(ctx,p.x+p.nx*offset,p.y+p.nz*offset)){
      if(run.length>1)runs.push(run)
      run=[]
    }else run.push(p)
  }
  if(run.length>1)runs.push(run)
  // Leave out the scraps between two tracks.
  return runs.length===1&&runs[0].length===points.length?runs:
    runs.filter(q=>Math.hypot(q.at(-1).x-q[0].x,q.at(-1).y-q[0].y)>5)
}

function dashes(ctx,points,total,x) {
  const {b}=ctx
  if(total<7.5)return
  // Continue the dash phase around bends, stopping before junctions.
  for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i]
    const pt=(s,u)=>{
      const t=(s-a.start)/a.lengthToNext
      const fall=((a.drop||0)-a.cross*u)*(1-t)+((p.drop||0)-p.cross*u)*t
      return [a.x+(p.x-a.x)*t+u*(a.nx+(p.nx-a.nx)*t),.043-fall,
        a.y+(p.y-a.y)*t+u*(a.nz+(p.nz-a.nz)*t)]
    }
    for(let s=Math.floor(a.start/6)*6+2.55;s<p.start && s<total-1.6;s+=6){
      const lo=Math.max(s,a.start),hi=Math.min(s+2.56,p.start,total-1.6)
      const middle=pt((lo+hi)/2,x)
      if(hi>lo&&!insideJunction(ctx,middle[0],middle[2],3))b.quad(pt(lo,x-.068),pt(lo,x+.068),pt(hi,x+.068),pt(hi,x-.068),markings,S.asphalt)
    }
  }
}

function turnArrow(b,[a,p],flags) {
  const c=(p.x-a.x)*.5,s=(p.y-a.y)*.5
  const q=(u,v)=>[a.x+c*(u+1)-s*v,.046-(a.drop||0),a.y+s*(u+1)+c*v]
  const draw=points=>b.fan(points,markings,S.asphalt)
  const end=flags&2?.64:-.27
  draw([q(-1.72,-.097),q(-1.72,.097),q(end,.097),q(end,-.097)])
  if(flags&2)draw([q(.57,-.41),q(.57,.41),q(1.69,0)])
  for(const side of [-1,1]){
    if(!(flags&(side<0?1:4)))continue
    draw([q(-.46,0),q(-.29,0),q(.19,.42*side),q(.02,.53*side)])
    draw([q(.44,.36*side),q(-.14,.42*side),q(.337,1.04*side)])
  }
}

// A change of lane markings can split a bend into two separate ways.
// Share the corner normal so a tyre never falls between the two strips.
function continuation({ix,iz},p,width,first){
  const x=ix*size+p.x,z=iz*size+p.y
  for(const s of deckStreets(ix,iz)){
    if(s.street.kind!==LOCAL||s.street.width!==width)continue
    const d=first?s.length:0
    if(Math.hypot(s.x+d*s.dx-x,s.z+d*s.dz-z)<.001)return [-s.dz,s.dx]
  }
}

// Between Altrheinbrücke and Rappenwört the street shares the tram
// embankment. The separate street survey is up to 70 cm below the fill.
// Fit the whole carriageway before registering its triangles for traffic.
function embankmentRoad(ctx,points,r){
  for(const p of points){
    p.cross=Math.max(-.03,Math.min(.03,p.cross))
    // Include the gaps between mesh rows. A two-metre terrain cell
    // can peak between successive cross sections near a side street.
    for(let i=-7;i<=7;i++){
      const u=r*i/7
      for(let v=-1;v<=1;v++){
        const ground=ctx.drop(p.x+p.nx*u+p.nz*v,p.y+p.nz*u-p.nx*v)
        p.drop=Math.min(p.drop,ground+p.cross*u)
      }
    }
  }
  // Ease rises on either approach without cutting through a crest.
  for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i]
    p.drop=Math.min(p.drop,a.drop+.055*a.lengthToNext)
  }
  for(let i=points.length-2;i>=0;i--){
    const p=points[i]
    p.drop=Math.min(p.drop,points[i+1].drop+.055*p.lengthToNext)
  }
  for(const side of [-1,1]){
    let prev
    for(const p of points){
      const edge=at(p,side*(r+.064),.032)
      const x=p.x+p.nx*side*(r+.72),z=p.y+p.nz*side*(r+.72)
      const foot=[x,Math.min(edge[1]-.04,-ctx.drop(x,z)-.06),z]
      if(prev)ctx.b.quad(prev.edge,prev.foot,foot,edge,0x897f69,S.ballast)
      prev={edge,foot}
    }
  }
}

// The map cuts a river at the tile border. Two square ends leave a wedge of
// grass across the water where it crosses the border at an angle.
function stream(ctx,points,r){
  const extend=(p,d)=>[{...p,x:p.x+d*r*.5*p.nz,y:p.y-d*r*.5*p.nx}]
  points=[...extend(points[0],-1),...points,...extend(points.at(-1),1)]
  ;(ctx.streams??=[]).push({points,r})
  strip(ctx.cover.layer(.0118),points,-r-.48,r+.48,.0118,0x6a764f,S.lawn)
  strip(ctx.cover.layer(land[WATER][0]),points,-r,r,...land[WATER])
}
// A river near the border also covers a part of the next tile.
function neighbouringStreams(ctx){
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    if(!i&&!j)continue
    for(const street of new Set(deckStreets(ctx.ix+i,ctx.iz+j).filter(s=>s.street.kind===STREAM).map(s=>s.street))){
      const r=street.width*.5,points=street.path.map(p=>new T.Vector2(p.x+i*size,p.y+j*size))
      const x=points.map(p=>p.x),z=points.map(p=>p.y),near=2*r+1
      if(points.length<2||Math.max(...x)<-near||Math.min(...x)>size+near||Math.max(...z)<-near||Math.min(...z)>size+near)continue
      frames(points)
      stream(ctx,points,r)
    }
  }
}

function road(ctx,kind,width,flags,points) {
  if(points.length<2||flatEbertStairs(ctx,kind,points))return
  const ebert=fitEbertRoad(ctx,kind,width,points)
  if(ebert)width=ebert.width
  if(kind===ARROW&&insideJunction(ctx,(points[0].x+points[1].x)/2,(points[0].y+points[1].y)/2,3))return
  const elevated=kind>=48&&kind<=54
  if(elevated)kind-=16
  const {b,d}=ctx,r=width*.5
  if((ctx.drop||kind<=ACCESS||elevated)&&kind!==STREAM){
    const path=[]
    for(let i=0;i<points.length;i++){
      const a=points[i],p=points[i-1]
      if(i&&kind!==ARROW){
        const n=Math.ceil(p.distanceTo(a)/2.15)
        for(let j=1;j<n;j++)path.push(p.clone().lerp(a,j/n))
      }
      path.push(a)
    }
    if(kind<=ACCESS||elevated)applyStreetGrade(ctx,path,kind,elevated)
    else for(const a of path)a.drop=ctx.drop(a.x,a.y,kind===ARROW)
    fitRoadProfile(ctx,path,kind,width,flags,elevated)
    if(!elevated&&kind<=DIRT)fitStreetRails(ctx,path,kind>ACCESS)
    if(!elevated&&kind<=PAVERS)widenForRails(ctx,path,r)
    points=path
  }
  if(ebert)ebert.shift(points)
  if(kind===ARROW)return turnArrow(b,points,flags)
  if(ctx.ground&&kind<=DIRT){
    // Leave the road, its kerbs and footpaths clear of verge plants.
    const clear=ctx.clear??=new Uint8Array(97*97)
    const margin=r+((flags&24)?4.2:2.4)
    for(const p of points){
      for(let z=Math.max(0,Math.ceil((p.y-margin)/2));z<=Math.min(96,(p.y+margin)/2);z++)
        clear.fill(1,z*97+Math.max(0,Math.ceil((p.x-margin)/2)),z*97+Math.min(96,Math.floor((p.x+margin)/2))+1)
    }
  }
  if(kind===36&&isStairwell(ctx.ix,ctx.iz,points))return
  const forestRoad=ctx.drop&&!elevated&&kind===LOCAL&&width===5.6&&
    ctx.ix>=-40&&ctx.ix<=-34&&ctx.iz>=1&&ctx.iz<=2
  const total=forestRoad
    ?frames(points,continuation(ctx,points[0],width,true),continuation(ctx,points.at(-1),width,false))
    :frames(points)
  for(const p of points){
    p.cross=0
    if(ctx.drop&&!p.fixedDrop&&!elevated&&kind<=DIRT){
      const sample=u=>{
        const x=p.x+p.nx*u,z=p.y+p.nz*u,drop=ctx.drop(x,z,kind<=ACCESS)
        if(kind>ACCESS||Math.abs(drop-p.drop)<.8)return drop
        // The floor of a passage below the kerb must not tilt the street.
        const cover=ctx.drop(x,z)
        return Math.abs(cover-p.drop)<Math.abs(drop-p.drop)?cover:drop
      }
      const grade=(sample(-r)-sample(r))/width
      const max=kind<=ACCESS?.057:.145
      p.cross=Math.max(-max,Math.min(max,grade))*(1-(p.level||0))
      if(p.level>0)p.cross+=p.level*streetRailCross(ctx,p,r)
    }
  }
  if(forestRoad)embankmentRoad(ctx,points,r)
  if(kind<=ACCESS&&!forestRoad){
    cutRoadBed(ctx,points,r+Math.max(0,...points.map(p=>p.wide||0)),elevated)
    if(ctx.ground&&kind<=LOCAL&&!elevated)retainingWalls(ctx,points,r,flags)
  }
  // A path level with the rails beside it would sink into its verge.
  else if(!elevated&&kind<=CYCLE&&points.some(p=>p.level>0))cutRoadBed(ctx,points,r,false)
  if(kind<=ACCESS)registerRoad(ctx.root,ctx.ix,ctx.iz,kind,points,width,elevated)
  if(isHirschBridge(ctx,points,kind,elevated))addHirschBridge(ctx,points,width,at)
  else if(elevated)addRoadDeck(ctx,kind,width,flags,points,at)
  addHirschApproach(ctx,points,width,flags,kind,elevated,at)
  if(kind>STREAM){
    barrier(ctx,kind,width,points,at)
    return
  }
  if(kind===STREAM){
    stream(ctx,points,r)
    return
  }
  const car=kind<=ACCESS
  const stone=!elevated&&kind!==CYCLE&&kind!==DIRT&&stoneStreet(ctx,points)
  const middle=points[points.length>>1]
  if(!elevated&&kind<=DIRT&&stone?.surface!=='sett'&&!stone?.rails){
    points=endAtFrontage(ctx,points)
    if(points.length<2)return
  }
  const oldTown=points.some(p=>p.level>0)||nearStones(ctx.ix*size+middle.x,ctx.iz*size+middle.y)
  const [y,color,m]=stone
    ? [car?.034:kind===PAVERS?.026:land[19][0],...stoneCover[stone.surface]]
    : car
    ? [kind===ACCESS?.031:.034,kind===ACCESS?0x7c7c78:asphalt,S.asphalt]
    : kind===PAVERS?[.026,0xc9beac,S.concrete]
    : kind===CYCLE?land[18]:kind===DIRT?[.020,0xbca783,S.asphalt]
    : [land[19][0],oldTown?oldPavers:land[19][1],land[19][2]]
  const footL=flags&8,footR=flags&16
  // Fill the frontage between a mapped sidewalk and the houses. Explicit
  // OSM grass islands, gardens and tree beds remain on top of this underlay.
  const apron=stone?.rails ? 9 : flags&128 ? (car?6:1.04) : kind===PAVERS?2.45:0
  if(apron || footL || footR){
    strip(ctx.cover.layer(.0037),points,-r-Math.max(apron,footL?3.8:0),r+Math.max(apron,footR?3.8:0),
      .0037,...stone?stoneCover[stone.rails?'sett':stone.surface]:[oldTown?0x99938a:0xb5ab9b,S.concrete])
  }
  const clear=(path,left,right)=>elevated?[path]:outsideRoads(ctx,path,left,right)
  if(footL)for(const run of clear(points,-r-1.95,-r))pavement(ctx,run,-r,-1)
  if(footR)for(const run of clear(points,r,r+1.95))pavement(ctx,run,r,1)
  // Only draw the edges. A second full road just below the pavement
  // breaks into alternating dark lines in a shallow view down a street.
  if(car){
    for(const part of outsideJunctions(ctx,points,-r))for(const run of clear(part,-r,-r))strip(b,run,-r-.064,-r,y-.002,0x585956)
    for(const part of outsideJunctions(ctx,points,r))for(const run of clear(part,r,r))strip(b,run,r,r+.064,y-.002,0x585956)
  }
  const first=b.idx.length
  const walk=(kind===36||kind===PAVERS)&&!stone?.rails
  const parts=walk?clear(points,-r,r):[points]
  for(const run of parts)strip(b,run,-r,r,y,color,m)
  if(points.some(p=>p.poststrasse))poststrasseEdge(ctx,points,r,at,y,color,m)
  if(kind===36||kind===PAVERS)(b.footways??=[]).push([first,b.idx.length])
  if(car || kind===PAVERS || kind===CYCLE){
    // No round end where the strip was cut off at a road.
    for(const [p,q] of [[points[0],parts[0]?.[0]],[points.at(-1),parts.at(-1)?.at(-1)]])
      if(q&&p.x===q.x&&p.y===q.y)cap(b,p,r,y,color,m)
  }
  if(car&&!elevated)findCrossings(ctx,points,r)
  if(kind>LOCAL)return
  const lanes=flags&7
  let left=-r,right=r
  for(const side of [-1,1]){
    if(!(flags&(side<0?32:64)))continue
    const inner=side*(r-1.45)
    for(const run of outsideJunctions(ctx,points,inner)){
      strip(b,run,Math.min(inner,r*side),Math.max(inner,r*side),.038,0xa55d4e)
      strip(b,run,inner-.068,inner+.068,.043,markings)
    }
    if(side<0)left=inner
    else right=inner
    const start=points.find(p=>p.lengthToNext>6&&!insideJunction(ctx,p.x,p.y))
    if(start){
      const next=points[points.indexOf(start)+1]
      const a=Math.atan2(next.y-start.y,next.x-start.x)
      const c=Math.cos(a)*side,s=Math.sin(a)*side
      const x=(start.x+next.x)*.5-s*(r-.71),z=(start.y+next.y)*.5+c*(r-.71)
      const mark=(u,v)=>[x+c*u-s*v,.045-((start.drop||0)+(next.drop||0))*.5,z+s*u+c*v]
      d.stamp('cycle',mark(-.64,-.52),mark(-.64,.52),mark(.64,.52),mark(.64,-.52))
    }
  }
  if(right-left>4.5)for(let i=1;i<lanes;i++)dashes(ctx,points,total,left+(right-left)*i/lanes)
}

export function hasRoadTile(ix,iz) {
  return !!data[ix+','+iz]||hasReliefTile(ix,iz)
}

export function buildRoadTile(ix,iz,mat) {
  const root=new T.Group()
  root.position.set(ix*size,11.3,iz*size)
  const encoded=data[ix+','+iz]
  if(!encoded){
    if(hasReliefTile(ix,iz)){
      const cover=new LandCover()
      cover.layer(0).quad([0,0,0],[0,0,size],[size,0,size],[size,0,0],land[0][1],S.lawn)
      neighbouringStreams({ix,iz,cover})
      cover.finish(mat,root,ix,iz,hasRoadTile)
    }
    return root
  }
  const read=reader(encoded),b=new Batch(),d=new Details(),cover=new LandCover()
  const seed=(Math.imul(ix,73856093)^Math.imul(iz,19349663))>>>0
  const ctx={b,d,cover,ix,iz,root,r:random(seed%2147483646+1)}
  ctx.ground=reliefTile(ix,iz)
  if(ctx.ground)ctx.drop=(x,z,road=false)=>reliefDrop(ix*size+x,iz*size+z,road)
  // Comes first, so the hidden road below it is never shaded.
  rueppurrerStreet(ctx)
  // Portal squares have an explicit polygon with the ramp cut out of it.
  if(read.byte()!==255)cover.layer(0).quad([0,0,0],[0,0,size],[size,0,size],[size,0,0],land[0][1],S.lawn)
  neighbouringStreams(ctx)
  while(read.more()){
    const kind=read.byte()
    if(kind<=PARKING||kind===RAILWAY)polygon(cover.layer(land[kind][0]),kind,read,ix,iz)
    else if(kind<32){
      const first=b.p.length
      polygon(b,kind,read,ix,iz)
      if(ctx.drop)for(let i=first;i<b.p.length;i+=3)b.p[i+1]-=roadDrop(ix*size+b.p[i],iz*size+b.p[i+2])
    }
    else if(kind<64)road(ctx,kind,read.byte()/10,read.byte(),read.path())
    else if(kind===80)woodland(ctx,ix,iz,read)
    else roadsideObject(ctx,kind,read.point(),read)
  }
  for(const mark of ctx.crossings?.values()||[])streetCrossing(ctx,mark)
  waldstadtTrackside(ctx,frames)
  karlWilhelmPlatz(ctx)
  slantedCrossingSurfaces(ctx)
  junctionGround(ctx,asphalt,S.asphalt)
  medianObjects(ctx)
  parkTrees(ctx)
  kuehlerKrugTrees(ctx)
  addTrackHedges(ctx)
  addRoadTunnels(ctx)
  addTrackWalls(ctx)
  addBridgeStairs(ctx)
  addKaiserstrasse(ctx)
  const cells=cover.finish(mat,root,ix,iz,hasRoadTile)
  if(cells)verge(ctx,cells)
  const streets=b.mesh(mat.main,root)
  if(streets&&b.footways)streets.userData.footways=b.footways
  d.finish(mat,root)
  return root
}
