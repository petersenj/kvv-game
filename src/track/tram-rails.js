import { getRailGraph,railTileSize } from '../network/sidetracks-graph.js'
import { hasRegionalPlatforms } from '../stations/regional/regional-platforms-data.js'
import {islands,kauflandLink} from './island-stops.js'
import {fitAlbtal} from './albtal.js'
import {fitWelschneureut} from './welschneureut.js'
import {runningSpan} from '../network/terminal-rails.js'
import {fitYorck} from './yorck.js'
import {surfaceAt} from '../network/city-street-rails.js'
import {pavedCrossings,regionalSurface} from './regional-surface.js'
import {albtalRunning,soloFrom,soloEnd} from './albtal-line.js'
import {trackCrossings} from '../network/track-crossings.js'
import {STREET} from '../network/street-rails.js'
import {junctionDistance} from './junction-level.js'

// GTFS connects stop areas. An OSM way can be either one of two running
// tracks or the only rail on a street. Intersect the actual rails with a
// normal to the selected path. Averaging the pair also makes the alignment
// independent of which way the routing graph traversed in that street.
const cache=new WeakMap()
const defaultGap=3.75
const cell=x=>Math.floor(x/railTileSize)
const clip=t=>Math.max(0,Math.min(1,t))
// Very short ways at a crossing can leave the opposite rail outside the
// normal section. Use the two surveyed platform faces where they constrain
// the centre of the paired tracks better than one isolated way.
const stopPairs={
  k37:[-246.6,-675.9,-86.4,3.04,65],
  k37w:[-306.85,-749.5,4.35,3.02,61],
  k64:[-873.4,-35.8,-85.75,3.34,78],
  k802:[4692.75,116.2,-30.7,3.4,116.7],
  k602:[-1401.5,-489.05,-63.85,3.04,33],
  k624:[2124.1,-17.85,-.5,3.16,80]
}
function fitPair(x,z,gap,stop,survey,tail=0){
  const [cx,cz,bearing,width,len]=survey
  const a=bearing*Math.PI/180,nx=-Math.sin(a),nz=Math.cos(a)
  const end=Math.ceil(len*.5+(stop.island?32:16)),shift=stop.island?18:0
  for(let d=-end;d<=end;d++){
    if(tail&&d*tail<=0)continue
    const k=stop.pos+600+d-shift,side=(cx-x[k])*nx+(cz-z[k])*nz
    const t=clip((end-Math.abs(d))/21)
    if(Math.abs(side)>(stop.island?6.5:4.4))continue
    const w=t*t*(3-2*t)
    x[k]+=side*w*nx;z[k]+=side*w*nz
    gap[k]+=(width-gap[k])*w
  }
}

function fitHausBethlehem(x,z,gap,stop){
  // The mapped through rails are straight here; the stop-area routing
  // briefly follows the loop instead of the southbound running track.
  const nx=1/Math.hypot(1,.07844),nz=.07844*nx
  for(let k=Math.max(0,stop.pos+300);k<Math.min(x.length,stop.pos+901);k++){
    const south=clip((z[k]+3480)/25),north=clip((-z[k]-3220)/25)
    const t=Math.min(south,north),w=t*t*(3-2*t)
    const side=(-1566.33-x[k])*nx+(-3332.595-z[k])*nz
    if(Math.abs(side)>6)continue
    x[k]+=side*w*nx;z[k]+=side*w*nz
    gap[k]+=(3.56-gap[k])*w
  }
}
// Limit exceptional sections to the surveyed pair next to that stop. Some
// OSM lines locally approach within 2.2 m, even though a full tram passes
// on each of them. At Hübschstraße and Knielinger Allee the tracks are
// separated by a carriageway or a platform, up to 9.4 m apart. Expanding
// the search elsewhere would pick up sidings and neighbouring DB routes.
// [reach along each approach, minimum measured gap, maximum measured gap]
// A stop-pair key limits the exception to the approach from its first stop.
const localPairs={
  '08121:31501/08125:31502':[750,2.61,7.5],
  // Follow the wider approaches to the three island platforms in Heilbronn.
  '08121:31002/08121:31001':[400,2.61,13],
  '08121:31001/08121:31003':[800,2.61,8],
  '08121:31003/08121:31004':[800,2.61,8],
  // Both tram tracks skirt the freight yard. The closer sidings are
  // standard railway ways and are excluded by the tram flag in crossSection.
  '08121:31004/08121:31501':[1100,2.61,11.5],
  k505:[335,2.61,10.2],k1103:[167,2.61,7.5],
  k408:[86,2.12,5.16],k405:[80,2.31,5.16],k302:[94,2.27,5.16],
  k602:[72,2.29,5.16],k624:[83,2.21,5.16],k37w:[68,2.15,5.16],
  k4497:[76,2.33,5.16],'08215:1156':[78,2.32,5.16],
  '08215:220':[77,2.05,5.16],'08215:214':[67,2.08,5.16],
  'k9/k10':[440,2.25,5.16], 'k45/k51':[230,2.2,5.16],
  // East of the roundabout at Wolfartsweierer Straße the ways nearly touch.
  'k624/k623':[215,2.21,5.16],
  'k237/k238':[420,2.05,5.16]
}
const parted=(x,z,first,other)=>trackCrossings().some(q=>
  Math.hypot(x-q.x,z-q.z)<70&&(x-q.x)*q.dx+(z-q.z)*q.dz>-1&&
  (q.a.includes(first)&&q.b.includes(other)||q.b.includes(first)&&q.a.includes(other)))

