import * as T from 'three'
import { lineTunnelAt } from '../tunnels/line-tunnels-path.js'
import { trackBeside } from '../../track/regional-surface.js'
import { riverBridgeAt } from '../bridges/river-bridges-data.js'

// The physical 48 m track sections extend about 290 m in front of the cab.
// Beyond them use a ribbon on the same axis. Submit each four-metre piece
// in its own terrain ring so that a nearer hill or building still hides it.
const spacing=4,extent=1440,half=48,size=half*2+1
const capacity=(extent*2/spacing+2)*2
const indices=[0,1,2,2,1,3]
const tag=-8192

// The foreground uses these same rail bed flags and track spacing.
function bed(flags){
  if(flags&(8192|16))return flags&16?1:2
  return flags&4096?3:0
}
function lane(frame,opposite){
  return opposite?frame.beside??-2*frame.offset:0
}
// The second track of a regional line is not part of the route. Keep its
// distance per track, since most samples return with every update.
const neighbours=new WeakMap()
function beside(track,f){
  let known=neighbours.get(track)
  if(!known)neighbours.set(track,known=new Map())
  if(!known.has(f.s))known.set(f.s,trackBeside(f))
  return known.get(f.s)
}
function write(pos,attributes,p,index,k,part){
  const first=p/3
  const {start,end,opposite,kind}=part
  const level=kind===0?-.132:kind===3?.007:.041
  const radius=kind===0?1.75:1.39
  for(const sample of [start,end]){
    const {x,y,z,c,b}=sample,offset=lane(sample,opposite)
    for(const side of [-radius,radius]){
      pos[p]=x+c*(offset+side)
      pos[p+1]=y+level
      pos[p+2]=z+b*(offset+side)
      attributes[p]=side
      attributes[p+1]=tag-kind
      attributes[p+2]=sample.s
      p+=3
    }
  }
  for(const j of indices)index[k++]=first+j
}

export function railProfile(stride){
  // Snap the coarser terrain vertices to the track profile only inside
  // the surveyed cutting. Leave water, bridges and tunnel roofs alone.
  const grid=new Float32Array(size*size*2),distances=new Float32Array(size*size)
  const map=new T.DataTexture(grid,size,size,T.RGFormat,T.FloatType)
  const origin=new T.Vector2(),parts=[]
  const uniforms={uBedHeights:{value:map},uBedOrigin:{value:origin},uBedS:{value:0}}
  let track,chunk
  function stamp(f){
    const x=(f.x-origin.x-f.c*f.offset)/stride,z=(f.z-origin.y-f.b*f.offset)/stride
    const i0=Math.max(0,Math.ceil(x-2)),i1=Math.min(size-1,Math.floor(x+2))
    const j0=Math.max(0,Math.ceil(z-2)),j1=Math.min(size-1,Math.floor(z+2))
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const p=i+size*j,d=(i-x)**2+(j-z)**2
      if(d>=distances[p])continue
      distances[p]=d
      grid[2*p]=f.y-.23
      grid[2*p+1]=1-T.MathUtils.smoothstep(d,.94,3.98)
    }
  }
  function update(sim,x,z){
    const active=sim.track.bayMain||sim.track
    const cx=Math.round(x/stride)*stride,cz=Math.round(z/stride)*stride
    const s=Math.round(sim.s/stride)*stride
    const ox=cx-half*stride,oz=cz-half*stride
    uniforms.uBedS.value=sim.s
    if(track===active&&s===chunk&&origin.x===ox&&origin.y===oz)return false
    track=active;chunk=s;origin.set(ox,oz)
    parts.length=0
    grid.fill(0);distances.fill(4)
    const low=Math.max(track.begin,s-extent),high=Math.min(track.finish,s+extent)
    let a
    for(let at=low;at<=high;at=Math.min(high,at+spacing)){
      const f={...track.frame(at),s:at}
      if(f.offset<=.055)f.beside=beside(track,f)
      const d2=(f.x-cx)**2+(f.z-cz)**2
      if(d2<148**2||(f.level??f.y)<11.38||lineTunnelAt(f.x,f.z)){
        a=null
      }else{
        if(!riverBridgeAt(f.x,f.z))stamp(f)
        if(a){
          const kind=bed(track.bed?.[Math.floor((at+a.s)/2)+600])
          const radius=Math.min(Math.max(Math.abs(f.x-cx),Math.abs(f.z-cz)),
            Math.max(Math.abs(a.x-cx),Math.abs(a.z-cz)))
          const row=Math.floor((radius-4)/stride)
          if(row>0&&row<=half){
            parts.push({start:a,end:f,d2,row,kind,opposite:false})
            // Never join a neighbour to the second track of the route.
            if(a.beside==null?f.beside==null:a.beside&&f.beside!=null&&Math.abs(a.beside-f.beside)<.6)parts.push({start:a,end:f,d2,row,kind,opposite:true})
          }
        }
        a=f
      }
      if(at===high)break
    }
    map.needsUpdate=true
    return true
  }
  function insert(nearby,slots){
    for(const part of parts){
      part.slot=slots[part.row]
      nearby.push(part)
    }
  }
  return {uniforms,update,insert,write,capacity,dispose:()=>map.dispose()}
}

