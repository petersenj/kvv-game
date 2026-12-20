import { S } from '../../rendering/geometry.js'
import { floor,axis,half,wallStone,acoustic,stone,ceilingAt } from './station-tunnel-plan.js'

const ivory=0xe6e5e1,pearl=0xebeae7,stoneFloor=0xe4e4e0
const metal=0x808689

function gallery(b,glass,plan,[d,width,skew]){
  const h=plan.height
  const p=(u,y,v)=>[axis+u,y,plan.z(d+skew*u*plan.forward+v)]
  const lo=5.633,base=h-2.27
  const radius=Math.max(...plan.sides.map(s=>s.wall))+1.85
  const depth=width*.5
  const across=(u1,u2,v1,v2,y,color,m)=>{
    const count=Math.ceil((u2-u1)/2)
    for(let i=0;i<count;i++){
      const left=u1+(u2-u1)*i/count,right=u1+(u2-u1)*(i+1)/count
      b.quad(p(left,y,v1),p(right,y,v1),p(right,y,v2),p(left,y,v2),color,m)
    }
  }
  across(-radius,radius,-depth,depth,lo,0xdeddd8,acoustic)
  across(-radius,radius,-depth,depth,base,0x787777,S.steel)
  across(-radius,radius,-depth,depth,h-.2,0x6a6b69,S.steel)
  for(const s of [-1,1]){
    const v=s*depth
    for(let i=-6;i<6;i++){
      const a=i*radius/6,c=(i+1)*radius/6
      b.quad(p(a,lo,v),p(c,lo,v),p(c,base,v),p(a,base,v),ivory,acoustic)
      glass.quad(p(a,base,v),p(c,base,v),p(c,h-.07,v),p(a,h-.07,v),0x6a7c7f,S.window)
      b.bar(p(a,base,v),p(a,h,v),.018,metal,S.steel,5)
      b.bar(p(a,base+.048,v),p(c,base+.048,v),.038,metal,S.steel,5)
      b.bar(p(a,h-.109,v),p(c,h-.109,v),.042,metal,S.steel,5)
      const x=(a+c)*.5
      for(const row of [.22,.71]){
        const z=v*(1-row)
        b.bar(p(x,h-.202,z),p(x,h-.247,z),.101,0xfffaeb,S.light,8)
      }
    }
  }
  for(const u of [-radius+.03,radius-.03]){
    b.quad(p(u,base,-depth),p(u,base,depth),p(u,h,depth),p(u,h,-depth),0x545453,S.matte)
  }
  // The actual passage recedes beyond these windows. Darken the distant
  // back surface to retain the depth and reflections in both directions.
  b.quad(p(-radius,base,0),p(radius,base,0),p(radius,h,0),p(-radius,h,0),0x5d6768,S.matte)
}

function portal(b,plan,dir){
  const z=plan.z(dir*half),toward=dir*plan.forward,h=plan.height
  const square=plan.id==='ko'||(plan.id==='et'&&dir===1)||(plan.id==='py'&&dir===-1)
  const width=square?4.16:5.033
  const cap=square?5.367:1.85
  // The north side of the Pyramide hall opens directly into the wye.
  const sleeve=square&&plan.id!=='py'?7:2.24
  const arc=(r,shift)=>Array.from({length:27},(_,j)=>{
    const angle=Math.PI*j/26
    return [axis+(width-r)*Math.cos(angle),cap+(4.42-r)*Math.sin(angle),z+shift*toward]
  })
  for(const side of plan.sides){
    const edge=side.wall+1.875
    const x=axis+side.dir*(edge+width+.35)*.5
    b.box(x,(h-.174)*.5,z,edge-width+.39,h+.335,.335,ivory,wallStone)
    b.box(axis+side.dir*(width+.071),cap*.5,z,.138,cap+.112,.396,0x555e61,S.steel)
    const w=side.at(width-1.42)
    b.box(w,1.31,z-toward*.183,.41,.42,.056,ivory)
    b.bar([w,1.325,z-toward*.217],[w,1.325,z-toward*.223],.129,0xb03537,S.matte,12)
    b.box(w,1.325,z-toward*.228,.152,.036,.012,0xf5f3ed)
    // Short sleeves overlap the discretised tunnel cut-out.
    b.box(axis+side.dir*width,cap*.5,z+toward*sleeve*.5,.094,cap+.061,sleeve,0x474e51,S.tunnel)
    if(!side.bay){
      const door=side.at(side.wall-1.18)
      b.box(door,1.534,z-toward*.175,1.21,2.32,.081,0x8c9393,S.steel)
      b.box(door,1.535,z-toward*.224,1.137,2.246,.041,ivory,S.matte)
      b.box(door+.404,1.473,z-toward*.266,.212,.031,.067,metal,S.steel)
    }
  }
  if(square){
    b.box(axis,(h+cap)*.5,z,width*2+.21,h-cap+.1,.274,ivory,acoustic)
    b.box(axis,cap+.085,z+toward*sleeve*.5,width*2+.1,.186,sleeve,0x43484d,S.tunnel)
    return
  }
  const ends=arc(0,0)
  for(let i=0;i<ends.length-1;i++){
    const a=ends[i],c=ends[i+1]
    b.quad(a,c,[c[0],h+.1,z],[a[0],h+.1,z],ivory,acoustic)
  }
  b.loft([arc(.021,-.207),arc(.021,2.24)],0x515557,S.tunnel,false)
  b.loft([arc(.036,-.209),arc(-.085,-.209)],0x535a5c,S.steel,false)
}

