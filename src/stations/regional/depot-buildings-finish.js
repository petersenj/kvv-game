import * as T from 'three'
import {Batch,S} from '../../rendering/geometry.js'
import {urbanLighting} from '../../rendering/lens-light.js'

// Reuse the game's shadows, fog and irradiance. The station material adds
// measured roof planes, continuous masonry joints and recessed rooms visible
// through the individually modelled sashes. One additional draw per tile.
const vertexShader=/* glsl */`
attribute vec4 tone;
attribute vec3 panel;
varying vec4 vT;
varying vec3 vLocal,vWorld,vN,vPanel;
void main(){
  vec4 q=modelMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*viewMatrix*q;
  vLocal=position;vWorld=q.xyz;vT=tone;vPanel=panel;vN=normal;
}
`
const fragmentShader=/* glsl */`
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowTransform;
uniform vec3 uSunDirection,uOrigin;
uniform float uSun,uShadows,uMirror,uLevel,uRain,uNight,uLinear,uTimetableTime;
uniform sampler2D uNoise;
varying vec4 vT;
varying vec3 vLocal,vWorld,vN,vPanel;
${urbanLighting}
float lineWidth(float x,float width,float px){
  px=max(px,.0001);
  return min(1.,width*2./px)*(1.-smoothstep(width-.5*px,width+.5*px,abs(fract(x+.5)-.5)));
}
float seam(float x,float width){return lineWidth(x,width,fwidth(x));}
vec4 seed(vec2 id){return textureLod(uNoise,(mod(id,256.)+.5)/256.,0.);}
vec3 interior(vec3 eye,vec3 n,vec2 q,vec4 pattern,float type){
  // The pane is the opening into a box. Intersect all visible room planes
  // with the eye ray to place a ceiling, back wall, floor and partitions.
  vec3 p=vec3(q*vec2(.72,.76)+vec2(.14,.11),.0);
  vec3 d=vec3(-dot(eye,vec3(n.z,0.,-n.x)),-eye.y,max(.04,dot(eye,n))*.89);
  vec3 bound=mix(p,1.-p,step(0.,d))/max(abs(d),vec3(.00001));
  float t=min(bound.x,min(bound.y,bound.z));
  vec3 hit=p+t*d;
  float ceiling=step(.999,hit.y),flooring=1.-step(.001,hit.y);
  float side=step(bound.x,t+.0001);
  float corridor=step(6.5,type);
  float activeRoom=step(5.5,type);
  float light=activeRoom*mix(.25,1.26,uNight);
  float cold=smoothstep(.71,.99,pattern.g)*.79;
  vec3 bulbs=mix(vec3(.99,.757,.488),vec3(.725,.866,1.),cold);
  vec3 base=mix(vec3(.184,.164,.149),vec3(.18,.207,.237),pattern.r);
  float u=mix(hit.x,hit.z,side);
  float wall=1.-flooring-ceiling;
  float print=step(.36,hit.y)*step(hit.y,.68)*step(.32,u)*step(u,.622)*wall;
  float dado=(1.-smoothstep(.24,.25,hit.y))*wall;
  float lamp=ceiling*(1.-smoothstep(.037,.053,abs(hit.z-.46)))*
             (1.-smoothstep(.216,.24,abs(hit.x-.52)));
  float bookcase=step(.32,pattern.g)*step(.72,u)*step(hit.y,.63)*wall;
  float shelves=bookcase*seam(hit.y*8.,.065);
  float shade=.42+.39*ceiling+.24*hit.y+.045*pattern.r-.135*side;
  shade*=1.-.33*print-.51*bookcase+.36*shelves-.31*dado;
  shade+=.31*ceiling*exp(-7.*abs(hit.z-.46));
  shade+=flooring*(.11+.08*seam(hit.x*4.,.02));
  vec3 room=base*shade*(.931-.63*uNight)+bulbs*shade*light;
  room+=bulbs*lamp*(.57+uNight)*activeRoom;
  if(corridor>.5){
    float fascia=step(.703,hit.y)*step(hit.y,.814)*wall;
    room=mix(room,vec3(.037,.075,.149),fascia);
    room+=vec3(.58,.607,.65)*fascia*seam(hit.y*26.,.26)*step(.33,fract(hit.x*9.));
    float vending=step(.41,pattern.r)*step(.59,hit.x)*step(hit.x,.785)*step(.14,hit.y)*step(hit.y,.66)*wall;
    room=mix(room,vec3(.64,.147,.115),vending);
    room+=vending*step(.45,hit.y)*step(hit.y,.55)*vec3(.09,.36,.45);
    room+=vec3(.224,.169,.092)*light*max(.0,hit.y-.14);
  }else{
    float drop=step(.64,pattern.b)*(.21+.55*pattern.r);
    float slats=step(1.-drop,q.y)*step(q.y,1.);
    room=mix(room,vec3(.31,.28,.237)*(.83+.25*seam(q.y*32.,.22)),slats);
    float curtain=step(.76,pattern.a)*step(.34,abs(q.x-.5));
    room=mix(room,vec3(.52,.469,.388)*(.86+.14*cos(q.x*98.)),curtain*.69);
  }
  return room;
}
vec3 glass(vec3 eye,vec3 n,float type){
  vec4 pattern=seed(vec2(vPanel.z,13.*vPanel.z));
  vec3 r=reflect(-eye,n);
  float f=pow(1.-clamp(dot(eye,n),0.,1.),3.);
  vec2 q=vPanel.xy;
  vec3 room=interior(eye,n,q,pattern,type);
  float phi=atan(r.x,r.z)*8.;
  vec4 skyline=seed(vec2(floor(phi),floor(vPanel.z*.013)));
  float roof=.019+.182*skyline.r;
  float sky=smoothstep(roof-.026,roof+.025,r.y);
  vec3 reflectBuilding=mix(vec3(.16,.196,.231),vec3(.379,.356,.309),skyline.g);
  reflectBuilding*=1.-.29*step(.44,fract(phi*5.))*step(.45,fract(r.y*21.));
  vec3 reflectSky=mix(vec3(.649,.712,.762),vec3(.297,.46,.704),smoothstep(.025,.75,r.y));
  vec3 reflection=mix(reflectBuilding,reflectSky,sky);
  reflection*=mix(1.,.32,uNight)*(.806+.19*pattern.r);
  float light=step(5.5,type);
  vec3 color=mix(room,reflection,clamp(.369+.46*f-.24*uNight*light,.08,.91));
  float frame=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
  color*=mix(.68,1.,smoothstep(.0,.082,frame));
  color+=vec3(.032,.049,.061)*(.87-.64*uNight);
  return color;
}
// A single reflected skyline crosses the whole glass curtain. Metre-based
// coordinates keep the view into the hall continuous behind the mullions.
vec3 concourse(vec3 eye,vec3 n){
  vec3 r=reflect(-eye,n);
  vec2 q=vPanel.xy;
  float facing=max(.085,dot(eye,n));
  float shift=dot(eye,vec3(n.z,0.,-n.x))/facing;
  float ceiling=clamp((vPanel.z-q.y)/max(-eye.y,.0001)*facing,0.,12.);
  float depth=eye.y<0.?ceiling:min(12.,q.y*facing/max(eye.y,.002));
  vec2 back=q-vec2(shift,eye.y/facing)*depth;
  float endwall=step(11.98,depth);
  vec2 cell=vec2(back.x*.177,depth*.242);
  float daylight=1.-uNight;
  vec3 light=mix(vec3(.87,.652,.391),vec3(.501,.556,.542),daylight);
  float lightstrip=(1.-smoothstep(.046,.089,abs(fract(cell.y)-.5)))*
    (1.-smoothstep(.28,.319,abs(fract(cell.x)-.5)));
  vec3 room=light*(.349+.105*seed(floor(cell)).r);
  if(endwall>.5){
    float service=step(.49,fract(cell.x))*step(1.,back.y)*step(back.y,3.);
    room=mix(room,vec3(.12,.133,.138),service);
    if(back.y>3.1&&back.y<3.72&&fract(cell.x*.33)<.51){
      room=vec3(.037,.081,.163);
      if(back.y>3.23&&back.y<3.47)room+=.31*seam(cell.x*14.,.15);
    }
    room*=1.-.53*seam(cell.x,.029);
  }else if(eye.y<0.){
    room+=light*lightstrip*(.73+.45*uNight);
    room*=1.-.18*seam(cell.y,.027);
  }else room*=.67-.12*seam(cell.y*4.,.034);
  vec2 view=vec2(dot(r,vec3(n.z,0.,-n.x)),r.y)/max(.21,dot(r,n));
  view=q*.043+view*.95;
  vec4 block=seed(vec2(floor(view.x*2.7),39.));
  float skyline=.12+block.r*.34;
  vec3 street=mix(vec3(.39,.362,.31),vec3(.19,.24,.286),block.g);
  street*=1.-.25*step(.44,fract(view.x*17.))*step(.42,fract(view.y*7.9));
  vec3 sky=mix(vec3(.67,.756,.81),vec3(.301,.46,.693),smoothstep(.19,1.3,view.y));
  vec3 reflectance=mix(street,sky,smoothstep(skyline-.01,skyline+.01,view.y))*(.21+.79*daylight);
  vec4 blind=seed(vec2(floor(q.x*.47),47.));
  if(blind.r>.67 && q.y>3.2 && q.y<vPanel.z-.86){
    room=mix(room,vec3(.69,.667,.579)*(.48+.42*daylight-.158*seam(q.y*13.,.12)),.84);
  }
  float fresnel=pow(1.-clamp(facing,0.,1.),3.);
  return mix(room,reflectance,.196+.307*daylight+.39*fresnel)*vec3(.927,.988,1.);
}
void main(){
  if(uMirror>.5 && vWorld.y<uLevel+.017)discard;
  vec3 eye=cameraPosition-vWorld;
  float distanceToEye=length(eye);
  eye/=max(.001,distanceToEye);
  vec3 n=normalize(vN);
  if(dot(n,eye)<0.)n=-n;
  float kind=floor(vT.w+.5);
  vec3 color=vT.rgb;
  if(kind==8.){
    vec2 p=vPanel.xy*2.-1.;
    float radius=length(p);
    if(radius>1.)discard;
    float angle=atan(p.x,p.y);
    float mark=step(.73,radius)*step(.94,cos(angle*12.));
    float minute=8.*60.+12.+floor(uTimetableTime/60.);
    float hour=minute*.00872664626;
    float hand=minute*.1047197551;
    float ink=max(mark,step(.969,cos(angle-hour))*step(radius,.52));
    ink=max(ink,step(.996,cos(angle-hand))*step(radius,.77));
    ink=max(ink,step(radius,.067));
    if(vPanel.z>1.5){
      // Open metal markers on the stone itself, as in Pforzheim.
      float ticks=step(.76,radius)*step(.97,cos(angle*12.));
      float hands=max(step(.997,cos(angle-hour))*step(radius,.56),step(.999,cos(angle-hand))*step(radius,.88));
      if(max(ticks,hands)<.5 && radius>.065 && abs(radius-.82)>.022)discard;
      color=vec3(.937,.796,.552)*(.95-.19*uNight);
    }else{
      bool enamel=vPanel.z>.5;
      color=enamel ? mix(vec3(.912,.889,.807),vec3(.067,.064,.056),ink)
                   : mix(vec3(.16,.109,.081),vec3(.959,.862,.595),ink);
      color=mix(color,enamel?vec3(.211,.17,.131):vec3(.382,.233,.15),step(.918,radius));
    }
  }else if(kind==9.){
    color=concourse(eye,n);
  }else if(kind>=5. && kind<8.){
    color=glass(eye,n,kind);
  }else{
    vec2 axis=length(n.xz)>.001?normalize(vec2(n.z,-n.x)):vec2(1.,0.);
    vec2 uv=vec2(dot(vLocal.xz,axis),vLocal.y);
    float fade=smoothstep(32.,108.,distanceToEye);
    if(kind==3. || kind==4.){
      if(kind==3.){
        uv.y=dot(vLocal,normalize(cross(n,vec3(axis.x,0.,axis.y))));
        vec2 course=uv*vec2(4.87,3.34);
        float tile=seed(floor(course)).r-.5;
        float rib=cos(course.x*6.2831853);
        color*=1.+(.16*tile+.074*rib)*(1.-fade);
        color*=1.-.27*seam(course.x,.032)-.3*seam(course.y,.049)+.139*seam(course.y+.098,.027);
      }else{
        uv=vLocal.xz;
        color*=1.-.19*seam(uv.x*1.14,.014)-.09*seam(uv.y*.27,.003);
      }
      color*=1.-.12*uRain;
    }else{
      if(kind==10.){
        vec2 grid=uv*vec2(2.93,8.48);
        float px=fwidth(grid.x);
        grid.x+=seed(vec2(42.,floor(grid.y))).r;
        vec4 stone=seed(floor(grid));
        float gap=max(lineWidth(grid.x,.022,px),seam(grid.y,.063));
        color*=1.+.39*(stone.r-.5)*(1.-fade)-.36*gap;
        if(stone.g>.974)color=mix(color,vec3(.937,.723,.332),.76*(1.-fade));
      }else if(kind>0.){
        bool brick=kind==1.;
        vec2 grid=uv*(brick?vec2(3.92,12.6):vec2(1.11,2.52));
        float linePx=fwidth(grid.x);
        grid.x+=mod(floor(grid.y),2.)*.5;
        float grain=seed(floor(grid)).r-.5;
        float gap=max(lineWidth(grid.x,brick?.017:.008,linePx),seam(grid.y,brick?.058:.012));
        color*=1.+(brick?.28:.12)*grain*(1.-fade);
        color=mix(color,brick?vec3(.745,.688,.622):color*.73,gap*.84);
      }
      color*=.73+.27*smoothstep(0.,1.4,vLocal.y);
    }
    float fine=texture2D(uNoise,uv*.19).r-.5;
    float worn=texture2D(uNoise,uv*vec2(.039,.0046)).g-.5;
    float stain=texture2D(uNoise,uv*.0023).b-.5;
    color*=1.+.118*fine+.083*worn+.154*stain;
    color*=cityLight(vWorld,n);
  }
  color=cityHaze(color,distanceToEye);
  color=mix(vec3(.014,.028,.052),color,outsideLight(vWorld,uSun));
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
  if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
}
`
const materials=new WeakMap()
function finish(mat){
  if(!mat.uniforms || !mat.shared)return mat.main
  if(materials.has(mat))return materials.get(mat)
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:mat.uniforms,side:T.DoubleSide})
  materials.set(mat,material)
  mat.shared.add(material)
  return material
}

