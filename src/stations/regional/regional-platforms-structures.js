import * as T from 'three'
import { flight } from './regional-passages.js'
import { S,canvas,decal,tint } from '../../rendering/geometry.js'
import { gradePlatform,riseAt,slabHeight } from './regional-platform-grade.js'
import { profileCuts } from './platform-profile.js'
import { fencePanel,fencePitch,fencePost } from '../platform-fence.js'
import { castColumn,castIron,downpipe,hallTrusses } from './regional-platforms-cast-iron.js'

const sides=[-1,1]
const steel=0x9ca7a9, charcoal=0x445159, trim=0x63767b

// Work in the plane of a measured edge. X is to its right, S along it.
// Bake all components into the same opaque and glazed station batches.
export function span([x,z],[u,v]){
  const length=Math.hypot(u-x,v-z)||.001
  const dx=(u-x)/length,dz=(v-z)/length
  const at=(a,y,s)=>[x+dx*s-dz*a,y,z+dz*s+dx*a]
  const along=([a,b])=>(a-x)*dx+(b-z)*dz
  const across=([a,b])=>(b-z)*dx-(a-x)*dz
  const box=(batch,a,y,s,w,h,d,colour,m=0)=>{
    const start=batch.p.length
    batch.box(a,y,s,w,h,d,colour,m)
    const p=batch.p
    for(let i=start;i<p.length;i+=3){
      const cross=p[i],distance=p[i+2]
      p[i]=x+dx*distance-dz*cross
      p[i+2]=z+dz*distance+dx*cross
    }
  }
  return {at,along,across,box,length,dx,dz}
}

// Bretten's projecting signal box and booking hall. The regional buildings
// tile provides the footprint and wall heights. These details wrap the
// existing shell, following its platform frontage and the subway recess.
export function brettenFrontage(b,root,[ox,oz]){
  const wall=(x,z,u,v)=>span([x-ox,z-oz],[u-ox,v-oz])
  const tower=wall(21564.35,-3623.05,21574.25,-3624.10)
  const {box,length,at}=tower
  const mid=length*.5,brick=0xb36a4c,cream=0xe6e1d3,dark=0x46525a
  box(b,-6.47,4.59,mid,13.19,9.64,length+.27,brick,S.concrete)
  box(b,-6.47,.36,mid,13.24,1.14,length+.31,0x806458,S.concrete)
  for(let i=0;i<8;i++){
    const s=mid+(i-3.5)*1.107
    box(b,.165,2.13,s,.115,1.37,.749,cream)
    box(b,.229,2.13,s,.027,1.231,.621,0x313d48,S.glass)
    box(b,.252,2.22,s,.041,.045,.67,cream)
    box(b,.242,1.405,s,.231,.091,.838,cream)
  }
  box(b,.154,3.407,mid,.28,.138,length+.48,cream)
  box(b,-6.34,6.854,mid,13.57,.246,length+.65,cream)
  box(b,-6.32,7.23,mid,13.65,.586,length+.77,0x916350,S.concrete)
  box(b,-6.32,8.36,mid,13.76,1.68,length+.88,dark,S.glass)
  for(let j=0;j<=8;j++)box(b,.577,8.35,mid+(j-4)*(length+.88)/8,.109,1.795,.104,cream)
  for(const d of sides){
    for(let i=0;i<=10;i++)box(b,.546-i*1.374,8.35,mid+d*(length+.91)/2,.089,1.795,.089,cream)
    box(b,-6.27,8.74,mid+d*(length+.94)/2,13.8,.076,.093,cream)
  }
  box(b,.577,8.74,mid,.124,.076,length+.99,cream)
  box(b,-6.25,9.312,mid,14.18,.261,length+1.24,cream)
  box(b,-5.95,9.502,mid,15.46,.159,length+2.32,0xc0ad9c,S.steel)
  box(b,-5.95,9.607,mid,15.52,.083,length+2.4,cream)
  const letters=canvas(768,144,(ctx,w,h)=>{
    ctx.font='750 118px Inter, sans-serif'
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle='#653e33';ctx.fillText('BRETTEN',w/2+5,h/2+8)
    ctx.fillStyle='#f6f4ea';ctx.fillText('BRETTEN',w/2,h/2)
  })
  decal(root,letters,at(.18,5.45,mid),5.24,.99,Math.atan2(-tower.dz,tower.dx))
  const front=(line,bays,entrances)=>{
    const {box,length}=line
    const pitch=length/bays
    box(b,.081,1.647,length/2,.27,3.692,length+.08,0x935e47,S.concrete)
    box(b,.16,3.618,length/2,.614,.331,length+.42,cream,S.concrete)
    box(b,.17,.726,length/2,.167,.33,length,0x68544d,S.concrete)
    for(let i=0;i<bays;i++){
      const s=(i+.5)*pitch,door=entrances.includes(i)
      const width=pitch*(door?.882:.739),h=door?2.492:1.518,y=door?1.866:2.24
      box(b,.235,y,s,.095,h+.14,width+.139,cream)
      box(b,.292,y,s,.023,h,width,0x344452,S.glass)
      box(b,.325,y,s,.082,h,.077,cream)
      box(b,.325,y+h*.221,s,.082,.062,width,cream)
      if(door){
        for(const d of sides)box(b,.409,1.736,s+d*.114,.061,.612,.048,steel,S.steel)
        box(b,.383,3.286,s,.154,.245,width,0x193572)
      }else box(b,.331,y-h/2-.048,s,.291,.092,width+.21,cream)
    }
  }
  front(wall(21573.55,-3630.45,21620.25,-3634.95),14,[2,6,7,10,12])
  front(wall(21630.70,-3631.95,21642.05,-3632.95),4,[1])
}

