import { S } from '../../rendering/geometry.js'
import { span,surface,lift } from './regional-platforms-structures.js'
import { slabHeight } from './regional-platform-grade.js'

const steel=0x9ca8ac,frame=0x475c63,base=0x76838a,sides=[-1,1]

// Keep the upper and lower landings exactly on the two mapped endpoints.
// Where a landing was not surveyed, split long flights into equal parts.
export function bridgeFlight(b,y,stair,detail,fixtures,pillars,glass,platform){
  const [x,z,u,v,width,steps]=stair
  const {at,box,length}=span([x,z],[u,v])
  // The mapped flight starts at bridge level. Its last tread meets
  // the platform at the far end of the survey line.
  if(platform)y=.07+slabHeight(platform,u,v)
  const top=detail.bridge,rise=(top-y)/steps,half=width/2
  const stops=detail.split?[detail.split,steps]:steps>=39?
    [Math.round(steps/3),Math.round(2*steps/3),steps]:[Math.round(steps/2),steps]
  const landing=Math.min(detail.landing||1.41,length*.094)
  const tread=(length-(stops.length-1)*landing)/steps
  const strip=(h,s,t,colour)=>b.quad(at(-half,h,s),at(half,h,s),at(half,h,t),at(-half,h,t),colour,S.concrete)
  const slope=(s,h,t,k)=>{
    b.quad(at(-half,h-.247,s),at(half,h-.247,s),at(half,k-.247,t),at(-half,k-.247,t),base,S.concrete)
    for(const d of sides){
      const a=d*half
      if(detail.windscreen&&glass)glass.quad(at(a,h+.08,s),at(a,h+1.013,s),
        at(a,k+1.013,t),at(a,k+.08,t),0x6a94b3,S.window)
      b.quad(at(a,h-.31,s),at(a,h+.07,s),at(a,k+.07,t),at(a,k-.31,t),frame,S.steel)
      b.bar(at(a,h-.293,s),at(a,k-.293,t),.067,base,S.steel,4)
      b.bar(at(a,h+.063,s),at(a,k+.063,t),.072,steel,S.steel,4)
      for(const q of [.44,.73,1.02])b.bar(at(a,h+q,s),at(a,k+q,t),q===1.02?.042:.027,steel,S.steel,5)
      const n=Math.max(1,Math.round((t-s)/1.22))
      for(let j=0;j<=n;j++){
        if(j===0&&s>0)continue
        const height=h+j*(k-h)/n
        box(b,a,height+.51,s+(t-s)*j/n,.056,1.026,.061,frame,S.steel)
      }
    }
  }
  const supports=(s,level)=>{
    for(const d of sides){
      const a=d*(half-.265)
      const [px,,pz]=at(a,0,s)
      const low=platform?.grade?.ground(px,pz)??detail.grade?.ground(px,pz)??y
      const h=level-low-.248
      if(h<=.1)continue
      box(b,a,low+h/2,s,.214,h,.264,frame,S.steel)
      box(b,a,low+.22,s,.35,.44,.416,0x939594,S.concrete)
      box(b,a,low+h-.122,s,.34,.241,.455,steel,S.steel)
      pillars.push([px,pz,.231])
    }
    box(b,0,level-.339,s,width,.219,.324,frame,S.steel)
  }
  supports(.16,top)
  let first=0,s=0
  for(const end of stops){
    const start=s
    for(let i=first;i<end;i++){
      const h=top-(i+1)*rise
      b.quad(at(-half,h,s),at(half,h,s),at(half,h+rise,s),at(-half,h+rise,s),0x6e777c,S.concrete)
      strip(h,s,s+.045,0xeceadb)
      strip(h,s+.045,s+tread,0xa7a8a1)
      s+=tread
    }
    const bottom=top-end*rise
    slope(start,top-first*rise,s,bottom)
    if(end<steps){
      strip(bottom,s,s+landing,0xb6b8af)
      slope(s,bottom,s+landing,bottom)
      supports(s+landing*.5,bottom)
      s+=landing
    }
    first=end
  }
  for(let i=0;i<5;i++)box(b,0,y+.012,length+.236+i*.057,width,.019,.032,0xf2f1e5)
  const [px,,pz]=at(0,0,length-.17)
  fixtures?.add('bridgeExit',px,y,pz,Math.atan2(u-x,v-z),{width})
}

function balustrade(b,line,h,g,edge=0){
  const {length,at,box}=line
  if(length<.076)return
  const count=Math.max(1,Math.round(length/1.49))
  for(let i=0;i<=count;i++){
    const level=h+(g-h)*i/count
    box(b,edge,level+.556,length*i/count,.06,1.142,.067,frame,S.steel)
  }
  for(const a of [.18,.47,.77,1.1]){
    b.bar(at(edge,h+a,0),at(edge,g+a,length),a===1.1?.044:.027,steel,S.steel,5)
  }
}

