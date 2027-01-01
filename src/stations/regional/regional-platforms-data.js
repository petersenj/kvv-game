import survey from '../../data/regional-platforms-data.json' with {type:'json'}
import { hasProfile,profileHeight } from './platform-profile.js'
import { withPlatformEvidence } from './platform-evidence.js'

// The route and landscape use the same metre grid. The railhead sits 70 mm
// above Track.frame(). Keep these queries usable from the simulation in Node.
const stations=withPlatformEvidence(survey.stops)
export const regionalSurvey=stop=>stop.virtual?undefined:stations[stop.id]
export const hasRegionalPlatforms=stop=>!!stop && !!regionalSurvey(stop)
// Use the measured face of an island, including a change in height
// along that face. The track picker and station map must agree.
export function faceDimensions(boarding){
  const {platform,ref,x,z}=boarding||{}
  const published=platform?.publishedFaces?.[ref]
  if(published)return {...published}
  if(!platform||!platform.operator&&!hasProfile(platform))return
  const info={operator:platform.operator||'Profil',height:Math.round(100*profileHeight(platform,x,z)),
    profile:hasProfile(platform),length:platform.faceLengths?.[ref]??platform.listedLength}
  if(platform.publishedHeights)info.heights=platform.publishedHeights
  if(platform.source)info.source=platform.source
  return info
}
const boarding=new WeakMap()
const fitted=new WeakMap()
const wideSurvey=new Set(['de:08215:1550:1:1','08215:1123','08215:1152','08215:1408','08215:8301','08215:32009'])

// The train follows smoothed curves between survey points. Keep the platform
// edge clear of that particular route, including optional track choices. Only
// the affected part of an outline moves, never the source data or its roofs.
export function alignedSurvey(track,stop){
  const record=regionalSurvey(stop)
  if(!record)return null
  let cache=fitted.get(track)
  if(!cache)fitted.set(track,cache=new WeakMap())
  if(cache.has(stop))return cache.get(stop)
  const [ox,oz]=record.origin
  // The rigid 20 m vehicle swings farther out on the Hubstraße bridge.
  // Keep the curved lip's surveyed clearance when fitting a service path.
  const minimum=stop.id==='k1510'?1.60:1.455
  let radius=0
  const mid=track.frame(stop.pos)
  for(const p of record.platforms)for(const [x,z] of p.outline){
    radius=Math.max(radius,Math.hypot(x+ox-mid.x,z+oz-mid.z))
  }
  const frames=[]
  const limit=Math.ceil((radius*1.1+8)/3)
  for(let i=-limit;i<=limit;i++){
    const s=stop.pos+i*3,f=track.frame(s)
    frames.push({x:f.x-ox,z:f.z-oz,s,b:f.b,c:f.c})
  }
  function clearance(x,z,face){
    let winner=null,best=face?17:5
    for(const f of frames){
      const a=f.x-x,b=f.z-z
      const d=a*a+b*b
      if(d<best){best=d;winner=f}
    }
    if(!winner)return
    const f=track.frame(winner.s+(x-winner.x)*winner.b-(z-winner.z)*winner.c)
    const gap=(x+ox-f.x)*f.c+(z+oz-f.z)*f.b
    const dist=Math.abs(gap)
    if(dist<.66 || dist>=minimum&&dist<=1.74)return
    if(dist>1.74){
      // Move only the outer boarding lip of the platform toward the
      // surveyed track. In particular do not pull the rear of an island.
      if(!face||dist>(wideSurvey.has(stop.id)?3.74:2.58))return
      const [a,b]=face
      const dx=b[0]-a[0],dz=b[1]-a[1]
      if((dx*f.b-dz*f.c)*Math.sign(gap)<.91*Math.hypot(dx,dz))return
    }
    const delta=Math.sign(gap)*((dist>1.74?1.74:minimum)-dist)
    return [x+f.c*delta,z+f.b*delta]
  }
  const platforms=record.platforms.map(p=>{
    const outline=[],edges=[],labels=new Map(p.edges)
    // At Zeutern and Gochsheim the mapped line ref is not the public
    // platform number. Match these islands to the two KVV stop points.
    if(p.osm==='w228464299'||p.osm==='w228464317'){
      for(const [i,ref] of labels)labels.set(i,ref==='1'?'2':'1')
    }
    const ring=p.outline
    const faces=ring.map((a,i)=>labels.has(i)&&(!stop.railRef||!labels.get(i)||
      labels.get(i).replace(/[abc]$/,'')===stop.railRef)?[a,ring[(i+1)%ring.length]]:null)
    const corrected=ring.map(([x,z],i)=>clearance(x,z,faces[i]||faces[(i+ring.length-1)%ring.length]))
    for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length
      const [x,z]=ring[i],[u,v]=ring[j]
      const points=[corrected[i]||ring[i]]
      const n=Math.ceil(Math.hypot(u-x,v-z)/2.5)
      let adjusted=corrected[i]
      for(let k=1;k<n;k++){
        const a=x+(u-x)*k/n,b=z+(v-z)*k/n
        const pt=clearance(a,b,faces[i])
        if(pt&&!adjusted&&k>1)points.push([a-(u-x)/n,b-(v-z)/n])
        if(pt||adjusted||(k===n-1&&corrected[j]))points.push(pt||[a,b])
        adjusted=pt
      }
      for(const pt of points){
        // A short end cap can collapse when both vertices project onto
        // the same line. Keep the label of the edge leaving that corner.
        const last=outline.at(-1)
        if(last&&Math.hypot(last[0]-pt[0],last[1]-pt[1])<.016){
          outline.pop()
          if(edges.at(-1)?.[0]===outline.length)edges.pop()
        }
        if(labels.has(i))edges.push([outline.length,labels.get(i)])
        outline.push(pt)
      }
    }
    if(Math.hypot(outline.at(-1)[0]-outline[0][0],outline.at(-1)[1]-outline[0][1])<.016){
      outline.pop()
      if(edges.at(-1)?.[0]===outline.length)edges.pop()
    }
    return outline.length===ring.length&&!corrected.some(Boolean)&&
      p.edges.every(([i,ref])=>labels.get(i)===ref)?p:{...p,outline,edges}
  })
  const station={...record,platforms}
  cache.set(stop,station)
  return station
}