export function surface(batch,points,holes,y,colour,finish){
  const vector=ring=>ring.map(([x,z])=>new T.Vector2(x,z))
  const outer=vector(points),inner=holes.map(vector)
  let indices=T.ShapeUtils.triangulateShape(outer,inner)
  // On a very long island, aligning a lip to the rail inserts many almost
  // collinear points. A bad horizontal bridge to a stairwell in Earcut can
  // leave a fold over the steps. Verify area and retry from the other axis.
  if(inner.length&&points.length>80){
    const all=[outer,...inner].flat()
    const expected=Math.abs(T.ShapeUtils.area(outer))-inner.reduce((s,r)=>s+Math.abs(T.ShapeUtils.area(r)),0)
    const error=faces=>Math.abs(faces.reduce((sum,[i,j,k])=>{
      const a=all[i],b=all[j],c=all[k]
      return sum+.5*Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))
    },0)-expected)
    const first=error(indices)
    if(first>.001){
      for(const v of all)v.set(-v.y,v.x)
      const retry=T.ShapeUtils.triangulateShape(outer,inner)
      if(error(retry)<first)indices=retry
    }
  }
  const first=batch.p.length/3
  for(const ring of [points,...holes])for(const [x,z] of ring)batch.vertex([x,y,z],colour,finish)
  for(const [a,b,c] of indices)batch.idx.push(first+a,first+c,first+b)
}

// Opposing flights sometimes share one landing. Centimetre rounding of
// their separately surveyed ends can produce two overlapping holes and
// leave a triangle spanning the stairwell. Join only matching end caps.
function stairOpenings(holes){
  if(holes.length<2)return holes
  const centre=([x,z],[u,v])=>[(x+u)/2,(z+v)/2]
  const distance=([x,z],[u,v])=>Math.hypot(x-u,z-v)
  const arc=(ring,i)=>ring.slice(i+1).concat(ring.slice(0,i+1))
  for(let i=1;i<holes.length;i++)for(let j=0;j<i;j++){
    const a=holes[j],b=holes[i]
    for(let k=0;k<a.length;k++)for(let l=0;l<b.length;l++){
      const start=a[k],end=a[(k+1)%a.length],from=b[l],to=b[(l+1)%b.length]
      if(distance(centre(start,end),centre(from,to))>.02)continue
      const dot=(end[0]-start[0])*(to[0]-from[0])+(end[1]-start[1])*(to[1]-from[1])
      if(dot>-.99*distance(start,end)*distance(from,to))continue
      const left=arc(a,k),right=arc(b,l)
      if(distance(start,to)<.02&&distance(end,from)<.02){
        left[0]=centre(end,from)
        left[left.length-1]=centre(start,to)
        right.shift()
        right.pop()
      }
      const next=holes.slice()
      next.splice(i,1)
      next[j]=left.concat(right)
      return stairOpenings(next)
    }
  }
  return holes
}

// Retaining walls descend to the actual verge. At a road crossing the
// slab instead rests on the bridge deck, leaving the space below open.
function foundation(b,p,sections,first,deckEnd){
  const {grade}=p
  const cuts=[...grade.cuts,...profileCuts(p)]
  let suspended=false
  function point(line,d){
    const [x,,z]=line.at(0,0,d)
    const rail=riseAt(p,x,z),ground=grade.ground(x,z)
    const elevated=rail-ground>.31&&grade.bridge(x,z)
    if(elevated)suspended=true
    // Embed the foot below the triangular terrain mesh. A two-metre
    // terrain cell can dip between adjacent points at a retaining wall.
    const bottom=elevated?rail-.37:Math.min(rail-.39,ground-.34)
    return {top:[x,.07+slabHeight(p,x,z),z],base:[x,bottom,z]}
  }
  for(const line of sections){
    const {at,length,dx,dz}=line
    if(length<.012)continue
    const [x,,z]=at(0,0,0)
    const n=Math.ceil(length/1.35)
    const points=Array.from({length:n},(_,i)=>(i+1)*length/n)
    for(const [a,c,k] of cuts){
      const d=(k-a*x-c*z)/(a*dx+c*dz)
      if(d>.001&&d<length-.001)points.push(d)
    }
    let prev=point(line,0)
    for(const d of points.sort((a,b)=>a-b)){
      const next=point(line,d)
      b.quad(prev.base,prev.top,next.top,next.base,0x777e7a,S.concrete)
      prev=next
    }
  }
  if(!suspended)return
  // Reuse the triangulation of the walking surface, including its holes.
  // The concrete soffit has its own normals and never enters deckRanges.
  const bottom=new Map()
  for(let i=first;i<deckEnd;i++){
    const j=b.idx[i]
    if(!bottom.has(j)){
      const x=b.p[3*j],z=b.p[3*j+2]
      bottom.set(j,b.p.length/3)
      b.vertex([x,riseAt(p,x,z)-.37,z],0x777c78,S.concrete)
    }
  }
  for(let i=first;i<deckEnd;i+=3)b.idx.push(bottom.get(b.idx[i]),bottom.get(b.idx[i+2]),bottom.get(b.idx[i+1]))
}

// Follow the actual back edge around the approach to the stairs. The
// Hubstraße bridge has a full deck, so its handrail starts at the top
// of the platform rather than at the much lower bridge coping.
const parapets={
  w97253984:[[-.29,-7.58],[6.46,-.47],[14.67,8.15],[19.49,13.23]],
  w156348869:[[-22.87,7.14],[-10.96,-.69],[-.15,-6.98],[12.55,-13.37],[27.15,-19.25],[43.12,-24.24],[58.6,-27.42],[69.18,-28.84]],
  w156348870:[[70.03,-16.97],[60.37,-15.54],[45.93,-12.46],[31.11,-8],[17.25,-2.52],[5.27,3.27],[-4.33,9.08],[-16.03,17.08]],
  w345665372:[[-19.76,21.46],[-6.57,-3.61]],
  w345665373:[[5.42,4.14],[-7.13,27.15]],
  w69034943:[[22.56,-101.17],[21.45,-91.83],[24.92,-91.6]],
  w173915486:[[-290.19,79.87],[-216.99,29.61],[-144.89,-19.9],[-143.76,-18.26],[-141.89,-15.55],[-139.88,-12.65]]
}
function parapet(b,p,path){
  const hub=p.osm==='w156348869'||p.osm==='w156348870'
  const colour=hub?0xa9b0b0:0x5a686e
  for(let i=1;i<path.length;i++){
    const {at,length,box}=span(path[i-1],path[i])
    const n=Math.ceil(length/1.53)
    const point=(d,s,offset,beam=false)=>{
      const a=at(d,0,s)
      a[1]=offset+(beam?riseAt(p,a[0],a[2]):.07+slabHeight(p,a[0],a[2]))
      return a
    }
    for(let j=0;j<=n;j++){
      const s=length*j/n,u=length*(j-1)/n
      const y=point(.102,s,0)[1]
      if(i===1||j){
        box(b,.102,y+.551,s,.06,1.115,.06,colour,S.steel)
        box(b,.102,y+.017,s,.153,.045,.147,steel,S.steel)
      }
      if(!j)continue
      const rails=hub?[.147,.957,1.106]:[.147,.51,1.106]
      for(const h of rails)b.bar(point(.102,s,h),point(.102,u,h),h===1.106?.034:.024,colour,S.steel,6)
      for(let k=1;k<9;k++){
        const q=u+(s-u)*k/9
        b.bar(point(.102,q,.146),point(.102,q,hub?.957:1.106),.013,colour,S.steel,4)
      }
      if(hub||p.osm==='w173915486')continue
      // The steel edge girder never descends to the roadway under the span.
      for(const [x,a,v,c] of [[.27,-.364,.27,-.685],[.104,-.673,.434,-.673],[.104,-.372,.434,-.372]]){
        b.quad(point(x,u,a,true),point(x,s,a,true),point(v,s,c,true),point(v,u,c,true),colour,S.steel)
      }
      box(b,.27,point(.27,s,-.53,true)[1],s,.285,.308,.038,steel,S.steel)
    }
  }
}

