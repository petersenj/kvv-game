import { clamp01 as clamp } from '../../shared/math.js'
import { Batch, S } from '../../rendering/geometry.js'

// Local -Z is forward. The origin is at road level, midway between the
// bumpers. Lights, axles and the traffic controller all use these same metres.
function vehicle(kind,length,width,height,wheelRadius,axles,front,rear,cabin) {
  const lights=[...front,-length/2-.012],tails=[...rear,length/2+.012]
  return {kind,length,width,height,wheelRadius,axles,lights,tails,cabin}
}
export const vehicles=[
  // Passenger cabin: front and rear belt heights, then front glass foot,
  // front roof edge, rear roof edge, rear glass foot and roof half-width.
  vehicle('hatch',4.12,1.76,1.48,.303,[-1.28,1.29],[.582,.628],[.625,.786],
    [.907,.986,-1.156,-.40,1.285,1.827,.658]),
  vehicle('sedan',4.76,1.84,1.45,.329,[-1.452,1.423],[.628,.636],[.636,.781],
    [.895,.989,-1.198,-.325,.834,1.737,.666]),
  vehicle('estate',4.85,1.85,1.52,.332,[-1.508,1.347],[.644,.657],[.67,.819],
    [.945,.996,-1.239,-.424,1.756,2.218,.693]),
  vehicle('suv',4.54,1.87,1.68,.362,[-1.326,1.379],[.65,.767],[.672,.875],
    [1.035,1.109,-1.229,-.42,1.51,2.034,.718]),
  vehicle('van',5.86,2.03,2.56,.36,[-1.874,1.756],[.723,.794],[.855,.971]),
  vehicle('truck',7.58,2.33,3.44,.415,[-2.652,1.881],[.816,.624],[.913,.657]),
  vehicle('bus',11.96,2.50,3.19,.478,[-3.208,2.748],[.914,.69],[1.028,.77])
]
const sides=[-1,1],tau=Math.PI*2
const crossSection=near=>near?[-1,-.824,-.613,0,.613,.824,1]:[-1,0,1]
const rubber=0x1d2125,trim=0x22272b,shadow=0x101419,metal=0xb9c2c8,glass=0x182b3a
const led=0xf2f9ff,red=0xef3629
const lerp=(a,b,t)=>a+(b-a)*t

// A disc in the plane of a wheel. Keep the two wheels as a single axle so
// the traffic renderer only needs one rotating instance per axle.
function ring(x,r,n,y=0,z=0) {
  return Array.from({length:n},(_,i)=>[x,y+r*Math.cos(i*tau/n),z+r*Math.sin(i*tau/n)])
}
export function axle(spec) {
  const b=new Batch(),r=spec.wheelRadius
  const commercial=!spec.cabin,n=commercial?8:spec.kind==='estate'?10:5
  const depth=tyreWidth(spec),hub=commercial?.57:.646
  for(const s of sides) {
    const outer=spec.width/2-.022
    const x=d=>s*(outer+d)
    const circle=(d,f)=>ring(x(d),r*f,20)
    const tread=[[-depth,.82],[-depth+.009,.936],[-depth+.037,1],[-.037,1],[-.009,.936],[0,.812],[0,hub]]
    b.loft(tread.map(([d,f])=>circle(d,f)),rubber,S.rubber)
    b.fan(circle(-depth,.82),shadow,S.dark)
    b.loft([circle(-.002,hub+.088),circle(.002,hub+.081),circle(-.001,hub+.071)],0x292c30,S.rubber)
    b.loft([circle(0,hub),circle(.006,hub-.05),circle(-.014,hub-.082)],metal,S.steel)
    b.fan(circle(-.014,hub-.082),0x282f34,S.steel)
    for(let i=0;i<n;i++) {
      const t=i*tau/n,a=commercial?.22:.104
      const p=(angle,f,d)=>[x(d),r*f*Math.cos(t+angle),r*f*Math.sin(t+angle)]
      b.quad(p(-.28,.165,.009),p(.21,.165,.009),p(a+.11,hub-.045,.003),p(.11-a,hub-.045,.003),metal,S.steel)
      b.quad(p(-.28,.165,.009),p(.11-a,hub-.045,.003),p(.095-a,hub-.054,-.012),p(-.34,.165,-.012),0x596068,S.steel)
    }
    const cap=commercial?.275:.218
    b.loft([circle(.002,cap),circle(.012,cap-.042)],0x88919a,S.steel)
    b.fan(circle(.012,cap-.042),commercial?metal:0x48515b,S.steel)
    b.fan(circle(.014,.093),0xabb7bf,S.steel)
  }
  return b
}
const tyreWidth=v=>v.cabin?v.wheelRadius*.666:v.kind==='van'?.228:.295
export const wheelOffset=v=>v.width*.5-.022-tyreWidth(v)*.5

function fixedWheels(b,v,detail) {
  const r=v.wheelRadius,w=v.width*.5
  for(const s of sides)for(const z of v.axles) {
    const x=s*(w+(detail?-.012:.008))
    const tyre=ring(x,r,detail?10:8,r,z)
    if(detail)b.loft([ring(x-s*tyreWidth(v),r,10,r,z),tyre],rubber,S.rubber)
    b.fan(tyre,rubber,S.rubber)
    b.fan(ring(x+s*.005,r*.61,detail?10:6,r,z),0x90999e,S.steel)
  }
}

