import {S,tint} from '../../rendering/geometry.js'
import {bridgePath} from './river-bridges-data.js'
import {lift,mix} from './river-bridges-shapes.js'
import {getRailGraph} from '../../network/sidetracks-graph.js'
import {railElevation} from '../../track/gradients.js'

const signs=[-1,1]
const concrete=0xa7a495,weathered=0x938f81

// Heights are relative to the top of the structural deck (25 cm below
// rail level). Limit depth directly over each crossing track, including
// the moving contact wire on routes using a non-electrified siding.
function depthBelow(b){
  const {id,length,tracks,half}=b.bridge
  let depth=Math.min(1.33,.46+length*.016)
  if(id===5121304)return 3.64
  if(id===24583564)return 1.19
  if(id===129253934)depth=1.61
  if(!tracks.length)return depth
  const graph=getRailGraph()
  for(let i=0;i<=Math.ceil(length);i++){
    const f=b.bridge.frame(Math.min(i,length))
    for(const j of tracks){
      const e=graph.edges[j],p=graph.project(e,f.x,f.z)
      if(p.distance>half+1.85)continue
      depth=Math.min(depth,b.grade.at(f.s)-railElevation(e,p.s)-5.685)
    }
  }
  return Math.max(.39,depth)
}

function boundary(b,key,draw){
  const {outline}=b.bridge
  const winding=Math.sign(outline.reduce((a,[x,z],i)=>{
    const [u,v]=outline[(i+1)%outline.length]
    return a+x*v-z*u
  },0))
  for(const entry of b.bridge[key]||[]){
    const [i,f0=0,f1=1]=Array.isArray(entry)?entry:[entry]
    const p=outline[i],q=outline[(i+1)%outline.length]
    const length=Math.hypot(q[0]-p[0],q[1]-p[1])
    const nx=winding*(p[1]-q[1])/length,nz=winding*(q[0]-p[0])/length
    const point=(t,y,inset=0)=>{
      const [x,z]=mix(p,q,f0+t*(f1-f0))
      return b.world(x+inset*nx,y,z+inset*nz)
    }
    draw(point,(f1-f0)*length)
  }
}

// Walkway fascia, recessed drip groove, cable trough and safety railing.
// The imported edge intervals cut away turnouts and adjacent track space.
function parapets(b){
  const {id,material}=b.bridge
  const bretten=id===129253934
  const metal=bretten||material==='metal'||material==='steel'
  const guard=bretten?0x808a8b:metal?0x758482:0x9ca5a2
  boundary(b,'sides',(pt,length)=>{
    const band=(d,y,w,h,tone,type=S.concrete)=>b.member(pt(0,y,d),pt(1,y,d),w,h,tone,type)
    band(.07,-.052,.32,.383,metal?0x778383:0xbdb9aa)
    band(.06,-.224,.334,.058,0x53544e)
    band(.042,.124,.299,.052,0xcac9be)
    band(.351,.051,.219,.124,metal?0x757570:0xa8a598)
    // Both Hubstraße parapets belong to the raised boarding platforms.
    if(id===134200886)return
    b.rails(pt(0,.141,.04),pt(1,.141,.04),guard,{pitch:2.26,height:1.13,dense:bretten})
    // Galvanised posts are fixed to the coping, with visible foot plates.
    const n=Math.ceil(length/2.26)
    if(bretten||length<46)for(let i=0;i<=n;i++){
      const a=pt(i/n,.157,.04)
      b.member(lift(a,-.018),lift(a,.017),.143,.136,0x535b59)
    }
    if(!bretten)return
    for(const [d,h,r] of [[-.168,-.185,.06],[-.17,-.33,.051]]){
      b.bar(pt(0,h,d),pt(1,h,d),r,0x69716e,S.steel,8)
    }
    for(let i=0;i<n;i++){
      const k=(i+.5)/n
      b.member(pt(k,-.447,-.23),pt(k,-.447,.53),.086,.084,0x424e50)
      b.member(pt(k,-.447,-.232),pt(k,-.064,-.232),.046,.048,0x535a5a)
    }
  })
}

function bearing(b,p,w,tone=0x4c5a5a){
  b.member(lift(p,-.148),lift(p,-.032),w*.81,w*.81,0x292d2d,S.rubber)
  for(const y of [-.163,-.017])b.member(lift(p,y-.019),lift(p,y+.019),w,w,tone)
}

// Take the lowest ground sample across both faces of the wall. The track
// surface and the road surface below are independent DGM layers.
function foundation(b,pt,length,depth){
  let low=-depth-1.42
  const n=Math.ceil(length/.56)
  for(let i=0;i<=n;i++)for(const d of [-.69,0,.69]){
    const [u,,v]=pt(i/n,0,d),x=u+b.origin[0],z=v+b.origin[1]
    low=Math.min(low,-1.13-b.drop(x,z),-1.096-b.drop(x,z,true))
  }
  return low
}

