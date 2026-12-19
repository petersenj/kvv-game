// Shared shader functions for the city mesh and all rail-side surfaces.
export const urbanLighting=/* glsl */ `
uniform highp sampler2DShadow uFarShadow;
uniform mat4 uFarTransform;
uniform sampler2D uLamps,uLampFloor;
uniform vec2 uLampGrid;
uniform float uUrbanDatum;
// In a short tunnel both openings can be in view at the same time.
// Cab exposure is independent of the light falling on exterior surfaces.
uniform vec4 uMouth,uOppositeMouth;
uniform vec4 uBoreAxis,uBoreProfile[17];
uniform float uBoreStep;
float outsideLight(vec3 world,float exposure){
  if(uOppositeMouth.w<=0.)return exposure;
  float nearEnd=dot(uMouth.xy,world.xz)+uMouth.z;
  float farEnd=dot(uOppositeMouth.xy,world.xz)+uOppositeMouth.z;
  float light=smoothstep(-12.,5.,max(nearEnd,farEnd));
  if(light<1.){
    vec2 p=world.xz-uBoreAxis.xy;
    float t=clamp(dot(p,uBoreAxis.zw)*uBoreStep,0.,16.);
    int i=min(15,int(t));
    vec4 section=mix(uBoreProfile[i],uBoreProfile[i+1],t-float(i));
    float across=p.y*uBoreAxis.z-p.x*uBoreAxis.w;
    float edge=abs(across-section.x)-section.z;
    float above=max(world.y-section.y,section.w-world.y);
    light=max(light,max(smoothstep(.03,1.29,edge),smoothstep(-.08,.56,above)));
  }
  return mix(exposure,light,uOppositeMouth.w);
}
float distantShadow(vec3 n,float cosine){
  if(uShadows<1.5)return 1.;
  vec3 p=(uFarTransform*vec4(vWorld+n*(.077+.205*(1.-cosine)),1.)).xyz*.5+.5;
  float edge=smoothstep(.367,.495,max(abs(p.x-.5),abs(p.y-.5)));
  if(edge>=1.)return 1.;
  p.z-=.000223;
  vec3 d=vec3(.69,.31,0.)/float(textureSize(uFarShadow,0).x);
  vec3 e=vec3(-d.y,d.x,0.);
  float k=texture(uFarShadow,p+d)+texture(uFarShadow,p-d)
        +texture(uFarShadow,p+e)+texture(uFarShadow,p-e);
  return mix(k*.25,1.,edge);
}
float directSun(vec3 n,float cosine){
  if(uShadows<.5 || uMirror>.5 || cosine<.001)return 1.;
  vec3 p=(uShadowTransform*vec4(vWorld+n*(.025+.055*(1.-cosine)),1.)).xyz*.5+.5;
  float edge=smoothstep(.34,.489,max(abs(p.x-.5),abs(p.y-.5)));
  if(edge>=1.)return distantShadow(n,cosine);
  p.z-=.000135;
  vec3 d=vec3(.96,.37,0.)/float(textureSize(uShadowMap,0).x);
  vec3 e=vec3(-d.y,d.x,0.);
  float k=texture(uShadowMap,p+d)+texture(uShadowMap,p-d)
          +texture(uShadowMap,p+e)+texture(uShadowMap,p-e);
  float nearShade=k*.19+texture(uShadowMap,p)*.24;
  return edge>.001?mix(nearShade,distantShadow(n,cosine),edge):nearShade;
}
vec3 streetLight(vec3 p,vec3 n){
  vec3 indirect=mix(vec3(.149,.177,.237),vec3(.183,.237,.341),smoothstep(11.,26.,p.y-uUrbanDatum));
  vec2 uv=(p.xz-uOrigin.xz-uLampGrid)/448.;
  vec4 lamps=texture2D(uLamps,uv);
  vec2 dir=(lamps.ba-.502)*3.643;
  vec3 l=normalize(vec3(dir.x,1.,dir.y));
  float diffuse=.317+.683*max(0.,dot(l,n));
  float fade=1.-smoothstep(134.,190.,length(cameraPosition-p));
  // The light map stores the pavement beneath the sources. A road far
  // below a lit overpass should not pick up its pool of light.
  float ground=dot(texture2D(uLampFloor,uv).rg,vec2(256.,1.))*(255./64.)-64.;
  float h=p.y-ground;
  fade*=smoothstep(-5.4,-1.2,h);
  vec3 street=vec3(1.,.693,.384)*lamps.r*(1.-smoothstep(3.7,13.7,h));
  vec3 shelter=vec3(.942,.969,1.)*lamps.g*(1.-smoothstep(2.15,4.21,h));
  return indirect+fade*diffuse*(street+shelter);
}
vec3 cityLight(vec3 world,vec3 n){
  if(uNight>.999)return streetLight(world,n);
  // Light from the sky, warm diffuse reflection from the street, and sun.
  float sky=clamp(.62+n.y*.38,0.,1.);
  float high=smoothstep(11.15,23.5,world.y-uUrbanDatum);
  vec3 day=mix(vec3(.504,.448,.387),vec3(.637,.744,.864),sky);
  day*=.906+.121*high;
  if(uRain<.999){
    float diffuse=max(0.,dot(n,uSunDirection));
    float direct=diffuse*directSun(n,diffuse);
    day+=vec3(.855,.719,.493)*direct;
  }
  day=mix(day,vec3(.727,.785,.837)*(.819+.181*sky),uRain);
  if(uNight>.001)return mix(day,streetLight(world,n),uNight);
  return day;
}
vec3 cityHaze(vec3 col,float distanceToEye){
  // Match the near ring of terrain.js at 250–400 m. A foreground tree
  // cannot be foggier than a wooded mountain well behind it.
  vec3 fog=mix(vec3(.64,.756,.847),vec3(.787,.827,.866),uRain);
  fog=mix(fog,vec3(.096,.14,.212),uNight);
  float density=mix(.000073,.00052,uRain);
  float air=mix(.82,.56,uRain);
  float haze=1.-mix(1.,air,1.-exp(-distanceToEye*.009))*exp(-distanceToEye*density);
  return mix(col,fog,haze);
}
`
