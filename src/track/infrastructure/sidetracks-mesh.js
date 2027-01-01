import { S } from '../../rendering/geometry.js'
import { railElevation,elevationNear,junctionTilt } from '../gradients.js'
import { railShare } from '../junction-level.js'
import { catenaryAtIttersbach,catenaryCovered } from './catenary-data.js'
import { RailBuffer } from './sidetracks-buffer.js'
import { railTileSize as size } from '../../network/sidetracks-graph.js'
import { SETT,STREET } from '../../network/street-rails.js'
import { streetAsphalt } from '../../world/roads/road-colors.js'
import { sett } from '../../rendering/cobbles.js'
import { evenRail,surfaceAt,surfaceCuts } from '../../network/city-street-rails.js'
import { waldstadtCuts } from '../../network/waldstadt-line.js'

// Flags shared with scripts/build-sidetracks.py.
const TRAM=1,SERVICE=4,WIRE=8,EMBEDDED=16,BRIDGE=32,BUFFER_A=64,BUFFER_B=128
const SWITCH_A=256,SWITCH_B=512,HIGH_VOLTAGE=1024,ELEVATED=2048,GRASS=4096,PAVED=8192,COVERED=16384
const gauge=.755
const mix=(x,y,t)=>x+(y-x)*t
const at=(p,w,h,d=0)=>[p.x+w*p.nx+d*p.nz,h+(p.y||0)+w*(p.tilt||0),p.z+w*p.nz-d*p.nx]
const lerp=(p,q,t)=>({x:mix(p.x,q.x,t),z:mix(p.z,q.z,t),s:mix(p.s,q.s,t),
  nx:mix(p.nx,q.nx,t),nz:mix(p.nz,q.nz,t),y:mix(p.y||0,q.y||0,t),
  left:mix(p.left,q.left,t),right:mix(p.right,q.right,t)})

const BORE=32768
const noShoulder=TRAM|BRIDGE|ELEVATED|EMBEDDED|PAVED|GRASS|COVERED|BORE
const shoulder=1.86
// Look across the track at each surveyed vertex. Only the space between
// nearby parallel railways gets extra ballast. Each neighbour normally
// contributes half the gap. The driving rail already has its own bed.
function yardWidth(g,mask,edge,p){
  if(edge.flags&noShoulder||Math.hypot(p.x-85,p.z-995)<156)return
  let left=Infinity,right=Infinity
  const tile=x=>Math.floor(x/size)
  // 16 m maximum span overhang plus 8 m of track spacing.
  for(let ix=tile(p.x-24);ix<=tile(p.x+24);ix++)for(let iz=tile(p.z-24);iz<=tile(p.z+24);iz++){
    const ranges=g.ranges(ix,iz)
    if(!ranges)continue
    for(const range of ranges){
      const e=range.edge
      if(e===edge||e.flags&noShoulder)continue
      for(let j=range.first;j<range.last;j++){
        const a=e.points[j],b=e.points[j+1]
        const dx=b[0]-a[0],dz=b[1]-a[1],x=a[0]-p.x,z=a[1]-p.z
        const along=dx*p.nz-dz*p.nx,across=dx*p.nx+dz*p.nz
        if(Math.abs(across)>.24*Math.abs(along)||!along)continue
        const t=(z*p.nx-x*p.nz)/along
        if(t<-.001||t>1.001)continue
        const offset=x*p.nx+z*p.nz+t*across
        if(Math.abs(offset)<3.65)continue
        if(offset<0)left=Math.min(left,-offset)
        else right=Math.min(right,offset)
      }
    }
  }
  function width(d,sign){
    if(d>8)return shoulder
    const active=mask.occupied(p.x+sign*d*p.nx,p.z+sign*d*p.nz)
    return active?d-1.71:d*.5+.035
  }
  p.left=width(left,-1);p.right=width(right,1)
}

function tangent(a,b){
  const x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z)
  return [x/l,z/l]
}