// Fence with solid panels along the back of a platform, as at the city stops.
// The mapped line follows the platform edge, so stand just inside it.
function fence(b,p,path){
  const n=p.outline.length
  const mid=[0,1].map(k=>p.outline.reduce((s,q)=>s+q[k],0)/n)
  let index=0
  for(let i=1;i<path.length;i++){
    const {at,length,across}=span(path[i-1],path[i])
    if(length<.3)continue
    const side=Math.sign(across(mid)),count=Math.ceil(length/fencePitch)
    const point=(s,h,u)=>{
      const q=at(side*(.09+u),0,s)
      q[1]=.07+slabHeight(p,q[0],q[2])+h
      return q
    }
    if(i===1)fencePost(b,point,0)
    for(let j=1;j<=count;j++){
      fencePost(b,point,length*j/count)
      fencePanel(b,point,length*(j-1)/count,length*j/count,index++)
    }
  }
}

// Index pairs need not form a rectangle. Edges can taper around switches,
// change direction or stop at a stairwell, including on an island platform.
export function platformSlab(b,p,bretten){
  const {outline,openings=[]}=p,n=outline.length,y=.07+p.height
  const boarding=new Set(p.edges.map(e=>e[0]))
  const sections=outline.map((a,i)=>span(a,outline[(i+1)%n]))
  const finish=p.asphalt||p.surface==='asphalt'?S.asphalt:
    p.surface==='paving_stones'||p.surface==='sett'||bretten?S.pavers:S.concrete
  const first=b.idx.length,start=b.p.length
  surface(b,outline,stairOpenings(openings),y,bretten?0xa56857:p.asphalt?0x919592:0xb1b1a9,finish)
  gradePlatform(b,p,start,first)
  const deckEnd=b.idx.length,edgeStart=b.p.length
  const corner=(i,offset,height)=>{
    const [x,z]=outline[i],last=(i+n-1)%n
    const a=sections[last],c=sections[i]
    const dot=a.dx*c.dx+a.dz*c.dz
    if(boarding.has(last)&&boarding.has(i)&&dot>.5){
      const f=offset/(1+dot)
      return [x-(a.dz+c.dz)*f,height,z+(a.dx+c.dx)*f]
    }
    const edge=boarding.has(i)?c:a
    return [x-edge.dz*offset,height,z+edge.dx*offset]
  }
  for(const [i,{at,length}] of sections.entries()){
    if(length<.012)continue
    const j=(i+1)%n
    if(!p.grade)b.quad(at(0,-.235,0),at(0,y,0),at(0,y,length),at(0,-.235,length),0x777e7a,S.concrete)
    if(!boarding.has(i))continue
    const strip=(a,c,height,colour,m=S.concrete)=>{
      b.quad(corner(i,a,height),corner(i,c,height),corner(j,c,height),corner(j,a,height),colour,m)
    }
    // Light coping and a continuous contrasting guidance strip, with a
    // separate line of concrete ribs under the projecting nose at Bretten.
    strip(0,.29,y+.006,0xd1cdc0)
    strip(.286,.315,y+.007,0x676863)
    const inset=bretten?.76:.6
    strip(inset,inset+.287,y+.007,0xf1efe4)
    if(!p.plain){
      for(let k=1;k<=5;k++)strip(inset+.045*k,inset+.045*k+.012,y+.01,0xcac9c1,S.matte)
    }
    const wall=(depth,a,c,colour)=>{
      b.quad(at(depth,a,0),at(depth,c,0),at(depth,c,length),at(depth,a,length),colour,S.concrete)
    }
    wall(-.009,y-.19,y+.003,0xbdb9aa)
    wall(-.008,y-.216,y-.189,0x4e524e)
    if(bretten){
      const count=Math.max(1,Math.round(length/1.49))
      for(let k=0;k<count;k++){
        const s=k*length/count
        b.quad(at(-.012,-.11,s),at(-.012,y-.192,s),
          at(-.012,y-.192,s+.134),at(-.012,-.11,s+.134),0xc0bcac,S.concrete)
        b.quad(at(-.013,y-.192,s),at(-.013,y,s),
          at(-.013,y,s+.019),at(-.013,y-.192,s+.019),0x817d73)
      }
    }
  }
  gradePlatform(b,p,edgeStart,deckEnd)
  if(p.grade)foundation(b,p,sections,first,deckEnd)
  if(parapets[p.osm])parapet(b,p,parapets[p.osm])
  for(const path of p.fences||[])fence(b,p,path)
  // Only the pavement is walkable. Vertical faces, ribs and tactile
  // markings remain in the same draw call but outside this index range.
  return [first,deckEnd]
}