// A patch on the end or side of a vehicle. Coordinates are relative to the
// centre of the model, so mirrored pairs use the same local drawing.
const end=(z,sign=1)=>(x,y,d=0)=>[x*sign,y,z+Math.sign(z)*d]
const side=x=>(z,y,d=0)=>[x+Math.sign(x)*d,y,z]
function rect(b,p,x,y,w,h,c,m=S.matte,d=0) {
  b.quad(p(x-w/2,y-h/2,d),p(x+w/2,y-h/2,d),p(x+w/2,y+h/2,d),p(x-w/2,y+h/2,d),c,m)
}

function distant(b,v,paint) {
  const w=v.width/2,l=v.length/2,h=v.height
  const bus=v.kind==='bus',truck=v.kind==='truck'
  const floor=v.wheelRadius*.58
  const belt=v.cabin?.[0]??(bus?1.06:truck?1.34:1.16)
  const rear=truck?-l+2.06:l
  const ringAt=(z,x,y)=>[[-x,floor,z],[x,floor,z],[x,y,z],[-x,y,z]]
  const deck=[ringAt(-l,w*.883,bus||truck?belt:v.lights[1]+.134),ringAt(-l+.57,w,belt),
    ringAt(rear-.161,w,v.cabin?.[1]??belt),ringAt(rear,w*.92,v.cabin?.[1]??belt)]
  b.loft(deck,paint,S.paint)
  b.fan(deck[0],paint,S.paint)
  b.fan(deck.at(-1),paint,S.paint)
  const [,y,a,u,k,f,x]=v.cabin??[0,belt,-l+(bus||truck?.15:.637),-l+(bus?.15:truck?.24:1.25),rear-.126,rear-.025,w*.94]
  const bottom=[[-w*.942,belt,a],[w*.942,belt,a],[w*.942,y,f],[-w*.942,y,f]]
  const top=[[-x,h-.092,u],[x,h-.092,u],[x,h-.092,k],[-x,h-.092,k]]
  if(truck)for(const pt of top)pt[1]=2.59
  if(bus)for(const pt of top)pt[1]=2.856
  const roof=top.map(([x,y,z])=>[x,y+.089,z])
  for(let i=0;i<4;i++) {
    const j=(i+1)%4
    b.quad(bottom[i],bottom[j],top[j],top[i],glass,S.window)
  }
  b.loft([top,roof],paint,S.paint)
  b.fan(roof,paint,S.paint)
  if(truck) {
    b.box(0,.622,(rear+l)/2,v.width*.864,.49,l-rear,trim,S.dark)
    b.box(0,(h+.957)/2,(rear+l)/2,v.width,h-.957,l-rear,0xdee2df,S.paint)
    windDeflector(b,v,paint,false)
  }
  if(bus)b.box(0,h-.204,.471,1.72,.408,3.8,0xd7dadd,S.matte)
  if(v.kind==='van')b.box(0,1.823,.837,v.width*.98,1.462,4.19,paint,S.paint)
  for(const s of sides) {
    if(bus) {
      busStripe(b,v,side(s*(w+.006)),-l+.286,l-.286)
      const p=side(s*(w*.947))
      for(let j=1;j<=6;j++)rect(b,p,-l+j*v.length/7,1.963,.082,1.79,trim,S.rubber)
      if(s>0)for(const z of [-5.097,.049,4.918])rect(b,side(w+.011),z,1.453,1.38,2.29,trim,S.rubber)
    }
    if(v.cabin) {
      b.quad([s*w*.949,belt,a],[s*w*.949,belt,a+.099],[s*x*1.014,h-.07,u+.075],[s*x*1.014,h-.07,u],paint,S.paint)
      b.quad([s*w*.949,y,f],[s*w*.949,y,f-.228],[s*x*1.014,h-.07,k-.128],[s*x*1.014,h-.07,k],paint,S.paint)
      b.quad([s*w*.948,belt,.114],[s*w*.948,belt,.232],[s*x*1.013,h-.079,.289],[s*x*1.013,h-.079,.167],trim,S.rubber)
    }
    rect(b,end(-l,s),v.lights[0],v.lights[1],.324,.114,led,S.light,.011)
    rect(b,end(l,s),v.tails[0],v.tails[1],.267,.119,red,S.light,.011)
  }
  if(!bus)rect(b,end(-l),0,truck?.923:v.lights[1],v.width*.391,truck?.389:.128,trim,S.rubber,.009)
  rect(b,end(-l),0,v.lights[1]-.183,.513,.107,0xdbe0dc,S.matte,.012)
  rect(b,end(l),0,.529,.513,.107,0xdbe0dc,S.matte,.012)
  fixedWheels(b,v,0)
}

export function body(spec,paint,detail=2) {
  const b=new Batch()
  if(!detail) {
    distant(b,spec,paint)
    return b
  }
  const near=detail===2
  if(spec.cabin)passenger(b,spec,paint,near)
  else commercial(b,spec,paint,near)
  if(!near)fixedWheels(b,spec,detail)
  return b
}

