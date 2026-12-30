import * as T from 'three'
import { urbanLighting } from './lens-light.js'
import { canvas, random } from './geometry.js'
import { clippable } from './clipping.js'
import { cobbles } from './cobbles.js'

const vertexShader = /* glsl */ `
attribute vec4 tone;
#ifdef HALL_SURFACES
attribute vec3 room;
#endif
#ifdef LEAF_SHEET
uniform vec3 uOrigin;
uniform float uRainTime,uWind,uRain;
#endif
#ifdef HALL_MOTION
attribute vec4 motion;
uniform float uRainTime;
varying float vTread;
#endif
#ifdef MURAL
varying vec2 vMural;
#endif
varying vec4 vT;
varying vec3 vP, vWorld, vN, vEye, vWorldNormal;
void main(){
  vT=tone;
  #ifdef MURAL
  vMural=uv;
  #endif
  vec3 vertex=position;
  #ifdef HALL_MOTION
  vTread=1.-step(2.,motion.w);
  float phase=fract(uRainTime*.025+motion.w);
  float car=smoothstep(.22,.476,phase)*(1.-smoothstep(.691,.947,phase));
  vertex+=motion.xyz*mix(car,fract(uRainTime*motion.w),vTread);
  #endif
  vP=vertex;
  #ifdef HALL_SURFACES
  vP=room*(1./400.);
  #endif
  vN=normal;
  vWorldNormal=mat3(modelMatrix)*normal;
  vec4 q=modelMatrix*vec4(vertex,1.);
  #ifdef LEAF_SHEET
  // Anchor the gust to the landscape so adjacent trees move together.
  // The same displacement is used in the reflection and shadow passes.
  if(tone.a==22. && uv.x<.625 && uv.y>.5 && uWind>0.){
    vec2 root=q.xz-uOrigin.xz;
    float phase=dot(root,vec2(.31,.18))+uRainTime*1.52;
    float gust=sin(phase)+.36*sin(phase*2.7+q.y*1.9);
    q.xz+=vec2(.046,.018)*gust*(1.+uRain*.82);
  }
  #endif
  vWorld=q.xyz;
  vEye=(cameraPosition-q.xyz)*mat3(modelMatrix);
  gl_Position=projectionMatrix*viewMatrix*q;
}
`

