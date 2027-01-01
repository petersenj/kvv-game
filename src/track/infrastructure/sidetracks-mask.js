import { alignment,rampFor,sample } from '../alignment.js'
import { railTileSize as size } from '../../network/sidetracks-graph.js'
import { tramPlatformSpans } from '../../stations/tram/station-profile.js'
import { fromPlan,toPlan } from '../../stations/hbf/plaza-survey.js'
import { turnoutLookup } from './sidetracks-turnouts.js'
import { besideRamp } from '../ramp-tracks.js'
import { counterpart } from '../counterpart.js'
import { crossingZones } from '../rail-crossings.js'
import { hausBethlehemLoop } from '../../network/haus-bethlehem-loop.js'

// Keep the *near edge of the rail* outside the requested 3.8 m corridor.
// The extra room covers rail gauge, the web and the offset on a bend.
const pairRadius=4.95,singleRadius=1.52
// Two ramps lie between the two surface tracks. Hide only their own
// rails, up to the points where all four tracks meet.
const rampRadius=site=>besideRamp(site)?2.4:7.65
const key=(x,z)=>x*65536+z
const tile=x=>Math.floor(x/size)
const loopBounds={
  minX:Math.min(...hausBethlehemLoop.link.map(p=>p[0])),
  maxX:Math.max(...hausBethlehemLoop.link.map(p=>p[0])),
  minZ:Math.min(...hausBethlehemLoop.link.map(p=>p[1])),
  maxZ:Math.max(...hausBethlehemLoop.link.map(p=>p[1]))
}

function capsule(x,z,u,v,r,single=false){
  const dx=u-x,dz=v-z
  return {x,z,dx,dz,length:Math.hypot(dx,dz),r,single,
    minX:Math.min(x,u)-r,maxX:Math.max(x,u)+r,minZ:Math.min(z,v)-r,maxZ:Math.max(z,v)+r}
}

// The ground tiles have openings at all three portals, including when
// another service passes beside one. Follow the actual bend at Augarten.
function fixedMasks(){
  // Only the tramway on the forecourt is redrawn. A circular mask around
  // the station also removes the mainline rails beneath the western roofs.
  const masks=[capsule(...fromPlan([-108,-31]),...fromPlan([97,-27]),24),
    capsule(...fromPlan([-129,-50]),...fromPlan([-106,-40]),5.1),
    capsule(...fromPlan([89,-13]),...fromPlan([106.9,-10]),4.5)]
  for(const [a,b] of [['du','go'],['eu','mu'],['ko','au']]){
    const edge=alignment(a,b)
    if(!edge)continue
    const r=rampFor({id:a,pos:0,surface:false},{id:b,pos:edge.metres,surface:true},edge)
    let p=sample(edge,r.mouth-2)
    const last=besideRamp(r.site)?r.outer:r.street+2
    for(let s=r.mouth+2;s<last+4;s+=4){
      const q=sample(edge,Math.min(s,last))
      masks.push(capsule(...p,...q,rampRadius(r.site)))
      p=q
    }
  }
  return masks
}
const fixed=fixedMasks()
// Tracks 21 and 22 join east of the square, between or beside the two
// rails of the selected line. Hide only the rails that are drawn anew.
function plazaThroat(x,z){
  const [u,v]=toPlan([x,z])
  return u>108&&u<138&&Math.abs(v)<16
}

// Return the interval cut from an OSM span by a capsule. Work in the
// span's own reference frame, where its centreline is the horizontal
// axis. Testing just the vertices would miss a long span crossing a ramp.
function intersection(a,ux,uz,length,c){
  const x=c.x-a.x,z=c.z-a.z
  const u=x*ux+z*uz,v=z*ux-x*uz
  const du=c.dx*ux+c.dz*uz,dv=c.dz*ux-c.dx*uz,r=c.r
  if(Math.min(v,v+dv)>r||Math.max(v,v+dv)<-r)return
  let lo=Infinity,hi=-Infinity
  if(Math.abs(v)<=r){
    const d=Math.sqrt(r*r-v*v)
    lo=u-d;hi=u+d
  }
  if(Math.abs(v+dv)<=r){
    const d=Math.sqrt(r*r-(v+dv)**2)
    lo=Math.min(lo,u+du-d);hi=Math.max(hi,u+du+d)
  }
  if(Math.abs(dv)>1e-8){
    const w=r/c.length
    for(let side=-1;side<=1;side+=2){
      const t=(-v-side*w*du)/dv
      if(t<0||t>1)continue
      const s=u+t*du-side*w*dv
      lo=Math.min(lo,s);hi=Math.max(hi,s)
    }
  }
  if(hi>0&&lo<length)return [Math.max(0,lo),Math.min(length,hi)]
}