// Continuous bodywork between the wheel arches. Cut each wheel well into
// the side panel, then return its edge inwards to a dark inner liner. This
// keeps the wheels inside the fenders, including when viewed from above.
function shell(b,v,paint,near,deck,last=v.length/2,axles=v.axles) {
  const w=v.width/2,l=v.length/2,r=v.wheelRadius
  const sill=v.kind==='bus'?.245:v.kind==='truck'?.324:v.kind==='suv'?.224:.166
  const gap=r+(v.cabin?.049:.072),lip=v.kind==='suv'||!v.cabin
  const taper=v.kind==='bus'?.17:.32
  const width=z=>w-(v.cabin?.128:.096)*(1-clamp(Math.min(z+l,last-z)/taper))**2
  const edge=(z,y)=>width(z)-.057*(1-clamp((y-sill)/.19))-
    .022*clamp((y-deck(z)+.124)/.083)-.044*clamp((y-deck(z)+.041)/.041)
  const flank=s=>(z,y,d=0)=>[s*(edge(z,y)+d),y,z]
  const stations=[-l,-l+taper,last-taper,last]
  if(v.cabin)stations.push(v.cabin[2],v.cabin[5])
  else if(v.kind==='van')stations.push(-l+.724)
  if(near)stations.push(-l+taper*.36,last-taper*.36)
  const arches=[]
  for(const z of axles) {
    const n=near?12:6
    const contour=[[z-gap-.023,sill]]
    for(let i=0;i<=n;i++) {
      const t=i*Math.PI/n
      contour.push([z-gap*Math.cos(t),r+gap*Math.sin(t)])
    }
    contour.push([z+gap+.023,sill])
    arches.push(contour)
    for(const [a] of contour)stations.push(a)
  }
  stations.sort((a,b)=>a-b)
  const profile=stations.map(z=>{
    let bottom=sill
    for(const a of axles) {
      const dz=z-a
      if(Math.abs(dz)<=gap+.00001)bottom=Math.max(bottom,r+Math.sqrt(Math.max(0,gap*gap-dz*dz)))
    }
    const top=deck(z),crease=top-.124
    const points=[[edge(z,bottom),bottom,z]]
    if(near)points.push([edge(z,lerp(bottom,crease,.32)),lerp(bottom,crease,.32),z])
    points.push([width(z),crease,z],[width(z)-.022,top-.041,z],[width(z)-.066,top,z])
    return points
  })
  for(const s of sides) {
    const panel=profile.map(row=>row.map(([x,y,z])=>[x*s,y,z]))
    b.loft(panel,paint,S.paint,false)
    if(!near)continue
    for(const contour of arches) {
      const inner=s*(w-tyreWidth(v)-.042)
      const well=contour.map(([z,y])=>[flank(s)(z,y),[inner,y,z]])
      b.loft(well,shadow,S.dark,false)
      b.fan(well.map(q=>q[1]),shadow,S.dark)
      const arch=contour.map(([z,y],i)=>{
        const t=Math.PI*clamp((i-1)/(contour.length-3)),f=lip?.038:.017
        return [flank(s)(z,y,.007),flank(s)(z-f*Math.cos(t),y+f*Math.sin(t),.012)]
      })
      b.loft(arch,lip?trim:paint,lip?S.rubber:S.paint,false)
    }
  }
  for(const section of [profile[0],profile.at(-1)]) {
    if(v.cabin) {
      const cap=section.map(([x,y,z],i)=>crossSection(near).map(t=>[x*t,y+(i===section.length-1?.042*(1-t*t):0),z]))
      b.loft(cap,paint,S.paint,false)
    } else {
      const mirror=section.map(([x,y,z])=>[-x,y,z])
      b.fan([...section,...mirror.reverse()],paint,S.paint)
    }
  }
  // Use the very same side-panel vertices for the bonnet and luggage lid.
  // Only the two ends of the deck need subdivisions beneath the cabin.
  const top=profile.map(row=>row.at(-1))
  const exposed=top.filter(([,,z],i)=>v.cabin?z<=v.cabin[2]||z>=v.cabin[5]:
    z<=-l+.724||i>=top.length-3)
  const arc=v.cabin?crossSection(near):[-1,1]
  b.loft(exposed.map(([x,y,z])=>arc.map(t=>[x*t,y+.042*(1-t*t),z])),paint,S.paint,false)
  b.quad([-w+.158,sill,-l],[w-.158,sill,-l],[w-.158,sill,last],[-w+.158,sill,last],shadow,S.dark)
  return {sill,width,flank}
}