// On these rails a train can call at two different platforms. Match the
// KVV stop code to the surveyed side. At Ittersbach the outer IFOPT tags
// are reversed relative to the stop coordinates and the track numbers.
// Code 3 serves the island, on the same rail as code 2.
const sharedRails={
  '08215:1132':{'1':'w193494491','2':'w193494489'},
  '08215:1408':{'1':'w404291913','2':'w404291890','3':'w404291896'},
  '08215:1231':{'4':'w289565553'},
  '08235:9558':{'1':'w819186416'}
}

// Pick the usable edge facing the moving train, not a platform centroid. Even
// on one island the correct side can change with the selected running track.
export function boardingEdge(track,stop){
  const station=alignedSurvey(track,stop)
  if(!station)return null
  let cache=boarding.get(track)
  if(!cache)boarding.set(track,cache=new WeakMap())
  if(cache.has(stop))return cache.get(stop)
  const [ox,oz]=station.origin
  let best=null,score=Infinity
  // On a manually selected track the timetable can still name the original
  // platform. Prefer the mapped face on the chosen rail, even in a tie.
  const faces=sharedRails[stop.id]
  const preferred=faces?.[stop.railRef]??faces?.[stop.platformCode]
  const frames=[5,14,24,31,0].map(d=>track.frame(stop.pos-d))
  for(const platform of station.platforms){
    const {outline,edges}=platform
    for(const [i,ref] of edges){
      const [x,z]=outline[i],end=outline[(i+1)%outline.length]
      const dx=end[0]-x,dz=end[1]-z,len=Math.hypot(dx,dz)
      if(!len)continue
      for(const f of frames){
        const u=f.x-ox-x,v=f.z-oz-z
        const t=Math.max(0,Math.min(1,(dx*u+dz*v)/(len*len)))
        const a=t*dx-u,b=t*dz-v
        const lateral=a*f.c+b*f.b
        const along=a*f.b-b*f.c
        const mismatch=Math.abs((dx*f.c+dz*f.b)/len)
        // Rings run counter-clockwise in the x,z plane. Penalise a back
        // face in case this is a narrow island between parallel tracks.
        const back=(u*dz-v*dx)<0
        const other=ref&&stop.railRef&&ref.replace(/[abc]$/,'')!==stop.railRef
        // Only break ties between nearby parallel edges. A manual switch
        // to another running track takes priority over the scheduled side.
        const sameRail=platform.osm===preferred&&!other&&!back&&Math.abs(lateral)<2.1
        const cost=Math.abs(Math.abs(lateral)-1.62)+Math.abs(along)*.75+mismatch*3+(back?3:0)+(other?1.5:0)-(sameRail?.65:0)
        if(cost>=score)continue
        score=cost
        best={platform,ref,side:lateral<0?-1:1,x:x+t*dx,z:z+t*dz}
      }
    }
  }
  cache.set(stop,best)
  return best
}
export const platformSide=(track,stop)=>stop.platformSide??boardingEdge(track,stop)?.side??1