// At a tag or platform split the adjoining ends must use the same normal.
// The common approach of a switch follows its straightest continuation.
function endpoint(g,edge,start,mask,parallel){
  if(edge.id<0)return {}
  const options=g.options(edge.id,start).sort((a,b)=>Math.abs(a.yaw)-Math.abs(b.yaw))
  const next=options[0]
  if(!next)return {}
  const points=g.edges[next.id].points
  const end={neighbor:next.reverse?points.at(-2):points[1]}
  if(!parallel){
    end.blade=mask.turnout(g,edge,start)
    return end
  }
  if(!(edge.flags&(start?SWITCH_A:SWITCH_B)))return end
  const arms=g.options(next.id,!next.reverse).sort((a,b)=>Math.abs(a.yaw)-Math.abs(b.yaw))

  // Only draw blades which touch the running rail at a real, aligned
  // turnout. A grade separation or two merely parallel ways never qualify.
  if(arms.length<2||Math.abs(next.yaw)>.42||edge.length<7)return end
  const [x,z]=start?edge.points[0]:edge.points.at(-1)
  const snap=mask.closest(x,z,true)
  if(snap&&snap.distance<=1.18)end.blade={side:edge.ref==='1'?1:-1,run:Math.min(edge.length,26)}
  return end
}

function frame(g,mask,edge,i,start,end){
  const points=edge.points
  const [p,a,b]=[points[i],points[i-1]||start.neighbor,points[i+1]||end.neighbor].map(evenRail)
  const left=a?tangent(a,p):tangent(p,b),right=b?tangent(p,b):left
  const k=1/Math.max(1.65,1+left[0]*right[0]+left[1]*right[1])
  const s=edge.chain[i]
  let y=edge.id<0?elevationNear(p[0],p[1],left[0],left[1]):railElevation(edge,s)
  if(edge.hausBethlehemLoop){
    const points=edge.points,a=points[0],b=points[1],c=points.at(-2),d=points.at(-1)
    const first=tangent(a,b),last=tangent(c,d)
    const h=elevationNear(...a,...first),k=elevationNear(...d,...last)
    y=mix(h,k,s/edge.length)
  }
  const v={x:p[0],z:p[1],y,s,nx:-(left[1]+right[1])*k,nz:(left[0]+right[0])*k,
    left:shoulder,right:shoulder}
  for(const [lead,d] of [[start.blade,s],[end.blade,edge.length-s]]){
    if(!lead||d>lead.run)continue
    if(lead.side){
      // The active alignment is smoothed through the curve. Approach it
      // with the same tangent instead of crossing it twice at the switch.
      const {x,z,part}=mask.closest(v.x,v.z,true)
      const nx=-part.dz/part.length,nz=part.dx/part.length
      const t=d/lead.run,k=t*t*(3-2*t),shift=lead.side*.127*d
      const sign=v.nx*nx+v.nz*nz<0?-1:1
      v.x=mix(x+shift*nx,v.x,k);v.z=mix(z+shift*nz,v.z,k)
      v.nx=mix(sign*nx,v.nx,k);v.nz=mix(sign*nz,v.nz,k)
      continue
    }
    const t=Math.max(0,1-(d+lead.offset)/12),w=t*t*(3-2*t)
    const sign=v.nx*lead.nx+v.nz*lead.nz<0?-1:1
    v.x+=lead.dx*w;v.z+=lead.dz*w;v.y+=lead.dy*w
    v.nx=mix(v.nx,sign*lead.nx,w);v.nz=mix(v.nz,sign*lead.nz,w)
  }
  yardWidth(g,mask,edge,v)
  return v
}

// Bounded cubic tangents round off surveyed chords without straightening
// a diamond or cutting corners. The lateral correction is at most 18 cm.
function bend(a,b,put){
  const length=Math.hypot(b.x-a.x,b.z-a.z)
  const u=(b.x-a.x)/length,v=(b.z-a.z)/length
  const bound=Math.min(.35,.72/length)
  const slope=p=>Math.max(-bound,Math.min(bound,-p.nx*u-p.nz*v))
  const left=slope(a),right=slope(b)
  const amount=length*(Math.abs(left)+Math.abs(right))
  let prev=a
  if(amount>.11&&length>1){
    const n=Math.min(5,Math.max(2,Math.ceil(amount*3)))
    for(let i=1;i<n;i++){
      const t=i/n,p=lerp(a,b,t),offset=length*t*(1-t)*((1-t)*left-t*right)
      const d=(1-4*t+3*t*t)*left+(3*t*t-2*t)*right,k=1/Math.sqrt(1+d*d)
      p.x-=v*offset;p.z+=u*offset
      p.nx=(-v-u*d)*k;p.nz=(u-v*d)*k
      put(prev,p);prev=p
    }
  }
  put(prev,b)
}