function passenger(b,v,paint,near) {
  const [base,back,a,u,k,f,x]=v.cabin
  const l=v.length/2,w=v.width/2,h=v.height
  const belt=z=>lerp(base,back,clamp((z-a)/(f-a)))
  const deck=z=>z<a?lerp(v.lights[1]+.137,base,((z+l)/(l+a))**.61)
    :z>f?lerp(back,v.tails[1]+.147,(z-f)/(l-f)):belt(z)
  const {sill,width,flank}=shell(b,v,paint,near,deck)
  // The roof and glass meet at the same curved profiles. Both windscreens
  // bow out in plan and narrow gently towards the roof.
  const roof=(t,d)=>[t*x,h-.071*t*t-.029*(2*d-1)**2,
    lerp(u,k,d)+.059*(1-t*t)*(2*d-1)]
  const finish=near?[-1,-.92,-.65,0,.65,.92,1]:[-1,0,1]
  const glazed=v.kind==='suv'||v.kind==='sedan'
  const roofRows=near?[0,.09,.46,.88,1]:[0,.5,1]
  b.loft(roofRows.map(d=>finish.map(t=>roof(t,d))),paint,S.paint,false)
  if(glazed) {
    // Match the cambers of the steel roof. The dark perimeter gives the
    // sunroof a rubber seal without adding transparent draw calls.
    const pane=(edge,a,z,lift,c,m)=>{
      const grid=[a,.46,z].map(d=>[-edge,-.65,0,.65,edge].map(t=>{
        const [x,y,z]=roof(t,d)
        return [x,y+lift,z]
      }))
      b.loft(grid,c,m,false)
    }
    pane(.796,.105,.859,.009,trim,S.rubber)
    pane(.762,.135,.835,.016,glass,S.window)
  }
  for(const j of [0,1]) {
    const z=j?f:a,sign=j?1:-1
    const screen=(t,d,offset=0)=>{
      const [tx,ty,tz]=roof(t,j)
      return [lerp((width(z)-.066)*t,tx,d),lerp(belt(z)+.042*(1-t*t)-.003,ty,d),
        lerp(z+sign*(1-t*t)*.064,tz,d)+sign*offset]
    }
    const strips=near?[0,.063,.905,1]:[0,1]
    for(let i=1;i<strips.length;i++) {
      const clear=!near||i===2
      b.loft([strips[i-1],strips[i]].map(d=>finish.map(t=>screen(t,d))),clear?glass:trim,clear?S.window:S.rubber,false)
    }
    if(!near)continue
    for(const t of j?[-.32]:[-.632,.24]) {
      const at=(u,d)=>screen(u,d,.014)
      b.bar(at(t,.055),at(t+.193,.131),.009,trim,S.dark,4)
      b.bar(at(t-.12,.135),at(t+.41,.123),.012,trim,S.dark,4)
    }
    if(j&&v.kind!=='sedan') {
      b.box(0,h-.065,k+.076,x*1.98,.034,.141,paint,S.paint)
      rect(b,end(k+.15),0,h-.075,.446,.024,0xb52120,S.light)
    }
  }
  const estate=v.kind==='estate'||v.kind==='suv'
  for(const s of sides) {
    const point=(z,zt,t,d=0)=>{
      const rise=clamp((zt-u)/(k-u))
      return [s*(lerp(width(z)-.066,x,t)+d),lerp(belt(z),roof(1,rise)[1],t),lerp(z,zt,t)]
    }
    const splits=[[a,u],[a+.09,u+.064],[.151,.196],[.251,.31]]
    if(estate)splits.push([1.197,1.151],[1.271,1.215])
    splits.push([f-(estate?.226:.368),k-.153],[f,k])
    for(let i=1;i<splits.length;i++) {
      const [z0,t0]=splits[i-1],[z1,t1]=splits[i]
      const pole=i===1||i===splits.length-1,window=i%2===0
      const pane=(d0,d1,c,m)=>b.quad(point(z0,t0,d0),point(z1,t1,d0),point(z1,t1,d1),point(z0,t0,d1),c,m)
      if(near&&window) {
        pane(0,.044,trim,S.rubber)
        pane(.044,.938,glass,S.window)
        pane(.938,1,trim,S.rubber)
      } else pane(0,1,window?glass:pole?paint:trim,window?S.window:pole?S.paint:S.rubber)
    }
    const p=flank(s)
    const gap=v.wheelRadius+.076
    const z1=v.axles[0]+gap,z2=v.axles[1]-gap
    rect(b,side(s*(w-.004)),(z1+z2)/2,sill+.081,z2-z1,.099,v.kind==='suv'?trim:paint,S.paint)
    if(!near)continue
    // Door shut lines follow the shoulder, then sweep around the rear arch.
    for(const z of [a+.294,.196,1.223]) {
      const top=belt(z)
      const rear=z>1
      const path=[[rear?z2-.024:Math.max(z1+.019,z),sill+.098],
        [rear?z2-.029:z,sill+.298],[rear?z-.088:z,top-.196],[z,top-.123],[z,top-.044],[z,top]]
      const seam=path.map(([q,y])=>[p(q-.005,y,.008),p(q+.005,y,.008)])
      b.loft(seam,0x353a3d,S.rubber,false)
    }
    for(const z of [.027,1.056]) {
      const y=belt(z)-.145
      rect(b,p,z,y-.016,.179,.038,trim,S.rubber,.008)
      b.box(s*(w+.014),y,z,.032,.029,.155,paint,S.paint)
    }
    for(let i=1;i<splits.length;i++) {
      const [z0,t0]=splits[i-1],[z1,t1]=splits[i]
      b.quad(point(z0,t0,0,.008),point(z1,t1,0,.008),point(z1,t1,.024,.01),point(z0,t0,.024,.01),metal,S.steel)
    }
    const mirrorZ=a+.34
    b.bar([s*(w-.113),base+.041,mirrorZ-.064],[s*(w+.069),base+.099,mirrorZ],.03,trim,S.rubber,6)
    b.sphere(s*(w+.089),base+.128,mirrorZ,.121,.063,.08,paint,S.paint,8)
    b.panel(s*(w+.089),base+.128,mirrorZ+.066,.173,.077,.034,0x667785,S.window)
    rect(b,end(mirrorZ-.082,s),w+.102,base+.126,.121,.013,0xffddb5,S.light)
    if(estate) {
      const rail=(d,y)=>[s*(x-.066),roof(.9,d)[1]+y,roof(.9,d)[2]]
      b.bar(rail(.11,.061),rail(.90,.061),.018,metal,S.steel,6)
      for(const d of [.11,.9])b.bar(rail(d,0),rail(d,.061),.031,trim,S.rubber,5)
    }
  }
  fascia(b,v,near)
  // Carry the curvature of the nose and the tucked-in lower valance
  // through the grille, trim and lamps as well as the surrounding panels.
  for(let i=0;i<b.p.length;i+=3) {
    const z=b.p[i+2],end=clamp(1-(l-Math.abs(z))/.412)
    if(!end)continue
    const y=b.p[i+1],lamp=z<0?v.lights[1]:v.tails[1]
    const corner=clamp((Math.abs(b.p[i])-.333)/(w-.375))
    const apron=clamp((sill+.204-y)/.204),lip=clamp((y-lamp-.019)/.173)
    b.p[i+2]-=Math.sign(z)*end*end*(.092*corner**2+.119*apron**2+.064*lip**2)
  }
}