export class StationBatch extends Batch{
  constructor(){
    super()
    this.skin=new Batch()
    this.panels=[]
  }
  clock(at,x,y,diameter,depth=.469,dial=0){
    const r=diameter*.5
    this.skin.quad(at(x-r,y-r,depth),at(x+r,y-r,depth),at(x+r,y+r,depth),at(x-r,y+r,depth),0xffffff,8)
    this.panels.push(0,0,dial,1,0,dial,1,1,dial,0,1,dial)
  }
  curtain(at,left,right,base,top,d=.046,offset=0){
    const h=top-base,u=offset+right-left
    this.skin.quad(at(left,base,d),at(right,base,d),at(right,top,d),at(left,top,d),0x293d45,9)
    this.panels.push(offset,0,h,u,0,h,u,h,h,offset,h,h)
  }
  surface(face,color,type){
    this.skin.fan(face,color,type)
    for(const p of face)this.panels.push(0,0,0)
  }
  // Arched fan lights have the same finish as the glass under the transom.
  fan(points,c,m=0){
    if(m!==S.window && m!==S.light)return super.fan(points,c,m)
    this.skin.fan(points,c,m===S.light?6:5)
    for(const p of points)this.panels.push(.46,.78,23)
  }
  quad(a,b,c,d,color,m=0){
    const glass=m===S.window||m===S.glass||(m===S.light&&d[1]-a[1]>.19)
    if(!glass)return super.quad(a,b,c,d,color,m)
    const type=m===S.light?(a[1]<.3?7:6):5
    this.skin.quad(a,b,c,d,color,type)
    const k=Math.floor(Math.abs(23*a[0]+37*a[2]+a[1]*14))%253
    this.panels.push(0,0,k,1,0,k,1,1,k,0,1,k)
  }
  assemble(mat,root){
    this.mesh(mat.main,root)
    const shell=this.skin.mesh(finish(mat),root)
    if(shell)shell.geometry.setAttribute('panel',new T.Float32BufferAttribute(this.panels,3))
  }
}
