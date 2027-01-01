import * as T from 'three'
import { createShadows } from './lens-shadows.js'
import { createLamps } from './lens-lamps.js'
import { renderClipped,warmClipped } from './clipping.js'
import { lineTunnelMouth } from '../world/tunnels/line-tunnels-path.js'
import { tunnelEnvelope } from '../world/tunnels/line-tunnels-grade.js'

// One triangle per image pass, no central diagonal and no second scene traversal.
const screenVertex = /* glsl */ `
varying vec2 vUV;
void main(){
  vUV=position.xy*.5+.5;
  gl_Position=vec4(position.xy,1.,1.);
}`

// The sky is rendered at the far plane, so it only shades uncovered pixels.
const skyFragment = /* glsl */ `
varying vec2 vUV;
uniform mat3 orientation;
uniform vec2 projection;
uniform sampler2D noiseMap;
uniform float night,rain,skyExposure,time,trackBase;
uniform vec3 sunlight;
float cloudNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  return texture2D(noiseMap,(i+f*f*(3.-2.*f)+.5)/256.).r;
}
float cloudShape(vec2 p){
  mat2 rotate=mat2(.8,.6,-.6,.8);
  float density=.526*cloudNoise(p);
  p=rotate*p*2.08;
  density+=.248*cloudNoise(p);
  p=rotate*p*2.17;
  density+=.128*cloudNoise(p);
  p=rotate*p*2.07;
  density+=.068*cloudNoise(p);
  return density+.03*cloudNoise(rotate*p*2.21);
}
void main(){
  vec3 r=normalize(orientation*vec3((vUV*2.-1.)*projection,-1.));
  float h=max(.001,r.y);
  float glare=max(0.,dot(r,sunlight));
  float zenith=pow(1.-exp(-h*3.93),.8);
  vec3 sky=mix(vec3(.891,.912,.926),vec3(.215,.462,.752),zenith);
  sky+=vec3(.283,.224,.146)*pow(glare,5.);
  sky+=vec3(1.,.945,.862)*(.64*pow(glare,76.)+3.7*pow(glare,1140.));
  vec3 overcast=mix(vec3(.833,.865,.889),vec3(.329,.393,.49),sqrt(h));
  sky=mix(sky,overcast,rain);
  vec3 midnight=mix(vec3(.232,.213,.277),vec3(.015,.033,.081),sqrt(zenith));
  sky=mix(sky,midnight,night);
  vec2 p=r.xz/(h+.112)*vec2(2.81,2.127)+vec2(.0041,.0026)*time;
  float n=cloudShape(p);
  float clouds=smoothstep(.493-rain*.256,.709-rain*.153,n)*smoothstep(.008,.142,h);
  float shade=cloudNoise(p+sunlight.xz*.248);
  float scatter=clamp(.65+n-shade*.79-.347*smoothstep(.52,.81,n),0.,1.);
  vec3 mist=mix(vec3(.649,.712,.78),vec3(1.,.992,.951),scatter+.189*glare);
  mist=mix(mist,vec3(.601,.663,.744)-.246*(n-.55),rain);
  mist=mix(mist,midnight+vec3(.061,.049,.043)*(.88+shade),night);
  sky=mix(sky,mist,clouds);
  // Match the horizon to the track's 11.5 m surface datum. Rays below it
  // meet terrain, or the dark bore on the way down into the tunnel.
  float height=cameraPosition.y-trackBase+245.*r.y;
  float ridge=1.6*cloudNoise(r.xz*4.)+.64*cloudNoise(r.xz*22.);
  vec3 dark=vec3(.042,.069,.113);
  vec3 earth=vec3(.34,.354,.301)*mix(1.,.17,night);
  earth=mix(dark,earth,smoothstep(8.,13.4,cameraPosition.y-trackBase));
  earth=mix(earth,mist*.66,smoothstep(8.,13.,height));
  sky=mix(earth,sky,smoothstep(10.41+ridge,12.76+ridge,height));
  sky=mix(dark,sky,smoothstep(.005,.32,skyExposure));
  gl_FragColor=vec4(sky,1.);
  #ifdef LINEAR_IMAGE
    gl_FragColor=sRGBTransferEOTF(gl_FragColor);
  #endif
}`