function crossSection(x,z,c,b,limits,accept){
  const graph=getRailGraph(),hits=[]
  const max=limits?.[2]??5.16,wide=max>6
  for(let i=cell(x-23);i<=cell(x+23);i++)for(let j=cell(z-23);j<=cell(z+23);j++){
    for(const {edge,first,last} of graph.ranges(i,j)||[]){
      if(accept&&!accept(edge.flags))continue
      const {points,chain}=edge
      for(let k=first;k<last;k++){
        const a=points[k],d=points[k+1]
        const u=(a[0]-x)*b-(a[1]-z)*c,v=(d[0]-x)*b-(d[1]-z)*c
        if((u>0)===(v>0)||Math.abs(v-u)<.903*(chain[k+1]-chain[k]))continue
        const r=u/(u-v)
        const side=(a[0]+r*(d[0]-a[0])-x)*c+(a[1]+r*(d[1]-a[1])-z)*b
        if(Math.abs(side)<max+.74)hits.push({side,edge})
      }
    }
  }
  hits.sort((a,b)=>Math.abs(a.side)-Math.abs(b.side))
  const first=hits[0]
  if(!first||Math.abs(first.side)>(wide?max*.5:2.7))return
  let best
  for(const other of hits.slice(1)){
    if(!accept&&(other.edge.flags&1)!==(first.edge.flags&1)||parted(x,z,first.edge,other.edge))continue
    const measured=Math.abs(other.side-first.side)
    if(measured<(limits?.[1]??2.61)||measured>max)continue
    const gap=limits?Math.max(2.94,measured):measured
    const center=.5*(first.side+other.side)
    const cost=Math.abs(center)+Math.abs(gap-3.36)*.56
    if(!best||best.cost>cost)best={center,gap,cost}
  }
  return {center:best?.center??first.side,gap:best?.gap||0,flags:first.edge.flags}
}
function inspect(edge,x,z,start,from,to,accept){
  if(cache.has(edge))return cache.get(edge)
  const n=Math.ceil(edge.metres/4),stations=[]
  const near=localPairs[from+'/'+to]||localPairs[from]
  const far=localPairs[to+'/'+from]||localPairs[to]
  for(let j=0;j<=n;j++){
    const d=Math.round(j*edge.metres/n)
    const left=start+Math.max(0,d-5),right=start+Math.min(edge.metres,d+5)
    const angle=Math.atan2(x[right]-x[left],z[left]-z[right])
    const c=Math.cos(angle),b=Math.sin(angle)
    const limits=near&&d<near[0]?near:far&&edge.metres-d<far[0]?far:null
    const hit=crossSection(x[start+d],z[start+d],c,b,limits,accept)
    stations.push({d,c,b,hit})
  }
  // At switches the other rail may briefly leave the section. Bridge short
  // gaps, but keep long single-track stretches, including Pfinztalstraße.
  for(let j=0;j<stations.length;){
    if(stations[j].hit?.gap){j++;continue}
    const from=j
    while(j<stations.length&&!stations[j].hit?.gap)j++
    const a=stations[from-1]?.hit,b=stations[j]?.hit
    const run=stations.slice(from,j),known=run.filter(q=>q.hit)
    const single=known.length>=6&&known.length>=run.length*.46
    for(let i=0;i<run.length;i++){
      const q=run[i],t=(i+1)/(run.length+1)
      if(!single){
        const left=a||b,right=b||a
        q.hit={center:left?left.center*(1-t)+right.center*t:0,
          gap:left?left.gap*(1-t)+right.gap*t:defaultGap,flags:q.hit?.flags??0}
      }else if(!q.hit)q.hit={center:0,gap:0,flags:0}
    }
  }
  // Suppress a lone apparent pair where a siding approaches a single rail.
  for(let j=1;j<n;j++){
    const q=stations[j]
    if(q.hit.gap&&!stations[j-1].hit.gap&&!stations[j+1].hit.gap){
      q.hit={center:0,gap:0,flags:q.hit.flags}
    }
  }
  const result={stations}
  cache.set(edge,result)
  return result
}