// At an intermediate reversal the simulator swaps cabs before opening
// the doors. A surveyed edge stays put, but its side relative to us flips.
export function exitSide(track,stop){
  const side=platformSide(track,stop)
  const changesCab=stop.turnback&&stop.index===track.high&&stop.index+1<track.route.stops.length
  return changesCab&&stop.platformSide==null&&boardingEdge(track,stop)?-side:side
}

export function platformLevel(track,stop){
  const rail=track.height(stop.pos)
  if(!hasRegionalPlatforms(stop))return rail+.375
  const edge=boardingEdge(track,stop)
  return rail+.07+(edge?profileHeight(edge.platform,edge.x,edge.z):.55)
}

// Suppress only the duplicate LoD2 shell when rendering the mainline hall.
// The passenger building, tower and the tram shelters at k89 remain intact.
export function suppressRegionalPlatformBuilding({ix,iz,style,seed,x,z}){
  if(style!==12)return false
  // The regional hall and west canopies already model the measured supports.
  return Math.hypot(x-247.61,z-1085.82)<.15 ||
    (ix===0 && ((iz===5 && [167,27].includes(seed)) || (iz===6 && [230,141].includes(seed))))
}

// Cross-section of a platform in the train frame, in metres relative to the
// moving track. Used for the stop board, door selection and passenger paths.
export function sections(frame,station){
  const [ox,oz]=station.origin
  const {c,b}=frame,x=frame.x-ox,z=frame.z-oz
  const result=[]
  for(const p of station.platforms){
    const cuts=[],ring=p.outline
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const a=ring[j],d=ring[i],u=(a[0]-x)*b-(a[1]-z)*c,v=(d[0]-x)*b-(d[1]-z)*c
      if((u>0)===(v>0))continue
      const t=u/(u-v)
      cuts.push((a[0]-x+(d[0]-a[0])*t)*c+(a[1]-z+(d[1]-a[1])*t)*b)
    }
    cuts.sort((a,b)=>a-b)
    for(let i=0;i+1<cuts.length;i+=2){
      const l=cuts[i],r=cuts[i+1],side=r+l<0?-1:1
      const edge=side>0?l:-r,outer=side>0?r:-l
      if(edge>50 || outer<1.78 || outer-edge<.62)continue
      result.push({platform:p,edge,outer,side})
    }
  }
  return result.sort((a,b)=>a.edge-b.edge)
}

// Each bit is one pair of sliding leaves. Require platform at both
// edges of the doorway, also when the player stops away from the board.
export function doorRelease(track,stop,pos,centers,side){
  if(!hasRegionalPlatforms(stop))return (1<<centers.length)-1
  const station=alignedSurvey(track,stop)
  let result=0
  for(const [i,d] of centers.entries()){
    if([-.62,.62].every(offset=>sections(track.frame(pos-d+offset),station)
      .some(q=>q.side===side&&q.edge>=1.15&&q.edge<2.6)))result|=1<<i
  }
  return result
}