// Rails crossing in a street junction must keep to its shared height between
// the surveyed vertices as well, and across the track.
// The heights at (a,p) are interpolated between the vertices (u,v).
function level(a,p,u,v,f){
  if(!(f&TRAM)||!railShare(a.x,a.z)&&!railShare(p.x,p.z))return [a,p]
  const n=Math.max(1,Math.ceil((p.s-a.s)/2)),points=[]
  for(let i=0;i<=n;i++){
    const q=lerp(a,p,i/n),t=(q.s-u.s)/(v.s-u.s||1)
    q.y-=(1-t)*junctionTilt(q.x,q.z,u.x,u.z)+t*junctionTilt(q.x,q.z,v.x,v.z)
    q.tilt=(junctionTilt(q.x,q.z,q.x+q.nx,q.z+q.nz)-junctionTilt(q.x,q.z,q.x-q.nx,q.z-q.nz))*.5
    points.push(q)
  }
  return points
}

function strip(b,a,p,left,right,h,c,m,h2=h){
  b.quad(at(a,left,h),at(a,right,h2),at(p,right,h2),at(p,left,h),c,m)
}

function crossbar(b,p,x,h,width,depth,c,m){
  const l=x-width/2,r=x+width/2,d=depth/2
  b.quad(at(p,l,h,-d),at(p,r,h,-d),at(p,r,h,d),at(p,l,h,d),c,m)
}

function bed(b,a,p,f,detail){
  const paved=f&(PAVED|EMBEDDED),grass=f&GRASS
  const height=paved?.241:grass?.207:.068
  const material=paved?(f&SETT?S.sett:S.asphalt):grass?S.lawn:S.ballast
  const color=paved?(f&SETT?sett:f&STREET?streetAsphalt:f&EMBEDDED?0x858280:0x9a9993):grass?0x86955b:f&SERVICE?0x544e45:0x575958
  const width=f&TRAM?1.39:1.55
  strip(b,a,p,-width,width,height,color,material)
  for(const sign of [-1,1]){
    const w=sign*width
    const outer=sign*(width+(paved?.59:.31))
    if(f&STREET){
      // The road lies a centimetre lower. Run out into it without a kerb.
      strip(b,a,p,w,outer,height,color,material,height-.013)
      strip(b,a,p,outer,outer+sign*.1,height-.013,color,material,.028)
    }else strip(b,a,p,w,outer,height,color,material,.028)
    const wa=sign<0?a.left:a.right,wp=sign<0?p.left:p.right
    if((wa>shoulder||wp>shoulder)&&Math.hypot(a.x-85,a.z-995)>148&&Math.hypot(p.x-85,p.z-995)>148){
      // Below every street, footpath and platform, above railway land.
      // Start inside the sloped shoulder to avoid a bright hairline.
      b.quad(at(a,sign*1.82,.0115),at(a,sign*wa,.0115),
        at(p,sign*wp,.0115),at(p,sign*1.82,.0115),0x554f49,S.ballast)
    }
    if(f&BRIDGE)strip(b,a,p,sign*1.73,sign*1.94,.142,0x797d80,S.concrete)
    const x=sign*gauge
    const head=f&SERVICE?0x9f9e96:0xb8bfc2
    if(!detail){
      strip(b,a,p,x-.103,x+.103,.25,0x493b32,S.matte)
      strip(b,a,p,x-.043,x+.043,.27,head,S.steel)
      continue
    }
    if(paved||grass){
      strip(b,a,p,x-.105,x+.105,.247,0x302e2b,S.rubber)
      if(paved)strip(b,a,p,x-sign*.097,x-sign*.128,.259,0x716c63,S.steel)
    }else{
      strip(b,a,p,x-.084,x+.084,.176,0x695447,S.steel)
      for(const d of [-1,1])strip(b,a,p,x+d*.026,x+d*.039,.172,0x5c483d,S.steel,.245)
    }
    for(const d of [-1,1])strip(b,a,p,x+d*.039,x+d*.039,.245,0x756459,S.steel,.27)
    strip(b,a,p,x-.039,x+.039,.27,head,S.steel)
  }
}