// Short stairs at the open edge of a halt lead to the street, without a
// shaft, lintel or closing rail at the lower end. Use the surveyed number
// of steps and spread their rise over the local platform-to-ground height.
function streetSteps(b,frame,y,[,,,,width,count],street,platform){
  const {at,box,length}=frame
  const half=width/2,tread=length/count,rise=(y-street)/count
  for(let i=0;i<count;i++){
    const h=y-i*rise,s=i*tread,t=s+tread
    const nose=t-Math.min(.051,tread*.25)
    const top=(a,c,color)=>b.quad(at(-half,h,a),at(half,h,a),at(half,h,c),at(-half,h,c),color,S.concrete)
    top(s,nose,0xabadac)
    top(nose,t,0xe3e0cf)
    b.quad(at(-half,h,t),at(half,h,t),at(half,h-rise,t),at(-half,h-rise,t),0x778383,S.concrete)
    for(const d of sides){
      const a=d*half
      const floor=q=>{
        const pt=at(a,0,q)
        pt[1]=Math.min(h-.25,(platform?.grade?.ground(pt[0],pt[2])??street)-.125)
        return pt
      }
      b.quad(at(a,h,s),at(a,h,t),floor(t),floor(s),0x888d89,S.concrete)
    }
  }
  for(const d of sides){
    const a=d*(half-.077)
    const n=Math.max(2,Math.ceil(length/1.53))
    for(let i=0;i<=n;i++){
      const h=y-(y-street)*i/n
      box(b,a,h+.433,length*i/n,.051,1.023,.051,trim,S.steel)
    }
    for(const h of [.61,.937]){
      b.bar(at(a,y+h,0),at(a,street+h,length),.036,steel,S.steel,6)
      b.bar(at(a,street+h,length),at(a,street+h,length+.209),.035,steel,S.steel,6)
    }
  }
}

export function staircase(b,glass,y,stair,passages=b,detail,platform){
  const [x,z,u,v,width,count,flags]=stair
  const frame=span([x,z],[u,v]),{at,box,length}=frame
  const street=platform?.grade?platform.grade.ground(u,v)+.044:.035
  const rise=(y-street)/count
  const opening=platform?.openings?.some(ring=>ring.some(([a,c])=>Math.hypot(a-x,c-z)<width))
  if(detail?.forecourt||platform&&!opening&&rise>.086&&rise<.226){
    return streetSteps(b,frame,y,stair,street,platform)
  }
  const first=b.p.length,firstGlass=glass.p.length
  const escalator=flags&1,half=width/2
  let slope
  if(platform?.grade){
    // Clip the passage against the same inclined plane as the platform.
    // A horizontal opening leaves a slit above the wall at its lower end.
    const {dx,dz}=frame
    const along=(.07+slabHeight(platform,u,v)-y)/length
    const across=(slabHeight(platform,x-dz*half,z+dx*half)-slabHeight(platform,x+dz*half,z-dx*half))/width
    slope=[dx*along-dz*across,dz*along+dx*across]
  }
  flight(passages,frame,y,stair,detail,slope)
  for(const d of sides){
    const a=d*half
    // A solid upstand protects each open side of the stairwell. Its
    // visible inner face below the deck is part of the passage geometry.
    box(b,a,y*.5-.084,length/2,.095,y+.18,length,0x666d6a,S.concrete)
    box(b,a,y+.095,length/2,.14,.196,length+.08,0xb0b6b3,S.concrete)
    const end=escalator?y+.98:y+1.085
    if(escalator){
      glass.quad(at(a,y+.14,0),at(a,end,0),at(a,end,length),at(a,y+.14,length),0x7794a1,S.window)
      box(b,a,end,length/2,.112,.091,length,0x242c32,S.rubber)
    }else{
      const n=Math.max(1,Math.round(length/1.41))
      for(let j=0;j<=n;j++)box(b,a,y+.59,j*length/n,.052,.99,.052,charcoal,S.steel)
      for(const h of [.48,.794,1.076])box(b,a,y+h,length/2,.049,.043,length,steel,S.steel)
    }
  }
  box(b,0,y+.112,length,width+.118,.23,.184,0xb7b9b2,S.concrete)
  for(const h of [.48,.794,1.076])box(b,0,y+h,length,width+.05,.044,.052,steel,S.steel)
  for(let j=-2;j<=2;j++)box(b,0,y+.009,-.47+j*.059,width,.015,.04,0xe5e4d7)
  if(platform?.grade){
    // The treads descend into the passage. Its above-ground guard rail
    // follows the sloping kerb independently of the flight below it.
    for(const [points,start] of [[b.p,first],[glass.p,firstGlass]]){
      for(let i=start;i<points.length;i+=3)points[i+1]+=.07+slabHeight(platform,points[i],points[i+2])-y
    }
  }
}