// Pre-filter lamps at quarter size. The mip chain describes successively
// broader scatter. The image pass never needs a full-screen blur kernel.
const scatterFragment = /* glsl */ `
varying vec2 vUV;
uniform sampler2D frame;
uniform vec2 texel;
uniform float night,exterior;
void main(){
  vec3 c=vec3(0.);
  float low=mix(.585,.286,night*exterior);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec3 tap=texture2D(frame,vUV+vec2(float(x),float(y))*1.42*texel).rgb;
    float energy=dot(tap,vec3(.26,.64,.10));
    c+=tap*smoothstep(low,.962,energy);
  }
  gl_FragColor=vec4(c/9.,1.);
}`

const aoFragment = /* glsl */ `
varying vec2 vUV;
uniform sampler2D depthMap;
uniform float nearPlane,farPlane,scale;
uniform vec2 texel;
// Reconstruct eye-space distance to make contact shadows metre-scaled.
float linearDepth(vec2 uv) {
  float depth=texture2D(depthMap,uv).r;
  return nearPlane*farPlane/(farPlane-depth*(farPlane-nearPlane));
}
float blocked(float dz,float radius){
  return clamp(dz/radius,-1.,1.)*(1.-smoothstep(.9,4.1,abs(dz)/radius));
}
// This pass has half the resolution, so vUV lies on the border between depth
// texels. Start from a texel centre and move by whole texels. Otherwise
// opposite samples round unevenly and draw lines and dots on open slopes.
vec2 centre(){return (floor(vUV/texel+.25)+.5)*texel;}
float horizon(vec2 uv,vec2 delta,float z,float radius) {
  delta=floor(delta/texel+.5)*texel;
  float a=linearDepth(uv+delta);
  float b=linearDepth(uv-delta);
  // Opposite samples cancel on a plane, even if viewed at a grazing angle.
  // Allow for the steps of the 24-bit depth buffer, about 5 mm at 60 m.
  // They would otherwise draw lines and dots across open ground.
  float grain=3.*z*z/(nearPlane*16777216.);
  return max(0.,blocked(z-a,radius)+blocked(z-b,radius)-.033-grain/radius);
}
float occlusion(vec2 uv,float z) {
  float noise=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float r=clamp(.145*scale/z,1.7,14.)*(.72+.57*noise);
  vec2 rot=vec2(cos(noise*6.283),sin(noise*6.283));
  mat2 circle=mat2(rot,vec2(-rot.y,rot.x));
  float radius=r*z/scale;
  vec2 axis=texel*r;
  float a=horizon(uv,axis*(circle*vec2(.34,.08)),z,radius*.32)
         +horizon(uv,axis*(circle*vec2(-.084,.483)),z,radius*.46)
         +horizon(uv,axis*(circle*vec2(.471,.621)),z,radius*.74)
         +horizon(uv,axis*(circle*vec2(-.81,.591)),z,radius)
         +horizon(uv,axis*(circle*vec2(.22,-1.423)),z,radius*1.43);
  return 1.-min(.47,a*.083);
}
void main() {
  vec2 uv=centre();
  float z=linearDepth(uv);
  float occluded=z<75.?occlusion(uv,z):1.;
  gl_FragColor=vec4(occluded,0.,0.,1.);
}`

