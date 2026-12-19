import { getRailGraph } from '../network/sidetracks-graph.js'

// Four-way tram junctions are much wider than the pair of tracks rendered
// for the player's route. The normal rail mask also cuts the other arms
// where they cross the running line. Reconnect them at the surveyed points.
const locations={
  k51:[-2889,-803,37], k7:[2396,-326,39], k3:[1416,-642,50],
  k85:[867,-274,37], k603:[-1492,-301,56],k605:[-1584,374,60],
  k107:[-4494,-3567,64],
  tullaDepot:[2584,-264,27]
}
const site=id=>id?.replace(/^(k\d+)[wens]$/,'$1')
const measure=([x,z],[a,b])=>Math.hypot(x-a,z-b)
const saved=new Map(),instances=new WeakMap()

// Trace only connected OSM ways. A road crossing may subdivide a tram
// track into several pieces despite there being no switch at the road.
function branches(location){
  if(saved.has(location))return saved.get(location)
  const [x,z,r]=location,g=getRailGraph(),arms=[],seen=new Set()
  for(const edge of g.nearby(x,z,r))for(const end of [false,true]){
    if(!(edge.flags&(end?512:256))||!(edge.flags&1)||seen.has(edge.id))continue
    const first=end?edge.points.at(-1):edge.points[0]
    if(measure(first,location)>r)continue
    const points=[first],chain=[0],tags=[]
    let next={id:edge.id,reverse:end}
    while(next&&chain.at(-1)<99&&!seen.has(next.id)){
      const e=g.edges[next.id]
      seen.add(e.id)
      const coords=next.reverse?e.points.slice().reverse():e.points
      for(const q of coords.slice(1)){
        const l=measure(points.at(-1),q)
        if(l<.0001)continue
        tags.push(e.flags)
        chain.push(chain.at(-1)+l)
        points.push(q)
        if(chain.at(-1)>99)break
      }
      if(e.flags&(next.reverse?256:512))break
      const opts=g.options(e.id,next.reverse).filter(n=>Math.abs(n.yaw)<.6)
      next=opts.length===1?opts[0]:null
    }
    if(chain.at(-1)<7)continue
    const length=chain.at(-1),samples=[]
    const count=Math.ceil(length/1.29)
    let j=1
    for(let i=0;i<=count;i++){
      const d=i*length/count
      while(j<chain.length-1&&d>chain[j])j++
      const [u,v]=points[j-1],[a,b]=points[j],l=chain[j]-chain[j-1],t=(d-chain[j-1])/l
      samples.push({x:u+(a-u)*t,z:v+(b-v)*t,dx:(a-u)/l,dz:(b-v)/l,d})
    }
    arms.push({points,chain,tags,samples})
  }
  saved.set(location,arms)
  return arms
}

function missingLinks(track,stop,location){
  // The tapered edge of Rheinbergstraße platform 2 stays very close
  // to the loop beyond the points. Extend its return rail to the first
  // fully separated arc outside the shared platform mask.
  const reach=stop.id==='k107'&&!stop.loop?8.7:6.32
  const frames=[]
  for(let s=Math.max(track.begin,stop.pos-226);s<=Math.min(track.finish,stop.pos+226);s+=2){
    const {x,z,b,c,offset:g,y}=track.frame(s)
    if(y<11.38)continue
    frames.push({x:x-g*c,z:z-g*b,b,c,g})
  }
  const links=[]
  if(!frames.length)return links
  function nearby({x,z,dx,dz}){
    let q,best=Infinity
    for(const f of frames){
      const sq=(x-f.x)**2+(z-f.z)**2
      if(sq<best){q=f;best=sq}
    }
    const a=(x-q.x)*q.c+(z-q.z)*q.b,l=(x-q.x)*q.b-(z-q.z)*q.c
    const d=Math.hypot(a,Math.max(Math.abs(l)-1,0)),dot=Math.abs(dx*q.b-dz*q.c)
    const offset=Math.abs(a)-q.g
    const rail=dot>.86&&Math.abs(offset)<1.8&&d<4.2?(a>0?1:2):null
    return {d,rail,error:Math.abs(offset)+4*(1-dot)}
  }
  for(const {points,chain,tags,samples} of branches(location)){
    const hits=samples.map(nearby)
    // Smoothed running curves can differ from their raw control polygon
    // by over two metres. Avoid laying a second rail along such a curve.
    if(!hits.some(q=>q.error>3.1))continue
    let first=hits.findIndex(q=>q.d<reach)
    if(first<0)continue
    let last=hits.length-1
    while(last>first&&hits[last].d>=reach)last--
    first=Math.max(0,first-1)
    last=Math.min(samples.length-1,last+1)
    const u=samples[first],v=samples[last]
    if(v.d-u.d<1.6)continue
    const path=[[u.x,u.z]],flags=[]
    for(let i=1;i<points.length;i++){
      if(chain[i]<=u.d+.001)continue
      flags.push(!!(tags[i-1]&(8192|16)))
      if(chain[i]>=v.d-.001)break
      path.push(points[i])
    }
    path.push([v.x,v.z])
    links.push({points:path,flags,a:!first?hits[0].rail:null,
      b:last===samples.length-1?hits[last].rail:null})
  }
  return links
}

export function junctionFan(track,stop){
  if(stop.background||stop.counterpart)return
  const key=site(stop.id),location=locations[key]
  const first=site(track.route.ids[stop.index-1])!==key
  if(!location||!first&&stop.id!=='k7')return
  let byStop=instances.get(track)
  if(!byStop){byStop=new Map();instances.set(track,byStop)}
  if(byStop.has(stop.pos))return byStop.get(stop.pos)
  const links=first?missingLinks(track,stop,location):[]
  if(stop.id==='k7')links.push(...missingLinks(track,stop,locations.tullaDepot))
  const fan=links.length?{track,stop,base:track.frame(stop.pos),links,pair:{running:1}}:undefined
  byStop.set(stop.pos,fan)
  return fan
}