export function lift(b,glass,y,yaw,[x,z,w,l,upper]){
  const {at,box}=span([x,z],[x-Math.sin(yaw),z-Math.cos(yaw)])
  const h=3.12
  for(const d of sides){
    for(const k of sides)box(b,d*w/2,y+h/2,k*l/2,.115,h,.122,trim,S.steel)
    glass.quad(at(d*w/2,y+.14,-l/2),at(d*w/2,y+h,-l/2),
      at(d*w/2,y+h,l/2),at(d*w/2,y+.14,l/2),0x779baa,S.window)
    for(const level of [.18,1.042,2.38])box(b,d*w/2,y+level,0,.115,.085,l,steel,S.steel)
    box(b,0,y+1.16,d*l/2,w-.109,2.32,.132,0x45535e,S.steel)
    box(b,0,y+2.55,d*l/2,w,.42,.134,0x254375,S.paint)
    for(const k of sides){
      box(b,k*.278,y+1.12,d*(l/2+.088),.54,2.218,.066,0xb3b9bc,S.steel)
      box(b,k*.278,y+1.39,d*(l/2+.124),.37,1.25,.019,0x293740,S.rubber)
      glass.quad(at(k*.278-.165,y+.785,d*(l/2+.138)),at(k*.278+.165,y+.785,d*(l/2+.138)),
        at(k*.278+.165,y+1.99,d*(l/2+.138)),at(k*.278-.165,y+1.99,d*(l/2+.138)),0x7697a3,S.window)
      box(b,k*.593,y+1.13,d*(l/2+.115),.075,2.266,.091,steel,S.steel)
      box(b,k*.28,y+.17,d*(l/2+.129),.542,.21,.019,0x828d91,S.steel)
    }
    box(b,0,y+.016,d*(l/2+.126),1.25,.031,.18,steel,S.steel)
    box(b,0,y+2.274,d*(l/2+.122),1.26,.085,.081,0x919a9f,S.steel)
    box(b,0,y+2.266,d*(l/2+.165),.71,.037,.014,0xfffcde,S.light)
    box(b,.7*d,y+1.22,d*(l/2+.081),.136,.334,.093,charcoal,S.steel)
    box(b,.7*d,y+1.27,d*(l/2+.133),.059,.063,.022,0xd6f99a,S.light)
    box(b,.7*d,y+1.153,d*(l/2+.133),.059,.063,.022,0xdce3e4,S.steel)
    for(let i=0;i<4;i++)box(b,0,y+.01,d*(l/2+.58+i*.066),1.32,.017,.036,0xe2e1d8)
  }
  if(upper){
    const bottom=y+h-.12,distance=upper-bottom
    for(const d of sides){
      for(const k of sides)box(b,d*w/2,bottom+distance/2,k*l/2,.132,distance,.132,trim,S.steel)
      const pane=(a,z,u,v)=>glass.quad(at(a,bottom,z),at(a,upper,z),
        at(u,upper,v),at(u,bottom,v),0x6a8e9b,S.window)
      pane(d*w/2,-l/2,d*w/2,l/2)
      pane(-w/2,d*l/2,w/2,d*l/2)
      box(b,d*(w/2-.224),bottom+distance/2,0,.097,distance,.101,charcoal,S.steel)
      for(let j=0;j<=3;j++){
        const level=bottom+distance*j/3
        box(b,d*w/2,level,0,.116,.127,l,steel,S.steel)
        box(b,0,level,d*l/2,w,.127,.116,steel,S.steel)
      }
    }
    box(b,0,upper-.177,0,w+.12,.357,l+.12,trim,S.steel)
    lift(b,glass,upper,yaw,[x,z,w,l])
    return
  }
  box(b,0,y+h,0,w+.34,.23,l+.35,charcoal,S.steel)
  box(b,0,y+h+.13,0,w+.25,.055,l+.26,steel,S.steel)
}

// Horizontal slices preserve splayed ends, curved eaves, and changes of
// width. A simple bounding rectangle would overhang the running rails.
function crossSection(ring,s){
  const hits=[]
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,u]=ring[j],[b,v]=ring[i]
    if((u>s)!==(v>s))hits.push(a+(b-a)*(s-u)/(v-u))
  }
  hits.sort((a,b)=>a-b)
  return hits
}
function freeColumn(record,frame,a,s,view){
  const [x,,z]=frame.at(a,0,s)
  for(const p of record.platforms){
    const hits=crossSection(p.outline,z)
    let inside=false
    for(let i=0;i<hits.length;i+=2)if(x>hits[i]&&x<hits[i+1])inside=true
    if(!inside)continue
    for(const [i] of p.edges){
      const a=p.outline[i],b=p.outline[(i+1)%p.outline.length]
      const dx=b[0]-a[0],dz=b[1]-a[1]
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)))
      if((x-a[0]-dx*t)**2+(z-a[1]-dz*t)**2<.74**2)return false
    }
    for(const [u,v,w,q,width] of p.stairs||[]){
      const line=span([u,v],[w,q])
      if(line.along([x,z])>-.6 && line.along([x,z])<line.length+.4 && Math.abs(line.across([x,z]))<width/2+.24)return false
    }
    for(const [u,v,w,d] of p.lifts||[])if(Math.hypot(u-x,v-z)<Math.max(w,d)*.62)return false
    const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw)
    for(const [kind,u,v,opt] of p.fixtures||[]){
      // Roof supports are estimated unless surveyed separately. Preserve
      // the line of sight to the text on both faces of a departure board.
      if(kind==='display'&&Math.abs((u-x)*cos-(v-z)*sin)<(opt?.width||2.38)*.5+.28&&
           Math.abs((u-x)*sin+(v-z)*cos)<view)return false
      const r=kind==='bench'?1.29:kind==='name'?2.06:kind==='shelter'?(opt.length/2+.31):.65
      if(Math.hypot(u-x,v-z)<r)return false
    }
    return p
  }
  return false
}