const composeFragment=/* glsl */ `
varying vec2 vUV;
uniform sampler2D frame,ambientMap,scatter,noiseMap,depthMap,cabMap;
uniform float cabReflection;
uniform float nearPlane,farPlane,night,rain,exterior,time;
uniform vec2 texel;
uniform mat3 toPane;
uniform vec3 paneEye;
uniform vec2 projection;
uniform float wipePhase;
uniform vec4 salonGate;
// Invert the motion of the real parallelogram wipers in cab-shell.js.
// The returned time is the age since either pass of the blade last cleared p.
float dryAge(vec2 p){
  float k=(abs(p.x)-.420-.205*(p.y+.443))/.785;
  float angle=acos(clamp(k,-1.,1.))-.2022;
  float offset=p.y+.443-.769*sin(angle);
  if(angle<.542 || angle>1.91 || abs(offset)>.377)return 2.5;
  float pass=acos(1.-2.*clamp((angle-.542)/1.368,0.,1.))*.159155;
  return 1.83*min(fract(wipePhase-pass),fract(wipePhase+pass));
}
// Droplet displacement (xy), opacity (z), specular rim (w). Each cell has
// an independent delay after a wipe, so moisture reforms gradually.
vec4 beads(vec2 p,float size,float age,float fall){
  vec2 q=p/size;
  q.y+=fall;
  vec4 random=textureLod(noiseMap,(floor(q)+.5)/256.,0.);
  vec2 center=.18+.64*random.xy;
  vec2 d=(fract(q)-center)/(.047+.124*random.w);
  d.x*=1.14;
  d.y*=.82;
  float dist=length(d);
  float aa=clamp(2.8*texel.y/size,.02,.47);
  float amount=(1.-smoothstep(.88-aa,1.+aa,dist))*smoothstep(.02+random.z*1.77,.16+random.z*1.77,age);
  float glint=smoothstep(.22,.91,d.y-.37*d.x);
  return vec4(d,1.,glint)*amount;
}
vec3 windscreen(vec3 color,float z){
  vec3 ray=toPane*vec3((vUV*2.-1.)*projection,-1.);
  if(ray.z>-.002)return color;
  float depth=-paneEye.z/ray.z;
  if(z<depth+.014)return color;
  vec2 p=paneEye.xy+ray.xy*depth;
  if(abs(p.x)>1.23||abs(p.y-.163)>.625)return color;
  if(cabReflection>.5){
    // Both layers of the laminated pane reflect the real dashboard. The
    // weaker, offset ghost at the inner surface widens at grazing angles.
    float grazing=1.+normalize(ray).z;
    float fresnel=.073+.296*grazing*grazing;
    vec2 uv=vec2(1.-vUV.x,vUV.y);
    vec3 image=textureLod(cabMap,uv,.42).rgb;
    image=mix(image,textureLod(cabMap,uv+vec2(.00067,.0029),.94).rgb,.21);
    color=color*vec3(.984,.995,.991)+image*fresnel*vec3(.854,.976,1.);
  }
  if(rain*exterior<.002)return color;
  float age=dryAge(p);
  vec4 drop=beads(p,.041,age,0.)+beads(p+vec2(.34,.71),.022,age,.0)*.56
         +beads(p+vec2(.48,.12),.068,age,time*.82)*.62;
  vec2 refraction=drop.xy*vec2(.0063,.0108);
  vec3 shifted=sRGBTransferOETF(texture2D(frame,vUV+refraction)).rgb;
  vec3 tint=vec3(.69,.86,1.);
  float alpha=rain*exterior;
  vec3 distorted=mix(color,shifted,clamp(drop.z*.68,0.,1.));
  distorted*=1.-drop.z*.209;
  distorted+=tint*(drop.w*.512+max(0.,-.157*drop.y));
  return mix(color,distorted,alpha);
}
void main(){
  vec3 c=texture2D(frame,vUV).rgb;
  #ifdef RAIN_ONLY
  c=sRGBTransferOETF(vec4(c,1.)).rgb;
  #else
  // Enhance subtle texture detail, leaving high-contrast edges alone.
  vec2 offset=vec2(texel.x,0.);
  vec3 local=.25*(texture2D(frame,vUV+offset).rgb+texture2D(frame,vUV-offset).rgb+
      texture2D(frame,vUV+offset.yx).rgb+texture2D(frame,vUV-offset.yx).rgb);
  vec3 detail=c-local;
  c=max(vec3(.0),c+detail*.29*(1.-smoothstep(.035,.18,length(detail))));
  vec2 d=1.0/vec2(textureSize(ambientMap,0))*.76;
  float ao=texture2D(ambientMap,vUV).r*.44
     +.14*(texture2D(ambientMap,vUV+d).r+texture2D(ambientMap,vUV-d).r+
      texture2D(ambientMap,vUV+vec2(d.x,-d.y)).r+texture2D(ambientMap,vUV-vec2(d.x,-d.y)).r);
  c*=ao*ao;
  vec3 halo=.31*textureLod(scatter,vUV,.28).rgb
      +.36*textureLod(scatter,vUV,1.42).rgb
      +.24*textureLod(scatter,vUV,2.77).rgb
      +.09*textureLod(scatter,vUV,3.8).rgb;
  c+=halo*mix(.218,mix(.125,.549,night),exterior);
  c=sRGBTransferOETF(vec4(c,1.)).rgb;
  // Soft S curve with an offset black point and a small blue shadow tint.
  c=mix(c,c*c*(3.-2.*c),.139);
  c+=max(0.,1.-c.g*2.7)*vec3(.007,.015,.021);
  vec2 lens=vUV*2.-1.;
  c*=1.-.058*smoothstep(.42,1.98,dot(lens,lens));
  c+=(texture2D(noiseMap,gl_FragCoord.xy/256.).b-.5)*.006;
  #endif
  if(wipePhase>=0. || rain*exterior>.002) {
    float depth=texture2D(depthMap,vUV).r;
    float z=nearPlane*farPlane/(farPlane-depth*(farPlane-nearPlane));
    if(wipePhase>=0.)c=windscreen(c,z);
    if(rain*exterior>.002){
      // In the passenger view a distant seat is still inside the car.
      // Begin the rain curtain beyond the nearest side window or open door.
      float outside=smoothstep(1.7,4.8,z);
      if(salonGate.w<2.){
        float side=dot(salonGate.xyz,vec3((vUV*2.-1.)*projection,-1.));
        float pane=(1.31-sign(side)*salonGate.w)/max(.001,abs(side));
        outside=smoothstep(.04,3.8,z-pane)*(1.-smoothstep(7.,11.,pane));
      }
      vec2 p=gl_FragCoord.xy*vec2(.347,.019);
      p.x+=p.y*1.08;
      float drops=texture2D(noiseMap,(p+vec2(.0,time*28.))/256.).r;
      float small=texture2D(noiseMap,(p*1.83+vec2(23.,time*43.))/256.).g;
      c+=vec3(.89,.94,1.)*rain*exterior*outside
        *(.105*smoothstep(.802,1.,drops)+.059*smoothstep(.836,1.,small));
    }
  }
  gl_FragColor=vec4(c,1.);
}`