// Colours are authored directly in display space. Analytic light pools and
// reflections keep the frame cost independent of the number of ceiling lamps.
const fragmentShader = /* glsl */ `
uniform float uHighBeam,uSun,uHall,uMirror,uLevel,uFade,uOffset,uNight,uRain,uLinear,uShadows;
uniform vec3 uHead,uForward,uSunDirection,uOrigin;
uniform sampler2D uNoise,uFloor,uStone;
uniform sampler2D uGravel,uGrass,uConcrete,uAsphalt;
uniform bool uPhoto;
uniform sampler2D uViewAhead,uViewSide;
uniform mat4 uViewProjection,uSideProjection;
uniform float uViewBlend,uUrban;
uniform vec4 uSalonPlane;
uniform float uSalonClip,uRainTime;
uniform vec4 uDoors[6];
uniform int uDoorCount;
uniform float uDoorOpen;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowTransform;
uniform vec2 uSize;
varying vec4 vT;
varying vec3 vP,vWorld,vN,vEye,vWorldNormal;
#ifdef HALL_MOTION
varying float vTread;
#endif
#ifdef MURAL
uniform sampler2D uMural;
varying vec2 vMural;
#endif
float sq(float x){return x*x;}
float line(float v,float width){
  float w=max(.00001,fwidth(v));
  float d=abs(fract(v+.5)-.5);
  return (1.-smoothstep(width-.5*w,width+.5*w,d))*min(1.,width*2./w);
}
float shine(float x,float k){return pow(max(x,0.),k);}
float grain(vec2 q){
  return texture2D(uNoise,q*.33).x*.6 + texture2D(uNoise,q*.059).y*.4 - .5;
}
float worn(vec2 q){
  return texture2D(uNoise,q*.0124).b*.62+texture2D(uNoise,q*.0026).x*.38-.5;
}
${cobbles}
${urbanLighting}
#ifdef GLAZING
// Window-local coordinates keep beads attached to the car as it travels.
vec3 waterBead(vec2 p,float slide){
  vec2 q=p;
  q.y+=slide;
  vec4 seed=textureLod(uNoise,(floor(q)+.5)/256.,0.);
  vec2 d=(fract(q)-.196-.608*seed.xy)/(.033+.12*seed.z);
  d.y*=.77;
  float weight=(1.-smoothstep(.59,1.14,length(d)))*smoothstep(.18,.85,seed.w);
  return vec3(d,1.)*weight;
}
#endif
// Light escaping the salon through the moving leaves. Each doorway follows
// the rigid carriage, including its lateral swing around a curved platform.
float doorLight(vec3 world,vec3 n,float height){
  float light=0.;
  for(int i=0;i<6;i++){
    if(i>=uDoorCount)break;
    vec4 sill=uDoors[i];
    vec2 delta=world.xz-uOrigin.xz-sill.xy;
    float reach=dot(delta,sill.zw);
    if(reach<-.42 || reach>3.9)continue;
    float along=abs(dot(delta,vec2(-sill.w,sill.z)));
    float width=.65*uDoorOpen+.138*reach;
    float edge=.13+.171*reach;
    float cone=1.-smoothstep(width-edge,width+edge,along);
    float attenuation=smoothstep(-.42,.09,reach)*(1.-smoothstep(.47,3.9,reach))/(1.+reach*reach*.479);
    vec3 incoming=normalize(vec3(-delta.x,2.55-height,-delta.y));
    light+=cone*attenuation*(.347+.756*max(0.,dot(incoming,n)));
  }
  return light*uDoorOpen*(1.-smoothstep(1.02,2.46,height));
}
vec3 environment(vec3 r,vec3 p,float rough){
  // Intersection with the station shell, in station coordinates. The light
  // grid remains stationary as an articulated car moves past it.
  float ceiling=(4.73-p.y)/max(r.y,.001);
  float wall=(r.x>0.?7.8-p.x:11.5+p.x)/max(.001,abs(r.x));
  float t=max(.3,min(ceiling,wall));
  vec3 hit=p+t*r;
  float onTop=smoothstep(4.29,4.73,hit.y);
  float k=abs(fract((hit.z+.03)/6.+.5)-.5);
  float lane=abs(hit.x+1.875)-1.875;
  float bar=abs(fract((lane-2.42)*2.+.5)-.5);
  float blur=rough*.085+min(.093,fwidth(bar));
  float group=abs(fract((hit.z-12.)/7.+.5)-.5)*7.;
  float led=(1.-smoothstep(.048,.103+blur,bar))*(1.-smoothstep(1.04,1.31,group));
  led*=smoothstep(1.99,2.4,lane)*(1.-smoothstep(6.75,7.23,lane));
  float relay=1.-smoothstep(.009,.061+blur,abs(group-1.03));
  vec3 hall=mix(vec3(.19,.21,.23),vec3(.688,.694,.696),smoothstep(.04,4.7,hit.y));
  hall*=1.-.14*onTop*(1.-smoothstep(.01,.17,relay));
  hall+=vec3(1.,.98,.953)*onTop*led*1.36;
  hall*=mix(1.,.42,smoothstep(8.,22.,t));
  float inTunnel=.07+.12*smoothstep(-.4,.74,r.y);
  float tubeStrip=(1.-smoothstep(.02,.14,abs(hit.y-2.87)))*(1.-smoothstep(.16,.29,k));
  vec3 tube=vec3(.51,.69,.8)*(inTunnel+1.5*tubeStrip);
  vec3 inside=mix(tube,hall,uHall);
  if(uSun<.002)return inside;
  float streetDistance=max(.2,(r.x>0.?18.-p.x:21.75+p.x)/max(.01,abs(r.x)));
  vec3 street=p+streetDistance*r;
  float horizon=11.+6.*sin(floor(street.z/15.)*6.28*1.231);
  vec3 sky=mix(vec3(.81,.87,.96),vec3(.24,.56,.81),smoothstep(.02,.74,r.y));
  sky=mix(sky,vec3(.44,.55,.69),uRain)*mix(1.,.145,uNight);
  float glazing=line(street.z/2.75,.308)*line((street.y-1.71)/3.32,.287);
  // Lacquer blurs the opposite facade instead of mirroring each window.
  glazing=mix(glazing,.354,.86*smoothstep(.3,1.,rough));
  vec3 exterior=mix(vec3(.56,.51,.468),vec3(.202,.28,.355),glazing)*mix(1.,.17,uNight);
  exterior+=vec3(1.,.77,.43)*glazing*uNight*.53;
  exterior=mix(exterior,sky,smoothstep(horizon-.51,horizon+.51,street.y));
  if(uUrban<.999){
    // Outside the city the low-detail reflection follows a wooded skyline.
    vec3 canopy=texture2D(uNoise,r.xz*.099+street.xz*.00089).rgb;
    float ridge=.142+.121*canopy.r+.04*canopy.b;
    vec3 land=vec3(.132,.195,.123)*(.73+.66*canopy.g)*mix(1.,.175,uNight);
    vec3 countryside=mix(land,sky,smoothstep(ridge-.047,ridge+.042,r.y));
    exterior=mix(countryside,exterior,uUrban);
  }
  exterior=mix(vec3(.065,.092,.121),exterior,smoothstep(-.26,.018,r.y));
  return mix(inside,exterior,uSun);
}

void main(){
  float m=floor(vT.a+.1);
  bool boarded=m==29.;
  if(boarded)m=12.;
  bool pavers=m==24.;
  bool slab=m==1. || m==11. || pavers;
  #ifdef HALL_SURFACES
  slab=slab||m==25.;
  #endif
  #ifndef UNCLIPPED
  if(uSalonClip!=0. && uSalonClip*dot(uSalonPlane,vec4(vWorld,1.))>1.187)discard;
  if(uMirror>.5){
    // At a raised boarding strip the slab can be above the average mirror
    // plane. Clip the underside as well as the ground to avoid self-reflection.
    bool paving=slab || m==12. || m==13. || m==30.;
    if(vWorld.y<uLevel+(paving?.31:.017))discard;
  }
  #endif
  vec3 p=vP;
  vec3 n=normalize(vN);
  vec3 eye=normalize(vEye);
  if(dot(n,eye)<0.)n=-n;
  vec3 ray=reflect(-eye,n);
  float fres=shine(1.-abs(dot(eye,n)),3.);
  vec3 base=vT.rgb;
  #ifdef MURAL
  // The sheet is stored premultiplied, so that its edges stay clean.
  vec4 paint=texture2D(uMural,vMural);
  if(paint.a<.012)discard;
  base=1.32*paint.rgb/paint.a;
  // Age the paint on the wall itself. Red holds the wear of the piece: it
  // flakes off the grain, runs down with the rain, fades and gathers dirt.
  float age=vT.r;
  vec2 wall=vec2(abs(n.x)>.7?p.z:p.x,p.y);
  float patches=texture2D(uNoise,wall*.0067).r*.6+texture2D(uNoise,wall*.017).g*.4;
  float flakes=texture2D(uNoise,wall*.052).b*.5+texture2D(uNoise,wall*.16).r*.5;
  float rain=texture2D(uNoise,vec2(wall.x*.031,wall.y*.0011)).g;
  float hold=patches*.46+flakes*.34+rain*.2;
  float loss=mix(.17,.5,age);
  paint.a*=smoothstep(loss-.03,loss+.045+.09*age,hold)*(1.-.4*age*age);
  if(paint.a<.012)discard;
  float grey=dot(base,vec3(.3,.55,.15));
  base=mix(base,vec3(grey*.75+.2),age*.5);
  base*=1.-(.12+.22*age)*smoothstep(.45,.75,rain)-.1*age*(patches-.5);
  #endif
  float distanceToEye=length(vEye);
  vec3 rel=vWorld-uHead;
  vec3 forward=normalize(uForward);
  vec3 right=normalize(cross(forward,vec3(0.,1.,0.)));
  float ahead=dot(rel,forward);
  float across=dot(rel,right);
  float height=dot(rel,cross(right,forward))+1.;
  vec3 atStation=vec3(across,height,-ahead-uOffset);
  vec3 worldN=normalize(vWorldNormal);
  vec3 fromCamera=normalize(vWorld-cameraPosition);
  if(dot(worldN,fromCamera)>0.)worldN=-worldN;
  #ifdef GLAZING
    // Inside the first carriage the two side windows act as planar mirrors.
    // Keep the reflection in its own lighting, independent of the street.
    if(uViewBlend<-.5 && abs(dot(worldN,uSalonPlane.xyz))>.94){
      float side=dot(uSalonPlane,vec4(vWorld,1.));
      if(abs(abs(side)-1.31)<.162 && distanceToEye<14.){
        vec2 uv=gl_FragCoord.xy/uSize;
        uv.x=1.-uv.x;
        vec3 drops=vec3(0.);
        if(uSun*uRain>.005 && distanceToEye<6.){
          float wet=uRain*uSun*(1.-smoothstep(2.5,6.,distanceToEye));
          drops=wet*(waterBead(p.zy*26.,0.)+waterBead(p.zy*15.,uRainTime*.38)*.81);
          uv+=drops.xy*.006;
        }
        vec3 image=side>0.?textureLod(uViewAhead,uv,.23).rgb:textureLod(uViewSide,uv,.23).rgb;
        float reflective=.121+.229*fres+.083*((1.-uSun)*(1.-uHall)+uNight*uSun);
        float tint=reflective*(1.-.73*smoothstep(7.,14.,distanceToEye));
        vec3 glow=image*vec3(.864,.966,1.)+base*.24;
        glow+=max(.0,drops.y-.21*drops.x)*vec3(.669,.822,.952);
        tint+=.31*drops.z;
        gl_FragColor=vec4(clamp(glow,0.,1.),tint);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
        return;
      }
    }
  #endif
  vec3 worldRay=reflect(fromCamera,worldN);
  vec3 r=vec3(dot(worldRay,right),worldRay.y,-dot(worldRay,forward));
  float beamWidth=max(0.,ahead);
  float beamProfile=length(vec2((abs(across)-.77)/(.92+.135*beamWidth),(height-1.02)/(.64+.077*beamWidth)));
  float beam=(1.-smoothstep(.48,1.58,beamProfile))*smoothstep(-.01,2.1,ahead)*(1.+.48*uHighBeam)*(1.-smoothstep(20.+32.*uHighBeam,72.+62.*uHighBeam,ahead));
  float pool=.5+.5*cos(p.z*1.0472);
  float crossPool=.5+.5*cos((p.x-.55)*2.);
  float sideDistance=abs(p.x+1.875);
  float up=max(0.,n.y);
  float front=max(0.,dot(n,normalize(vec3(.32,.68,-.65))));
  float down=max(0.,-n.y);
  float ambient=.72+.21*up-.27*down+.17*front;
  float trainAO=(1.-smoothstep(.43,2.05,abs(across)))*smoothstep(-39.,-32.,ahead)*(1.-smoothstep(-.09,1.62,ahead));
  float stationLight=.57+.34*pool+.13*crossPool;
  float exposure=outsideLight(vWorld,uSun);
  if(uMouth.w>.0 && uOppositeMouth.w==0. && (m==4.||m==10.||m==12.||m==15.)){
    float d=dot(uMouth.xy,vWorld.xz)+uMouth.z;
    exposure=mix(exposure,smoothstep(-11.,22.,d),uMouth.w);
  }
  float daylight=max(uHall,exposure);
  float inside=uHall*(1.-uSun);
  vec3 light=mix(vec3(.77,.862,.98),vec3(1.,.987,.947),pool*.61+crossPool*.18);
  light=mix(light,vec3(1.),uSun);
  vec3 col=base*ambient*light;
  vec2 flatP=abs(n.x)>.7?p.zy:(abs(n.y)>.7?p.xz:p.xy);
  float alpha=1.;
  #ifdef MURAL
  alpha=paint.a;
  #endif
  vec4 wetReflection=vec4(0.);
  if(slab){
    vec2 uv=p.xz;
    float noise=grain(uv);
    vec2 q=vec2((p.x+.12)*1.25,p.z*.833333);
    #ifdef HALL_SURFACES
    q=vec2((sideDistance-3.257)*2.,p.z);
    #endif
    // Narrow running-bond pavers on the outdoor platforms. Use the same
    // wet surface reflection as the slabs, broken up by the recessed joints.
    if(pavers){
      q=uv*vec2(8.33333,4.16667);
      q.y+=.5*mod(floor(q.x),2.);
    }
    float gap=max(line(q.x,pavers?.016:.003),line(q.y,pavers?.008:.003));
    float lip=max(line(q.x+(pavers?.024:.007),pavers?.009:.004),
      line(q.y+(pavers?.012:.007),pavers?.005:.003));
    float rnd=texture2D(uNoise,(floor(q)+.5)/256.).r;
    // Warm white ceramic. The wall and platform reflect most of the broad
    // indirect light, with small variations under the suspended fittings.
    float luminance=.882+.052*pool+.046*crossPool+rnd*.038;
    luminance+=noise*.129+worn(uv)*.084;
    #ifdef HALL_SURFACES
    luminance=.933+.03*cos((p.z-12.)*.8976)+rnd*.024+noise*.088+worn(uv)*.063;
    #endif
    if(pavers){
      float detail=1.-smoothstep(8.,39.,distanceToEye);
      luminance=.948+.215*noise+.132*worn(uv)+.113*(rnd-.5)*detail;
      gap*=detail;lip*=detail;
    }
    col=base*mix(vec3(1.075,1.011,.955),vec3(1.046,1.018,.988),uSun)*luminance;
    col*=1.-.32*gap+.11*lip;
    if(uPhoto)col*=1.+(texture2D(uConcrete,uv*.63).g-.45)*(pavers?.52:.23);
    #ifdef HALL_SURFACES
    gap=max(line(q.x,.0087),line(q.y,.0049));
    col=base*vec3(1.022,1.014,1.007)*luminance*(1.-.356*gap+.047*lip);
    col*=.877+.123*smoothstep(3.21,4.66,sideDistance);
    #else
    if(!pavers){
      col*=.78+.22*smoothstep(3.24,4.52,sideDistance);
      col*=.66+.34*smoothstep(0.,.78,9.52-sideDistance);
    }
    #endif
    float wet=uRain*uSun;
    if(uMirror<.5 && uFade>.01){
      vec2 screen=gl_FragCoord.xy/uSize;
      screen.y=1.-screen.y;
      vec2 wave=texture2D(uNoise,uv*.13).xy-.5;
      float film=smoothstep(-.28,.19,worn(uv*.28)+noise*.22);
      float amount=mix(.054+.186*fres+noise*.047,.269+fres*.189+film*.204,wet);
      amount*=1.-uSun*.56*(1.-wet);
      if(pavers)amount*=.847-.455*gap;
      vec3 mirror=texture2D(uFloor,screen+wave*vec2(.0023,.0075),2.65-wet*(1.29+.42*film)).rgb;
      col*=1.-wet*(.183+.06*film);
      if(wet>.01)wetReflection=vec4(mirror,uFade*amount*.85);
      else{
        col=mix(col,mirror,uFade*amount);
        col+=vec3(.116,.115,.114)*smoothstep(.76,.985,mirror.g)*(1.-uSun);
      }
    }
    if(m==11.) {
      float rib=line(p.x*26.,.22);
      col*=1.-.25*rib;
      col+=.13*line(p.x*26.+.20,.14);
    }
    col+=.073*beam;
    col*=1.-.48*trainAO;
  #ifdef HALL_SURFACES
  } else if(m==26. || m==27.){
    bool lower=m==26.;
    float along=abs(n.x)>.56?p.z:p.x;
    vec2 uv=lower?vec2(along,2.*(p.y-.375)):
      vec2(along*.5,(abs(n.y)>.55?p.x*2./3.:.5));
    float seam=max(line(uv.x,lower?.0047:.0026),line(uv.y,lower?.0089:.003));
    float edge=max(line(uv.x+.008,.003),line(uv.y+.015,.004));
    float speck=grain(flatP*2.7);
    float natural=worn(flatP);
    float lightRun=.5+.5*cos((p.z-12.)*.8976);
    float bulbs=exp(-.67*sq(sideDistance-6.15))*(.45+.55*lightRun);
    float sky=.788+.058*lightRun+.088*bulbs+.039*crossPool;
    float wallLight=.87+.047*lightRun+.043*smoothstep(1.3,4.1,p.y);
    float brightness=mix(wallLight,sky,lower?.0:.745*max(down,.62));
    brightness+=lower?speck*.153+natural*.041:speck*.026+natural*.052;
    brightness*=.75+.25*smoothstep(.35,1.12,p.y);
    brightness*=1.-(lower?.485:.319)*seam+.065*edge;
    col=base*vec3(1.025,1.007,.992)*brightness+.071*beam;
  } else if(m==28.){
    col=mix(base,vec3(.14,.225,.328),uNight);
  #endif
  } else if(m==2. || m==3.){
    float ceiling=step(2.5,m);
    vec2 uv=vec2(p.z*.5,mix(p.y*1.25,p.x*.65,ceiling));
    float seams=max(line(uv.x,.0025),line(uv.y,.003));
    float wallLight=.779+.083*pool+.089*smoothstep(1.,4.7,p.y);
    float ceilLight=.752+.053*crossPool+.086*pool+.046*sq(crossPool);
    float indirect=pow(1.-smoothstep(0.,1.4,abs(p.y-4.55)),2.);
    col=base*mix(wallLight,ceilLight,ceiling)*vec3(1.014,.983,.955);
    col+=vec3(.124,.132,.134)*indirect;
    col+=vec3(.063,.058,.044)*pow(pool,3.)*pow(crossPool,2.)*ceiling;
    col+=grain(flatP)*.031+worn(flatP)*.044;
    col*=1.-.304*seams;
    col*=.71+.29*smoothstep(.35,1.1,p.y);
    col+=.09*beam;
  } else if(m==4.){
    float k=ray.y*.5+.5;
    col=base*(.37+.39*k+.22*up-.2*down+.43*front);
    col+=vec3(.267,.312,.369)*shine(k,15.)+.27*shine(dot(ray,normalize(vec3(.4,.6,-.6))),12.);
    col+=.14*fres;
    col*=.793+.211*pool+grain(flatP)*.144;
    #ifdef HALL_MOTION
    col*=1.-vTread*.39*line(p.x*86.,.182);
    #endif
    if(height<.112){
      col*=.74+.26*up;
      col+=vec3(.214,.262,.312)*fres*up*(.44+.56*pool);
      col*=.79+.046*inside;
      // Polished running surface catches a narrow strip of sky.
      col+=vec3(.21,.233,.251)*up*up*fres*(.31+.69*exposure)*(1.-uNight);
      col*=1.-.67*trainAO;
    }
  } else if(m==5. || m==6. || m==16. || m==19. || m==20.){
    vec3 env=environment(r,atStation,m==5.?1.:.2);
    // The front glazing reflects the actual world beyond the train. Fall
    // back to the full-angle approximation outside the captured field.
    if(uViewBlend>.001 && abs(across)<4.5 && ahead>-42. && ahead<.51){
      vec4 clip=uViewProjection*vec4(worldRay,0.);
      vec2 uv=clip.xy/max(.001,clip.w);
      float weight=1.-smoothstep(.82,.995,max(abs(uv.x),abs(uv.y)));
      float rough=(m==5. || m==19.)?2.36:.51;
      vec4 side=uSideProjection*vec4(worldRay+rel*.022,0.);
      vec2 suv=side.xy/max(.001,side.w);
      float other=1.-smoothstep(.83,.995,max(abs(suv.x),abs(suv.y)));
      if(side.w>.001 && other>.001){
        vec3 reflection=textureLod(uViewSide,suv*.5+.5,rough).rgb;
        env=mix(env,reflection,other*uViewBlend);
      }
      if(clip.w>.001 && weight>.001){
        vec3 reflection=textureLod(uViewAhead,uv*.5+.5,rough).rgb;
        env=mix(env,reflection,weight*uViewBlend);
      }
    }
    float ao=.48+.52*smoothstep(.071,1.17,height);
    if(m==6. || m==16. || m==20.){
      float reflection=.48+.46*fres;
      col=base*.39+env*reflection;
      col+=vec3(.026,.051,.072)*smoothstep(1.,2.8,p.y);
      if(m==16.) col*=.74;
      #ifdef GLAZING
        float glint=max(0.,env.g-.53);
        alpha=clamp((m==16.?.31:.47)+.32*fres+.36*glint,.02,.89);
        col=base*.235+env*(.775+.21*fres);
      #endif
    }else{
      float paint=.84+.16*up+.15*front-.27*down;
      float cap=.5+.5*cos(atStation.z*1.0472);
      col=base*paint*vec3(1.,.992,.928)*(.887+.104*cap);
      col+=env*(.128+.36*fres);
      col+=.124*shine(dot(ray,normalize(vec3(.6,.5,-.35))),14.);
      if(m==19.)col*=.76;
    }
    col*=ao*mix(vec3(.321,.386,.466),vec3(1.),daylight);
    col+=uSun*.023*up;
  } else if(m==7. || m==14.){
    col=base;
  } else if(m==8. || m==15.){
    col=base*(.77+.18*front+.09*up-.27*down);
    if(m==15.) col+=.037*fres;
  } else if(m==9. || m==10. || m==12. || m==13. || m==18. || m==29. || m==30.){
    vec2 uv=flatP;
    float noise=grain(uv);
    if(m==9.){
      float seam=max(line(p.z*.666667,.009),line(p.y*.67+p.x*.15,.006));
      float tube=.36+.14*pool+.19*up;
      float tubeLamp=pow(.5+.5*cos(p.z*.523599),4.)*max(.1,1.-abs(height-2.88)*.37);
      col=base*(tube+noise*.326+worn(uv)*.341)*(1.-seam*.57);
      col+=vec3(.49,.53,.545)*beam*(.62+noise*.42);
      col+=vec3(.185,.276,.323)*tubeLamp;
    } else if(m==10.) {
      vec2 ground=(vWorld-uOrigin).xz;
      vec3 a;
      if(uPhoto){
        // Use the same world-space stone bed for running and adjacent rails.
        a=texture2D(uGravel,ground*.155).rgb;
        float grit=dot(a,vec3(.3,.55,.15))-.646;
        col=base*clamp(vec3(.94+noise*.27)+grit*1.94+(a-a.g)*.62,.29,1.66);
        a*=.82;
      }else{
        a=texture2D(uStone,p.xz*.423).rgb;
        col=base*(a.r*1.51+.17+noise*.36)*(.917+a.g*.2);
      }
      col*=.38+.68*daylight+.59*beam;
      col+=vec3(.218,.194,.154)*inside*(.34+a.r*1.34);
      col*=1.-.82*trainAO;
    } else if(m==18.) {
      vec2 q=(vWorld-uOrigin).xz;
      vec3 clumps=texture2D(uNoise,q*.00063).rgb-.5;
      float field=texture2D(uNoise,q*.000129).g-.5;
      col=base*vec3(.926,.98,.997)*(.83+noise*.47+clumps.r*.219+field*.18);
      col+=vec3(.04,.023,-.024)*clumps.b;
      if(uPhoto){
        vec3 turf=texture2D(uGrass,q*.246).rgb;
        col*=clamp(vec3(1.)+(turf-vec3(.575,.514,.355))*vec3(1.13,1.32,1.04),.56,1.64);
      }
      col*=1.-.117*uRain;
    } else if(m==30.) {
      vec4 pave=cobbles((vWorld-uOrigin).xz);
      col=base*pave.rgb*(.93+noise*.17);
      col*=.44+.56*daylight+.61*beam;
      col*=1.-uRain*up*(.17+.1*pave.a);
    } else {
      col*=.904+noise*.262+worn(uv)*.138;
      if(boarded){
        // Boards of half a metre in sections of two. Blend them into the
        // sections before they become narrower than a pixel.
        float near=1.-smoothstep(.25,1.,fwidth(uv.x)*2.);
        float wide=textureLod(uNoise,vec2(floor(uv.x*.5)+.5,31.5)/256.,0.).r-.5;
        float board=textureLod(uNoise,vec2(floor(uv.x*2.)+.5,87.5)/256.,0.).g-.5;
        float streak=texture2D(uNoise,vec2(uv.x*.021,uv.y*.0011)).b-.5;
        col*=1.+.17*wide+.15*board*near+.16*streak;
        col*=1.-.1*line(uv.x*2.,.006)*near;
      }else if(m==12.) col*=1.-.29*max(line(uv.x/3.,.002),line(uv.y/1.5,.003));
      col*=.44+.56*daylight+.61*beam;
      if(m==12.)col+=inside*up*vec3(.212,.182,.153)*(1.+noise*.58);
      if(m==13.)col*=1.-uRain*up*.223;
      if(uPhoto && m==12.)col*=1.+.84*(texture2D(uConcrete,uv*.54).g-.45);
      if(uPhoto && m==13.){
        vec2 street=(vWorld-uOrigin).xz;
        float grit=texture2D(uAsphalt,street*.142).g-.342;
        col*=1.+grit*1.29*up;
      }
    }
  } else if(m==17.) {
    col=base*(.61+.28*up+.19*front);
    col+=vec3(.11,.132,.167)*fres;
    col*=.65+.35*max(uHall,uSun*(1.-uNight));
  } else if(m==21.) {
    // Uneven room occupancy and partly closed horizontal blinds.
    vec2 cell=vec2(p.x+p.z,p.y)*vec2(.36363,.3012);
    float idx=texture2D(uNoise,(floor(cell+vec2(.5,0.))+.5)/256.).b;
    float blind=step(idx,fract(cell.y))*line(p.y*13.,.37);
    col=mix(base,vec3(.39,.556,.66),smoothstep(-.32,.63,r.y))*(.74+.47*idx);
    col+=blind*.137;
  } else if(m==22.) {
    #ifdef LEAF_SHEET
    col=leafLight(base,sheet,fromCamera,worldN);
    #else
    float surface=.666+grain(flatP)*.546+worn(flatP)*.437;
    float crown=smoothstep(11.,24.,vWorld.y-uUrbanDatum);
    col=base*surface*(.646+.35*up+.136*front+.132*crown);
    col*=mix(vec3(.843,.97,1.),vec3(1.05,1.03,.928),crown);
    #endif
  }
  if(m==0. || m==4. || m==8. || m==15.) {
    col*=.335+.665*daylight+.57*beam;
    if(m==0.)col*=mix(.88+.21*stationLight,1.,uSun);
  }
  // The three overhead projectors create overlapping coloured pools on
  // the platform and the clothes of passengers passing through the light.
  if((m==25.||m==0.)&&inside>.04&&p.y<2.8&&sideDistance>4.1&&sideDistance<7.6){
    vec2 q=vec2(sideDistance-5.795,(fract((p.z-12.)/14.+.5)-.5)*14.);
    float w=clamp(1.14-p.y*.192,.46,1.1);
    vec2 r=q/w;
    float spread=.188+.086*p.y;
    vec3 fall=vec3(dot(r+vec2(spread,.058),r+vec2(spread,.058)),
      dot(r-vec2(.01,.148),r-vec2(.01,.148)),dot(r-vec2(spread*1.12,-.072),r-vec2(spread*1.12,-.072)));
    vec3 glow=exp(-fall*2.74)*vec3(.338,.221,.63);
    glow-=vec3(.11,.132,.032)*exp(-dot(r,r)*1.018);
    col+=inside*glow*(m==25.?1.:.77+.34*up);
  }
  if(m!=7. && m!=14. && m!=17.) {
    if(exposure>.001){
      vec3 sunlight=cityLight(vWorld,worldN);
      if(m==5. || m==19.)sunlight=mix(sunlight,vec3(1.),.47*(1.-uNight));
      sunlight+=uNight*(vec3(.404,.452,.507)*beam*(slab?.42:1.)+vec3(.121,.122,.125)*uHall);
      if(slab)sunlight*=1.-.132*uNight;
      if(uDoorOpen*uNight>.005 && height<2.46 && ahead<4. && ahead>-44. && abs(across)<17.)
        sunlight+=vec3(.73,.725,.701)*uNight*doorLight(vWorld,worldN,height);
      col*=mix(vec3(1.),sunlight,exposure);
      if(wetReflection.a>0.)col=mix(col,wetReflection.rgb,wetReflection.a);
      if(m==21. || (m==6. && abs(across)>12.)){
        vec2 cell=floor(vec2(p.x+p.z,p.y)*vec2(.36363,.3012)+vec2(.5,.0));
        float idx=texture2D(uNoise,(cell+.5)/256.).b;
        vec3 windowColor=mix(vec3(1.,.748,.38),vec3(.789,.87,1.),smoothstep(.77,1.,idx));
        col+=uSun*uNight*windowColor*smoothstep(.43,.88,idx)*(.831+.14*line(p.y*9.,.29));
      }
      if(uRain>.015 && up>.2 && m!=18. && m!=22. && !slab){
        float puddle=smoothstep(-.21,.163,worn(flatP));
        float gloss=(.028+.23*fres+puddle*(.036+.22*fres))*uSun*uRain*up;
        if(m==4. || m==10. || m==12.)gloss*=.44;
        if(m==30.)gloss*=.7;
        vec3 reflection=mix(vec3(.54,.617,.683),vec3(.078,.102,.136),uNight);
        if(m==13.){
          if(uNight>.01){
            vec3 atLight=vWorld+worldRay*min(31.,6./max(.01,worldRay.y));
            reflection+=max(vec3(0.),streetLight(atLight,vec3(0.,1.,0.))-.188)*uNight;
          }
          float plane=1.-smoothstep(.035,.145,abs(vWorld.y-uLevel));
          if(uMirror<.5 && uFade*plane>.01){
            vec2 screen=gl_FragCoord.xy/uSize;
            screen.y=1.-screen.y;
            vec2 ripple=texture2D(uNoise,flatP*.13).xy-.5;
            vec3 mirror=texture2D(uFloor,screen+ripple*vec2(.004,.012),2.42-puddle*1.41).rgb;
            reflection=mix(reflection,mirror,uFade*plane*.92);
          }
        }
        col=mix(col,reflection,gloss);
      }
    }
    vec3 fog=mix(vec3(.014,.028,.052),vec3(.294,.305,.317),uHall);
    // Keep the tunnel mouth dark when seen from the sunny end of a ramp.
    float openAir=m==9.?0.:smoothstep(3.2,7.,vWorld.y-min(0.,uUrbanDatum));
    vec3 underground=mix(col,fog,1.-exp(-distanceToEye*(.006-.0032*inside)));
    col=mix(underground,cityHaze(col,distanceToEye),exposure*openAir);
  }
  #ifdef HALL_LIFT
    // The Karlsruhe street shafts have a blue light well below the car.
    // The glass stays clear at roof level, above the white station name.
    float fill=1.-smoothstep(.41,4.52,p.y);
    float glow=.34+.66*fill;
    col+=mix(vec3(.051,.092,.107),vec3(.212,.396,.528)*glow,uNight);
    alpha+=.066+.188*fill*uNight;
  #endif
  gl_FragColor=vec4(clamp(col,0.,1.),alpha);
  if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
}
`
// One seamless ballast patch. Three layers of irregular faceted pebbles break
// up the flat track bed without preparing thousands of individual meshes.
function ballast(rand){
  const map=canvas(512,512,(g,size)=>{
    g.fillStyle='#252b30';g.fillRect(0,0,size,size)
    for(let i=0;i<4200;i++){
      const radius=3.8+rand()*6.4
      const x=rand()*size,y=rand()*size,c=57+rand()*89
      const n=4+Math.floor(rand()*4)
      const points=[]
      for(let j=0;j<n;j++){
        const a=(j+rand()*.5)*Math.PI*2/n
        points.push([radius*Math.cos(a),radius*(.54+.46*rand())*Math.sin(a)])
      }
      const offsets=(v)=>v<12?[v,v+size]:v>size-12?[v,v-size]:[v]
      for(const u of offsets(x))for(const v of offsets(y)){
        for(let j=0;j<n;j++){
          const [a,b]=points[j], [d,e]=points[(j+1)%n]
          const shade=c*(.83-(b+e)*.196/radius)
          g.fillStyle='rgb('+shade+','+(shade+12)+','+(shade-5)+')'
          g.beginPath();g.moveTo(u,v);g.lineTo(u+a,v+b);g.lineTo(u+d,v+e);g.fill()
        }
      }
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.NoColorSpace
  return map
}
export function createMaterials() {
  const rand=random(829)
  const data=new Uint8Array(256*256*4)
  for(let i=0;i<data.length;i++) data[i]=rand()*255
  const noise=new T.DataTexture(data,256,256,T.RGBAFormat)
  noise.wrapS=noise.wrapT=T.RepeatWrapping
  noise.generateMipmaps=true
  noise.magFilter=T.LinearFilter; noise.minFilter=T.LinearMipmapLinearFilter
  noise.needsUpdate=true
  const stone=ballast(rand)
  // The comparison sampler needs a valid depth texture even when the sun
  // is off or while the shadow map itself is being rendered.
  const emptyDepth=new T.DepthTexture(1,1,T.UnsignedIntType)
  emptyDepth.compareFunction=T.LessEqualCompare
  emptyDepth.needsUpdate=true
  const uniforms={
    uPhoto:{value:false},uWind:{value:0},
    uRock:{value:null},uWall:{value:null},uGravel:{value:null},uGrass:{value:null},uConcrete:{value:null},uAsphalt:{value:null},
    uStone:{value:stone},uShadowMap:{value:emptyDepth},uShadows:{value:0},
    uFarShadow:{value:emptyDepth},uFarTransform:{value:new T.Matrix4()},
    uViewAhead:{value:null},uViewProjection:{value:new T.Matrix4()},uViewBlend:{value:0},uUrban:{value:0},
    uViewSide:{value:null},uSideProjection:{value:new T.Matrix4()},
    uSalonPlane:{value:new T.Vector4()},uSalonClip:{value:0},uRainTime:{value:0},uTimetableTime:{value:0},
    uDoorCount:{value:0},uDoors:{value:Array.from({length:6},()=>new T.Vector4())},uDoorOpen:{value:0},
    uLamps:{value:null},uLampFloor:{value:null},uLampGrid:{value:new T.Vector2()},uUrbanDatum:{value:0},
    uShadowTransform:{value:new T.Matrix4()},uSunDirection:{value:new T.Vector3(.614,.72,-.393).normalize()},
    uNoise:{value:noise},uSize:{value:new T.Vector2()},uFloor:{value:null},
    uHighBeam:{value:0},uMirror:{value:0},uLevel:{value:.365},uFade:{value:0},uHall:{value:1},uSun:{value:0},
    uHead:{value:new T.Vector3()},uForward:{value:new T.Vector3()},uOrigin:{value:new T.Vector3()},uMouth:{value:new T.Vector4()},
    uOppositeMouth:{value:new T.Vector4()},
    uBoreAxis:{value:new T.Vector4()},uBoreStep:{value:0},uBoreProfile:{value:new Float32Array(17*4)},
    uLinear:{value:0},uOffset:{value:0},uRain:{value:0},uNight:{value:0}
  }
  const main=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide})
  const tunnel=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide,defines:{HALL_SURFACES:1}})
  const tunnelMotion=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide,defines:{HALL_MOTION:1}})
  const glazing=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide,
    transparent:true,depthWrite:false,forceSinglePass:true,defines:{GLAZING:1}})
  const flare=canvas(128,128,(p,w,h)=>{
    const g=p.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'rgba(255,255,255,1)')
    g.addColorStop(.08,'rgba(255,255,255,.62)')
    g.addColorStop(.26,'rgba(255,255,255,.16)')
    g.addColorStop(.6,'rgba(255,255,255,.04)')
    g.addColorStop(1,'rgba(255,255,255,0)')
    p.fillStyle=g;p.fillRect(0,0,w,h)
  })
  const shadow=canvas(128,128,(p,w,h)=>{
    const g=p.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'rgba(3,9,16,.91)'); g.addColorStop(.5,'rgba(3,9,16,.48)');g.addColorStop(1,'rgba(3,9,16,0)')
    p.fillStyle=g;p.fillRect(0,0,w,h)
  })
  function doorLight(doors,side,openness){
    // Both fleets have a door in the first carriage. Its current transform
    // also defines the side mirrors and rain boundary in passenger view.
    materials.passengerCar=doors[0]?.leaf.parent
    const open=T.MathUtils.smoothstep(openness,.13,1)
    uniforms.uDoorOpen.value=open
    let count=0
    if(open>0)for(const {leaf,z,sgn,locked} of doors){
      if(sgn<0 || locked || count>=uniforms.uDoors.value.length)continue
      const m=leaf.parent.matrix.elements
      const x=1.285*side
      uniforms.uDoors.value[count++].set(m[12]+m[0]*x+m[8]*z,m[14]+m[2]*x+m[10]*z,m[0]*side,m[2]*side)
    }
    uniforms.uDoorCount.value=count
  }
  const twins=[main,tunnel,tunnelMotion,glazing].map(material=>clippable(material).userData.clipped)
  // Paint on a wall, lit like the concrete behind it.
  function mural(map){
    const material=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
      uniforms:{...uniforms,uMural:{value:map}},defines:{MURAL:1},
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
    return material
  }
  const materials={main,tunnel,tunnelMotion,glazing,uniforms,flare,shadow,mural,doorLight,passengerCar:null,
    shared:new Set([main,tunnel,tunnelMotion,glazing,...twins,flare,shadow,noise,stone,emptyDepth])}
  return materials
}
