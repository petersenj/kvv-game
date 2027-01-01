// At two tunnel ramps, the surface tracks pass on either side of the
// cutting, so each direction follows a rail of its own.
//
// Kaiserplatz, between Europaplatz and Mühlburger Tor: the surface tracks
// split into a one-way ring, used counter-clockwise. Trams towards the
// city follow the southern arc, trams from the city the northern one. Two
// short links close the ring. The western link is the turning track.
//
// Durlacher Allee, between Durlacher Tor and Gottesauer Platz: eastbound
// trams pass south of the ramp, westbound trams north of it.
// © OpenStreetMap contributors, 2026-12-24, EPSG:25832.
import raw from '../data/rail-data.json' with {type:'json'}
import {getRailGraph} from '../network/sidetracks-graph.js'

const outbound=raw['k37w/mu'],inbound=raw['mu/k37w']
// Each rail beyond the western points, where both run as an ordinary pair.
// Listed from Mühlburger Tor towards the ring.
const north=[[-1030.89,-811.22],[-1008.37,-810.7],[-988.08,-809.76],[-972.19,-809.58]]
const south=[[-1030.99,-808.41],[-1008.19,-807.7],[-988.53,-806.94],[-978.85,-806.7]]
const throat=-956
const outer=[...outbound.filter(([x])=>x>throat),...north.slice().reverse()]
const inner=[...south,...inbound.filter(([x])=>x>throat)]

// The rails beside the eastern ramp, both listed from west to east.
const eastbound=[[1419.6,-609.4],[1458.8,-597.7],[1476.9,-592.4],[1500.2,-585.4],
  ...raw['k3/go'].slice(1,-1),[1965.7,-438.9]]
const westbound=[[1432,-609.2],[1458.3,-601.7],[1483.8,-594],[1502.4,-588.3],
  ...raw['go/k3'].slice(1,-1).reverse(),[1927.7,-453.3]]