function tileMask(parts,turnout,loopParts){
  function occupied(x,z){
    for(const c of parts){
      if(x<c.minX||x>c.maxX||z<c.minZ||z>c.maxZ)continue
      const dx=x-c.x,dz=z-c.z
      const t=c.length?Math.max(0,Math.min(1,(dx*c.dx+dz*c.dz)/(c.length*c.length))):0
      if((dx-c.dx*t)**2+(dz-c.dz*t)**2<=c.r*c.r)return true
    }
    return false
  }
  function closest(x,z,singleOnly=false){
    let nearest,distance=Infinity
    for(const c of parts){
      if(singleOnly&&!c.single)continue
      const dx=x-c.x,dz=z-c.z
      const t=c.length?Math.max(0,Math.min(1,(dx*c.dx+dz*c.dz)/(c.length*c.length))):0
      const d=(dx-t*c.dx)**2+(dz-t*c.dz)**2
      if(d<distance){
        distance=d
        nearest={x:c.x+c.dx*t,z:c.z+c.dz*t,part:c}
      }
    }
    if(nearest)nearest.distance=Math.sqrt(distance)
    return nearest
  }
  function visible(a,b,blade,emit,loop=false,edge){
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)
    if(length<.001)return
    const minX=Math.min(a.x,b.x),minZ=Math.min(a.z,b.z)
    const maxX=Math.max(a.x,b.x),maxZ=Math.max(a.z,b.z)
    let intervals
    for(const c of loop?loopParts:parts){
      if(c.except?.includes(edge)||c.only&&!c.only.includes(edge)||(blade&&c.elevation!=null)||maxX<c.minX||minX>c.maxX||maxZ<c.minZ||minZ>c.maxZ)continue
      const cut=intersection(a,dx/length,dz/length,length,c)
      if(!cut)continue
      // The active line hides its underlying OSM rails. Keep the second
      // railway intact where one line passes over the other.
      if(c.elevation!=null&&Number.isFinite(a.y)&&Number.isFinite(b.y)){
        const h=a.y+(b.y-a.y)*((cut[0]+cut[1])/(2*length))
        if(Math.abs(h-c.elevation)>2.25)continue
      }
      if(!cut[0]&&cut[1]===length)return
      if(!intervals)intervals=[]
      intervals.push(cut)
    }
    if(!intervals)return emit(0,1)
    let from=0
    for(const [lo,hi] of intervals.sort((a,b)=>a[0]-b[0])){
      if(lo>from+.02)emit(from/length,lo/length)
      from=Math.max(from,hi)
    }
    if(length>from+.02)emit(from/length,1)
  }
  return {visible,closest,occupied,turnout}
}