function contains(points,x,z){
  let inside=false
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,u]=points[i],[c,v]=points[j]
    if((u>z)!==(v>z)&&x<a+(z-u)*(c-a)/(v-u))inside=!inside
  }
  return inside
}

// On two crossings the mapped sidewalk shares a bridge with the road.
// Follow the approach from each abutment to the surveyed street elevation.
function carriageway(b,road,h,pillars,grade){
  const {axis,width,outer,supports,approaches}=road
  for(const [x,z,yaw] of supports){
    const {at,box}=span([x,z],[x+Math.sin(yaw),z+Math.cos(yaw)])
    for(const d of sides){
      const offset=d*outer*.623
      const [a,,c]=at(offset,0,0)
      const foot=(grade?.ground(a,c)??0)-.16
      if(foot>=h-.85)continue
      box(b,offset,(h+foot-.7)/2,0,.739,h-foot-.7,.862,0x939998,S.concrete)
      box(b,offset,h-.969,0,1.12,.249,1.17,frame,S.steel)
      pillars.push([a,c,.56])
    }
    box(b,0,h-.666,0,outer*1.916,.682,1.223,0x8e9595,S.concrete)
    box(b,0,h-1.024,0,outer*1.943,.064,1.257,frame,S.steel)
  }
  for(const path of [axis,...approaches]){
    const ramp=path!==axis
    const segments=path.slice(1).map((q,i)=>span(path[i],q))
    const len=segments.reduce((s,l)=>s+l.length,0)
    const end=grade?.street(...path.at(-1))??.068
    const level=t=>h+.018+(ramp?(end-h-.018)*t/len:0)
    let distance=0
    for(const [i,line]of segments.entries()){
      const {at,length}=line
      const point=(x,s,y=0)=>{
        const next=s<.01?segments[i-1]:s>length-.01?segments[i+1]:null
        let shift=0
        if(next)shift=x*(line.dx*next.dz-line.dz*next.dx)/(1+line.dx*next.dx+line.dz*next.dz)
        return at(x,level(distance+s)+y,s-shift)
      }
      const strip=(a,c,height,colour,start=0,end=length,style=S.matte)=>{
        b.quad(point(a,start,height),point(a,end,height),point(c,end,height),point(c,start,height),colour,style)
      }
      strip(-width/2,width/2,0,0x656969,0,length,S.asphalt)
      for(let j=1.5;j<length;j+=5.84)strip(-.075,.075,.016,0xe9e9df,j,Math.min(length,j+2.67))
      for(const d of sides){
        strip(d*(width/2-.157),d*(width/2-.257),.016,0xdedfd5)
        strip(d*width*.5,d*outer,.118,0xaaaca6,0,length,S.concrete)
        const edge=d*outer
        const side=(x,a,c,colour)=>b.quad(point(x,0,a),point(x,0,c),point(x,length,c),point(x,length,a),colour,S.concrete)
        side(d*width*.5,0,.12,0xd6d2c5)
        side(edge,-.491,.12,0x8e9999)
        if(ramp){
          const a=point(edge,0,-.485),c=point(edge,length,-.485)
          const wall=p=>[p[0],Math.min(p[1]-.06,(grade?.ground(p[0],p[2])??0)-.15),p[2]]
          b.quad(a,c,wall(c),wall(a),0x818b88,S.concrete)
          balustrade(b,line,level(distance)+.119,level(distance+length)+.119,d*(outer-.17))
        }else{
          b.bar(point(d*outer*.78,0,-.436),point(d*outer*.78,length,-.436),.183,frame,S.steel,4)
        }
      }
      distance+=length
    }
  }
}

// Sinsheim's central mast and radial cable pairs. The two span axes and
// mast centre are surveyed. Cable spacing is estimated from the photographs
// of the Bahnhofssteg at karl-gotsch.de/Album/D_W_BW.htm.
function suspension(b,h,{x,z,radius,colour,height,spans},pillars,grade){
  const column=y=>[x,y,z]
  pillars.push([x,z,radius])
  b.bar(column(.015),column(height),radius*.61,colour,S.paint,14,radius*.453)
  b.bar(column((grade?.ground(x,z)??.032)-.14),column(.963),radius,0xa5aaa4,S.concrete,12)
  b.bar(column(.963),column(1.088),radius*.874,colour,S.steel,12)
  for(let i=0;i<10;i++){
    const theta=i*Math.PI/5
    const u=x+.429*Math.cos(theta),v=z+.429*Math.sin(theta)
    b.bar([u,1.08,v],[u,1.149,v],.037,steel,S.steel,5)
  }
  for(let i=0;i<=3;i++){
    const y=height-.039-i*.391
    b.bar(column(y-.053),column(y+.052),radius*.683,colour,S.steel,12)
  }
  for(const [a,c,width]of spans){
    const {at,box,length}=span(a,c)
    for(let i=0;i<3;i++){
      const s=length*(.23+.251*i)
      const k=height-1.026+i*.395
      const end=width/2+.92
      box(b,0,h-.208,s,end*2,.337,.137,frame,S.steel)
      for(const d of sides){
        const q=at(d*end,h-.104,s)
        const v=column(k)
        const on=t=>q.map((p,j)=>p+(v[j]-p)*t)
        box(b,d*end,h-.194,s,.135,.52,.181,steel,S.steel)
        b.bar(q,v,.026,0x414f55,S.steel,7)
        b.bar(q,on(.093),.048,steel,S.steel,7)
        b.bar(on(.913),on(.983),.046,steel,S.steel,7)
      }
    }
    for(let j=0;j<7;j++){
      const s=length*(j+.5)/7
      box(b,0,h+2.931,s,width+.307,.103,.08,frame,S.steel)
    }
  }
}

