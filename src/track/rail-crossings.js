import {trackCrossings} from '../network/track-crossings.js'

// Where the two running tracks cross (railway_crossing in OSM) they stop
// being a pair: neither merges into the other. Around such a place only the
// driven rail is drawn from the track, along its own line. The other one
// comes from the surveyed OSM rails, on both sides of the crossing.
// Each zone is {from, to, own, other} with the edges of either track.
const zones=new WeakMap(),grid=4
export function crossingZones(track){
  if(zones.has(track))return zones.get(track)
  const result=[]
  zones.set(track,result)
  const begin=track.begin??0,finish=track.finish??track.route.end
  const distance=(p,path)=>Math.min(...path.slice(1).map((b,i)=>{
    const a=path[i],dx=b[0]-a[0],dz=b[1]-a[1]
    const t=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.z-a[1])*dz)/(dx*dx+dz*dz)))
    return Math.hypot(p.x-a[0]-t*dx,p.z-a[1]-t*dz)
  }))
  for(const q of trackCrossings()){
    for(let s=begin;s<=finish;s+=2){
      // A metre sample of the centreline is enough to reject distant rails.
      // Only a possible match needs a full frame and its terrain height.
      const k=Math.round(s)+600
      if(track.east&&k>=0&&k<track.east.length){
        const margin=4+track.railOffset(s)
        if(Math.abs(track.east[k]-q.x)>margin||Math.abs(track.north[k]-q.z)>margin)continue
      }
      const f=track.frame(s)
      if(Math.hypot(f.x-q.x,f.z-q.z)>2.5||Math.abs((track.level?.(s)??11.5)-11.5)>.1)continue
      // The arms part on the far side, which tells whose track this is.
      const far=[-1,1].map(d=>[d,track.frame(s+40*d)])
        .find(([,p])=>(p.x-q.x)*q.dx+(p.z-q.z)*q.dz>0)
      if(!far)break
      const [dir,p]=far,a=distance(p,q.pathA),b=distance(p,q.pathB)
      const [own,other]=a<b?[q.a,q.b]:[q.b,q.a]
      // Towards the pair up to where the opposite rail of the track meets
      // the surveyed one, without a visible step.
      const step=d=>{
        const k=s-dir*d,f=track.frame(k),gap=2*track.railOffset(k)
        const at={x:f.x-gap*f.c,z:f.z-gap*f.b}
        return Math.min(...other.map(e=>distance(at,e.points)))
      }
      let near=8
      while(near<60&&(track.railOffset(s-dir*near)<1.5||step(near)>.05))near+=2
      const ends=[s-dir*near,s+dir*24].sort((a,b)=>a-b)
      result.push({from:Math.floor(ends[0]/grid)*grid,to:Math.ceil(ends[1]/grid)*grid,own,other})
      s+=60
    }
  }
  return result
}

// The smoothed route cuts the tight curve beside the crossing by more than a
// metre. Bring the driven rail back onto the survey, easing in and out.
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
export function fitCrossings(service,x,z,spacing,begin,finish){
  const heading=k=>{
    const l=Math.max(0,k-2),r=Math.min(x.length-1,k+2)
    return Math.atan2(x[r]-x[l],z[l]-z[r])
  }
  const driven=k=>{
    const a=heading(k)
    const c=Math.cos(a),b=Math.sin(a)
    return {x:x[k]+.5*spacing[k]*c,z:z[k]+.5*spacing[k]*b,c,b}
  }
  const plan={route:service,begin,finish,east:x,north:z,railOffset:s=>.5*spacing[Math.round(s)+600],frame:s=>driven(Math.round(s)+600)}
  const reach=36,blur=4
  for(const {from,to,own} of crossingZones(plan))for(let pass=0;pass<2;pass++){
    const first=Math.max(1,from+600-reach-blur),last=Math.min(x.length-2,to+600+reach+blur),shift=[]
    for(let k=first;k<=last;k++){
      const p=driven(k)
      let best={d:3,x:0,z:0}
      for(const {points} of own)for(let i=1;i<points.length;i++){
        const [u,v]=points[i-1],dx=points[i][0]-u,dz=points[i][1]-v
        const t=Math.max(0,Math.min(1,((p.x-u)*dx+(p.z-v)*dz)/(dx*dx+dz*dz)))
        const ex=u+t*dx-p.x,ez=v+t*dz-p.z,d=Math.hypot(ex,ez)
        if(d<best.d)best={d,x:ex,z:ez}
      }
      const s=k-600,w=smooth(Math.min(s-from+reach,to+reach-s)/reach)
      shift.push([best.x*w,best.z*w])
    }
    for(let i=blur;i<shift.length-blur;i++){
      let u=0,v=0
      for(let j=-blur;j<=blur;j++){const w=(blur+1-Math.abs(j))/(blur+1)**2;u+=w*shift[i+j][0];v+=w*shift[i+j][1]}
      x[first+i]+=u;z[first+i]+=v
    }
  }
}

export const crossingAt=(track,s)=>crossingZones(track).find(q=>s>=q.from&&s<q.to)