// Coarse lookup for the complete service handles loops and a change of
// route. Only sample the metre-indexed alignment in detail near a loaded
// tile. An extra 16 m on each side covers the index's maximum overhang.
export function buildRailMask(track){
  const bins=new Map(),stride=16
  const crossings=track.route&&track.frame?crossingZones(track):[]
  const single=s=>crossings.some(q=>s>=q.from&&s<q.to)||(track.singleAt?.(s)??track.singleRail??false)
  const hideHausBethlehemLoop=track.route.stops?.some(stop=>stop.id==='k1106'&&stop.loop)
  const begin=track.begin??-352,finish=track.finish??track.route.end+352
  // Capsules have round end caps. Keep them inside the railway drawn by
  // buildSection, including the final, partly occupied spatial-index bin.
  const first=begin+(single(begin)?singleRadius:pairRadius)
  const last=finish-(single(finish)?singleRadius:pairRadius)
  const platforms=[]
  for(const stop of track.route.stops||[]){
    if(stop.technical||stop.index<track.low||stop.index>track.high)continue
    const spans=tramPlatformSpans(track,stop).map(span=>({...span,track}))
    const other=counterpart(track,stop)
    if(other)spans.push(...tramPlatformSpans(other.track,other.stop).map(span=>({...span,track:other.track})))
    for(const span of spans){
      if(span.world){platforms.push(capsule(...span.world,span.radius));continue}
      for(let d=span.start;d<span.end;d+=6){
        const next=Math.min(span.end,d+6)
        const [x,,z]=span.track.at(d,span.offset(d))
        const [u,,v]=span.track.at(next,span.offset(next))
        platforms.push(capsule(x,z,u,v,span.radius))
      }
    }
  }
  for(let s=first;s<last;s+=stride){
    const [x,,z]=track.at(s+stride/2,0)
    for(let i=tile(x-44);i<=tile(x+44);i++)for(let j=tile(z-44);j<=tile(z+44);j++){
      const k=key(i,j)
      if(!bins.has(k))bins.set(k,[])
      bins.get(k).push(s)
    }
  }
  const turnout=turnoutLookup(track,(x,z)=>bins.get(key(tile(x),tile(z)))||[],stride)
  return (ix,iz)=>{
    const x=ix*size,z=iz*size
    const near=c=>c.minX<x+size+20&&c.maxX>x-20&&c.minZ<z+size+20&&c.maxZ>z-20
    const parts=fixed.filter(near).concat(platforms.filter(near))
    const loopNear=!hideHausBethlehemLoop&&near(loopBounds)
    const loopParts=loopNear?parts.slice():parts
    for(const start of bins.get(key(ix,iz))||[]){
      for(let s=start;s<Math.min(last,start+stride);s+=2){
        const one=single(s+1)
        // Where the service hands over the second track, a wide capsule
        // would cut the first metres out of it. Hide each rail on its own.
        if(!one&&(track.soloAt?.(s+7)||track.soloAt?.(s-5))){
          const apart=-2*track.railOffset(s+1)
          for(const side of [0,apart]){
            if(side&&(track.soloAt(s+2+singleRadius)||track.soloAt(s-singleRadius)))continue
            const [a,y,b]=track.at(s,side),[u,h,v]=track.at(Math.min(s+2,last),side)
            const rail=capsule(a,b,u,v,singleRadius,true)
            rail.elevation=.5*(y+h)-11.5
            parts.push(rail)
          }
          continue
        }
        const off=one?0:-(track.railOffset?.(s+1)??1.875)
        const [a,y,b]=track.at(s,off),[u,h,v]=track.at(Math.min(s+2,last),off)
        // A tunnel below the street must not erase a crossing surface railway.
        const level=track.level?.(s+1)??Math.max(y,h)
        if(level<4.60)continue
        const section=track.route.ramps?.find(r=>{
          const tail=besideRamp(r.site)?.tail||0
          return s+2>r.start-tail&&s<r.end+tail
        })
        const ramp=level<11.46||!!besideRamp(section?.site)
        if(!one&&!ramp&&plazaThroat(a,b)){
          for(const offset of [0,2*off]){
            const [lx,ly,lz]=track.at(s,offset),[ux,uy,uz]=track.at(Math.min(s+2,last),offset)
            const rail=capsule(lx,lz,ux,uz,singleRadius,true)
            rail.elevation=.5*(ly+uy)-11.5
            parts.push(rail)
          }
          continue
        }
        const cut=capsule(a,b,u,v,ramp?rampRadius(section?.site):one?singleRadius:pairRadius,one&&!ramp)
        if(!ramp)cut.elevation=.5*(y+h)-11.5
        parts.push(cut)
        // The other track of a crossing is shown right up to the pair. The
        // wide round mask there would leave a gap of several metres.
        const zone=crossings.find(q=>s+2>q.from-8&&s<q.to+8)
        if(zone){
          cut.except=zone.other
          const from=Math.max(s,s>=zone.to?zone.to+1:s),to=Math.min(s+2,s<zone.from?zone.from-1:s+2)
          if(!one&&to>from){
            const [px,py,pz]=track.at(from,2*off),[qx,qy,qz]=track.at(to,2*off)
            const rail=capsule(px,pz,qx,qz,1)
            rail.elevation=.5*(py+qy)-11.5
            rail.only=zone.other
            parts.push(rail)
          }
        }
        if(loopNear){
          for(const offset of one?[0]:[0,-2*(track.railOffset?.(s+1)??1.875)]){
            const [lx,ly,lz]=track.at(s,offset),[ux,uy,uz]=track.at(Math.min(s+2,last),offset)
            const rail=capsule(lx,lz,ux,uz,singleRadius,true)
            if(!ramp)rail.elevation=.5*(ly+uy)-11.5
            loopParts.push(rail)
          }
        }
      }
    }
    return {...tileMask(parts,turnout,loopParts),hideHausBethlehemLoop}
  }
}