// Tiny three-column glyphs for the registration plates and bus matrix.
// Adjacent cells in a row share a face. No textures or extra draw calls.
const type={
  K:'55655',A:'25755',E:'74647',S:'74217',O:'75557',N:'65555',D:'65556',
  R:'65655',F:'74644',H:'55755',T:'72222',' ':'00000',
  C:'74447',I:'72227',L:'44447',U:'55557','-':'00700',
  V:'55552',B:'65656',W:'55575',G:'34553','Ö':'50757',
  P:'65644',Z:'71247',
  0:'75557',1:'26227',2:'71747',3:'71717',4:'55711',5:'74717',6:'74757',7:'71222',8:'75757',9:'75717'
}
function lettering(b,p,text,x,y,unit,c,m,d) {
  for(const char of text) {
    const rows=type[char]
    for(let i=0;i<5;i++) {
      let j=0
      while(j<3) {
        if(!(rows[i]&(4>>j))){j++;continue}
        const start=j++
        while(j<3&&(rows[i]&(4>>j)))j++
        rect(b,p,x+(j+start-1)*unit/2,y+(2-i)*unit,unit*(j-start-.058),.94*unit,c,m,d)
      }
    }
    x+=unit*4
  }
}
function plate(b,v,direction,y,near) {
  const z=v.length/2*direction,p=end(z,direction)
  rect(b,p,0,y,.548,.137,trim,S.rubber,.014)
  rect(b,p,0,y,.519,.111,0xe6e8df,S.matte,.017)
  if(near) {
    rect(b,p,-.235,y,.042,.109,0x1149af,S.matte,.02)
    rect(b,p,-.235,y-.021,.011,.022,0xffffff,S.matte,.021)
    lettering(b,p,'KA',-.193,y,.014,shadow,S.matte,.02)
    rect(b,p,-.072,y+.017,.023,.023,0xbdad65,S.matte,.02)
    rect(b,p,-.072,y-.016,.023,.023,0x9898ae,S.matte,.02)
    const id=String(Math.round(v.length*100)).slice(-3)
    lettering(b,p,'S '+id,-.041,y,.014,shadow,S.matte,.02)
  }
}

function lampCluster(b,v,s,rear,near) {
  const [x,y]=rear?v.tails:v.lights,w=v.width/2,l=v.length/2,sign=rear?1:-1
  const hatch=v.kind==='hatch',thin=v.kind==='sedan'
  const h=(thin?.062:.077)*(rear&&hatch?1.234:1)
  // Stations wrap from the inboard edge of the housing around the fender.
  // Each one controls width, setback, rise and lens height independently.
  const profile=[
    [x-(rear?.218:.181),-.019,-.002,h*.734],[x-.025,-.024,.012,h],
    [w-.126,-.019,.022,h*.959],[w-.045,.096,.043,h*.799],
    [w+.002,.233,.061,h*.558],[w+.009,thin?.498:.404,.097,h*.177]
  ]
  const row=(t,d)=>profile.map(([u,z,a,half])=>[s*(u+(z>0?d:0)),y+a+t*half,sign*(l-z+d)])
  const band=(lower,upper,d,c,m)=>b.loft([row(lower,d),row(upper,d)],c,m,false)
  band(-1,1,0,rear?0x841725:trim,S.paint)
  band(-.539,.183,.008,rear?0xeb291e:0xd9e8ef,S.light)
  if(near) {
    band(.472,.716,.011,rear?0xff4432:led,S.light)
    const p=end(sign*l,s)
    if(rear)rect(b,p,x-.088,y-.044,.132,.022,0xd79468,S.matte,.037)
    else {
      rect(b,p,x-.059,y,.087,.067,0xffffff,S.light,.039)
      rect(b,p,x+.051,y+.004,.036,.059,0xd2e5fc,S.light,.038)
    }
  }
}