const clip=t=>Math.max(0,Math.min(1,t))
const smooth=t=>{t=clip(t);return t*t*(3-2*t)}
const gapTo=([x,z],path)=>{
  let best=Infinity
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],dx=path[i][0]-a,dz=path[i][1]-b
    const t=clip(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz))
    best=Math.min(best,Math.hypot(x-a-t*dx,z-b-t*dz))
  }
  return best
}
const chainOf=path=>{
  const chain=[0]
  for(let i=1;i<path.length;i++)
    chain.push(chain[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
  return chain
}
const same=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<.011
const cache=new Map()

// At the turning track the ring continues under the whole train, before
// and after the stop.
function ringRail(key,from,to){
  const path=raw[key]
  let rail=path.filter(([x])=>x>throat)
  if(from==='mu')rail=[...south,...rail]
  if(to==='mu')rail=[...rail,...north.slice().reverse()]
  const link=raw['mu/k38'],turn=raw['k38/k37w']
  if(from==='k38')rail=[...link.slice(link.findIndex(([x,z])=>z< -795),-1),...rail]
  if(to==='k38')rail=[...rail,...turn.slice(1,turn.findIndex(([x])=>x> -612))]
  return rail
}

// Only the pairs outside the limits west and east are drawn and driven as
// double track. The road surface was cut along the line cut, which follows
// the northern tunnel rail instead of the centre of the ramp. Beyond the
// head of the ramp, all four rails take tail metres to join.
const sites={
  mu:{
    legs:new Set(['k37w/mu','mu/k37w','k37w/k38','k38/k37w','mu/k38','k38/mu']),
    north:outer,south:inner,west:-953,east:-612,minGap:2.94,tail:0,
    cut:[[-809.36,-800.62],[-955.61,-809.33]],
    rail:ringRail,
    // Fade into the ordinary alignment on the straight pairs, and under the
    // unused continuation beyond the turning track. The curve from
    // Grashofstraße only joins these tracks at the points.
    weight(x,d,n,from,to,curve){
      return Math.min(smooth((x+(curve?980:1010))/20),smooth((-360-x)/25),
        from==='k38'?smooth(d/15):1,to==='k38'?smooth((n-d)/15):1)
    }
  },
  go:{
    legs:new Set(['k3/go','go/k3']),
    north:westbound,south:eastbound,west:1538,east:1854,minGap:2.7,tail:34,
    cut:[[1622.84,-547.21],[1804.88,-492.71]],
    rail:key=>key==='k3/go'?eastbound:westbound.slice().reverse(),
    weight:x=>Math.min(smooth((x-1482)/25),smooth((1908-x)/20))
  }
}
// Ramps with surface tracks close to both sides of the cutting.
export const besideRamp=site=>sites[site]

// The exact running rail of a leg, sampled every metre.
function survey(site,key){
  if(cache.has(key))return cache.get(key)
  const [from,to]=key.split('/'),{north,south,west,east,minGap}=site
  const rail=site.rail(key,from,to)
  const chain=chainOf(rail),end=chain.at(-1),n=Math.floor(end)
  let j=1
  const at=d=>{
    d=Math.max(0,Math.min(end,d))
    while(j>1&&chain[j-1]>d)j--
    while(j<chain.length-1&&chain[j]<d)j++
    const t=(d-chain[j-1])/(chain[j]-chain[j-1]),[x,z]=rail[j-1]
    return [x+t*(rail[j][0]-x),z+t*(rail[j][1]-z)]
  }
  // Ease the angles between survey nodes without cutting the curve.
  const points=Array.from({length:n+1},(_,d)=>{
    const r=Math.min(3,d,n-d)
    let x=0,z=0
    for(let k=-r;k<=r;k++){const p=at(d+k);x+=p[0];z+=p[1]}
    return [x/(2*r+1),z/(2*r+1)]
  })
  const open=points.map(([x])=>x>west&&x<east)
  const first=open.indexOf(true),last=open.lastIndexOf(true),g=getRailGraph()
  const other=p=>Math.max(minGap,gapTo(p,north),gapTo(p,south))
  const edge=d=>d>0&&d<n?other(points[d]):0
  const before=edge(first),after=edge(last)
  const samples=points.map((p,d)=>{
    const a=points[Math.max(0,d-2)],b=points[Math.min(n,d+2)]
    const gap=open[d]?before*(1-smooth((d-first)/30))+after*(1-smooth((last-d)/30)):other(p)
    let flags,distance=.6
    for(const e of g.nearby(...p,.6)){
      const q=g.project(e,...p)
      if(q.distance<distance){distance=q.distance;flags=e.flags}
    }
    return {x:p[0],z:p[1],gap,flags,yaw:Math.atan2(b[0]-a[0],a[1]-b[1])}
  })
  const weights=curve=>samples.map((p,d)=>site.weight(p.x,d,n,from,to,curve))
  const result={chain,rail,samples,straight:weights(false),curve:weights(true),first,last}
  cache.set(key,result)
  return result
}

// Runs after the route smoothing, which would pull the tight ring almost a
// metre off its rails. Returns the headings along the actual rail, because
// the centre of a separating pair is not parallel to it.
export function fitRampTracks(service,x,z,gap,bed,from=-Infinity){
  const headings=[],oneWay=[]
  for(const [l,leg] of service.legs.entries()){
    const key=service.ids[l]+'/'+service.ids[l+1]
    const site=Object.values(sites).find(site=>site.legs.has(key))
    if(!site)continue
    const {chain,rail,samples,straight,curve,first,last}=survey(site,key)
    const north=service.stops.slice(l,l+2).some(stop=>stop.id==='mu'&&stop.north)
    const weights=north?curve:straight
    // The stops at either end can move. Align both paths at a common node.
    let shift
    for(let i=1;i<leg.points.length-1&&shift==null;i++){
      const j=rail.findIndex(p=>same(p,leg.points[i]))
      if(j>=0)shift=leg.chain[i]-chain[j]
    }
    if(shift==null)continue
    const start=service.stops[l].pos+shift
    oneWay.push([start+first,start+last])
    for(const [d,p] of samples.entries()){
      const s=Math.round(start)+d,i=600+s
      const w=weights[d]*(Number.isFinite(from)?smooth((s-from)/30):1)
      if(!w||i<0||i>=x.length)continue
      const c=Math.cos(p.yaw),b=Math.sin(p.yaw)
      x[i]+=(p.x-.5*p.gap*c-x[i])*w
      z[i]+=(p.z-.5*p.gap*b-z[i])*w
      gap[i]+=(p.gap-gap[i])*w
      if(p.flags!=null&&w>.5)bed[i]=p.flags
      headings.push([i,p.yaw,w])
    }
  }
  return {headings,oneWay}
}

// The surface trams run about 5 m from the centre of the ramp. Both ramps
// lead east to west, so one side of the track always faces south.
export function rampWall(track,s,side,site){
  const {cut,north,south}=sites[site]
  const f=track.frame(s),x=f.x-f.offset*f.c,z=f.z-f.offset*f.b
  const [[u,v],[p,q]]=cut,len=Math.hypot(p-u,q-v),nx=-(q-v)/len,nz=(p-u)/len
  const offset=((x-u)*nx+(z-v)*nz)*Math.sign(nx*f.c+nz*f.b)
  const rail=gapTo([x,z],side*f.b>0?south:north)
  return {rail,wall:Math.min(5.15,Math.max(3.46,Math.min(rail-1.75,5.28-side*offset)))}
}