function abutments(b,depth){
  const {id,foundations}=b.bridge
  const top=-depth-.178
  for(const f of foundations||[]){
    const bottom=Math.min(top-1.56,...f.outline.map(([x,z])=>-1.21-b.drop(x,z)))
    b.mappedPier(f,top,bottom,f.material==='stone'?0x957e68:weathered)
    const [x,z]=f.outline.reduce((v,p)=>[v[0]+p[0]/f.outline.length,v[1]+p[1]/f.outline.length],[0,0])
    const s=b.bridge.project(x,z).s
    const at=b.on(b.bridge)
    const half=id===24583564?4.08:id===5121304?2.36:1.12
    for(const sign of signs)bearing(b,at(s,(id===24583564?2.06:0)+sign*half,-depth),.71)
  }
  boundary(b,'caps',(pt,length)=>{
    const low=foundation(b,pt,length,depth)
    const band=(y,w,h,col,inset=0)=>b.member(pt(0,y,inset),pt(1,y,inset),w,h,col,S.concrete)
    band((low+top)*.5,1.14,top-low,weathered)
    band(top-.246,1.458,.49,concrete)
    band(top-.48,1.472,.049,0x656454)
    // Back wall retaining the approach ballast behind the bearing seat.
    band(-depth*.5-.076,.35,depth+.151,0x857f73,-.528)
    const n=Math.max(1,Math.ceil(length/3.36))
    for(let j=0;j<n;j++)bearing(b,pt((j+.5)/n,-depth,.211),Math.min(.62,length*.66/n))
    for(let h=top-1.62;h>Math.max(top-15,low+.26);h-=1.46)band(h,1.156,.035,0x706f65)
    if(id===129253934){
      for(let j=1;j<=4;j++)b.member(pt(j*.2,top-.515,.576),pt(j*.2,low,.576),.029,.026,0x736d5b,S.concrete)
    }
  })
}

// Where a lower line approaches at a sharp angle the abutment is set
// back into the hillside. Follow the lower track reservation with concrete
// wing walls, tapering the ends to meet the actual bank. Do not fill the
// open space between piers or build a wall against level ground.
function wingWalls(b,depth){
  for(const line of b.bridge.wings||[]){
    const path=bridgePath(line),at=b.on(path)
    const n=Math.ceil(path.length/1.82),step=path.length/n
    const ground=(s,d)=>{
      const [x,,z]=at(s,d,0)
      return -.02-b.drop(x+b.origin[0],z+b.origin[1])
    }
    const samples=[]
    for(let i=0;i<=n;i++){
      const s=i*step,f=path.frame(s),p=b.bridge.project(f.x,f.z)
      const bank=Math.max(ground(s,2.79),ground(s,4.02))
      const floor=ground(s,-1.025)
      const onDeck=p.depth>=-.6&&Math.abs(p.cross)<b.bridge.half+.49
      const target=onDeck?-depth-.18:Math.min(-.18,bank+.158)
      const height=bank-floor
      const blend=Math.min(1,Math.max(0,(height-1.11)*.393),i*.234,(n-i)*.234)
      samples.push({s,floor,top:floor+blend*(target-floor),onDeck})
    }
    // Ramps cut into a coarse two-metre terrain grid. A stepped surface
    // should not turn into a nearly vertical spike above the handrail.
    for(let i=1;i<=n;i++)samples[i].top=Math.min(samples[i].top,samples[i-1].top+.84*step)
    for(let i=n-1;i>=0;i--)samples[i].top=Math.min(samples[i].top,samples[i+1].top+.84*step)
    for(let i=0;i<n;i++){
      const a=samples[i],c=samples[i+1]
      if(Math.max(a.top-a.floor,c.top-c.floor)<.74)continue
      const low=Math.min(a.floor,c.floor)-1.21
      const face=(offset,y0,y1,h,tone,type=S.concrete)=>{
        b.quad(at(a.s,offset,y0),at(c.s,offset,y1),
          at(c.s,offset,y1-h),at(a.s,offset,y0-h),tone,type)
      }
      const col=tint(concrete,.896+.028*((i*7)%4))
      const body=(s,top)=>[at(s,-.38,top),at(s,.495,top),at(s,.495,low),at(s,-.38,low)]
      const left=body(a.s,a.top),right=body(c.s,c.top)
      b.loft([left,right],col,S.concrete)
      b.fan(left,col,S.concrete)
      b.fan(right.slice().reverse(),col,S.concrete)
      b.member(at(a.s,.025,a.top-.18),at(c.s,.025,c.top-.18),1.126,.36,0xa5a393,S.concrete)
      face(-.386,a.top-.362,c.top-.362,.094,0x686859)
      face(-.39,a.top-.467,c.top-.467,.096,0x89887a)
      b.member(at(a.s,-.38,a.top-.39),at(a.s,-.38,low),.029,.026,0x6a695e,S.concrete)
      if(a.onDeck&&c.onDeck&&a.top>-depth-.21&&c.top>-depth-.21){
        const s=(a.s+c.s)*.5
        bearing(b,at(s,.018,-depth),.454)
        b.member(at(a.s,.325,-depth-.067),at(c.s,.325,-depth-.067),.184,.199,0x393e3d)
      }
    }
  }
}