function fascia(b,v,near) {
  const l=v.length/2
  const [x,y]=v.lights,[tx,ty]=v.tails
  const car=!!v.cabin,truck=v.kind==='truck',van=v.kind==='van',bus=v.kind==='bus'
  const front=end(-l),rear=end(l)
  const grille=car?x-.192:bus?x-.26:x-.229
  const plateY=car?y-.195:truck?.56:bus?.573:.537
  if(!bus) {
    const h=car?(v.kind==='suv'?.225:v.kind==='sedan'?.12:.153):truck?.546:.278,cy=truck?1.054:y
    b.loft([0,.53,1].map(t=>[-1,0,1].map(s=>front(s*(grille-.061*(1-t)),cy+(t-.5)*h,.012))),trim,S.rubber,false)
    if(near) {
      const n=truck?6:3
      for(let j=0;j<n;j++)
        rect(b,front,0,cy-h/2+(j+.53)*h/n,2*grille-.125,truck?.03:.011,j===n-1?metal:0x626a6e,S.steel,.019)
      b.panel(0,cy,-l-.022,.093,.083,.039,0xb6c1cb,S.steel)
      b.panel(0,cy,-l-.025,.076,.067,.032,0x344351,S.paint)
    }
  }
  if(car||van) {
    const row=(p,hw,y)=>[-1,-.585,0,.585,1].map(t=>p(t*hw,y,.017))
    const lift=v.kind==='suv'?.048:0
    b.loft([row(front,.516,.256+lift),row(front,.493,.344+lift),row(front,.47,.473+lift)],rubber,S.rubber,false)
    if(near)for(const y of [.287,.324,.361])rect(b,front,0,y+lift,.927,.013,0x555d64,S.dark,.029)
    b.loft([row(rear,.658,.218+lift),row(rear,.697,.317+lift)],trim,S.rubber,false)
  }
  for(const s of sides) {
    const q=end(-l,s),p=end(l,s)
    const half=bus?.169:.197
    if(car) {
      lampCluster(b,v,s,false,near)
      lampCluster(b,v,s,true,near)
    }else{
      b.quad(q(x-half,y-.109,.004),q(x-half+.049,y+.09,.004),
        q(x+half,y+.123,.004),q(x+half-.023,y-.089,.004),0x35434d,S.rubber)
      rect(b,q,x,y,half*1.61,.083,led,S.light,.009)
    }
    if(van) {
      rect(b,p,tx,ty,.136,.508,0x891e22,S.paint,.005)
      rect(b,p,tx,ty,.107,.194,red,S.light,.009)
      rect(b,p,tx,ty+.153,.098,.079,0xe1e2d3,S.matte,.009)
    }else if(!car){
      const hw=.162
      b.quad(p(tx-hw,ty-.066,.004),p(tx-.134,ty+.069,.004),p(tx+hw,ty+.088,.004),p(tx+hw,ty-.075,.004),0x961520,S.paint)
      rect(b,p,tx,ty+.012,hw*1.8,.051,red,S.light,.01)
    }
    if(!near)continue
    if(!car) {
      rect(b,q,x,y+.056,half*1.73,.019,0xd7e9ff,S.light,.011)
      rect(b,q,x+half-.032,y+.012,.021,.082,0xffbb60,S.light,.012)
      rect(b,q,x-.054,y-.003,.052,.054,0xffffff,S.light,.011)
      rect(b,p,tx+.06,ty-.032,.068,.024,0xf5bd82,S.matte,.011)
    }
    if(car||van) {
      rect(b,q,x+.038,.352,.163,.119,trim,S.rubber,.011)
      rect(b,q,x+.038,.36,.115,.023,0xbec5ce,S.steel,.015)
      rect(b,p,tx-.014,.372,.162,.026,0xb11d23,S.paint,.012)
    }
  }
  plate(b,v,-1,plateY,near)
  plate(b,v,1,truck?.595:bus?.622:van?.514:.562,near)
  if(near&&car) {
    b.panel(0,.761,l+.009,.067,.058,.027,metal,S.steel)
    rect(b,rear,0,.671,.553,.012,0x9ca5ad,S.steel,.012)
  }
}