function projectPair(x,z,gap,bed,start,leg,from,to,depart,arrive,last){
  const {stations}=inspect(leg,x,z,start,from,to)
  for(let j=1;j<stations.length;j++){
    const left=stations[j-1],right=stations[j]
    for(let d=left.d;d<right.d;d++){
      const t=(d-left.d)/(right.d-left.d),u=1-t,k=start+d
      const g=u*left.hit.gap+t*right.hit.gap
      let w=1
      if(depart)w=clip((d-depart+8)/31)
      if(arrive)w=Math.min(w,clip((leg.metres-d-arrive+8)/31))
      w=w*w*(3-2*w)
      x[k]+=w*(u*left.hit.center*left.c+t*right.hit.center*right.c)
      z[k]+=w*(u*left.hit.center*left.b+t*right.hit.center*right.b)
      gap[k]=g*w
      bed[k]=(t<.5?left:right).hit.flags
    }
  }
  if(last){
    const end=start+leg.metres,q=stations.at(-1)
    x[end]+=q.hit.center*q.c;z[end]+=q.hit.center*q.b
    gap[end]=q.hit.gap;bed[end]=q.hit.flags
  }
}

// Albtalbahnhof to Dammerstock is double track throughout. Both tracks are
// drawn up to the crossovers ahead of Dammerstock, where the regional layout
// takes over: from there only the running rail belongs to the service and the
// other one is part of the surroundings. The running rail is always the one
// on the right, also where the timetable path follows the opposite track.
function projectAlbtal(x,z,gap,bed,solo,start,leg,from,to){
  const {stations}=inspect(leg,x,z,start,from,to,albtalRunning)
  const south=to==='k1206',ease=t=>t*t*(3-2*t)
  for(let j=1;j<stations.length;j++){
    const left=stations[j-1],right=stations[j]
    for(let d=left.d;d<right.d+Number(j===stations.length-1);d++){
      const t=(d-left.d)/(right.d-left.d),u=1-t,k=start+d
      const g=u*left.hit.gap+t*right.hit.gap
      const way=south?d:leg.metres-d,w=ease(clip((way-soloFrom)/(soloEnd-soloFrom)))
      // The stop itself keeps its surveyed position on the rail.
      const near=ease(clip((leg.metres-way)/20)),side=g*w*.5
      x[k]+=near*(u*(left.hit.center+side)*left.c+t*(right.hit.center+side)*right.c)
      z[k]+=near*(u*(left.hit.center+side)*left.b+t*(right.hit.center+side)*right.b)
      gap[k]=g*(1-w)
      bed[k]=(t<.5?left:right).hit.flags
      solo[k]=Number(way>=soloFrom)
    }
  }
}