function sleepers(b,a,p,edge,f,detail){
  if(f&(GRASS|EMBEDDED))return
  // Even spacing up to the end of each run keeps both halves of a tile
  // boundary in phase, independent of which one is streamed first.
  const step=edge.length/Math.max(1,Math.round(edge.length/(f&PAVED?1.25:f&SERVICE?.725:.667)))
  for(let i=Math.ceil(a.s/step-.5);(i+.5)*step<p.s;i++){
    const s=(i+.5)*step
    const q=lerp(a,p,(s-a.s)/(p.s-a.s))
    if(f&PAVED){
      crossbar(b,q,0,.243,2.77,.028,0x5a5751,S.rubber)
      continue
    }
    const color=f&SERVICE?0x655445:0x868682
    crossbar(b,q,0,.154,2.52,.244,color-(i%5)*0x030303,f&SERVICE?S.matte:S.concrete)
    if(detail<2)continue
    for(const d of [-1,1]){
      const y=d*.122
      b.quad(at(q,-1.26,.071,y),at(q,-1.26,.154,y),at(q,1.26,.154,y),at(q,1.26,.071,y),0x554f48,S.matte)
      crossbar(b,q,d*gauge,.163,.336,.182,0x3e3b38,S.rubber)
    }
  }
}

function wire(b,a,p,f,detail){
  const h=f&HIGH_VOLTAGE?5.95:5.29
  strip(b,a,p,0,0,4.946,0x503b32,S.matte,4.973)
  strip(b,a,p,-.011,.011,4.961,0x503b32,S.matte)
  if(!detail)return
  strip(b,a,p,0,0,h-.01,0x383c3e,S.matte,h+.01)
  for(let d=Math.ceil(a.s/9)*9;d<p.s;d+=9){
    const q=lerp(a,p,(d-a.s)/(p.s-a.s))
    b.quad(at(q,0,4.96,-.009),at(q,0,h,-.009),at(q,0,h,.009),at(q,0,4.96,.009),0x514839)
  }
}

// The contact-line tag determines where to add supports. Their spacing is
// schematic. Never plant a mast on the next mapped or simulated track.
function mast(b,g,mask,p,f,detail){
  if(catenaryCovered(p.x,p.z))return
  const high=f&HIGH_VOLTAGE,h=high?5.95:5.29
  for(const dir of [1,-1]){
    const offset=dir*(high?3.05:2.65),[x,,z]=at(p,offset,0)
    const nearest=mask.closest(x,z)
    if((nearest&&nearest.distance<nearest.part.r+.5)||Math.hypot(x-85,z-995)<140.4)continue
    if(g.nearby(x,z,2.23).length)continue
    const steel=high?0x68776e:0x43515a
    b.box(x,p.y+h*.5+.37,z,high?.21:.145,h+.74,.149,steel,S.steel)
    b.box(x,p.y+.253,z,.435,.496,.416,0x898781,S.concrete)
    const limb=(u,y,v,w,r)=>b.bar(at(p,u,y),at(p,v,w),r,steel,S.steel,4)
    limb(offset,h+.28,-dir*.31,h,.044)
    limb(offset,h-.52,dir*.14,h,.034)
    limb(dir*.42,h+.01,0,4.96,.023)
    if(detail){
      limb(dir*.37,4.96,-dir*.24,4.96,.021)
      for(let j=0;j<3;j++){
        const x=offset-dir*(.25+j*.084)
        b.bar(at(p,x,h+.23),at(p,x-dir*.042,h+.226),.093,0x47372e,S.matte,4)
      }
    }
    break
  }
}

function bufferStop(b,p,sign){
  const pt=(x,h,d)=>at(p,x,h,d*sign)
  for(const d of [-1,1]){
    const x=d*gauge
    b.bar(pt(x,.25,.09),pt(x,1.12,0),.107,0x494944,S.steel,4)
    b.bar(pt(x,.24,1.33),pt(x,1.07,0),.109,0x594a41,S.steel,4)
  }
  b.bar(pt(-1.26,1.08,0),pt(1.26,1.08,0),.18,0x514b43,S.matte,4)
  for(const dir of [-1,1]){
    for(let j=-2;j<=2;j++){
      const x=j*.48,q=dir*.14
      b.quad(pt(x-.24,.975,q),pt(x-.24,1.185,q),pt(x+.24,1.185,q),pt(x+.24,.975,q),j%2?0xede7db:0xb13327,S.matte)
    }
  }
}