function plan(y,w,front,back,r=.112) {
  return [[-w+r,y,front],[w-r,y,front],[w,y,front+r],[w,y,back-r],
    [w-r,y,back],[-w+r,y,back],[-w,y,back-r],[-w,y,front+r]]
}
function commercial(b,v,paint,near) {
  const w=v.width/2,l=v.length/2,bus=v.kind==='bus',truck=v.kind==='truck'
  const front=-l,last=truck?-l+2.074:l
  const y=truck?1.32:1.168
  const hood=z=>bus||truck?y:lerp(.963,y,clamp((l+z)/.724))
  shell(b,v,paint,near,hood,last,truck?[v.axles[0]]:v.axles)
  const top=truck?2.708:bus?2.956:v.height
  const frontBase=front+(bus?.009:truck?.061:.705),frontTop=front+(bus?.063:truck?.19:1.374)
  const topGlass=bus?2.759:truck?2.316:2.069
  const ring0=plan(y-.034,w-.04,frontBase,last-.031)
  const ring1=plan(topGlass,w-.047,frontTop,last-.034)
  const shoulder=plan(top-.072,w-.074,frontTop+.043,last-.049)
  const roof=plan(top,w-.142,frontTop+.146,last-.11)
  b.loft([ring0,ring1],bus?trim:paint,bus?S.rubber:S.paint)
  b.loft([ring1,shoulder,roof],paint,S.paint)
  b.fan(roof,paint,S.paint)
  const screen=(x,t,d=0)=>[x,lerp(y-.034,topGlass,t),lerp(frontBase,frontTop,t)-d]
  const windshield=(width,t0,t1,d,c,m)=>b.quad(screen(-width,t0,d),screen(width,t0,d),screen(width,t1,d),screen(-width,t1,d),c,m)
  windshield(w-.143,.009,.982,.011,trim,S.rubber)
  windshield(w-.181,.061,bus?.779:.941,.016,glass,S.window)
  if(near)for(const s of sides) {
    b.bar(screen(s*w*.351,.047,.029),screen(s*w*.44,.205,.029),.015,trim,S.dark,4)
    b.bar(screen(s*w*.11,.139,.034),screen(s*w*.729,.257,.034),.018,trim,S.dark,4)
    const z=bus?front+.331:frontTop+.127
    const reach=bus?.218:.167
    const mirrorY=bus?1.945:1.571
    b.bar([s*(w-.087),mirrorY+.19,z],[s*(w+reach),mirrorY+.127,z-.125],.034,trim,S.rubber,6)
    b.box(s*(w+reach),mirrorY,z-.125,.176,.387,.128,trim,S.rubber)
    b.panel(s*(w+reach),mirrorY,z-.056,.149,.335,.027,0x495970,S.window)
  }
  if(bus)cityBus(b,v,near)
  else {
    for(const s of sides) {
      const p=side(s*(w-.031)),door=truck?last-.251:-.748
      b.quad(p(frontBase+.128,y+.016),p(frontTop+.096,topGlass-.029),p(door,topGlass-.029),p(door,y+.046),trim,S.rubber)
      b.quad(p(frontBase+.215,y+.076,.006),p(frontTop+.131,topGlass-.092,.006),
        p(door-.064,topGlass-.092,.006),p(door-.064,y+.104,.006),glass,S.window)
      if(!near)continue
      rect(b,p,door+.026,(topGlass+y)/2,.015,topGlass-y+.039,trim,S.rubber,.011)
      rect(b,side(s*w),door+.026,.755,.012,.742,trim,S.rubber,.005)
      rect(b,side(s*w),door-.123,1.001,.176,.039,trim,S.rubber,.009)
      rect(b,side(s*w),front+.872,.896,.121,.043,0xf5a33b,S.light,.009)
    }
    if(truck) {
      windDeflector(b,v,paint,near)
      boxTruck(b,v,near)
    }
    else deliveryVan(b,v,near)
  }
  fascia(b,v,near)
}

