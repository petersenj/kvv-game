import * as T from 'three'
import { Batch,S } from '../../rendering/geometry.js'

// A railway bore has very little of the regular fluorescent lighting used
// in the city tunnel. Unwrap the masonry along the actual curve and light it
// from the two portals, train headlamps and widely spaced service fixtures.
const vertexShader=/* glsl */`
attribute float boreHeight;
varying float vHeight;
varying vec3 vWorld,vNormal;
varying vec2 vWall;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vHeight=boreHeight;
  vWorld=p.xyz;
  vNormal=mat3(modelMatrix)*normal;
  vWall=uv;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`
const fragmentShader=/* glsl */`
uniform sampler2D uNoise;
uniform vec3 uHead,uForward,stone;
uniform float span,modern,lit,uRain,uNight,uLinear;
varying float vHeight;
varying vec3 vWorld,vNormal;
varying vec2 vWall;
float noiseAt(vec2 uv){return texture2D(uNoise,uv/256.).r;}
float band(float x,float w){
  float d=abs(fract(x+.5)-.5);
  float aa=clamp(fwidth(x)*.65,.002,.25);
  return 1.-smoothstep(w-aa,w+aa,d);
}
void main(){
  vec2 q=vWall;
  vec3 n=normalize(vNormal);
  vec3 eye=cameraPosition-vWorld;
  float dist=length(eye);
  float fres=1.-abs(dot(n,normalize(eye)));
  float depth=min(q.x,span-q.x);
  float daylight=(1.-smoothstep(-2.,26.,depth))*(1.-uNight*.937)*(1.-uRain*.22);
  float grain=noiseAt(q*85.)-.5;
  float coarse=noiseAt(q*1.7)-.5;
  float damp=noiseAt(q*vec2(.81,.133));
  float stain=smoothstep(.43,.75,damp+.1*coarse+.068*grain);
  float mortar,block;
  if(modern>.5){
    mortar=max(band(q.x*.127,.002),band(q.y*.69,.006)*.47);
    block=noiseAt(floor(q*vec2(.127,.69))+.5)-.5;
  }else{
    vec2 grid=q*vec2(1.34,2.52);
    grid.x+=floor(grid.y)*.49;
    mortar=max(band(grid.x,.017),band(grid.y,.031));
    block=noiseAt(floor(grid)+.5)-.5;
  }
  float foot=smoothstep(-.25,1.35,vHeight);
  float soot=smoothstep(4.19,7.36,vHeight)*(1.-modern*.8);
  float surface=1.+grain*.325+coarse*.192+block*(.35-modern*.18);
  surface*=1.-mortar*.24-.11*soot-.16*stain;
  vec3 d=vWorld-uHead;
  float ahead=dot(d,uForward),side=abs(d.x*uForward.z-d.z*uForward.x);
  vec2 beamCoord=vec2((side-.66)/max(.55,.149*ahead+.77),(d.y+.019*ahead)/max(.55,.093*ahead+.591));
  float beam=exp(-dot(beamCoord,beamCoord)*.71)*smoothstep(0.,3.2,ahead)*(1.-smoothstep(36.,101.,ahead));
  float bounce=exp(-abs(ahead)*.066)*.047;
  vec2 lamp=vec2((fract(q.x/32.)-.5)*8.7,(vHeight-2.85)*.73);
  float pool=exp(-dot(lamp,lamp))*(.063+modern*.25)*lit;
  vec3 flare=vec3(1.,.856,.666)*pool;
  vec3 light=vec3(.107,.124,.148)+vec3(.663,.748,.78)*beam+flare;
  light+=vec3(.88,.922,.93)*daylight+vec3(.912,.673,.44)*bounce;
  vec3 col=stone*surface*light*(.66+.34*foot);
  col+=vec3(.111,.126,.132)*stain*pow(fres,3.)*(daylight*.32+beam+pool);
  float haze=1.-exp(-dist*.0047);
  col=mix(col,vec3(.012,.019,.027),haze);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
  if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
}
`

export function boreSection(tube){
  const r=tube.half
  const p=[[r,-.32],[r,tube.spring]]
  if(tube.underpass){
    p.push([r-.22,tube.height],[-r+.22,tube.height],[-r,tube.spring])
  }else for(let j=1;j<=32;j++){
    const a=j*Math.PI/32
    p.push([r*Math.cos(a),tube.spring+(tube.height-tube.spring)*Math.sin(a)])
  }
  p.push([-r,-.32])
  return p
}

// Tram underpasses between concrete ramp walls.
const cast=new Set(['Weinweg','Franz-Lust-Straße','Linkenheimer Landstraße'])