// The surveyed continuation has no scheduled stop and ends outside the
// visible berth. Apply the same track spacing used on regular services.
export function projectTramTail(x,z,gap,bed,stop,other,dir,metres){
  const origin=600+stop.pos,start=dir<0?origin-metres:origin
  const from=dir<0?other:stop.id,to=dir<0?stop.id:other
  projectPair(x,z,gap,bed,start,{metres},from,to,0,0,true)
  if(stopPairs[stop.id])fitPair(x,z,gap,stop,stopPairs[stop.id],dir)
}

export function lineProfiles(service,x,z){
  const {stops,legs}=service
  const gap=new Float32Array(x.length),bed=new Uint32Array(x.length)
  const solo=new Uint8Array(x.length)
  for(let l=0;l<legs.length;l++){
    const a=stops[l],b=stops[l+1],start=a.pos+600
    if(a.id.startsWith('special:')||b.id.startsWith('special:'))continue
    const urban=a.surface&&b.surface&&a.id!=='k89'&&b.id!=='k89'&&
      !a.technical&&!b.technical&&!hasRegionalPlatforms(a)&&!hasRegionalPlatforms(b)
    if(kauflandLink(a.id,b.id)){
      // Hand off to the individual railway tracks before the first
      // mainline points. Keep the two tram tracks centred at Kaufland.
      const regional=legs[l].metres-550
      projectPair(x,z,gap,bed,start,legs[l],a.id,b.id,a.single?regional:0,b.single?regional:0,false)
      continue
    }
    if(a.id==='k1201'&&b.id==='k1206'||a.id==='k1206'&&b.id==='k1201'){
      projectAlbtal(x,z,gap,bed,solo,start,legs[l],a.id,b.id)
      pavedCrossings(x,z,bed,start,b.pos+600)
      continue
    }
    if(!urban){
      regionalSurface(x,z,bed,start,b.pos+600)
      // Linkenheim runs down one track from Rathaus to the points at
      // Friedrichstraße. The regional layer draws the passing loop there.
      if(a.id==='08215:1153'&&b.id==='08215:1152'||b.id==='08215:1153'&&a.id==='08215:1152')continue
      if(a.single===b.single){
        if(!a.single)gap.fill(defaultGap,start,b.pos+601)
      }else{
        const len=b.pos-a.pos
        for(let d=0;d<=len;d++){
          const t=clip((d-len*.5)/Math.min(96,len*.35)+.5)
          const w=t*t*(3-2*t)
          gap[start+d]=defaultGap*(a.single?w:1-w)
        }
      }
      continue
    }
    const depart=a.loop?runningSpan(a.id,false,a.loop):0
    const arrive=b.loop?runningSpan(b.id,true,b.loop):0
    projectPair(x,z,gap,bed,start,legs[l],a.id,b.id,depart,arrive,l===legs.length-1&&!b.loop)
  }
  // The middle of a pair can lie beside both of the rails mapped in a junction.
  for(let k=0;k<x.length;k++)
    if(junctionDistance(x[k],z[k])<3)bed[k]=bed[k]&~(4096|8192)|16|STREET
  for(const stop of stops){
    if(stop.island)fitPair(x,z,gap,stop,islands[stop.id])
    if(stop.albtalPair)fitAlbtal(x,z,gap,stop)
    if(stop.id==='k1106')fitWelschneureut(service,x,z,gap,stop)
    if(stop.id==='k1106'&&!stop.loop)fitHausBethlehem(x,z,gap,stop)
    if(['08121:1123','08121:23','08121:24','08121:31002'].includes(stop.id)){
      for(let d=-135;d<=135;d++)bed[stop.pos+600+d]|=16
    }
    if(stopPairs[stop.id])fitPair(x,z,gap,stop,stopPairs[stop.id])
    // Keep the entire Rintheim terminal platform on its loop. This also
    // leaves clearance for the last carriage and the platform ramp.
    if(stop.id==='k314')gap.fill(0,stop.pos+528,stop.pos+673)
    if(stop.id==='k18'){
      for(let d=-70;d<=70;d++)bed[stop.pos+600+d]|=16
    }
  }
  fitYorck(service,x,z,gap,bed)
  for(let k=0;k<x.length;k++)bed[k]=surfaceAt(x[k],z[k],bed[k])
  return {gap,bed,solo}
}