function deliveryVan(b,v,near) {
  const l=v.length/2,w=v.width/2
  for(const s of sides) {
    const p=side(s*(w-.033))
    rect(b,side(s*w),.126,.583,2.265,.122,trim,S.rubber,.007)
    rect(b,p,1.103,1.24,2.917,.043,trim,S.rubber,.008)
    if(!near)continue
    const z=s>0?1.092:1.267
    rect(b,p,z,1.625,.015,.829,0x616668,S.rubber,.009)
    rect(b,p,1.014,2.021,3.376,.019,0x879399,S.steel,.008)
    rect(b,p,1.014,1.319,3.376,.019,0x747c80,S.steel,.008)
    rect(b,side(s*w),-.537,.996,.052,.183,trim,S.rubber,.012)
    rect(b,side(s*w),2.581,.637,.116,.037,0xf29931,S.light,.005)
  }
  if(near) {
    const p=end(l)
    rect(b,p,0,1.419,.016,1.944,trim,S.rubber,.003)
    rect(b,p,.159,1.065,.164,.057,trim,S.rubber,.009)
    rect(b,p,0,2.377,.32,.034,0xcd2e24,S.light,.002)
    for(const s of sides)for(const y of [.674,1.817])rect(b,p,s*.81,y,.107,.067,0x818b93,S.steel,.002)
  }
}
function windDeflector(b,v,paint,near) {
  const a=-v.length/2
  const hull=(z,w,h)=>[[-w,2.644,a+z],[-w,h-.047,a+z],[-w+.094,h,a+z],
    [w-.094,h,a+z],[w,h-.047,a+z],[w,2.644,a+z]]
  const panels=[hull(.454,.827,2.729),hull(1.13,.913,3.225),hull(1.876,.994,3.366)]
  b.loft(panels,paint,S.paint,false)
  b.fan(panels[0],paint,S.paint)
  b.fan(panels[2],trim,S.rubber)
  if(near)for(const s of sides) {
    const q=side(s*1.012)
    b.quad(q(a+1.714,2.549),q(a+2.036,2.549),q(a+2.036,3.317),q(a+1.816,3.262),paint,S.paint)
  }
}
function boxTruck(b,v,near) {
  const w=v.width/2,l=v.length/2,h=v.height,a=-l+2.195
  const z=(l+a)/2,len=l-a,r=v.wheelRadius
  b.box(0,.689,z,w*1.357,.35,len,trim,S.dark)
  b.box(0,.59,l-.139,w*1.86,.24,.271,trim,S.rubber)
  b.box(0,(h+1.042)/2,z,v.width,h-1.042,len,0xe1e4e3,S.paint)
  for(const s of sides) {
    const p=side(s*(w+.005))
    rect(b,p,z,1.077,len,.096,0x838c92,S.steel)
    rect(b,p,z,h-.031,len,.056,metal,S.steel)
    rect(b,p,z,1.189,len-.095,.035,0xffd05c,S.matte)
    const wheel=v.axles[1],fender=[]
    for(let i=0;i<=8;i++) {
      const t=i*Math.PI/8,y=r+.505*Math.sin(t),a=wheel-.505*Math.cos(t)
      fender.push([p(a,y),p(a,y+.076),p(a,y+.076,-.355)])
    }
    b.loft(fender,trim,S.rubber,false)
    if(!near)continue
    b.box(s*(w-.129),.618,-.117,.076,.132,2.425,metal,S.steel)
    for(const y of [.552,.749])b.box(s*(w-.163),y,3.097,.071,.104,.931,metal,S.steel)
    for(let i=0;i<6;i++) {
      const a=z+len*(i/5-.5)
      rect(b,p,a,1.088,.078,.042,0xec992f,S.light,.009)
    }
    rect(b,p,z-len/2+.033,(h+1.053)/2,.054,h-1.053,metal,S.steel,.004)
    rect(b,p,l-.037,(h+1.053)/2,.071,h-1.053,metal,S.steel,.004)
  }
  if(near) {
    const p=end(l)
    rect(b,p,0,2.211,.026,2.327,trim,S.rubber,.005)
    for(const s of sides) {
      rect(b,p,s*.351,2.163,.044,2.191,0x949da1,S.steel,.006)
      rect(b,p,s*.415,1.452,.19,.039,0x6a7277,S.steel,.011)
      rect(b,p,s*1.089,2.214,.064,2.214,0xc7503b,S.matte,.006)
      for(const y of [1.341,2.213,3.063])rect(b,p,s*1.048,y,.154,.092,0x959b9e,S.steel,.015)
    }
  }
}
function cityBus(b,v,near) {
  const w=v.width/2,l=v.length/2
  const front=end(-l,-1),rear=end(l)
  rect(b,front,0,2.531,1.961,.318,0x191b1d,S.dark,-.014)
  rect(b,rear,0,1.858,2.052,1.051,glass,S.window,-.019)
  rect(b,rear,0,1.079,1.573,.279,trim,S.rubber,.004)
  if(near) {
    if(v.sign){
      const [line,...rows]=v.sign
      lettering(b,front,line,-.68,2.531,line.length>2?.036:.048,0xffb534,S.light,-.009)
      rows.forEach((row,i)=>lettering(b,front,row,-.24,2.604-i*.146,.026,0xffb534,S.light,-.009))
    }else lettering(b,front,'E SONDERFAHRT',-.905,2.53,.036,0xffb534,S.light,-.009)
    for(let i=0;i<5;i++)rect(b,rear,0,.976+i*.053,1.504,.014,metal,S.steel,.009)
    rect(b,rear,0,2.669,.546,.034,0xd0221c,S.light,-.014)
  }
  b.box(0,3.046,.532,1.705,.284,3.836,0xdae0df,S.matte)
  for(const s of sides) {
    const p=side(s*(w-.03)),q=side(s*(w+.006))
    const boundaries=s>0?[-5.787,-4.32,-2.36,-.657,.766,2.459,4.173,5.747]
      :[-5.787,-4.17,-2.506,-.839,.829,2.496,4.161,5.747]
    for(let i=1;i<boundaries.length;i++) {
      const a=boundaries[i-1],z=boundaries[i],mid=(a+z)/2,len=z-a
      if(s>0&&(i===1||i===4||i===7)) {
        rect(b,q,mid,1.418,len-.031,2.296,trim,S.rubber,.009)
        for(const t of sides) {
          const leaf=mid+t*len*.25
          rect(b,q,leaf,1.533,len/2-.121,1.873,glass,S.window,.014)
          rect(b,q,leaf,.429,len/2-.121,.038,0xf6d850,S.matte,.018)
          if(near)rect(b,q,leaf-t*.18,1.376,.026,.918,0xc4b996,S.steel,.019)
        }
      } else {
        rect(b,p,mid,1.9,len-.074,1.289,glass,S.window,.006)
        busStripe(b,v,q,a,z)
        if(near) {
          rect(b,p,mid,2.256,len-.072,.029,trim,S.rubber,.012)
          rect(b,p,mid,1.228,len,.027,metal,S.steel,.012)
        }
      }
    }
    if(!near)continue
    for(const z of [-3.964,-1.723,1.567,3.857])rect(b,q,z,.637,.102,.049,0xffad39,S.light,.014)
    for(let i=0;i<11;i++)rect(b,side(s*.859),-.681+.221*i,3.057,.128,.112,0x71777a,S.dark)
  }
}

function busStripe(b,v,p,start,stop) {
  const gap=v.wheelRadius+.099
  for(const z of v.axles) {
    if(z+gap<=start||z-gap>=stop)continue
    if(z-gap>start)rect(b,p,(start+z-gap)/2,.472,z-gap-start,.237,0xb72924,S.paint)
    start=z+gap
  }
  if(start<stop)rect(b,p,(start+stop)/2,.472,stop-start,.237,0xb72924,S.paint)
}
