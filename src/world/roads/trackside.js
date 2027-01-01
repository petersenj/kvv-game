import line from '../../data/wolfartsweier-line.json' with {type:'json'}
import {barrier} from './roads-objects.js'
import {thicket} from './thicket.js'
import {fencePanel,fencePitch,fencePost} from '../../stations/platform-fence.js'
import {S,random,tint} from '../../rendering/geometry.js'
import {lawnSpans} from '../../network/wolfartsweier-line.js'
import {streetAsphalt as asphalt} from './road-colors.js'

// Fences, walls and hedges right beside the track of line 2 to Wolfartsweier.
// The road import leaves out everything within 7.1 m of a rail. See
// scripts/build-wolfartsweier-line.mjs.
const FENCE=1,WALL=2,HEDGE=3,NOISE=4,RAILING=5,PANEL=6,THICKET=7
const drawn={[FENCE]:41,[WALL]:42,[HEDGE]:40,[RAILING]:41}

// A low noise barrier: concrete panels between steel posts, with the rough
// absorbing face towards the track.
function noiseWall({b},height,points,at){
  const panel=3,half=.07
  for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i]
    for(const [y,top,color] of [[-.1,.3,0x8f8d84],[.3,height-.08,0x7f8a77]])
      for(const side of [-half,half])b.quad(at(a,side,y),at(p,side,y),at(p,side,top),at(a,side,top),color,S.concrete)
    // A cap a little wider than the panels.
    const cap=half+.03,low=height-.08
    b.quad(at(a,-cap,height),at(p,-cap,height),at(p,cap,height),at(a,cap,height),0xa6a79e,S.concrete)
    for(const side of [-cap,cap])b.quad(at(a,side,low),at(p,side,low),at(p,side,height),at(a,side,height),0x989a90,S.concrete)
  }
  // Ends and posts.
  let next=0,travelled=0
  const post=(x,y,z,dx,dz)=>{
    const w=.07,d=.11,corner=(u,v,h)=>[x+u*dx-v*dz,y+h,z+u*dz+v*dx],top=height+.03
    const ring=h=>[corner(-w,-d,h),corner(w,-d,h),corner(w,d,h),corner(-w,d,h)]
    b.loft([ring(-.1),ring(top)],0x59645f,S.steel)
    b.fan(ring(top),0x59645f,S.steel)
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i],len=a.lengthToNext,dx=(p.x-a.x)/len,dz=(p.y-a.y)/len
    while(next<=travelled+len){
      const t=(next-travelled)/len
      post(a.x+(p.x-a.x)*t,-(a.drop+(p.drop-a.drop)*t),a.y+(p.y-a.y)*t,dx,dz)
      next+=panel
    }
    travelled+=len
  }
}