// Share the landscape's material and atmosphere. The tag is outside the
// range of all building heights, so no additional vertex buffer is needed.
export const railVertex=/* glsl */ `
  if(houseOrigin.y<=${tag}.){
    vec2 offset=position.xz-eye;
    vHouse=houseOrigin.y+${-tag-1}.;
    vTree=houseOrigin.xz;
    vWorld=position;
    vRange=length(offset);
    vNormal=vec3(0.,1.,0.);vLand=vec3(0.);
    vec3 ray=vec3(offset.x,position.y-cameraPosition.y,offset.y);
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
    gl_Position.z=gl_Position.w;
    return;
  }`

export const railHeight=/* glsl */ `
  float bedRange=length(p-uTrack);
  if(bedRange>150. && bedRange<1380. && rhine<.01){
    vec2 texel=round((p-uBedOrigin)/uStride);
    vec2 bed=texelFetch(uBedHeights,ivec2(texel),0).rg;
    float influence=smoothstep(150.,215.,bedRange)*(1.-smoothstep(1120.,1380.,bedRange));
    h=mix(h,bed.x,bed.y*influence);
  }`

export const railFragment=/* glsl */ `
uniform float uBedS;
vec3 railColour(){
  float x=abs(vTree.x),s=vTree.y;
  float range=length(vWorld.xz-uTrack);
  float reach=max(range,abs(s-uBedS));
  float kind=-vHouse-1.;
  if(range<184. || reach>1350.)discard;
  vec3 grain=texture2D(uNoise,vWorld.xz*.011).rgb-.5;
  if(reach>1070. && grain.x+.5<smoothstep(1070.,1350.,reach))discard;
  float lateral=max(.02,fwidth(vTree.x));
  float along=fwidth(s);
  float rail=abs(x-.755);
  float bed=1.-smoothstep(.086-lateral*.5,.138+lateral*.5,rail);
  float head=1.-smoothstep(.032-lateral*.5,.046+lateral*.5,rail);
  float periodic=abs(fract(s*1.5)-.5);
  float sleepers=mix(1.-smoothstep(.15,.202,periodic),.36,smoothstep(.04,.31,along));
  vec3 color=vec3(.292,.289,.27);
  if(kind<.5)color+=vec3(.095,.091,.088)*sleepers*(1.-smoothstep(1.19,1.31,x));
  else if(kind>2.5)color=vec3(.504,.569,.348);
  else color=kind<1.5?vec3(.515,.509,.501):vec3(.598,.594,.572);
  color*=1.+grain.r*.19+grain.g*.12;
  color=mix(color,vec3(.206,.179,.146),bed*min(1.,.26/lateral));
  color=mix(color,vec3(.771,.792,.812),head*min(1.,.128/lateral));
  vec3 light=vec3(.505,.596,.765)+vec3(.938,.735,.463)*uSunDirection.y;
  light=mix(light,vec3(.757,.784,.813),uRain);
  return color*mix(light,vec3(.094,.128,.204),uNight);
}`
