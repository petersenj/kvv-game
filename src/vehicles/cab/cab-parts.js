import * as T from 'three'
import { Batch } from '../../rendering/geometry.js'

// Cab surfaces use local coordinates. The highlights should stay on a lever or
// a window jamb when the tram goes around a bend or the driver looks sideways.
export const rubber=1, powder=2, enamel=3, steel=4, lit=5,
  doors=6, ready=7, automatic=8, emergency=9, rain=10, braking=11, leftLamp=12, rightLamp=13, hazardLamp=14
export const ink=0x141b21, seal=0x0b1014, trim=0x3e494f, alloy=0x839295

export function cabMaterial(mat,group) {
  const {uNoise,uHall,uSun,uLinear={value:0},uNight={value:0}}=mat.uniforms
  const uniforms={
    uNoise,uHall,uSun,uLinear,uNight,
    uToCab:{value:new T.Matrix3()}, uEye:{value:new T.Vector3()},
    uState:{value:new T.Vector4()}, uBrake:{value:0},uTurn:{value:0},uDeskLamp:{value:0}
  }
  const material=new T.ShaderMaterial({
    side:T.DoubleSide, uniforms,
    vertexShader:/* glsl */`
      attribute vec4 tone;
      uniform mat3 uToCab;
      uniform vec3 uEye;
      varying vec3 vP,vN,vEye;
      varying vec4 vColor;
      void main(){
        vec4 q=modelMatrix*vec4(position,1.);
        vColor=tone;
        vP=uToCab*(q.xyz-uEye);
        vEye=uToCab*(cameraPosition-q.xyz);
        vN=uToCab*mat3(modelMatrix)*normal;
        // Match the model-view path taken by the screen and dial decals.
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
      }`,
    fragmentShader:/* glsl */`
      uniform float uSun,uHall,uLinear,uNight,uBrake,uTurn,uDeskLamp;
      uniform vec4 uState;
      uniform sampler2D uNoise;
      varying vec3 vP,vN,vEye;
      varying vec4 vColor;
      void main() {
        vec3 p=vP;
        vec3 v=normalize(vEye), n=normalize(vN);
        n*=dot(v,n)<0.?-1.:1.;
        vec3 r=reflect(-v,n);
        float m=floor(vColor.w+.5);
        float day=uSun*(1.-uNight);
        float light=max(day,uHall);
        float rim=pow(1.-abs(dot(v,n)),3.);
        vec3 base=vColor.rgb;
        float windowLight=max(0.,dot(n,normalize(vec3(.12,.77,-.65))));
        float sideLight=max(0.,sign(p.x)*n.x);
        float wrap=.64+.43*windowLight+.15*sideLight+.15*n.y;
        float falloff=.91+.09*smoothstep(-.85,.02,p.y);
        float occlusion=1.-.24*smoothstep(1.02,1.35,abs(p.x));
        // Indirect light from the instrument panel, the platform and the sky.
        vec3 ambient=mix(vec3(.44,.55,.69),vec3(.99,1.,1.02),light);
        ambient*=mix(vec3(1.),vec3(1.05,1.,.945),day);
        vec3 a=abs(n);
        vec2 uv=a.y>a.x && a.y>a.z?p.xz:(a.x>a.z?p.zy:p.xy);
        float grain=texture2D(uNoise,uv*2.35).r-.5;
        float roughness=m==1.? .03:m==3.? .45:m==4.?1.:.14;
        // A broad reflection from the windscreen and two thinner light strips.
        float sheen=pow(max(0.,dot(r,normalize(vec3(.24,.57,-.8)))),9.);
        float strip=pow(max(0.,1.-abs(r.y-.65)),28.);
        float edge=pow(max(0.,1.-abs(abs(r.x)-.6)),17.);
        float spec=roughness*(.35*sheen+.45*strip+.20*edge+.37*rim);
        vec3 result=(base*wrap*falloff*occlusion+spec*vec3(.90,.95,1.)+.04*rim)*ambient;
        result+=grain*(m==2.?.046:.022)*(.6+.4*light);
        result+=vec3(.011,.026,.034)*smoothstep(.0,.38,-p.y)*(1.-light);
        result+=uDeskLamp*vec3(.48,.391,.29)*base*(1.-smoothstep(.35,1.08,length(p.xz-vec2(0.,-.83))));
        if(m>=5.){
          float on=m==5.?1.:m==6.?uState.x:m==7.?1.-uState.x:
                   m==8.?uState.y:m==9.?uState.z:m==10.?uState.w:
                   m==12.?max(step(uTurn,-.5),step(1.5,uTurn)):m==13.?step(.5,uTurn):
                   m==14.?step(1.5,uTurn):uBrake;
          result=mix(result*.39,base*(.96+.12*n.y),on);
        }
        gl_FragColor=vec4(result,1.);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      }`
  })
  const rotation=new T.Matrix4()
  function update(sim){
    group.getWorldPosition(uniforms.uEye.value)
    rotation.makeRotationFromQuaternion(group.quaternion)
    uniforms.uToCab.value.setFromMatrix4(rotation).transpose()
    uniforms.uState.value.set(+(sim.doors>0), +!!sim.auto,+!!sim.emergency,+(sim.wiper?sim.wiper>0:!!sim.rain))
    uniforms.uTurn.value=sim.turnLit||0
    uniforms.uDeskLamp.value=+!!sim.deskLamp
    uniforms.uBrake.value=+(sim.acc<-.22 || !sim.speed)
  }
  return {material,update}
}

