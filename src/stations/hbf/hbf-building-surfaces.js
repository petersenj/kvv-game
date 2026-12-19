import * as T from 'three'
import { Batch, canvas } from '../../rendering/geometry.js'
import { urbanLighting } from '../../rendering/lens-light.js'

// Coordinates in metres relative to the centre door. +z faces Bahnhofplatz.
// The three glazing types have different room lighting behind the mullions.
export const H={stone:0,roof:1,office:2,hall:3,leaded:4,portico:5,carved:6,paving:7,frieze:8}
export const stone=0xdccbab,slate=0x5b5050

export function face(b,x,y,z,w,h,color,surface=0){
  b.quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],
    [x+w/2,y+h/2,z],[x-w/2,y+h/2,z],color,surface)
}

// Ashlar courses continue over the piers and around the two entrance blocks.
// Shade the fine joints and tiles in the shader so they can be filtered down
// to subpixel size without adding a mesh for every stone and roof tile.
const fragmentShader=/* glsl */ `
uniform sampler2D uNoise;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowTransform;
uniform vec3 uSunDirection,uOrigin;
uniform float uSun,uShadows,uMirror,uLevel,uRain,uNight,uLinear;
varying vec3 vWorld,vP,vN,vWorldNormal;
varying vec4 vT;
${urbanLighting}

float joint(float q,float w){
  float px=max(.00001,fwidth(q));
  float d=abs(fract(q+.5)-.5);
  return (1.-smoothstep(w-.5*px,w+.5*px,d))*min(1.,2.*w/px);
}
void main(){
  if(uMirror>.5 && vWorld.y<uLevel+.017)discard;
  vec3 dir=cameraPosition-vWorld;
  float dist=length(dir);
  vec3 eye=dir/max(dist,.001),n=normalize(vWorldNormal);
  if(dot(n,eye)<0.)n=-n;
  vec3 p=vP;
  float kind=floor(vT.a+.1);
  vec3 col=vT.rgb;
  float fres=pow(max(0.,1.-abs(dot(eye,n))),3.);
  if(kind>=2. && kind<=4.){
    // Glazing reflects a low roofline, sky and the overhead tram wires.
    // Lighting inside the tall hall stays on across all five leaded windows.
    vec3 r=reflect(-eye,n);
    vec2 samplePoint=r.xy/max(.14,abs(r.z))+.006*p.xy;
    float block=floor(samplePoint.x*4.);
    float skyline=.09+.135*texture2D(uNoise,vec2(block+.5,1.5)/256.).r;
    float sky=smoothstep(skyline-.02,skyline+.02,r.y);
    vec3 light=mix(vec3(.305,.356,.394),vec3(.69,.793,.865),sky);
    float wire=joint((samplePoint.y-.027*samplePoint.x)*8.,.011);
    light*=(1.-.19*wire)*(1.-.32*uRain);
    vec2 room=vec2(p.x-.21*r.x,p.y-.16*r.y);
    float reflection=joint(samplePoint.x*18.,.09)*(1.-smoothstep(.03,.15,abs(r.y-.078)));
    light-=reflection*.078;
    float blinds=joint(room.y*10.,.21)*smoothstep(4.3,6.6,p.y);
    vec3 day=mix(col,light,.25+.44*fres);
    if(kind==2.)day+=blinds*.055;
    float glow=kind==2. ? .155+.41*col.g : .97;
    float shade=kind==4.? .93 : .865+.092*cos(p.x*3.1+p.y*.21);
    if(kind==3.)shade*=.74+.26*smoothstep(.86,3.8,p.y);
    vec3 night=vec3(1.,.861,.627)*glow*shade+.09*light;
    col=mix(day,night,uNight);
  }else{
    vec3 norm=normalize(vN);
    vec2 coord=abs(norm.x)>.7?p.zy:p.xy;
    if(abs(norm.y)>.9)coord=p.xz;
    if(kind==1.){
      vec2 uv=abs(norm.x)>abs(norm.z) ? vec2(p.z,p.y+.26*sign(norm.x)*p.x)
          : vec2(p.x,p.y+.26*sign(norm.z)*p.z);
      vec2 q=uv*vec2(4.44,6.6);
      q.x+=mod(floor(q.y),2.)*.5;
      float tile=texture2D(uNoise,(floor(q)+.5)/256.).b;
      col*=.89+.21*tile-.36*joint(q.y,.06)-.21*joint(q.x,.032)+.14*joint(q.y-.09,.02);
      col*=1.-.19*uRain;
    }else if(kind==7.){
      vec2 q=coord*vec2(2.5,1.667);
      float tile=texture2D(uNoise,(floor(q)+.5)/256.).b;
      float grain=texture2D(uNoise,coord*.31).g-.5;
      col*=.94+tile*.095+grain*.14-.19*max(joint(q.x,.009),joint(q.y,.006));
    }else{
      vec2 q=coord*vec2(.762,2.235);
      q.x+=.53*mod(floor(q.y),2.);
      float brick=texture2D(uNoise,(floor(q)+.5)/256.).r-.5;
      float grain=texture2D(uNoise,coord*.19).g-.5;
      float stain=texture2D(uNoise,coord*vec2(.007,.0019)).b-.5;
      col*=1.+.092*brick+.114*grain+.134*stain;
      if(kind==8.){
        // The narrow grooves follow the modelled leaf and curl profiles.
        float flute=(vT.a-8.)*12.;
        col*=.933+.218*grain-.238*joint(flute,.086)+.11*joint(flute-.21,.083);
      }else if(kind!=6.)col*=1.-.27*max(joint(q.x,.005),joint(q.y,.014))+.116*joint(q.y-.026,.009);
      col*=.76+.24*smoothstep(.15,2.2,p.y);
      if(kind==5.){
        // Concentric tooling on the exposed faces below the sculpted frieze.
        float s=length((fract(q)-vec2(.5,0.))*vec2(1.308,.447));
        float cut=joint(s*18.,.155)*(1.-smoothstep(.39,.455,s));
        col*=(.95-.26*smoothstep(6.,7.75,p.y))*(1.-cut*.103);
      }
    }
    vec3 light=cityLight(vWorld,n);
    // The pair of four-arm lanterns casts amber light on the two pavilions.
    vec2 lamp=vec2(abs(p.x)-11.1,p.y-4.9);
    float falloff=exp(-dot(lamp,lamp)*.053)*smoothstep(0.,5.3,p.z);
    float entrance=(1.-smoothstep(6.7,8.5,abs(p.x)))*(1.-smoothstep(2.4,5.1,p.y));
    if(kind==7.)entrance*=.49*(1.-smoothstep(11.,21.,p.z));
    light+=uNight*(vec3(.98,.51,.14)*falloff+vec3(.64,.64,.67)*entrance);
    col*=light;
  }
  col=cityHaze(col,dist);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
  if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
}`