export function lining(tube,mat,root,point){
  const shell=new Batch(),section=boreSection(tube),uv=[],height=[]
  if(cast.has(tube.underpass)){
    // Continue the concrete of the ramp walls. Separate faces keep the
    // edges below the slab sharp and the board marks upright.
    for(let i=1;i<section.length;i++)
      shell.loft(tube.frames.map(f=>[point(f,...section[i-1]),point(f,...section[i])]),0x8e9390,S.cast,false)
    shell.mesh(mat.main,root).name='Lining'
    return
  }
  const arc=[0]
  for(let i=1;i<section.length;i++){
    const [x,y]=section[i],p=section[i-1]
    arc.push(arc.at(-1)+Math.hypot(x-p[0],y-p[1]))
  }
  const rings=tube.frames.map(f=>section.map(([x,y],j)=>{
    uv.push(f.s,arc[j])
    height.push(y)
    return point(f,x,y)
  }))
  shell.loft(rings,0x444240,S.tunnel,false)
  const modern=tube.name==='Pforzheimer Tunnel'||!!tube.underpass||tube.name==='Mähderbuckeltunnel'
  const stone=modern?[.66,.643,.612]:tube.ref==='4240'?[.36,.355,.343]:[.429,.393,.354]
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
    uniforms:{...mat.uniforms,stone:{value:new T.Vector3(...stone)},
      span:{value:tube.length},modern:{value:+modern},lit:{value:tube.underpass?0:1}}})
  const mesh=shell.mesh(material,root)
  mesh.name='Lining'
  mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.geometry.setAttribute('boreHeight',new T.Float32BufferAttribute(height,1))
}

export function installations(tube,b,point){
  const {half:r,frames,frame,length,rails}=tube
  const modern=tube.name==='Pforzheimer Tunnel'
  const strip=(profile,tone,surface,closed=false)=>{
    b.loft(frames.map(f=>profile.map(p=>point(f,...p))),tone,surface,closed)
  }
  const bracket=(f,u,v,w,h,r,c)=>b.bar(point(f,u,v),point(f,w,h),r,c,S.steel,5)
  const sides=[-1,1]
  // Keep the ballast bed and railhead level of the route. The strip beneath
  // the shoulders seals the gap between the service walkway and sleepers.
  const ledge=modern?.85:tube.double?.65:.48
  const base=tube.double?[-r,-1.1,-.38,.38,1.1,r]:[-r,r]
  strip(base.map(x=>[x,-.174]),0x303131,S.ballast)
  for(const d of sides){
    const x=(r-ledge)*d,y=modern?.235:.111
    strip([[x,-.18],[x,y],[d*r,y]],0x595b5a,S.concrete)
    strip([[x,y+.004],[x+.059*d,y+.004]],modern?0xbbbbb1:0x747775,S.matte)
    strip([[d*(r-.11),.304],[d*(r-.11),.492],[d*(r-.01),.492]],0x2a2926,S.rubber)
    if(modern||d<0){
      const a=d*(r-.127)
      strip([[a,1.101],[a,1.148],[a+.041*d,1.148]],0x7f827f,S.steel)
      if(!tube.underpass){
        for(let z=2.2;z<length;z+=4.5){
          const f=frame(z)
          bracket(f,a,1.129,d*(r-.012),1.01,.021,0x60615c)
        }
      }
    }
    if(tube.underpass)continue
    for(let i=0;i<(modern?3:2);i++){
      const a=d*(r-.062),h=1.89+i*.074
      strip([[a+d*.05,h-.035],[a,h-.029],[a,h+.026],[a+d*.05,h+.035]],i===1?0x463c36:0x252928,S.rubber)
    }
    for(let s=3;s<length;s+=6){
      const f=frame(s)
      bracket(f,d*(r-.113),1.806,d*(r-.113),2.128,.021,0x60635f)
      bracket(f,d*(r-.113),1.822,d*(r-.01),1.822,.02,0x575958)
    }
    for(let z=16;z<length-4;z+=32){
      if(!modern&&d===1)continue
      const f=frame(z)
      b.bar(point(frame(z-.54),d*(r-.076),2.849),point(frame(z+.54),d*(r-.076),2.849),.071,0x383d3a,S.steel,6)
      const glow=modern?0xccc8a6:0x747264
      b.bar(point(frame(z-.41),d*(r-.139),2.823),point(frame(z+.41),d*(r-.139),2.823),.035,glow,S.light,5)
    }
  }
  // The actual contact line is already drawn by track.js and the adjacent
  // railway graph. Attach its messenger to suspended crossbars at the crown.
  const intervals=Math.ceil(length/32)
  for(let i=0;i<intervals;i++){
    const s=(i+.5)*length/intervals,f=frame(s),y=Math.min(5.435,tube.height+.1)
    const width=tube.underpass?r:Math.sqrt(1-((y-tube.spring)/(tube.height-tube.spring))**2)*r
    bracket(f,-width-.04,y,width+.04,y,.036,0x333632)
    for(const [index,rail] of rails.entries()){
      if(tube.unelectrified?.includes(index))continue
      const [x,z]=rail.sample(s/length)
      const a=(x-f.x)*f.c+(z-f.z)*f.b
      bracket(f,a,y,a,5.072,.026,0x5c5145)
      bracket(f,a,5.358,a,5.195,.064,0x58422e)
      bracket(f,a+.039,5.118,a+.039,4.768,.009,0x553d2b)
      bracket(f,a-.203,4.784,a+.211,4.784,.014,0x796752)
    }
  }
}
