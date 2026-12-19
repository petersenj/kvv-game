import { yorckTurn } from '../../track/yorck.js'
import { S } from '../../rendering/geometry.js'

// Surveyed OSM rail centres along Kaiserallee, ordered west to east.
// The first two tracks continue along the avenue. Track 3 runs along
// the northern edge of the stop before diverging towards Blücherstraße.
const straight=[
  [-1717.1,-864.92],[-1704.63,-864.05],[-1686.42,-862.64],[-1672.74,-861.58],
  [-1597.38,-855.77],[-1572.08,-853.83],[-1549.66,-852.1],[-1542.14,-851.52]
]
const turnout=[
  [-1706.12,-873.71],[-1703.24,-872.19],[-1699.97,-870.98],[-1695.74,-870.07],
  [-1692.61,-869.53],[-1685.99,-868.81],[-1658.39,-866.61],[-1596.86,-861.87],
  [-1593.98,-861.57],[-1589.93,-861.04],[-1582.27,-859.81],[-1575.92,-858.34],
  [-1561.83,-855.05],[-1549.63,-852.51],[-1542.14,-851.52]
]
const inbound=[[-1715.88,-861.68],[-1708.19,-861.03],[-1695.05,-860.09],[-1663.58,-857.44]]
function southAt(line,x){
  let j=1
  while(j<line.length-1&&line[j][0]<x)j++
  const [a,z]=line[j-1],[b,v]=line[j]
  return z+(v-z)*(x-a)/(b-a)
}
function offset(f,line){
  let d=0
  for(let i=0;i<4;i++)d=(southAt(line,f.x+f.c*d)-f.z)/f.b
  return d
}

export function yorckProfiles(track,stop,rows,makePlatform) {
  const turn=!!yorckTurn(track.route,stop),base=track.frame(stop.pos)
  const west=base.b<0?1:-1
  const running=west===1?turn?3:1:2
  const opposite=west===1?2:turn?3:1
  const third=turn?1:3
  const sign=i=>i===2?-west:west
  const sample=z=>{
    const f=track.frame(stop.pos-z)
    const rails=[0,0,0,0]
    rails[opposite]=-2*f.offset
    rails[third]=offset(f,turn?straight:turnout)
    if(turn&&f.x< -1687){
      // The western entrance of platform 2 stays on the straight through
      // track even as the northbound service curves towards Blücherstraße.
      const d=sign(2),through=offset(f,inbound)
      rails[2]+=d*Math.max(0,(through-rails[2])*d)
    }
    return rails
  }
  // The same metre samples serve the static roof sections, masks and
  // animated riders. Keep interpolation identical to stationFrame.
  const sections=Array.from({length:127},(_,i)=>sample(i-63))
  const main=sections[63]
  const platforms=[]
  for(let i=1;i<=3;i++){
    const dir=sign(i)
    const p=makePlatform(dir,rows.find(r=>r.ref===String(i)),i===running)
    p.ref=String(i)
    p.at=x=>main[i]+dir*x
    p.section=z=>{
      const u=Math.min(125.99999,Math.max(0,z+63)),j=Math.floor(u),t=u-j
      const a=sections[j],b=sections[j+1]
      const spacing=Math.abs((a[3]-a[1])*(1-t)+(b[3]-b[1])*t)
      const width=i===1?Math.max(.66,Math.min(p.width,spacing-2*p.edge-.032)):p.width
      return {inner:a[i]+(b[i]-a[i])*t+dir*p.edge,width}
    }
    p.fit=(x,z)=>{
      const s=p.section(z)
      const q=(x-p.at(p.edge))*dir
      if(i===running&&q<0)return x
      return s.inner+dir*q*s.width/p.width
    }
    if(i===third)p.crossing={base,turn,track,position:stop.pos}
    platforms.push(p)
  }
  const right=platforms[running-1],left=platforms[opposite-1]
  function nearest(x){
    let best=.64,found
    for(const p of platforms){
      const error=Math.abs(x-p.at(p.edge+p.width*.5))-p.width*.5
      if(error<best){best=error;found=p}
    }
    return found
  }
  const fit=(x,z)=>nearest(x)?.fit(x,z)??x
  const height=(x,z)=>(nearest(x)?.height(z)??.375)-.375
  function at(x,d){
    const p=d===1?right:left
    return p.at(p.edge+Math.min(p.width-1.11,Math.max(.88,x-1.61)))
  }
  return {active:right,right,left,side:1,single:false,separation:0,platforms,at,height,fit,grass:false}
}