export function mount(parent,x,y,z,pitch=0,yaw=0) {
  const g=new T.Group()
  g.position.set(x,y,z)
  g.rotation.set(pitch,yaw,0,'YXZ')
  parent.add(g)
  return g
}

// All four corners have the same number of vertices. Even a square outer
// ring can be joined to a rounded seal without leaving triangular openings.
export function outline(x,y,w,h,r,segments=5){
  const pts=[]
  for(let i=0;i<4;i++){
    const cx=x+(i===0||i===3?1:-1)*(w*.5-r)
    const cy=y+(i<2?1:-1)*(h*.5-r)
    for(let j=0;j<=segments;j++){
      const a=(i+j/segments)*Math.PI/2
      pts.push([cx+r*Math.cos(a),cy+r*Math.sin(a)])
    }
  }
  return pts
}

// The control faces and screen surrounds have an inset lip and a radiused
// front edge. Their flat caps have independent normals to keep the edge crisp.
export class Parts extends Batch {
  bezel(x,y,z,w,h,d,r,color,m=powder,bevel=Math.min(.004,d*.4,r*.65)) {
    const ring=(depth,inset)=>outline(x,y,w-2*inset,h-2*inset,r-inset,r>.013?5:3)
      .map(([u,v])=>[u,v,z+depth])
    const front=ring(d,bevel)
    this.loft([ring(0,0),ring(d-bevel,0),ring(d-.29*bevel,.29*bevel),front],color,m)
    this.fan(front,color,m)
  }
  stud(x,y,z,r=.0045){
    this.bar([x,y,z],[x,y,z+.001],r*1.35,seal,rubber,10)
    this.bar([x,y,z+.001],[x,y,z+.0022],r,alloy,steel,10)
    this.box(x,y,z+.0024,r*1.56,r*.4,.0005,ink,rubber)
  }
  studs(x,y,z,w,h,r){
    for(const d of [-1,1]) for(const e of [-1,1])this.stud(x+d*w*.5,y+e*h*.5,z,r)
  }
  // Turned component. The profile is a sequence of axial offsets and radii.
  turn(x,y,z,profile,color,m=powder,steps=32) {
    const rings=profile.map(([t,r])=>Array.from({length:steps},(_,i)=>{
      const a=i/steps*Math.PI*2
      return [x+r*Math.cos(a),y+r*Math.sin(a),z+t]
    }))
    this.loft(rings,color,m)
    this.fan(rings.at(-1),color,m)
  }
}