// The imported outlines are unions of the connected OSM ways. A continuous
// rim avoids longitudinal joints and railings across T-shaped landings.
export function footbridge(b,glass,bridge,fixtures,pillars,grade){
  const {height:h,deck,cover=[],rails,ramps=[],extra=[],exterior=[],road,pylon}=bridge
  if(pylon)suspension(b,h,pylon,pillars,grade)
  if(road)carriageway(b,road,h,pillars,grade)
  for(const stair of exterior){
    const bottom=grade?grade.ground(stair[2],stair[3])+.044:.033
    bridgeFlight(b,bottom,stair,{bridge:h,windscreen:!!pylon,grade},null,pillars,glass)
  }
  const canopy=h+2.993
  for(const ring of deck){
    surface(b,ring,[],h,0x878a85,S.asphalt)
    surface(b,ring,[],h-.346,0x7d8788,S.concrete)
    for(let j=0;j<ring.length;j++){
      const {at,length,box}=span(ring[j],ring[(j+1)%ring.length])
      b.quad(at(0,h,0),at(0,h-.347,0),at(0,h-.347,length),at(0,h,length),frame,S.steel)
      if(length>.05)box(b,0,h-.322,length/2,.095,.075,length,steel,S.steel)
    }
  }
  for(const ring of cover){
    surface(glass,ring,[],canopy,0xa3bdca,S.window)
    for(let j=0;j<ring.length;j++){
      const {box,length}=span(ring[j],ring[(j+1)%ring.length])
      box(b,0,canopy-.063,length/2,.108,.174,length,frame,S.steel)
      if(length>2.7)box(b,0,canopy-.158,length/2,.067,.022,length*.85,0xfff8de,S.light)
    }
  }
  for(const path of rails){
    for(let i=1;i<path.length;i++){
      const line=span(path[i-1],path[i]),{length,box,at}=line
      balustrade(b,line,h,h)
      if(pylon)glass.quad(at(0,h+.062,0),at(0,h+1.109,0),
        at(0,h+1.109,length),at(0,h+.062,length),0x76a1b5,S.window)
      if(!cover.length)continue
      const count=Math.max(1,Math.round(length/2.92))
      for(let j=0;j<count;j++){
        const s=(j+.5)*length/count
        const [x,,z]=at(0,0,s)
        if(!cover.some(r=>contains(r,x,z)))continue
        box(b,0,h+1.499,s,.113,2.998,.116,frame,S.steel)
        const dir=deck.some(r=>contains(r,...xz(at(.33,0,s))))?1:-1
        const width=2.24
        if(cover.some(r=>contains(r,...xz(at(dir*width,0,s)))))box(b,dir*width/2,canopy-.083,s,width,.171,.128,frame,S.steel)
      }
    }
  }
  for(const [a,c,width,nominal]of ramps){
    const line=span(a,c),{at,box,length}=line
    const end=grade?grade.ground(...c)+.044:nominal
    const half=width/2
    for(const d of [0,-.294])b.quad(at(-half,h+d,0),at(half,h+d,0),
      at(half,end+d,length),at(-half,end+d,length),0x858f90,S.concrete)
    for(const d of sides){
      const x=d*half
      b.quad(at(x,h,0),at(x,h-.295,0),at(x,end-.295,length),at(x,end,length),frame,S.steel)
      balustrade(b,line,h,end,x)
    }
    for(let j=1;j<=4;j++){
      const y=h+(end-h)*j/5-.295
      const [x,,z]=at(0,0,length*j/5)
      const low=(grade?.ground(x,z)??0)-.14
      if(y>low)box(b,0,(y+low)/2,length*j/5,.661,y-low,.734,base,S.concrete)
    }
  }
  for(const [x,z,width,length,yaw]of extra){
    const foot=grade?grade.ground(x,z)+.044:.037
    lift(b,glass,foot,yaw,[x,z,width,length,h])
    for(const y of [foot,h])fixtures.add('lift',x,y,z,yaw,{width,length})
    pillars.push([x,z,Math.max(width,length)*.58])
  }
}

const xz=([x,,z])=>[x,z]