function triangle(fragmentShader, uniforms, defines={}) {
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const material=new T.ShaderMaterial({
    vertexShader:screenVertex,fragmentShader,uniforms,defines,depthWrite:false,depthTest:false
  })
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false
  return mesh
}
const offset=new T.Vector3()
// A crowd spread over a wide area provides the distance to its nearest member.
// Other objects are measured from the centre of their bounds.
export function beyondReflection(o,head){
  const {reflectionRange,reflectionDistance}=o.userData
  if(reflectionDistance)return reflectionDistance(o.worldToLocal(offset.copy(head)))>reflectionRange
  const sphere=o.isInstancedMesh&&o.boundingSphere?o.boundingSphere:
    o.geometry.boundingSphere||(o.geometry.computeBoundingSphere(),o.geometry.boundingSphere)
  return offset.copy(sphere.center).applyMatrix4(o.matrixWorld).sub(head).setY(0).length()>reflectionRange
}
// The mirror image is stored in screen space. It still fits one frame later
// unless the view turned by about a pixel or moved by a few millimetres.
export const steady=(a,b)=>a.elements.every((v,i)=>Math.abs(v-b.elements[i])<(i<12?.001:.004))

export function createLens(){
  const view=new T.Camera()
  const u={
    ambientMap:{value:null},frame:{value:null},noiseMap:{value:null},depthMap:{value:null},scatter:{value:null},
    texel:{value:new T.Vector2()},nearPlane:{value:0},farPlane:{value:0},scale:{value:0},
    projection:{value:new T.Vector2()},orientation:{value:new T.Matrix3()},
    toPane:{value:new T.Matrix3()},paneEye:{value:new T.Vector3()},wipePhase:{value:-1},
    salonGate:{value:new T.Vector4(0,0,0,3)},
    cabMap:{value:null},cabReflection:{value:0},
    night:{value:0},rain:{value:0},exterior:{value:0},skyExposure:{value:0},time:{value:0},trackBase:{value:0},
    sunlight:{value:new T.Vector3()}
  }
  const sky=triangle(skyFragment,u,{LINEAR_IMAGE:1}), simpleSky=triangle(skyFragment,u)
  for(const s of [sky,simpleSky]){s.material.depthTest=true;s.renderOrder=980}
  const scatter=triangle(scatterFragment,u),compose=triangle(composeFragment,u)
  const rainOnly=triangle(composeFragment,u,{RAIN_ONLY:1})
  const ambient=triangle(aoFragment,u)
  const ao=new T.WebGLRenderTarget(1,1,{depthBuffer:false,format:T.RedFormat})
  const frame=new T.WebGLRenderTarget(1,1,{
    colorSpace:T.SRGBColorSpace,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    samples:4
  })
  const light=new T.WebGLRenderTarget(1,1,{
    depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const shadows=createShadows(),lamps=createLamps()
  const cameraToPane=new T.Matrix4()
  const pane=new T.Matrix4().makeRotationX(Math.atan(.13)).setPosition(0,0,-1.62)
  const cabMap=new T.WebGLRenderTarget(1,1,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const mirrorCamera=new T.PerspectiveCamera()
  const reflectPane=new T.Matrix4().makeScale(1,1,-1)
  const flipView=new T.Matrix4().makeScale(-1,1,1)
  const acrossCar=new T.Matrix4(),cameraToCar=new T.Matrix4()
  // Two overlapping wide-angle views cover the front and platform-side
  // glazing. Their resolutions match the area occupied by the windows.
  const ahead=new T.PerspectiveCamera(116,2,.48,460)
  const target=new T.Vector3(),right=new T.Vector3()
  const aheadMap=new T.WebGLRenderTarget(512,288,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const sideMap=new T.WebGLRenderTarget(512,288,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  // Both views only store directions, so a picture from the previous frame
  // still fits. Alternate between them unless the surroundings have changed.
  const captured=new T.Vector3(),eye=new T.Vector3()
  let capturedKey,nextSide=false
  // The salon mirrors take turns as well while the passenger looks ahead.
  const salonView=[null,null]
  let salonCar,salonKey,salonSide=0
  function reflectScenery(renderer,scene,camera,uniforms){
    salonCar=null
    eye.copy(uniforms.uHead.value).sub(scene.position)
    const key=[u.night.value,u.rain.value,uniforms.uPhoto.value,scene.children[0]?.id].join()
    const both=key!==capturedKey||captured.distanceToSquared(eye)>400
    capturedKey=key;captured.copy(eye)
    // Distant people and ground cover are smaller than a pixel in here.
    const omitted=[]
    scene.updateMatrixWorld()
    scene.traverseVisible(o=>{
      if(o.userData.reflectionRange&&beyondReflection(o,uniforms.uHead.value))omitted.push(o)
    })
    for(const o of omitted)o.visible=false
    const scale=ahead.projectionMatrix.elements[5]
    u.projection.value.set(ahead.aspect/scale,1/scale)
    if(u.exterior.value>.005)scene.add(simpleSky)
    const mirror=uniforms.uFade.value
    uniforms.uFade.value=0
    const forward=uniforms.uForward.value
    right.set(-forward.z,0,forward.x).normalize()
    function capture(map,projection,side){
      ahead.position.copy(uniforms.uHead.value).addScaledVector(forward,side?-1.4:.45)
      ahead.position.y+=1.17
      if(side)ahead.position.addScaledVector(right,1.56)
      target.copy(ahead.position).addScaledVector(forward,side?-1:1)
      if(side)target.addScaledVector(right,.84)
      ahead.lookAt(target)
      ahead.updateMatrixWorld()
      u.orientation.value.setFromMatrix4(ahead.matrixWorld)
      renderer.setRenderTarget(map)
      renderer.render(scene,ahead)
      projection.multiplyMatrices(ahead.projectionMatrix,ahead.matrixWorldInverse)
    }
    if(both||!nextSide)capture(aheadMap,uniforms.uViewProjection.value,false)
    if(both||nextSide)capture(sideMap,uniforms.uSideProjection.value,true)
    nextSide=!nextSide
    for(const o of omitted)o.visible=true
    renderer.setRenderTarget(null)
    simpleSky.removeFromParent()
    uniforms.uFade.value=mirror
    u.orientation.value.setFromMatrix4(camera.matrixWorld)
    const original=camera.projectionMatrix.elements[5]
    u.projection.value.set(camera.aspect/original,1/original)
    uniforms.uViewAhead.value=aheadMap.texture
    uniforms.uViewSide.value=sideMap.texture
    uniforms.uViewBlend.value=.59+.41*u.exterior.value
  }
  function reflectCab(renderer,camera,cab,width,height){
    const ratio=Math.min(512/width,384/height,.38)
    cabMap.setSize(Math.ceil(width*ratio),Math.ceil(height*ratio))
    mirrorCamera.copy(camera,false)
    // A mirror in pane coordinates, followed by a horizontal flip, preserves
    // camera handedness and the normal front-face culling rules.
    mirrorCamera.matrix.copy(cab.matrixWorld).multiply(pane)
      .multiply(reflectPane).multiply(cameraToPane).multiply(flipView)
    mirrorCamera.matrix.decompose(mirrorCamera.position,mirrorCamera.quaternion,mirrorCamera.scale)
    mirrorCamera.updateMatrixWorld()
    renderer.setRenderTarget(cabMap)
    renderer.render(cab,mirrorCamera)
    renderer.setRenderTarget(null)
    u.cabReflection.value=1
    u.cabMap.value=cabMap.texture
  }
  // Reuse the two small exterior probes for the interior view. Only the
  // carriage group is rendered, with the wall nearest the virtual eye clipped.
  function reflectSalon(renderer,camera,car,uniforms){
    capturedKey=null
    right.setFromMatrixColumn(car.matrixWorld,0).normalize()
    target.setFromMatrixPosition(car.matrixWorld)
    uniforms.uSalonPlane.value.set(right.x,right.y,right.z,-right.dot(target))
    mirrorCamera.copy(camera,false)
    function capture(side,map){
      acrossCar.makeScale(-1,1,1).setPosition(2.612*side,0,0)
      mirrorCamera.matrix.copy(car.matrixWorld).multiply(acrossCar)
        .multiply(cameraToCar).multiply(flipView)
      mirrorCamera.matrix.decompose(mirrorCamera.position,mirrorCamera.quaternion,mirrorCamera.scale)
      mirrorCamera.updateMatrixWorld()
      uniforms.uSalonClip.value=side
      renderer.setRenderTarget(map)
      renderClipped(renderer,car.parent,mirrorCamera)
    }
    const key=[u.night.value,u.rain.value,camera.zoom,camera.aspect,camera.fov].join()
    const fresh=car===salonCar&&key===salonKey
    salonCar=car;salonKey=key
    salonSide=1-salonSide
    try {
      for(const [i,side,map] of [[0,1,aheadMap],[1,-1,sideMap]]){
        if(fresh&&i!==salonSide&&steady(salonView[i],cameraToCar))continue
        salonView[i]=cameraToCar.clone()
        capture(side,map)
      }
    } finally {
      renderer.setRenderTarget(null)
      uniforms.uSalonClip.value=0
    }
    uniforms.uViewAhead.value=aheadMap.texture
    uniforms.uViewSide.value=sideMap.texture
    uniforms.uViewBlend.value=-1
  }
  function isProcessed(plan,uniforms,wet){
    const {x:w,y:h}=uniforms.uSize.value
    return !!plan.lighting || wet || plan.reflections===2 || plan.samples>0 || w!==plan.width || h!==plan.height
  }
  // Programs differ between the canvas and an offscreen image.
  const probe=new T.WebGLRenderTarget(1,1)
  const sceneTarget=(plan,uniforms)=>
    isProcessed(plan,uniforms,uniforms.uRain.value*uniforms.uSun.value>.002)?probe:null
  // Weather, daylight and shadows need these passes later in the trip.
  function warm(renderer,camera,scene,mat){
    const before=renderer.getRenderTarget()
    renderer.setRenderTarget(probe)
    for(const pass of [sky,simpleSky,ambient,scatter])renderer.compile(pass,camera)
    shadows.warm(renderer,camera,scene)
    if(mat)warmClipped(renderer,camera,[mat.main,mat.tunnel,mat.tunnelMotion,mat.glazing])
    renderer.setRenderTarget(null)
    for(const pass of [simpleSky,compose,rainOnly])renderer.compile(pass,camera)
    renderer.setRenderTarget(before)
  }
  function render(renderer,scene,camera,mat,plan,mode,time=performance.now()/1000,sim){
    const uniforms=mat.uniforms
    uniforms.uOrigin.value.copy(scene.position)
    const {x:w,y:h}=uniforms.uSize.value
    const full=!!plan.lighting,glass=plan.reflections===2
    const effectScale=Math.min(1,Math.sqrt(4_000_000/(w*h)))
    const lensScale=camera.projectionMatrix.elements[5]
    u.nearPlane.value=camera.near;u.farPlane.value=camera.far
    u.scale.value=h*.5*lensScale
    u.projection.value.set(camera.aspect/lensScale,1/lensScale)
    u.orientation.value.setFromMatrix4(camera.matrixWorld)
    u.noiseMap.value=uniforms.uNoise.value
    u.sunlight.value.copy(uniforms.uSunDirection.value)
    u.rain.value=uniforms.uRain.value;u.night.value=uniforms.uNight.value
    u.trackBase.value=sim?sim.track.height(sim.s)-sim.track.level(sim.s):0
    u.exterior.value=uniforms.uSun.value
    // At an exit the sky is already visible through the portal while the
    // cab is still in the dark. Vehicle exposure, weather and shadows must
    // continue to follow the train itself, including in rear-facing views.
    let skyExposure=u.exterior.value
    const mouth=uniforms.uMouth.value
    const opposite=uniforms.uOppositeMouth.value
    mouth.set(0,0,0,0)
    opposite.set(0,0,0,0)
    if(sim)for(const ramp of sim.service.ramps){
      const distance=Math.abs(ramp.mouth-sim.s)
      if(distance>=157)continue
      const fade=1-T.MathUtils.smoothstep(distance,73,157)
      skyExposure=Math.max(skyExposure,.32*fade)
      // The portal's vertical plane divides the shaded tunnel lining and
      // the open cutting. Express it in the current camera-relative origin.
      if(fade>mouth.w&&u.night.value<1){
        const f=sim.track.frame(ramp.mouth),sign=ramp.down?-1:1
        const nx=sign*f.b,nz=-sign*f.c
        mouth.set(nx,nz,-nx*(f.x+scene.position.x)-nz*(f.z+scene.position.z),fade)
      }
    }
    const tunnel=sim&&lineTunnelMouth(sim.track,sim.s)
    if(tunnel){
      const {x,z,nx,nz,distance,opposite:p}=tunnel
      const fade=1-T.MathUtils.smoothstep(distance,280,440)
      skyExposure=Math.max(skyExposure,.32*fade)
      if(fade>mouth.w){
        mouth.set(nx,nz,-nx*(x+scene.position.x)-nz*(z+scene.position.z),fade)
        opposite.set(p.nx,p.nz,-p.nx*(p.x+scene.position.x)-p.nz*(p.z+scene.position.z),fade)
        const bore=tunnelEnvelope(tunnel.tube)
        uniforms.uBoreAxis.value.set(bore.x+scene.position.x,bore.z+scene.position.z,bore.dx,bore.dz)
        uniforms.uBoreStep.value=bore.step
        uniforms.uBoreProfile.value=bore.profile
      }
    }
    u.skyExposure.value=skyExposure
    // Use the nearby building count to choose the low-cost reflection style.
    let buildings=0
    if(u.exterior.value>.005)for(const obj of scene.children){
      const {x,z,city,region}=obj.userData
      if(!obj.visible || x===undefined || !(city || region))continue
      const dx=x+scene.position.x,dz=z+scene.position.z
      buildings+=(city+region)*Math.max(0,1-(dx*dx+dz*dz)/(198*198))
    }
    uniforms.uUrban.value=T.MathUtils.smoothstep(buildings,2,23)
    const wet=u.rain.value*u.exterior.value>.002
    // On modest devices retain the windshield and moving rain in one pass.
    // Dry low-quality frames still go straight to the display.
    const processed=isProcessed(plan,uniforms,wet)
    const skyPlane=processed?sky:simpleSky
    u.time.value=uniforms.uRainTime.value=time
    u.wipePhase.value=-1;u.cabReflection.value=0
    if(processed && (wet || glass) && (mode===1||mode===undefined)){
      const cab=scene.children.find(o=>o.visible && o.userData.wiperPhase!==undefined)
      if(cab){
        cab.updateWorldMatrix(true,false)
        cameraToPane.copy(cab.matrixWorld).multiply(pane).invert().multiply(camera.matrixWorld)
        u.toPane.value.setFromMatrix4(cameraToPane)
        u.paneEye.value.setFromMatrixPosition(cameraToPane)
        u.wipePhase.value=cab.userData.wiperPhase
        if(glass)reflectCab(renderer,camera,cab,w,h)
      }
    }
    const emptyDepth=uniforms.uShadowMap.value
    if(u.exterior.value>.001 && u.night.value>.001)lamps(scene,mat)
    if(plan.shadows && u.exterior.value>.1 && u.night.value<.92 && u.rain.value<.82)shadows(renderer,scene,camera,uniforms,plan.shadows)
    if(glass && mode===0)reflectScenery(renderer,scene,camera,uniforms)
    if(mode===4 && mat.passengerCar){
      const car=mat.passengerCar
      car.updateWorldMatrix(true,false)
      cameraToCar.copy(car.matrixWorld).invert().multiply(camera.matrixWorld)
      const m=cameraToCar.elements
      u.salonGate.value.set(m[0],m[4],m[8],m[12])
      if(glass)reflectSalon(renderer,camera,car,uniforms)
    }else u.salonGate.value.set(0,0,0,mode===4?0:3)
    mat.passengerCar=null
    if(skyExposure>.005)scene.add(skyPlane)
    if(processed){
      const samples=plan.samples
      if(frame.samples!==samples){frame.samples=samples;frame.dispose()}
      frame.setSize(w,h)
      u.frame.value=frame.texture;u.depthMap.value=frame.depthTexture
      u.texel.value.set(1/w,1/h)
      renderer.setRenderTarget(frame)
      uniforms.uLinear.value=1
    }
    renderer.render(scene,camera)
    skyPlane.removeFromParent()
    mouth.set(0,0,0,0)
    uniforms.uViewBlend.value=0;uniforms.uViewAhead.value=uniforms.uViewSide.value=null
    uniforms.uShadows.value=0;uniforms.uShadowMap.value=uniforms.uFarShadow.value=emptyDepth
    if(processed){
      uniforms.uLinear.value=0
      if(full){
        ao.setSize(Math.ceil(w*effectScale/2),Math.ceil(h*effectScale/2));u.ambientMap.value=ao.texture
        light.setSize(Math.ceil(w*effectScale/4),Math.ceil(h*effectScale/4));u.scatter.value=light.texture
        renderer.setRenderTarget(ao);renderer.render(ambient,view)
        renderer.setRenderTarget(light);renderer.render(scatter,view)
      }
      renderer.setRenderTarget(null);renderer.render(full?compose:rainOnly,view)
    }
  }
  return {render,warm,sceneTarget}
}
