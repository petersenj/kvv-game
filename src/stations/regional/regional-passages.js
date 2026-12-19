import * as T from 'three'
import { Batch,S } from '../../rendering/geometry.js'

// A station and its underlying street map stream independently. Keep the
// true 3D positions, projected outlines and perspective of every stair. Only
// compress its depth buffer range between the platform lip and the map.
// With z/w = a + b/w the correction is proportional to the distance below
// the opening. The fragment test clips sight lines to that exact opening.
const shared=new WeakMap()
function passageMaterial(mat){
  if(shared.has(mat.main))return shared.get(mat.main)
  const material=new T.ShaderMaterial({
    uniforms:mat.main.uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute vec4 tone,entry,shaft;
      attribute vec2 slope;
      varying vec3 vPoint,vNormal;
      flat varying vec3 vEye;
      flat varying vec2 vSlope;
      flat varying vec4 vEntry,vShaft,vTone;
      void main(){
        vPoint=position;
        vEye=cameraPosition-modelMatrix[3].xyz;
        vNormal=normal;
        vEntry=entry;vShaft=shaft;vTone=tone;vSlope=slope;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        float below=max(0.,shaft.z+dot(position.xz-entry.xy,slope)-position.y);
        float above=vEye.y-shaft.z-dot(vEye.xz-entry.xy,slope);
        gl_Position.z+=projectionMatrix[3].z*.948*below/max(.04,above);
      }`,
    fragmentShader:`
      varying vec3 vPoint,vNormal;
      flat varying vec3 vEye;
      flat varying vec2 vSlope;
      flat varying vec4 vEntry,vShaft,vTone;
      uniform float uSun,uRain,uNight,uLinear,uMirror;
      uniform sampler2D uNoise;
      void main(){
        float above=vEye.y-vShaft.z-dot(vEye.xz-vEntry.xy,vSlope);
        if(uMirror>.5 || above<.04)discard;
        float below=max(0.,vShaft.z+dot(vPoint.xz-vEntry.xy,vSlope)-vPoint.y);
        vec2 mouth=mix(vPoint.xz,vEye.xz,below/(above+below))-vEntry.xy;
        float x=dot(mouth,vec2(-vEntry.w,vEntry.z)),s=dot(mouth,vEntry.zw);
        if(below>.001&&(abs(x)>vShaft.x+.01||s<-.025||s>vShaft.y+.02))discard;
        vec3 n=normalize(vNormal);
        float depth=below/max(.1,vShaft.w);
        vec3 rgb=vTone.rgb;
        if(vTone.w!=7.){
          float rough=texture2D(uNoise,(vPoint.xz+vPoint.y)*.087).g-.5;
          float top=.64+.36*abs(n.y);
          float lamp=.5+.5*cos(dot(vPoint.xz-vEntry.xy,vEntry.zw)*1.79);
          float ambient=mix(.96-uRain*.21,.225,uNight)*exp(-below*.51);
          vec3 warm=vec3(.98,.908,.773)*(.342+.155*lamp)*smoothstep(.064,.52,depth);
          float side=1.-.25*smoothstep(vShaft.x-.31,vShaft.x,abs(x));
          rgb*=top*(.974+rough*.182)*(vec3(.88,.947,1.)*ambient*side+warm);
          if(vTone.w==12. && abs(n.y)<.2){
            vec2 tile=vec2(dot(vPoint.xz-vEntry.xy,vec2(-vEntry.w,vEntry.z)+vEntry.zw)*1.61,
              below*3.22);
            vec2 gap=abs(fract(tile+.5)-.5);
            vec2 antialias=max(vec2(.003),fwidth(tile));
            vec2 seam=1.-smoothstep(vec2(.004),vec2(.004)+antialias,gap);
            rgb*=1.-.204*max(seam.x,seam.y);
          }
          if(vTone.w==4.)rgb+=.13*pow(1.-abs(dot(normalize(vEye-vPoint),n)),3.);
        }
        float mist=1.-exp(-.00118*length(vEye-vPoint));
        rgb=mix(rgb,mix(vec3(.66,.73,.8),vec3(.09,.12,.17),uNight),mist);
        gl_FragColor=vec4(clamp(rgb*uSun,0.,1.),1.);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      }`
  })
  shared.set(mat.main,material)
  mat.shared.add(material)
  return material
}

export class Passages extends Batch {
  constructor(){
    super()
    this.openings=[]
  }
  opening(x,z,dx,dz,half,length,y,drop,slope=[0,0]){
    this.openings.push({start:this.p.length/3,entry:[x,z,dx,dz],shaft:[half,length,y,drop],slope})
  }
  finish(root,mat){
    if(!this.p.length)return
    const mesh=this.mesh(passageMaterial(mat),root)
    const n=this.p.length/3,entry=new Float32Array(n*4),shaft=new Float32Array(n*4),slope=new Float32Array(n*2)
    for(const [j,q] of this.openings.entries()){
      const end=this.openings[j+1]?.start??n
      for(let i=q.start;i<end;i++){entry.set(q.entry,i*4);shaft.set(q.shaft,i*4);slope.set(q.slope,i*2)}
    }
    mesh.geometry.setAttribute('entry',new T.BufferAttribute(entry,4))
    mesh.geometry.setAttribute('shaft',new T.BufferAttribute(shaft,4))
    mesh.geometry.setAttribute('slope',new T.BufferAttribute(slope,2))
    mesh.name='Treppen und Fußgängerunterführungen'
    mesh.renderOrder=982
  }
}

// x,z at the head of the stairs, u,v at the lower end. Right and left
// handrails follow the actual gradient and flatten over the landing.
export function flight(recess,frame,y,[x,z,u,v,width,steps,flags],detail={},slope){
  const {at,box,length,dx,dz}=frame,half=width*.5
  const escalator=flags&1,center=flags&2
  const mid=detail.split||Math.floor(steps/2)
  const landing=!escalator&&steps>18?Math.min(detail.landing||1.46,length*.187):0
  const tail=Math.min(1.16,length*.094)
  const tread=(length-landing-tail)/steps
  const drop=Math.min(5.85,.172*steps,length*.63),rise=drop/steps
  const low=y-drop,side=half-.062,end=length+2.6
  const wall=0x9ca6aa,rail=0xc0c7ca
  recess.opening?.(x,z,dx,dz,half,length,y,drop,slope)
  const quad=(a,b,c,d,colour,m=S.concrete)=>recess.quad(a,b,c,d,colour,m)
  const treadAt=(s,t,h,color,m=S.concrete)=>quad(at(-side,h,s),at(side,h,s),at(side,h,t),at(-side,h,t),color,m)
  const face=(s,h,top,color)=>quad(at(-side,h,s),at(side,h,s),at(side,top,s),at(-side,top,s),color)
  for(let i=0;i<steps;i++){
    const start=tread*i+(i>=mid?landing:0),finish=start+tread
    const h=y-rise*(i+1),lip=Math.min(.047,tread*.31)
    face(start,h,h+rise,escalator?0x2a343a:0x626e76)
    treadAt(start,start+lip,h,escalator?0xffc526:0xf5f2dd)
    treadAt(start+lip,finish,h,escalator?0x717c82:0xb6b8b2,escalator?S.steel:S.concrete)
    if(i===mid-1 && landing)treadAt(finish,finish+landing,h,0x939fa1)
  }
  // The foot of a flight opens into a lit transverse passage. The opaque
  // lintel conceals its ceiling from above without closing the entrance.
  treadAt(length-tail,length,low,0x948f88)
  const across=half+4.25
  quad(at(-across,low,length),at(across,low,length),at(across,low,end),at(-across,low,end),0xadb3af)
  quad(at(-across,low,end),at(across,low,end),at(across,low+2.8,end),at(-across,low+2.8,end),0xb3bfc1)
  const clearance=Math.min(drop-.095,2.52)
  if(clearance>.13){
    face(length,low+clearance,y+.002,0x8e9da1)
    box(recess,0,low+clearance-.035,length+.084,width-.106,.087,.154,0x2d4556,S.steel)
    box(recess,0,low+clearance-.081,length+.055,width*.773,.036,.093,0xfff0ce,S.light)
    box(recess,0,low+clearance+.044,length+1.3,across*2,.08,2.6,0x68777b)
    box(recess,0,low+clearance*.61,end-.023,across*2,.188,.041,0x1b4777,S.paint)
    box(recess,0,low+.137,end-.026,across*2,.274,.047,0x52636c,S.steel)
    for(const offset of [.28,.34,.4,.46,.52])box(recess,0,low+.009,length+offset,
      across*2,.016,.034,0xe9e5d7,S.bright)
    for(const d of [-1,1]){
      box(recess,d*across,low+clearance*.5,length+1.3,.09,clearance,2.6,0x354651)
      box(recess,d*(half+1.04),low+clearance-.068,length+1.21,.196,.06,1.94,0xffefcf,S.light)
    }
  }
  for(const d of [-1,1]){
    const wallAt=(s,h,a=0)=>{
      const p=at(d*(side-a),h,s)
      if(slope&&h>y-.45)p[1]+=(p[0]-x)*slope[0]+(p[2]-z)*slope[1]
      return p
    }
    quad(wallAt(0,low),wallAt(0,y),wallAt(length,y),wallAt(length,low),wall)
    for(const h of [.23,.37]){
      const left=Math.max(0,(mid*tread+landing)*.16)
      const stripe=(s,t)=>quad(wallAt(s,y-h,.004),wallAt(t,y-h,.004),
        wallAt(t,y-h-.032,.004),wallAt(s,y-h-.032,.004),0x526d7d,S.steel)
      if(drop>h)stripe(left,length)
    }
    for(let s=1.33;s<length-.52;s+=3.48){
      const h=y-drop*s/length+.42
      if(h>=y)continue
      box(recess,d*(side-.038),h,s,.056,.129,.39,0x2d3f4a,S.steel)
      box(recess,d*(side-.071),h,s,.015,.087,.33,0xffefcf,S.light)
    }
  }
  const route=[[-.36,y],[.01,y],[mid*tread,y-mid*rise]]
  if(landing)route.push([mid*tread+landing,y-mid*rise])
  route.push([length-tail,low],[length,low])
  for(const a of center?[0,-half+.145,half-.145]:[-half+.145,half-.145]){
    for(let i=1;i<route.length;i++){
      const [s,h]=route[i-1],[t,k]=route[i]
      const atRail=(v,r)=>at(a,r+.89,v)
      recess.bar(atRail(s,h),atRail(t,k),escalator?.056:.038,escalator?0x1a2328:rail,escalator?S.rubber:S.steel,6)
      const n=Math.max(1,Math.ceil((t-s)/1.53))
      for(let j=0;j<n;j++){
        const f=j/n,along=s+(t-s)*f,H=h+(k-h)*f
        if(along<-.01&&a)continue
        recess.bar(at(a,H-.104,along),at(a,H+.886,along),.024,rail,S.steel,4)
      }
    }
    if(a)recess.bar(at(a,y+.89,-.36),at(a,y+.53,-.36),.036,rail,S.steel,5)
  }
}