export function railMesh(g,ranges,mask,ix,iz,detail,material,parent){
  const x=ix*size,z=iz*size,b=new RailBuffer(x,z)
  // The Turmberg loop has two one-way tracks. Identify the selected one
  // in the straight beside the platforms, before the eastern curve brings
  // both surveyed rails inside the same clearance mask. Keep the other
  // branch intact all the way to each of the two common switch nodes.
  let running
  if(x<=5882&&x+size>=5745&&z<=471&&z+size>=368){
    if(mask.closest(5776.84,376.62,true)?.distance<1.12)running='1'
    else if(mask.closest(5779.37,373.08,true)?.distance<1.12)running='2'
  }
  let metres=0
  for(const {edge,first,last} of ranges){
    if(edge.hausBethlehemLoop&&mask.hideHausBethlehemLoop)continue
    const f=edge.flags
    const parallel=running&&(edge.ref==='1'||edge.ref==='2')&&edge.points.every(([x,z])=>
      x>=5745&&x<=5882&&z>=368&&z<=471)
    if(parallel&&edge.ref===running)continue
    const start=endpoint(g,edge,true,mask,parallel),end=endpoint(g,edge,false,mask,parallel)
    const pitch=edge.length/Math.max(1,Math.round(edge.length/(f&HIGH_VOLTAGE?48:32)))
    let surveyed
    const span=(a,p)=>{
      const blade=parallel||(start.blade&&a.s<start.blade.run)||(end.blade&&edge.length-p.s<end.blade.run)
      mask.visible(a,p,blade,(lo,hi)=>{
        const u=lo?lerp(a,p,lo):a,v=hi<1?lerp(a,p,hi):p
        metres+=v.s-u.s
        // The second rail shares the embedded forecourt at Turmberg.
        const turmberg=parallel?u.x>5777.5:Math.abs(u.x-5822)<73&&Math.hypot(u.x-5822,u.z-405)<70
        const cuts=waldstadtCuts(u,v,f)||surfaceCuts(u,v,f)
        for(let i=1;i<cuts.length;i++){
          const c=cuts[i-1]?lerp(u,v,cuts[i-1]):u,d=cuts[i]<1?lerp(u,v,cuts[i]):v
          const surface=surfaceAt((c.x+d.x)/2,(c.z+d.z)/2,f)
          const points=level(c,d,...surveyed,f)
          for(let j=1;j<points.length;j++)bed(b,points[j-1],points[j],turmberg?surface|EMBEDDED:surface,detail)
          if(detail&&!turmberg)sleepers(b,c,d,edge,surface,detail)
        }
        if(f&WIRE||catenaryAtIttersbach(edge)){
          wire(b,u,v,f,detail)
          if(!parallel&&!(f&(BRIDGE|PAVED|EMBEDDED|COVERED|BORE))&&edge.length>20){
            for(let s=(Math.ceil(u.s/pitch-.5)+.5)*pitch;s<v.s;s+=pitch){
              mast(b,g,mask,lerp(u,v,(s-u.s)/(v.s-u.s)),f,detail)
            }
          }
        }
        if(u.s===0&&f&BUFFER_A)bufferStop(b,u,1)
        if(v.s===edge.length&&f&BUFFER_B)bufferStop(b,v,-1)
      },edge.hausBethlehemLoop,edge)
    }
    let a=frame(g,mask,edge,first,start,end)
    for(let i=first+1;i<=last;i++){
      const p=frame(g,mask,edge,i,start,end)
      surveyed=[a,p]
      bend(a,p,span)
      a=p
    }
  }
  if(!b.count)return null
  const mesh=b.mesh(material,parent)
  mesh.position.set(x,11.3,z)
  mesh.name='OSM rail '+ix+','+iz
  mesh.userData.metres=metres
  return mesh
}