// Ivy and brambles hang over the wall, in the manner of the old railway walls
// in Hagsfeld. Where they grow and how densely, as [from, to, density] in
// eastings, and the larger shrubs behind the wall. Read from the aerial photo
// DOP20, LGL Baden-Württemberg, dl-de/by-2-0.
const overgrown=[
  [4053.4,4055.7,.7],[4056.6,4060.2,1],[4062.1,4065.7,.8],[4075.9,4077.2,.5],[4079.3,4081.1,.9],[4082.8,4092.9,.9],
  [4095.2,4109.9,1],[4112.7,4116.8,.8],[4120.4,4122.7,.5],[4123.6,4125.5,.8],[4127.3,4140.4,1],[4141.3,4144.4,.6]
]
const shrubs=[[4058.9,1.9],[4102.5,2],[4108.5,2.6],[4139.1,1.9]]
const greens=[0x5d7a38,0x6d8a42,0x4e6c34,0x7b8f48]
// The track is on the side -u. Nothing reaches more than 40 cm towards it.
export function climbers({d,ix,iz},height,points){
  const rand=random(1+Math.abs(ix*65536+iz)),step=.5
  const spray=(q,r,low,high,u,v)=>{
    const p=(w,y,o)=>[q.x+o*q.nx+w*q.dx,y-q.drop,q.y+o*q.nz+w*q.dz]
    const tone=tint(greens[Math.floor(rand()*greens.length)],.82+rand()*.36)
    d.stamp(rand()<.55?'leaves':'oak',p(-r,low,u),p(r,low,u),p(r,high,v),p(-r,high,v),tone,22,rand()<.5)
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],c=points[i],len=a.lengthToNext,dx=(c.x-a.x)/len,dz=(c.y-a.y)/len
    const at=t=>({x:a.x+dx*t,y:a.y+dz*t,drop:a.drop+(c.drop-a.drop)*t/len,dx,dz,nx:-dz,nz:dx})
    for(let t=step*rand();t<len;t+=step){
      const q=at(t),x=ix*size+q.x,growth=overgrown.find(([from,to])=>x>from&&x<to)?.[2]||0
      // Brambles at the foot, here and there behind the bare stretches too.
      if(rand()<.07+.4*growth)spray(q,.35+rand()*.4,-.25,.35+rand()*.5,.25+rand()*.2,.3+rand()*.3)
      if(rand()<.35*growth)for(const u of [-.14,-.24])spray(q,.45+rand()*.35,-.5,.45+rand()*.4,u,u-.08)
      if(rand()>growth)continue
      // Over the crest, hanging down on both faces.
      const top=height+.1+rand()*.35
      spray(q,.5+rand()*.4,.3+rand()*.4,top,-.16-rand()*.12,-.04)
      spray(q,.5+rand()*.45,rand()*.35,top+.1,.2+rand()*.2,.05)
      if(rand()<growth*.7)spray(q,.45+rand()*.35,height-.35,height+.3+rand()*.4,.3,-.12)
    }
    for(const [x,h] of shrubs){
      const t=(x-ix*size-a.x)/dx
      if(!(t>=0&&t<len))continue
      const q=at(t),r=h*.42
      for(let k=0;k<7;k++){
        // Leaves around a centre behind the wall, each turned a little further.
        const angle=k*2.4,lean=Math.sin(angle)*r*.5
        const e={...q,x:q.x+Math.cos(angle)*r*.4*dx,y:q.y+Math.cos(angle)*r*.4*dz}
        spray(e,r*(.75+rand()*.3),k<4?-.2:h*.35,h*(k<4?.75:.9+rand()*.15),.85+lean,.75-lean*.5)
      }
      // Crosswise, so the shrub has a body when seen along the wall.
      for(const w of [-.3,.1,.45]){
        const e={...q,x:q.x+w*r*dx,y:q.y+w*r*dz,dx:q.nx,dz:q.nz,nx:dx,nz:dz}
        const m={...e,x:e.x+.85*q.nx,y:e.y+.85*q.nz}
        spray(m,r,-.2,h*(.85+rand()*.15),-.1,.1)
      }
    }
  }
}

// The same fence with solid panels as on the platforms, here on the ground.
function panelFence({b},height,points){
  const scale=height/1.07
  let index=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],c=points[i],n=Math.max(1,Math.round(a.lengthToNext/fencePitch)),last=i===points.length-1
    // Metres along this section, above the ground, and across.
    const point=(s,h,u)=>{
      const t=s/a.lengthToNext
      return [a.x+(c.x-a.x)*t+a.nx*u,h*scale-a.drop-(c.drop-a.drop)*t,a.y+(c.y-a.y)*t+a.nz*u]
    }
    for(let k=0;k<n;k++){
      fencePost(b,point,a.lengthToNext*k/n)
      fencePanel(b,point,a.lengthToNext*k/n,a.lengthToNext*(k+1)/n,index++)
    }
    if(last)fencePost(b,point,a.lengthToNext)
  }
}