// A measured roof may be flat, gabled or hipped. Unspecified station
// canopies retain a shallow central gutter. Signs use the same height field.
export function roofLean(roof){
  if(roof.shape==='flat')return 0
  if(roof.shape==='gabled'||roof.shape==='hipped'){
    const angle=Math.min(32,Math.max(3,Number(roof.angle)||11))
    return -Math.tan(angle*Math.PI/180)
  }
  return roof.glass?.104:.038
}
export function roofProfile(roof,station){
  const frame=span(...roof.axis)
  const ring=roof.outline.map(q=>[frame.across(q),frame.along(q)])
  const from=Math.min(...ring.map(q=>q[1])),to=Math.max(...ring.map(q=>q[1]))
  const half=Math.max(...ring.map(q=>Math.abs(q[0])))
  // Keep the roof rigid over a change in platform height. Only the posts
  // adapt to differences between the footings and this central datum.
  const [x,,z]=frame.at(0,0,(from+to)/2)
  const y=.07+slabHeight(station.platforms[roof.platform],x,z)
  const base=y+roof.height,lean=Math.max(roofLean(roof),-(roof.height-3.1)/Math.max(.5,half))
  const hip=roof.shape==='hipped'
  const level=(x,s)=>base+lean*(hip?Math.max(Math.abs(x),half-Math.min(s-from,to-s)):Math.abs(x))
  return {frame,ring,from,to,half,y,level,hip}
}
export function canopy(b,glass,roof,record,pillars=[]){
  const profile=roofProfile(roof,record),{frame,ring,from,to,half,y,level,hip}=profile
  const {at,box}=frame,cast=roof.castIron
  const glazed=roof.glass,top=glazed?glass:b
  const concrete=roof.material==='concrete',tiles=roof.material==='roof_tiles'
  const colour=glazed?0x9fc6bb:tiles?0x9e563f:concrete?0x9c9b8d:roof.colour==='white'?0xb5bdc0:0x858f95
  const finish=glazed?S.window:concrete?S.concrete:S.matte
  const point=(x,s,d=0)=>at(x,level(x,s)+d,s)
  const thickness=Math.min(.37,Math.max(.129,roof.height-(Number(roof.minimum)||roof.height)))
  // Splayed ends also need a cut where the boundary crosses the valley.
  const slices=ring.map(q=>q[1])
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [x,a]=ring[j],[u,b]=ring[i]
    if(x*u<0)slices.push(a+(b-a)*x/(x-u))
  }
  if(hip)slices.push(from+half,to-half)
  const sections=[...new Set(slices)].sort((a,b)=>a-b)
  // Split both halves of the metal butterfly roof along its valley gutter.
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],c=sections[i]
    if(c-a<.0005)continue
    const l=crossSection(ring,a+.0001),r=crossSection(ring,c-.0001)
    for(let j=0;j+1<Math.min(l.length,r.length);j+=2){
      const [near,far]=castIron.skylight
      const breaks=cast?[-far,-near,0,near,far]:[0]
      const cuts=q=>[q[j],...breaks.map(a=>Math.max(q[j],Math.min(q[j+1],a))),q[j+1]]
      const x=cuts(l),z=cuts(r)
      for(let k=0;k<=breaks.length;k++){
        if(x[k]===x[k+1]&&z[k]===z[k+1])continue
        const emit=(offset,tone,surface)=>top.quad(point(x[k],a,offset),point(x[k+1],a,offset),
          point(z[k+1],c,offset),point(z[k],c,offset),tone,surface)
        if(cast&&(k===1||k===4)){
          glass.quad(point(x[k],a),point(x[k+1],a),point(z[k+1],c),point(z[k],c),0xb4cdd2,S.window)
          continue
        }
        emit(0,colour,finish)
        if(!glazed)emit(-thickness,cast?castIron.soffit:concrete?0xc1bfb5:0xb4bbb7,S.matte)
      }
    }
  }
  for(let i=0;i<ring.length;i++){
    const [x,s]=ring[i],[u,t]=ring[(i+1)%ring.length]
    // Split the gable verge at the ridge so its board follows both slopes.
    const verge=cast&&x*u<0,depth=thickness+(verge?.2:0)
    const corners=verge?[[x,s],[0,s-(t-s)*x/(u-x)],[u,t]]:[[x,s],[u,t]]
    const border=cast?(verge?castIron.verge:castIron.eaves):concrete?0xadaea7:trim
    for(let k=1;k<corners.length;k++){
      const [p,q]=[corners[k-1],corners[k]]
      b.quad(point(...p,.04),point(...p,-depth),point(...q,-depth),point(...q,.04),
        border,concrete?S.concrete:S.steel)
      if(verge)b.bar(point(...p,.034),point(...q,.034),.043,border,S.steel,4)
    }
    if(verge)continue
    if(Math.hypot(u-x,t-s)>.24){
      b.bar(point(x,s,.034),point(u,t,.034),.043,steel,S.steel,4)
      b.bar(point(x,s,-thickness),point(u,t,-thickness),.039,charcoal,S.steel,4)
    }
  }
  // Longitudinal standing seams and glass mullions. Intersect each with
  // the roof polygon so no strip projects beyond a tapered platform end.
  const transverse=ring.map(([a,s])=>[s,a])
  const delta=glazed?1.12:tiles?.74:concrete?2.45:.805
  for(let k=-Math.floor(half/delta);k<=Math.floor(half/delta);k++){
    const x=k*delta,parts=crossSection(transverse,x)
    for(let i=0;i+1<parts.length;i+=2){
      const start=parts[i],end=parts[i+1]
      if(end-start<.16)continue
      const stops=hip?[start,from+half-Math.abs(x),to-half+Math.abs(x),end].filter(s=>s>=start&&s<=end):[start,end]
      const w=glazed?.029:concrete?.018:k===0?.077:.019
      for(let j=1;j<stops.length;j++){
        const a=stops[j-1],s=stops[j]
        b.quad(point(x-w,a,.018),point(x+w,a,.018),point(x+w,s,.018),point(x-w,s,.018),
          glazed?trim:tint(colour,k===0?.71:.79),S.matte)
        if(glazed)b.quad(point(x,a,.018),point(x,a,-.061),point(x,s,-.061),point(x,s,.018),trim,S.steel)
      }
    }
  }
  const spanCount=Math.max(1,Math.round((to-from)/(glazed?2.36:4.7)))
  const gap=(to-from)/spanCount
  for(let i=0;i<spanCount;i++){
    const s=from+(i+.5)*gap
    const xs=crossSection(ring,s)
    if(xs.length<2)continue
    const mid=(xs[0]+xs[1])/2
    if(!glazed)for(const edge of xs.slice(0,2)){
      b.quad(point(mid,s-.024,.012),point(edge,s-.024,.012),point(edge,s+.024,.012),point(mid,s+.024,.012),
        tint(colour,.715),S.matte)
      b.quad(point(mid,s,-thickness),point(edge,s,-thickness),point(edge,s,-thickness-.083),point(mid,s,-thickness-.083),cast?castIron.rib:trim,S.steel)
    }
    for(const x of xs.slice(0,2)){
      b.bar(point(mid,s,-.07),point(x,s,-.07),.054,trim,S.steel,4)
      if(glazed){
        b.bar(point(mid,s,.42),point(x,s,-.015),.031,charcoal,S.steel,5)
        b.bar(point(mid,s,-.07),point(mid,s,.42),.041,charcoal,S.steel,5)
      }
    }
    if(i%2===0 && xs[1]-xs[0]>2.5){
      for(const x of xs.slice(0,2)){
        const a=mid+.59*(x-mid),h=level(a,s)-thickness-.063
        const l=Math.min(3.21,gap*.84)
        box(b,a,h,s,.168,.093,l,charcoal,S.steel)
        box(b,a,h-.054,s,.115,.023,l-.09,0xfffaeb,S.light)
      }
    }
  }
  function support(x,s,xs,platform,mapped=false){
    const [px,,pz]=at(x,0,s)
    pillars.push([px,pz,.235])
    const y=.07+slabHeight(platform,px,pz)
    const h=level(x,s)-y-thickness-.035
    if(cast)return castColumn(b,frame,x,s,y,h)
    if(mapped||glazed)b.bar(at(x,y,s),at(x,y+h,s),.116,trim,S.steel,8)
    else {
      box(b,x,y+h/2,s,.179,h,.216,trim,S.steel)
      for(const d of sides)box(b,x,y+h/2,s+d*.114,.231,h,.037,charcoal,S.steel)
    }
    box(b,x,y+.226,s,.355,.454,.411,0x787e81,S.concrete)
    box(b,x,y+.474,s,.314,.048,.338,steel,S.steel)
    box(b,x,y+h-.045,s,.44,.173,.376,charcoal,S.steel)
    if(!concrete){
      box(b,x+.129,y+h*.54,s,.055,h*.91,.061,steel,S.steel)
      for(const f of [.28,.68])box(b,x+.11,y+h*f,s,.144,.041,.086,charcoal,S.steel)
    }
    for(const edge of xs){
      const end=x+(edge-x)*.76
      b.bar(at(x,y+h-.84,s),point(end,s,-thickness-.037),.084,steel,S.steel,4)
      b.bar(point(x,s,-thickness-.039),point(edge,s,-thickness-.043),.098,trim,S.steel,4)
    }
  }
  const first=pillars.length
  if(roof.columns){
    const {count,inset,platforms,margin=.2}=roof.columns
    for(let i=0;i<count;i++){
      const s=from+margin+(to-from-2*margin)*i/(count-1),xs=crossSection(ring,s)
      const mid=(xs[0]+xs[1])/2
      for(const [side,osm] of platforms.entries()){
        const platform=record.platforms.find(p=>p.osm===osm)
        if(!platform)throw Error(`Missing canopy support platform ${osm}`)
        const x=side?xs[1]-inset:xs[0]+inset
        support(x,s,side?[mid,xs[1]]:[xs[0],mid],platform,true)
        if(cast&&(i===1||i===count-2)){
          const edge=xs[side]
          const [px,,pz]=at(x,0,s)
          downpipe(b,frame,x,s,.07+slabHeight(platform,px,pz),edge,level(edge,s)-thickness)
        }
      }
    }
    if(cast)hallTrusses(b,profile,Array.from({length:count},(_,i)=>
      from+margin+(to-from-2*margin)*i/(count-1)),inset,thickness)
  }else{
    const mapped=[]
    for(const p of record.platforms)for(const [kind,u,v] of p.fixtures||[]){
      if(kind!=='column')continue
      const x=frame.across([u,v]),s=frame.along([u,v])
      const xs=crossSection(ring,s)
      for(let k=0;k+1<xs.length;k+=2)if(x>xs[k]&&x<xs[k+1]){
        support(x,s,[xs[k],xs[k+1]],p,true)
        mapped.push(s)
      }
    }
    const bays=Math.max(1,Math.round((to-from)/10.25))
    for(let j=0;j<bays;j++){
      const s0=from+(to-from)*(j+.5)/bays
      if(mapped.some(s=>Math.abs(s-s0)<6.5))continue
      find:for(const view of [3.8,2.4,.52])for(const move of [0,1.15,-1.15,2.4,-2.4,3.8,-3.8,4.6,-4.6,1.92,-1.92]){
        const s=s0+move,xs=crossSection(ring,s)
        for(let k=0;k+1<xs.length;k+=2){
          const lo=xs[k],hi=xs[k+1],mid=(lo+hi)/2
          for(const offset of [0,.084,-.084,.26,-.26,.351,-.351]){
            const x=mid+offset*(hi-lo)
            const platform=freeColumn(record,frame,x,s,view)
            if(!platform)continue
            const [u,,v]=at(x,0,s)
            if(pillars.some(([a,c])=>Math.hypot(u-a,v-c)<1.9))continue
            support(x,s,[lo,hi],platform)
            break find
          }
        }
      }
    }
  }
  // Some small canopies cover only an underpass staircase. Their posts
  // stand on the two kerbs, outside the opening and along the guard rails.
  if(pillars.length===first)for(const [x,z,u,v,width] of record.platforms[roof.platform].stairs||[]){
    const stair=span([x,z],[u,v])
    const s=frame.along([(x+u)*.5,(z+v)*.5])
    if(s<from||s>to||Math.abs(frame.across([(x+u)*.5,(z+v)*.5]))>.31||
      Math.abs(stair.length-to+from)>2||width>2*half)continue
    for(const f of [.14,.86]){
      const ends=[]
      for(const d of sides){
        const [px,,pz]=stair.at(d*(width*.5+.075),y,stair.length*f)
        const top=level(frame.across([px,pz]),frame.along([px,pz]))-thickness
        const base=.07+slabHeight(record.platforms[roof.platform],px,pz)
        b.bar([px,base,pz],[px,top,pz],.088,trim,S.steel,4)
        pillars.push([px,pz,.099])
        ends.push([px,top-.073,pz])
      }
      b.bar(ends[0],ends[1],.113,charcoal,S.steel,4)
    }
    break
  }
}