// With the outer pair active the adjacent-rail mask removes the straight
// through rail between them. Replace it on its own centreline, including
// the continuation beyond the west end of the platform and the entrance
// to the corresponding eastbound through track.
export function yorckCrossing(b,{base,turn,track,position}){
  const g=b.rigid()
  // Match the exact, smoothed running rail and contact wire at both points.
  function merge(x,north){
    let s=position+(x-base.x)/base.b,z
    for(let i=0;i<4;i++){
      const f=track.frame(s),d=north===(base.b<0)?0:-2*f.offset
      z=f.z+d*f.b
      s+=(x-f.x-d*f.c)/f.b
    }
    return z
  }
  function span(line,start,end,north){
    const count=Math.ceil((end-start)/.665)
    const points=[]
    const south=x=>{
      const t=Math.max(0,Math.min(1,1+(x-end)/10))
      const z=southAt(line,x)
      return t?z+(merge(x,north)-z)*t*t*(3-2*t):z
    }
    for(let i=0;i<=count;i++){
      const x=start+(end-start)*i/count,z=south(x)
      const v=south(x+.08)-south(x-.08)
      const length=Math.hypot(.16,v)
      const height=b.frame.surfaceAt(x,z,.16/length,v/length)
      points.push((l,y)=>{
        const dx=x-base.x-l*v/length,dz=z-base.z+l*.16/length
        return [dx*base.c+dz*base.b,y+height,dz*base.c-dx*base.b]
      })
    }
    for(let i=1;i<=count;i++){
      const a=points[i-1],b=points[i]
      const strip=(x,y,w,c,m)=>g.quad(a(x-w*.5,y),a(x+w*.5,y),b(x+w*.5,y),b(x-w*.5,y),c,m)
      const delta=Math.min(i,count-i)
      // No double sleeper bed where the two paths still share a tongue.
      if((count-i)*(end-start)/count>(north?13:10)){
        strip(0,-.129,3.15,0x535350,S.ballast)
        const join=(x,y,t)=>{
          const to=b(x,y)
          return a(x,y).map((u,k)=>u+(to[k]-u)*t)
        }
        g.quad(join(-1.22,-.038,.33),join(1.22,-.038,.33),join(1.22,-.038,.67),join(-1.22,-.038,.67),0x6a6865,S.concrete)
      }
      for(const s of [-1,1]){
        const x=s*.755
        strip(x,-.025,.136,0x5c4d48,S.steel)
        for(const d of [-.034,.034])g.quad(a(x+d,-.038),a(x+d,.063),b(x+d,.063),b(x+d,-.038),0x6a5648,S.steel)
        strip(x,.065,.078,0xabb2b2,S.steel)
        if(delta>1)strip(x,.069,.038,0xc0c6c6,S.steel)
      }
    }
    for(const [h,r,c] of [[4.76,.013,0x715744],[5.092,.009,0x595455]]){
      for(let j=0;j<count;j+=12)g.bar(points[j](0,h),points[Math.min(count,j+12)](0,h),r,c,S.steel,5)
    }
  }
  if(turn){
    span(straight,-1717.25,-1542.14,true)
    span(inbound,-1715.1,-1694.15,false)
  }else span(turnout,-1575.5,-1542.14,true)
}