export function facadeMaterial(mat){
  return new T.ShaderMaterial({
    uniforms:mat.main.uniforms,vertexShader:mat.main.vertexShader,
    // Let the applied metalwork win when a pane and its narrow mullions
    // round to the same depth from several hundred metres away.
    fragmentShader,side:T.DoubleSide,polygonOffset:true,polygonOffsetUnits:1.1
  })
}

// The modern canopy uses the short station name. Each illuminated cube
// carries the red railway monogram on all four vertical faces.
const labels={
  station:[0,0,1024,112,'Karlsruhe Hbf'],
  lockers:[0,120,508,64,'Schließfächer'],
  secondary:[0,192,700,84,'Hauptbahnhof'],
  tracks:[0,284,512,84,'↑   Gleise  1 – 14'],
  counter:[520,122,184,60,'Kartoffelbox'],
  info:[526,288,171,66,'Information'],
  welcome:[0,376,1024,104,'Willkommen in Karlsruhe'],
  mission:[0,490,320,22,'Bahnhofsmission'],
  db:[718,125,296,232]
}

// The advertising strip changes with each exhibition. An undated
// Karlsruhe motif keeps it recognisable without announcing an old event.
function banner(p,x,y,w,h,title){
  p.save()
  p.translate(x,y)
  const color=p.createLinearGradient(0,0,w,0)
  color.addColorStop(0,'#aa2c30')
  color.addColorStop(.24,'#da5540')
  color.addColorStop(.43,'#20457c')
  color.addColorStop(1,'#0e8baa')
  p.fillStyle=color
  p.fillRect(0,0,w,h)
  p.strokeStyle='#ffae73'
  p.lineWidth=2
  for(let i=0;i<16;i++){
    p.beginPath()
    p.moveTo(143,102)
    p.lineTo(3+i*19,3)
    p.stroke()
  }
  p.fillStyle='#742331'
  p.beginPath()
  p.moveTo(85,101)
  p.lineTo(143,16)
  p.lineTo(201,101)
  p.fill()
  p.fillStyle='#f9bf78'
  p.beginPath()
  p.moveTo(85,101)
  p.lineTo(143,16)
  p.lineTo(143,101)
  p.fill()
  p.fillStyle='#faf8e9'
  p.font='600 44px Arial, sans-serif'
  p.fillText(title,562,55,557)
  p.fillRect(849,75,161,10)
  for(let i=0;i<9;i++)p.fillRect(856+i*17,55,9,21)
  p.fillRect(912,35,34,41)
  p.fillRect(906,29,46,6)
  p.fillRect(925,14,7,17)
  p.restore()
}

function makeSigns(){
  return canvas(1024,512,p=>{
    p.textAlign='center'
    p.textBaseline='middle'
    for(const [name,[x,y,w,h,title]] of Object.entries(labels)){
      const db=name==='db'
      p.fillStyle=db?'#f9f7ef':name==='counter'?'#9c3922':'#162543'
      p.fillRect(x,y,w,h)
      if(db){
        p.strokeStyle='#d50621'
        p.lineWidth=16
        p.beginPath()
        p.roundRect(x+27,y+37,w-54,h-74,17)
        p.stroke()
        p.fillStyle='#d50621'
        p.font='900 179px Arial, sans-serif'
        p.fillText('DB',x+w/2,y+h*.54,w-82)
      }else if(name==='welcome'){
        banner(p,x,y,w,h,title)
      }else{
        p.fillStyle='#fffef3'
        p.font='500 '+Math.round(h*(name==='counter'||name==='info'?.451:.627))+'px Arial, sans-serif'
        p.fillText(title,x+w/2,y+h*.535,w*(name==='station'?.345:.86))
      }
    }
  })
}

export class StationLabels extends Batch {
  constructor(){super();this.uv=[]}
  add(key,x,y,z,w,h,angle=0){
    const [u,v,a,b]=labels[key]
    const left=(u+2)/1024,right=(u+a-2)/1024,bottom=1-(v+b-2)/512,top=1-(v+2)/512
    const dx=Math.cos(angle)*w/2,dz=-Math.sin(angle)*w/2
    this.quad([x-dx,y-h/2,z-dz],[x+dx,y-h/2,z+dz],
      [x+dx,y+h/2,z+dz],[x-dx,y+h/2,z-dz],0xffffff)
    this.uv.push(left,bottom,right,bottom,right,top,left,top)
  }
  finish(group){
    if(typeof document==='undefined')return
    const mesh=this.mesh(new T.MeshBasicMaterial({map:makeSigns()}),group)
    mesh.name='Karlsruhe Hbf · Beschilderung'
    mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  }
}