// The services below Kriegsstraße require a visibly lower middle section.
// The other high halls have an uninterrupted acoustic upper lining.
export function hallShell(b,glass,plan){
  const [left,right]=plan.sides
  const x0=left.at(left.wall),x1=right.at(right.wall)
  // The black guard between the two through tracks is taller than the
  // low handrail in the adjacent bores. Leave the bay track unobstructed.
  const rail=0x202426
  for(let i=0;i<43;i++){
    const v=plan.z((i-21)*2.5)
    b.box(axis,.462,v,.071,1.128,.087,rail,S.matte)
    b.box(axis,-.089,v,.189,.086,.221,0x353c3e,S.steel)
  }
  for(const height of [.547,1.04]){
    b.box(axis,height,plan.z(0),.087,.078,2*half,rail,S.matte)
    b.box(axis,height+.041,plan.z(0),.074,.008,2*half,0x52595d,S.steel)
  }
  const spans=plan.underpass?[[-half,-15.2],[-15.2,15.2],[15.2,half]]:[[-half,half]]
  for(const [a,c] of spans){
    const y=ceilingAt(plan,(a+c)*.5)
    b.box((x0+x1)*.5,y+.148,plan.z((a+c)*.5),x1-x0+.21,.296,c-a,ivory,acoustic)
  }
  if(plan.underpass)for(const d of [-15.2,15.2]){
    b.box((x0+x1)*.5,(6.05+plan.height)*.5,plan.z(d),x1-x0,plan.height-6.05,.18,0xd8d9d4,acoustic)
  }
  for(const g of plan.bridges)gallery(b,glass,plan,g)
  for(const dir of [-1,1])portal(b,plan,dir)
}

// A large-format white stone lining turns into the platform without a
// separate skirting board. The ceiling has a softer cove of its own.
function cove(b,side,plan,a,c,upper,height){
  const {at,wall}=side
  const radius=upper?.533:.226
  const ring=d=>Array.from({length:9},(_,i)=>{
    const t=i*Math.PI/16
    return [at(wall-radius+radius*Math.cos(t)),
      upper?height-radius+radius*Math.sin(t):floor+.002+radius-radius*Math.sin(t),plan.z(d)]
  })
  const n=Math.ceil((c-a)*.5)
  b.loft(Array.from({length:n+1},(_,i)=>ring(a+(c-a)*i/n)),upper?ivory:pearl,upper?acoustic:wallStone,false)
}

export function platformShell(b,plan,side){
  const {z}=plan,{at,edge,wall}=side
  const mid=(at(edge)+at(wall))*.5
  const len=2*half,v=z(0)
  b.box(mid,.091,v,wall-edge,.547,len,0xb1b1aa,wallStone)
  const cuts=[edge,edge+3.8,edge+4.4,wall]
  for(let i=1;i<cuts.length;i++)
    b.quad([at(cuts[i-1]),floor,z(-half)],[at(cuts[i]),floor,z(-half)],
      [at(cuts[i]),floor,z(half)],[at(cuts[i-1]),floor,z(half)],stoneFloor,stone)
  b.box(at(edge+.006),.296,v,.021,.153,len,0xd7d5d0,wallStone)
  b.box(at(edge+.015),.362,v,.033,.02,len,0xc0c0ba,S.matte)
  b.box(at(edge+.753),.378,v,.302,.008,len,0x404347,S.tactile)
  b.box(at(edge+.59),.377,v,.022,.005,len,0xd5d4ce,stone)
  if(side.bay)return
  const sections=plan.underpass?[[-half,-15.2],[-15.2,15.2],[15.2,half]]:[[-half,half]]
  for(const [a,c] of sections){
    const h=ceilingAt(plan,(a+c)*.5)
    b.box(at(wall+.105),(h+4.059)*.5,z((a+c)*.5),.21,h-4.059,c-a,ivory,acoustic)
    cove(b,side,plan,a,c,true,h)
  }
  // Cut actual openings. Fronts, rails and adjacent wall panels use the
  // same longitudinal intervals, so reversing a trip cannot close a stair.
  const openings=side.flights.map(a=>[a.d-a.rise*3.44,a.d+a.rise*a.run].sort((a,b)=>a-b))
  for(const [d,r] of side.lifts){
    if(r+1.06<=wall)continue
    openings.push([d-1.186,d+1.186])
    b.box(at(r+1.157),2.223,z(d),.16,3.737,2.47,0x818a8c,S.concrete)
    const w=r+1.09-wall
    b.box(at(wall+w*.5),.316,z(d),w,.105,2.41,0x939b9c,S.steel)
    for(const k of [-1,1])b.box(at(wall+w*.5),2.213,z(d+k*1.193),w,3.74,.116,0xd4d3ce,wallStone)
  }
  const build=(a,c)=>{
    if(c-a<.025)return
    const centre=z((a+c)*.5)
    b.box(at(wall+.091),2.197,centre,.182,3.738,c-a,pearl,wallStone)
    b.box(at(wall-.011),.647,centre,.031,.043,c-a,0x949795,S.steel)
    b.box(at(wall-.011),4.063,centre,.027,.035,c-a,0x858983,S.steel)
    cove(b,side,plan,a,c,false)
  }
  let d=-half
  for(const [a,c] of openings.sort((p,q)=>p[0]-q[0])){
    build(d,a)
    d=Math.max(d,c)
  }
  build(d,half)
  // The angular eastern and western wings at Durlacher Tor have the
  // freestanding round white supports visible in the architect's views.
  for(const d of side.round||[]){
    const x=at(wall-1.114),v=z(d)
    const h=ceilingAt(plan,d)
    b.bar([x,.373,v],[x,.637,v],.557,0x25292d,S.rubber,24)
    b.bar([x,.637,v],[x,h,v],.548,0xdedfdc,wallStone,24)
    side.obstacle(d,1.14,wall-1.688)
  }
}
