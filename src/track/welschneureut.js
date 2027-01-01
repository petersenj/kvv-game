import { getRailGraph } from '../network/sidetracks-graph.js'

// Neureut Welschneureuter Straße to Haus Bethlehem is double track. The
// timetable path knows only the northbound rail. Put each direction on its
// own mapped rail, from the switches south of the platforms to the stop.
// Both tracks belong to the service from the straight section onwards.
// First and last point of the southbound and the northbound rail, on OSM nodes.
const ends=[
  [[-1728.88,-4601.55],[-1568.11,-3332.72]],
  [[-1692.58,-4627.74],[-1564.78,-3329.58]]
]
const pairFrom=-4040,loopEnd=-3480,cap=6
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
let rails
// Shortest way over the switches from one mapped point to the other.
function railBetween([a,b]){
  const g=getRailGraph(),seen=new Set(),same=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<.02
  const queue=[]
  for(const edge of g.nearby(...a,.02)){
    if(same(edge.points[0],a))queue.push({edge,reverse:false,length:0})
    if(same(edge.points.at(-1),a))queue.push({edge,reverse:true,length:0})
  }
  while(queue.length){
    queue.sort((p,q)=>q.length-p.length)
    const n=queue.pop(),key=2*n.edge.id+Number(n.reverse)
    if(seen.has(key)||n.length>1500)continue
    seen.add(key)
    const points=n.reverse?n.edge.points.slice().reverse():n.edge.points
    const all=[...(n.points||[]),...points.slice(n.points?1:0)]
    if(same(all.at(-1),b))return all
    for(const turn of g.options(n.edge.id,n.reverse))if(Math.abs(turn.yaw)<.69)
      queue.push({edge:g.edges[turn.id],reverse:turn.reverse,length:n.length+n.edge.length,points:all})
  }
  throw Error('No rail from Welschneureuter Straße to Haus Bethlehem')
}
// Nearest point on a rail. Points before or behind its ends do not count.
function project(rail,x,z){
  let best={d:Infinity}
  for(let i=1;i<rail.length;i++){
    const [u,v]=rail[i-1],a=rail[i][0]-u,b=rail[i][1]-v
    const t=((x-u)*a+(z-v)*b)/(a*a+b*b),k=Math.max(0,Math.min(1,t))
    const d=Math.hypot(x-u-k*a,z-v-k*b)
    if(d<best.d)best={d,x:u+k*a,z:v+k*b,within:!(i===1&&t<0||i===rail.length-1&&t>1)}
  }
  return best
}
export function fitWelschneureut({stops},x,z,gap,stop){
  const i=stops.indexOf(stop)
  for(const dir of [-1,1]){
    const other=stops[i+dir]
    if(other?.id!=='k1110')continue
    rails??=ends.map(railBetween)
    const [own,peer]=dir<0?rails:[rails[1],rails[0]]
    const from=Math.min(stop.pos,other.pos)+600,to=Math.max(stop.pos,other.pos)+600
    for(let k=from;k<=to;k++){
      const p=project(own,x[k],z[k])
      if(p.d>6||!p.within)continue
      const w=stop.loop?ease((loopEnd-z[k])/25):1
      if(!w)continue
      const q=project(peer,p.x,p.z),paired=ease((p.z-pairFrom)/8)
      // The alignment lies halfway between the two rails of a pair.
      x[k]+=w*(p.x+.5*paired*(q.x-p.x)-x[k])
      z[k]+=w*(p.z+.5*paired*(q.z-p.z)-z[k])
      gap[k]+=w*(paired*Math.hypot(q.x-p.x,q.z-p.z)-gap[k])
    }
  }
}

// Smoothing stretches the change from one to two tracks over 20 m, where the
// second track would slide across from the first. Change within one metre at
// the border of two drawn sections instead. The running rail stays in place.
export function handOver(track){
  const {east,north,yaw,spacing,route}=track,stops=route.stops,around=60
  let smooth
  for(let i=1;i<stops.length;i++){
    const south=stops[i].id==='k1106'
    if(!south&&stops[i-1].id!=='k1106'||stops[south?i-1:i].id!=='k1110')continue
    const from=stops[i-1].pos+600,to=stops[i].pos+600
    let k=from
    while(k<to&&(north[k]>pairFrom+4)!==south)k++
    k=600+4*Math.round((k-600)/4)
    if(k-around<from||k+around>to)continue
    smooth??={east:east.slice(),north:north.slice(),yaw:yaw.slice(),spacing:spacing.slice()}
    const rail=j=>[smooth.east[j]+.5*smooth.spacing[j]*Math.cos(smooth.yaw[j]),
      smooth.north[j]+.5*smooth.spacing[j]*Math.sin(smooth.yaw[j])]
    const full=smooth.spacing[south?k+around:k-around]
    for(let j=k-around;j<=k+around;j++){
      const [x,z]=rail(j),a=rail(j-2),b=rail(j+2)
      const pair=south?j>=k:j<=k
      yaw[j]=Math.atan2(b[0]-a[0],a[1]-b[1])
      spacing[j]=pair?full:0
      east[j]=x-.5*spacing[j]*Math.cos(yaw[j])
      north[j]=z-.5*spacing[j]*Math.sin(yaw[j])
    }
    // The mapped rail beside the single track is hidden with a round cap.
    // Keep that cap within the section that draws both tracks.
    const at=k-600,singleAt=track.singleAt
    track.singleAt=s=>(south?s>=at&&s<at+cap:s<=at&&s>at-cap)||singleAt.call(track,s)
  }
  if(smooth)track.smooth={...track,...smooth}
}