// OSM maps the land between the fences as railway land, which is drawn as
// ballast. Beside the track in the lawn it is grass, up to the kerb or fence.
// The strip lies above the broad land use and below everything paved.
const size=192,half=4.6,lawn=.0037
function clip(ring,axis,limit,sign){
  const out=[],inside=p=>sign*(p[axis]-limit)<=0
  ring.forEach((p,i)=>{
    const q=ring[(i+1)%ring.length]
    if(inside(p))out.push(p)
    if(inside(p)!==inside(q)){
      const t=(limit-p[axis])/(q[axis]-p[axis])
      out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
    }
  })
  return out
}
function verges({cover,ix,iz}){
  for(const {x,z,dx,dz,len} of lawnSpans){
    const a=x-ix*size,b=z-iz*size,c=a+dx*len,d=b+dz*len
    if(Math.max(a,c)<-half||Math.min(a,c)>size+half||Math.max(b,d)<-half||Math.min(b,d)>size+half)continue
    let ring=[[a-dz*half,b+dx*half],[a+dz*half,b-dx*half],[c+dz*half,d-dx*half],[c-dz*half,d+dx*half]]
    for(const axis of [0,1]){ring=clip(ring,axis,0,-1);ring=clip(ring,axis,size,1)}
    if(ring.length<3)continue
    const layer=cover.layer(lawn),base=layer.p.length/3
    for(const [u,v] of ring)layer.vertex([u,lawn,v],0x8ea85f,S.lawn)
    for(let i=2;i<ring.length;i++)layer.idx.push(base,base+i-1,base+i)
  }
}

// The bus lane beside the platforms of Zündhütle, B 3 southbound. OSM places
// the way off the middle of its lanes (placement=right_of:1), so the drawn
// road ends short of the kerb. Its middle from the aerial photo DOP20, LGL
// Baden-Württemberg, dl-de/by-2-0.
const busLane=[[4565.4,2347.2],[4551.8,2338.5],[4537.5,2329.3],[4523.1,2320.2],[4509.6,2311.6],[4498.9,2304.6]],laneHalf=1.3,laneLevel=.0335
function busBay({b,cover,drop,ix,iz}){
  for(let i=1;i<busLane.length;i++){
    const [x,z]=busLane[i-1],[u,v]=busLane[i],len=Math.hypot(u-x,v-z),n=Math.ceil(len/2)
    const dx=(u-x)/len,dz=(v-z)/len
    for(let k=0;k<n;k++){
      const from=len*k/n,to=len*(k+1)/n,mid=(from+to)/2
      if(Math.floor((x+dx*mid)/size)!==ix||Math.floor((z+dz*mid)/size)!==iz)continue
      const ring=[[from,-1],[from,1],[to,1],[to,-1]].map(([s,o])=>
        [x+dx*s-o*laneHalf*dz-ix*size,z+dz*s+o*laneHalf*dx-iz*size])
      cover.layer(.0145).quad(...ring.map(([p,q])=>[p,.0145,q]),asphalt,S.asphalt)
      b.quad(...ring.map(([p,q])=>[p,laneLevel-(drop?.(p,q,true)??0),q]),asphalt,S.asphalt)
    }
  }
}

const at=(p,offset,y)=>[p.x+p.nx*offset,y-p.drop,p.y+p.nz*offset]
export function trackside(ctx,frames){
  verges(ctx)
  busBay(ctx)
  for(const [kind,height,...path] of line.barriers[ctx.ix+','+ctx.iz]||[]){
    const points=[]
    for(let i=0;i<path.length;i+=2){
      const x=path[i]/100,y=path[i+1]/100
      points.push({x,y,drop:ctx.drop?.(x,y)??0})
    }
    frames(points)
    if(kind===NOISE){noiseWall(ctx,height/100,points,at);climbers(ctx,height/100,points)}
    else if(kind===PANEL)panelFence(ctx,height/100,points)
    // There is little room between the track and the footway.
    else if(kind===THICKET)thicket(ctx,height/100,points,.85)
    else barrier(ctx,drawn[kind],height/100,points,at)
  }
}