// Karlsruhe Hbf. Its 1913 train shed is open along both sides. The west end
// of OSM way 128209522 contains the six support lines of the five vaults.
// The Karlsruhe LoD2 shell supplies eave and ridge heights (11 and 18.3 m
// above street), and is suppressed when this open structure is streamed.
// Web depth, crown glazing and west portal lattice are approximated from
// the photographs at bksi.de/de/projekte/sanierung-hauptbahnhof-karlsruhe.
export function trainHall(b,glass,roof,pillars=[]){
  const {at,box,length,along,across}=span(...roof.axis)
  const rows=roof.outline.filter(q=>along(q)<.6).map(across).sort((a,b)=>a-b)
  const metal=0x475354,upper=0x657173,lining=0x666762
  const bays=Math.round(length/9.6),pitch=length/bays
  const height=10.8
  for(const a of rows){
    box(b,a,height-.27,length/2,.46,.74,length,metal,S.steel)
    box(b,a,height+.078,length/2,.67,.085,length,upper,S.steel)
    for(let i=0;i<=bays;i++){
      const s=i*pitch
      const [x,,z]=at(a,0,s)
      pillars.push([x,z,.48])
      box(b,a,height/2,s,.227,height,.366,metal,S.steel)
      for(const d of sides)box(b,a+d*.161,height/2,s,.067,height,.476,upper,S.steel)
      box(b,a,.623,s,.678,1.51,.819,0x737a73,S.concrete)
      box(b,a,1.384,s,.552,.148,.675,upper,S.steel)
      box(b,a,1.523,s,.514,.092,.592,metal,S.steel)
      for(const d of sides){
        // The exposed cast shoes spread the web out to the stone base.
        const face=(x,h,t)=>at(a+x*d,h,s+t)
        b.quad(face(.247,1.553,-.17),face(.18,2.095,-.17),
          face(.18,2.095,.17),face(.247,1.553,.17),upper,S.steel)
        for(const z of [-.141,.141]){
          b.quad(face(.151,1.581,z),face(.268,1.581,z),face(.194,2.234,z),face(.151,2.234,z),metal,S.steel)
        }
      }
      for(const d of sides){
        if(i===0&&d<0||i===bays&&d>0)continue
        b.bar(at(a,height-2.27,s),at(a,height-.47,s+d*2.39),.104,metal,S.steel,4)
      }
    }
  }
  for(let aisle=1;aisle<rows.length;aisle++){
    const a=rows[aisle-1],width=rows[aisle]-a
    const rise=t=>7.3*4*t*(1-t)
    const depth=t=>.56+2.18*Math.pow(1-Math.min(t,1-t)*2,7)
    const arc=(t,s,d=0)=>at(a+width*t,height+rise(t)+d,s)
    const chord=(t,s,d=0)=>arc(t,s,-depth(t)+d)
    const n=20
    for(let i=0;i<n;i++){
      const lo=i/n,hi=(i+1)/n
      const skylight=(i>=8&&i<12) || i===1 || i===2 || i===17 || i===18
      const panel=skylight?glass:b
      panel.quad(arc(lo,0),arc(lo,length),arc(hi,length),arc(hi,0),
        skylight?0xa9d0dc:lining,skylight?S.window:S.matte)
      const y=arc(lo,0)[1]
      box(b,a+width*lo,y-.075,length/2,.107,.177,length,metal,S.steel)
      for(let j=0;j<=bays;j++){
        const s=pitch*j
        b.quad(arc(lo,s),arc(hi,s),chord(hi,s),chord(lo,s),upper,S.steel)
        b.quad(chord(lo,s-.155),chord(hi,s-.155),chord(hi,s+.155),chord(lo,s+.155),metal,S.steel)
        for(const sign of sides){
          const margin=s+sign*.154
          b.quad(chord(lo,margin,.068),chord(lo,margin),chord(hi,margin),chord(hi,margin,.068),metal,S.steel)
        }
        if(skylight&&j<bays){
          for(let k=1;k<9;k++){
            const u=s+pitch*k/9
            b.quad(arc(lo,u-.034,.015),arc(lo,u+.034,.015),arc(hi,u+.034,.015),arc(hi,u-.034,.015),metal,S.steel)
          }
        }
      }
    }
    for(let j=0;j<=bays;j++){
      const s=pitch*j
      for(const d of sides){
        const edge=a+(d>0?width:0)
        const tip=.5+d*.45
        b.quad(at(edge,height-4.19,s),at(edge-d*.27,height-2.85,s),
          chord(tip,s),arc(.5+d*.5,s),upper,S.steel)
        b.bar(at(edge-d*.128,height-4.31,s),chord(tip,s),.122,metal,S.steel,4)
        for(const k of [-1,1]){
          const seam=s+.032*k
          b.quad(arc(tip-.012,seam,-.042),arc(tip+.012,seam,-.042),
            chord(tip+.012,seam),chord(tip-.012,seam),metal,S.steel)
        }
        const x=a+width*(.5+.179*d)
        b.bar(arc(.5+.179*d,s,-.33),at(x,8.48,s),.023,upper,S.steel,4)
        box(b,x,8.39,s,.372,.197,.366,upper,S.steel)
        box(b,x,8.268,s,.292,.061,.291,0xfff1cf,S.light)
      }
      if(j%2===0){
        b.bar(at(a,height-.1,s),at(a+width,height-.1,s),.036,upper,S.steel,5)
        b.bar(arc(.5,s,-.32),at(a+width*.5,height-.1,s),.024,metal,S.steel,4)
      }
    }
    // Fine panes and a maintenance walkway run across both high portals.
    for(const s of [0,length]){
      const direction=s===0?-1:1,base=height-1.727,front=s+direction*.198
      const panels=56
      const top=t=>Math.max(base+.006,height+rise(t)-.655)
      const pane=(t,y)=>at(a+width*t,y,front)
      for(let j=0;j<panels;j++){
        const start=j/panels,end=(j+1)/panels
        glass.quad(pane(start,base),pane(start,top(start)),pane(end,top(end)),pane(end,base),
          j%5===1?0x88a1ac:0x9eb4bf,S.window)
        const main=j%4===0
        if(j>0)box(b,a+width*start,(base+top(start))/2,front,main?.081:.028,top(start)-base,main?.139:.052,main?upper:metal,S.steel)
      }
      for(let i=1;i<=12;i++){
        const level=base+.681*i
        const reach=Math.sqrt(Math.max(0,1-(level-height+.655)/7.3))
        if(reach>0)box(b,a+width*.5,level,front,width*Math.min(1,reach),.046,.077,metal,S.steel)
      }
      box(b,a+width*.5,base-.137,front,width,.276,1.217,metal,S.steel)
      for(let j=0;j<=16;j++)box(b,a+width*j/16,base+.557,front+direction*.568,.048,1.114,.062,upper,S.steel)
      for(const h of [.153,.471,.784,1.091])box(b,a+width*.5,base+h,front+direction*.568,width,.054,.072,upper,S.steel)
      for(let i=0;i<n;i++){
        const lo=i/n,hi=(i+1)/n,z=front+direction*.185
        b.quad(arc(lo,z,.018),arc(hi,z,.018),arc(hi,z,-.661),arc(lo,z,-.661),0x869395,S.steel)
        b.bar(arc(lo,z,.031),arc(hi,z,.031),.116,upper,S.steel,4)
      }
    }
  }
}