// Recessed pier faces, splayed heads and elastomer bearings. The support
// footprints were checked against road and lower-rail corridors on import.
function columns(b,depth){
  const large=b.bridge.id===5121304,at=b.on(b.bridge)
  for(const [s,d,half]of b.bridge.piers||[]){
    const f=b.bridge.frame(s),top=-depth-.178
    const pt=(t,y,long=0)=>{
      const lateral=d+(t*2-1)*half
      return b.world(f.x+f.c*lateral+f.b*long,y,f.z+f.b*lateral-f.c*long)
    }
    const bottom=foundation(b,pt,half*2,depth)
    const span=top-bottom,hd=large?3.31:1.773
    const head=Math.min(span*.4,large?1.13:.643)
    const shoulder=top-head
    const flare=Math.min(span*.32,large?1.5:.88)
    const ring=(y,w,r,bevel=.22)=>{
      const dx=Math.min(r*.47,w*.3,bevel)
      return [[-w+dx,-r],[w-dx,-r],[w,dx-r],[w,r-dx],[w-dx,r],[dx-w,r],[-w,r-dx],[-w,dx-r]]
        .map(([u,v])=>pt(.5+.5*u/half,y,v))
    }
    const radius=large?1.25:.707
    const width=large?2.41:Math.max(.69,half*.596)
    const foot=width+Math.min(.46,.018*span)
    const edge=ring(shoulder,half,hd*.48)
    const joint=ring(shoulder-flare,width,radius)
    b.loft([edge,joint],0x888678,S.concrete)
    b.loft([joint,ring(bottom,foot,radius+.052)],weathered,S.concrete)
    const cap=ring(top,half,hd*.5)
    b.loft([cap,ring(shoulder,half,hd*.5)],concrete,S.concrete)
    b.fan(cap.slice().reverse(),concrete,S.concrete)
    for(const sign of signs)bearing(b,at(s,d+sign*half*.69,-depth),large?.97:.57)
    if(!large)continue
    for(let y=shoulder-flare-1.3;y>Math.max(top-42,bottom+.4);y-=2.206){
      const k=(shoulder-flare-y)/(shoulder-flare-bottom),w=width+(foot-width)*k+.013,r=radius+.052*k+.013
      b.loft([ring(y,w,r),ring(y-.046,w,r)],0x706e61,S.concrete)
    }
  }
}

function girders(b,depth,plate){
  const {axes,id,material}=b.bridge
  const steel=material==='metal'||material==='steel'||id===129253934||id===4525510
  const base=steel?(id===129253934?0x596460:0x6a7575):0x8c897e
  const h=depth-plate
  if(h<.046||id===5121304)return
  for(const line of axes){
    const path=bridgePath(line),at=b.on(path)
    const n=Math.ceil(path.length/6.4)
    for(const sign of signs){
      const d=sign*1.042
      for(let i=0;i<n;i++){
        const x=path.length*i/n,y=path.length*(i+1)/n
        const band=(level,w,t,col)=>b.member(at(x,d,level),at(y,d,level),w,t,col,steel?S.steel:S.concrete)
        band(-plate-h*.5,steel?.137:.763,h,base)
        band(-depth+.045,steel?.497:.86,.09,tint(base,.826))
        if(steel)band(-plate-.036,.48,.083,tint(base,.93))
      }
    }
    if(steel){
      const count=Math.ceil(path.length/3.09)
      for(let i=0;i<count;i++){
        const s=(i+.5)*path.length/count
        b.member(at(s,-1.08,-plate-h*.36),at(s,1.08,-plate-h*.36),.138,h*.66,tint(base,.84))
        for(const sign of signs)b.member(at(s,sign*1.041,-depth),at(s,sign*1.041,-plate),.127,.453,base)
      }
    }
  }
}

export function deckAndSupports(b){
  const depth=depthBelow(b),plate=Math.min(.417,depth)
  b.deck(b.bridge.outline,0,plate,0x848078,b.bridge,0,b.bridge.apron)
  girders(b,depth,plate)
  parapets(b)
  abutments(b,depth)
  wingWalls(b,depth)
  columns(b,depth)
  return depth
}
