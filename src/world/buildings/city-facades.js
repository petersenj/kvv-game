import * as T from 'three'
import { urbanLighting } from '../../rendering/lens-light.js'

// Each 256 px stamp covers one bay of one storey. The red and green
// channels hold the warm trim, blue is the glass mask and alpha covers
// the wall. Premultiplication preserves the thin frames in the mip chain.
function makeAtlas(){
  const c=document.createElement('canvas')
  c.width=c.height=2048
  const g=c.getContext('2d')
  const ink=(r,b=r)=>'rgb('+r+','+b+',0)'
  const glass='#0000ff'
  function rect(x,y,w,h,fill){
    g.fillStyle=fill
    g.fillRect(x,y,w,h)
  }
  function shade(x,y,w,h,a,b,horizontal=false){
    const fill=g.createLinearGradient(x,y,x+(horizontal?w:0),y+(horizontal?0:h))
    fill.addColorStop(0,a);fill.addColorStop(1,b)
    rect(x,y,w,h,fill)
  }
  function arch(x,y,w,h,r,fill){
    g.fillStyle=fill
    g.beginPath()
    g.moveTo(x,y+h);g.lineTo(x,y+r)
    g.ellipse(x+w*.5,y+r,w*.5,r,0,Math.PI,2*Math.PI)
    g.lineTo(x+w,y+h);g.closePath();g.fill()
  }
  function sill(x,y,w,depth=8){
    shade(x+4,y+depth,w,17,'rgba(24,22,0,.59)','rgba(43,38,0,0)')
    rect(x,y,w,depth,ink(156,146))
    rect(x,y,w,3,ink(244,239))
    rect(x,y+depth-2,w,2,ink(116,109))
  }
  function windowBay(row,variant){
    const period=row===1,office=row===3,factory=row===4
    const w=[124,119,166,224,198][row],h=[137,155,126,150,90][row]
    const x=128-w/2,y=[42,39,50,45,38][row]
    const frame=office||factory ? ink(107,112) : ink(229,226)
    if(period){
      // Carved lintel, fluted reveals and two corbels under the sill.
      rect(x-12,y-11,w+24,h+21,ink(165,141))
      rect(x-10,y-9,w+20,h+18,ink(220,204))
      rect(x-4,y-4,w+8,h+9,ink(147,131))
      for(const d of [x-7,x+w+4]){
        rect(d,y+1,2,h-2,ink(191,169))
        rect(d,y+h+11,8,14,ink(145,128))
        rect(d-2,y+h+12,8,10,ink(206,187))
      }
      sill(x-18,y-16,w+36,7)
      rect(121,y-14,15,16,ink(240,219))
      rect(120,y-14,17,3,ink(255,235))
      if(variant%3===0){
        rect(x+11,y+h+15,w-22,27,ink(182,161))
        rect(x+13,y+h+17,w-26,24,ink(218,201))
        rect(x+18,y+h+21,w-36,15,ink(193,175))
      }
    }else{
      rect(x-3,y-3,w+6,h+6,ink(182,178))
      if(office)rect(0,y+h+7,256,7,ink(104,107))
    }
    rect(x,y,w,h,ink(59,60))
    rect(x+5,y+6,w-8,h-8,frame)
    rect(x+10,y+11,w-18,h-18,glass)
    const left=x+10,top=y+11,inner=w-18
    if(!office && !factory && (variant===2 || variant===6)){
      // Translucent folded curtains behind the sash.
      for(let j=0;j<20;j++){
        const k=112+Math.round(Math.sin(j*1.94)*38)
        const width=variant===2?1.15:1.75
        const color='rgba('+k+','+(k-6)+',0,.79)'
        rect(left+j*width,top,width+.2,h-18,color)
        rect(left+inner-(j+1)*width,top,width+.2,h-18,color)
      }
    }
    if(variant===1 || variant===4 || variant===7 || factory && variant===6){
      const drop=(h-18)*(variant===1?.26:variant===4?.57:.91)
      rect(left,top,inner,drop,ink(80,81))
      for(let j=0;j<drop-4;j+=4){
        rect(left,top+j,inner,3,ink(181,178))
        rect(left,top+j,inner,1,ink(226,224))
      }
    }
    const divisions=factory?7:row===2 || office?3:2
    for(let i=1;i<divisions;i++){
      const u=x+1+(w-2)*i/divisions
      rect(u-2,top,factory?3:7,h-18,ink(50,53))
      rect(u-3,top,factory?2:6,h-18,frame)
      rect(u-3,top,1,h-18,ink(235,233))
    }
    if(period || office || factory){
      const t=top+(factory?35:period?33:26)
      rect(left,t,inner,6,ink(58))
      rect(left,t-1,inner,factory?3:5,frame)
    }
    shade(left,top,inner,16,'rgba(9,8,0,.59)','rgba(17,17,0,0)')
    shade(left,top,12,h-18,'rgba(20,19,0,.46)','rgba(19,18,0,0)',true)
    sill(x-(period?16:6),y+h,w+(period?32:12),period?9:6)
    if(!office && !factory && variant===5){
      // Narrow iron guard, seen on full-height French windows.
      for(let j=0;j<14;j++)rect(x-1+j*(w+1)/13,y+h-33,2,33,ink(57,61))
      rect(x-5,y+h-37,w+10,4,ink(52,57))
      rect(x-5,y+h-37,w+10,1,ink(149,150))
      rect(x-4,y+h-7,w+8,3,ink(61,62))
    }
  }
  function archedBay(row,variant){
    const church=row===5
    const w=church?105:140,x=128-w/2
    const h=church?172:160,y=church?28:35,r=church?48:31
    arch(x-9,y-7,w+18,h+20,r+9,ink(134,111))
    arch(x-7,y-9,w+13,h+17,r+8,ink(208,184))
    arch(x,y,w,h,r,ink(100,82))
    arch(x+7,y+6,w-14,h-9,r-6,ink(42,43))
    arch(x+11,y+11,w-22,h-15,r-11,glass)
    if(church){
      // Paired lancets, central mullion and a small tracery wheel.
      for(let i=0;i<2;i++){
        const u=x+11+i*42
        arch(u,y+44,41,h-47,25,ink(162,138))
        arch(u+5,y+49,31,h-57,21,glass)
        rect(u+19,y+54,2,h-62,ink(59,55))
      }
      for(let j=0;j<6;j++)rect(x+13,y+74+j*16,w-26,2,ink(66,62))
      g.beginPath();g.arc(128,y+31,15,0,Math.PI*2);g.strokeStyle=ink(181,158);g.lineWidth=5;g.stroke()
      rect(126,y+18,4,26,ink(157,133))
      rect(114,y+29,28,4,ink(157,133))
    }else{
      for(let j=1;j<3;j++)rect(x+9+(w-20)*j/3,y+17,5,h-22,ink(226,219))
      rect(x+9,y+49,w-18,6,ink(215,211))
      if(variant%3===0)rect(x+8,y+105,w-16,4,ink(193,189))
      rect(119,y-12,18,18,ink(236,212))
    }
    sill(x-13,y+h,w+26)
  }
  function special(variant){
    const old=variant<2
    if(variant<=2){
      const w=variant===1 ? 145 : 119,x=128-w/2
      const tint=old?ink(97,68):ink(67,74)
      rect(x-10,46,w+20,210,ink(170,156))
      rect(x-6,50,w+12,206,ink(218,205))
      rect(x,54,w,202,ink(49,45))
      rect(x+5,59,w-10,197,tint)
      rect(x+11,65,w-22,26,glass)
      for(let i=0;i<2;i++){
        const u=x+10+i*(w-17)/2,b=(w-27)/2
        rect(u,99,b,old?91:134,ink(42,38))
        rect(u+3,102,b-6,old?85:128,glass)
        if(old){
          rect(u+b/2-2,102,4,85,tint)
          rect(u,195,b,42,ink(52,39))
          rect(u+3,198,b-6,36,ink(137,101))
          rect(u+6,201,b-12,31,tint)
        }
      }
      rect(124,155,3,27,ink(238,207))
      rect(x-24,149,10,23,ink(110,110))
      for(let j=0;j<4;j++)rect(x-22,152+j*4,5,2,ink(222,221))
      sill(x-16,39,w+32)
      rect(x-7,248,w+14,8,ink(139,137))
    }else if(variant===3){
      rect(13,40,230,216,ink(78,74))
      rect(19,48,218,206,ink(173,171))
      for(let i=0;i<12;i++){
        rect(19,49+17*i,218,2,ink(207,206))
        rect(19,63+17*i,218,2,ink(113,111))
      }
      rect(120,184,16,5,ink(53,53))
    }else if(variant<6){
      const trim=variant===4?ink(68,76):ink(110,74)
      rect(2,34,252,222,trim)
      rect(8,51,240,195,glass)
      rect(6,45,244,4,ink(185,166))
      rect(5,91,246,6,trim)
      for(const x of [25,102,183]){
        rect(x,52,2,17,ink(74,69))
        rect(x-10,69,22,4,ink(250,229))
      }
      for(const x of [76,173]){
        rect(x,49,7,198,trim)
        rect(x,49,1,198,ink(204,195))
      }
      rect(88,158,3,34,ink(220,204))
      for(let j=0;j<2;j++)for(const x of [7,180]){
        for(let i=0;i<10;i++){
          const v=(i*17+j*11+variant*13)%26
          rect(x+i*7,177+j*29-v,6,v,ink(94+v*3,84+(i*11)%56))
        }
        rect(x,177+j*29,68,4,ink(167,142))
      }
      rect(5,246,245,4,ink(172,170))
    }else if(variant===6){
      rect(0,0,256,256,glass)
      rect(0,0,8,256,ink(77,81));rect(7,0,2,256,ink(151,159))
      rect(0,186,256,70,ink(109,120))
      rect(0,185,256,5,ink(57,62));rect(0,228,256,3,ink(85,91))
    }else{
      arch(20,24,216,234,61,ink(167,141))
      arch(29,31,198,226,57,ink(71,64))
      arch(34,36,188,221,52,glass)
      for(let i=0;i<6;i++)rect(52+i*30,58,4,190,ink(76,75))
      for(const v of [86,118,150,185])rect(32,v,192,4,ink(69,70))
      rect(31,188,194,68,ink(73,66))
      for(let i=0;i<5;i++)rect(35+i*38,192,33,52,glass)
    }
  }
  for(let row=0;row<8;row++)for(let v=0;v<8;v++){
    g.save()
    g.translate(256*v,256*row)
    g.beginPath();g.rect(0,0,256,256);g.clip()
    if(row<5)windowBay(row,v)
    else if(row<7)archedBay(row,v)
    else special(v)
    g.restore()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.NoColorSpace
  map.premultiplyAlpha=true
  map.anisotropy=4
  return map
}

const vertexShader=/* glsl */ `
attribute vec4 surface,detail;
attribute float foundationY;
varying vec4 vSurface,vDetail;
varying vec3 vWorld,vLocal,vNormal;
varying vec2 vUV;
void main(){
  vec4 q=modelMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*viewMatrix*q;
  vSurface=surface;
  vDetail=detail;
  vUV=uv;
  vWorld=q.xyz;
  vLocal=position;
  vLocal.y-=foundationY;
  vNormal=normal;
}`

const fragmentShader=/* glsl */ `
uniform sampler2D uFacade,uNoise;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowTransform;
uniform vec3 uSunDirection,uOrigin;
uniform float uSun,uShadows,uMirror,uLevel,uRain,uNight,uLinear;
varying vec4 vSurface,vDetail;
varying vec3 vWorld,vLocal,vNormal;
varying vec2 vUV;

float joint(float value,float thickness){
  float px=max(.00001,fwidth(value));
  float edge=abs(fract(value+.5)-.5);
  return (1.-smoothstep(thickness-.5*px,thickness+.5*px,edge))*min(1.,2.*thickness/px);
}
${urbanLighting}
vec3 roofFinish(vec3 paint,float style,vec2 p){
  if(style==17. || style==18.){
    vec2 grid=p*(style==17.?vec2(4.86,3.35):vec2(4.8,5.));
    if(style==18.)grid.x+=mod(floor(grid.y),2.)*.5;
    float ridge=sin(6.28318*grid.x)*max(0.,1.-fwidth(grid.x)*1.25);
    paint*=1.+ridge*.089-joint(grid.x,.022)*.22-joint(grid.y,.035)*.32
      +joint(grid.y-.062,.022)*.12;
  }else if(style==19.){
    paint*=1.-joint(p.x*1.5,.018)*.36+joint(p.x*1.5-.03,.01)*.18;
  }else if(style==22.){
    float rib=max(joint(p.x*.62,.029),joint(p.y*.35,.023));
    paint=mix(paint*1.16,vec3(.22,.25,.26),rib);
  }else if(style==23.){
    paint*=1.-joint(p.y*2.15,.016)*.4-joint(p.x+.5*floor(p.y*2.15),.009)*.31;
  }else{
    paint*=1.-joint(p.x*.21,.0015)*.24-joint(p.y*.25,.0015)*.21;
  }
  return paint;
}
vec3 cladding(vec3 base,float material,vec2 p,float style){
  if(material==1. || material==2.){
    vec2 grid=p*(material==1.?vec2(1.05,2.4):vec2(3.77,12.));
    grid.x+=mod(floor(grid.y),2.)*.5;
    float seam=max(joint(grid.x,.012),joint(grid.y,.028));
    float fleck=texture2D(uNoise,(floor(grid)+.5)/256.).r-.5;
    base*=1.+fleck*.16*max(0.,1.-fwidth(grid.y));
    base=mix(base,material==1.?base*.66:vec3(.75,.67,.59),seam*.85);
  }else if(material==3. || material==4.){
    float strip=p.x*(material==4.?5.1:3.3);
    base*=1.-.33*joint(strip,.036)+.11*joint(strip+.052,.033);
  }else if(material==5.){
    base*=1.-.21*max(joint(vUV.x,.002),joint(vUV.y,.002));
  }
  if(style==3. || style==8. || style==10.){
    base*=1.-.245*joint(vUV.y+.016,.014)+.14*joint(vUV.y-.006,.008);
    if(vUV.y<1.)base*=1.-.17*joint(p.y*2.3,.018);
  }
  if(style==11.)base*=1.-joint(p.y*.53,.009)*.2;
  return base;
}

// Vary occupancy independently from the sash pattern. The reflected skyline
// moves with the eye, while curtains and the room beyond stay in their bay.
vec3 glazing(vec3 eye,vec3 n,vec4 room,vec2 q,float fresnel,float style,bool shop){
  vec3 ray=reflect(-eye,n);
  float view=dot(eye,vec3(n.z,0.,-n.x));
  vec2 back=q+vec2(view,-eye.y)*.27;
  float roomWall=smoothstep(.14,.2,abs(back.x-room.z));
  float cornice=smoothstep(.64,.7,back.y);
  float horizon=textureLod(uNoise,(floor(vec2(ray.x,ray.z)*16.)+.5)/256.,0.).g;
  float sky=smoothstep(.014,.104,ray.y-.12*horizon);
  vec3 reflected=mix(vec3(.20,.26,.30)+horizon*.073,vec3(.62,.752,.84),sky);
  reflected*=mix(1.,.72,uRain)*mix(1.,.15,uNight);
  float office=step(4.5,style)*(1.-step(6.5,style))+float(style==9.);
  float lit=smoothstep(.57,.68,room.x);
  if(shop || style==10.)lit=.97;
  if(style==7.)lit*=.28;
  vec3 light=mix(vec3(1.,.725,.438),vec3(.74,.866,1.),smoothstep(.70,.96,room.y+office*.17));
  vec3 interior=vec3(.095,.12,.143)*(.61+room.w*.81)*mix(1.,.37,uNight);
  interior+=uNight*lit*light*(.67+.12*roomWall+.19*cornice+.15*room.z);
  float show=clamp(.39+.46*fresnel+.13*office-.15*uNight*lit,.1,.91);
  return mix(interior,reflected,show)+uNight*lit*light*.135;
}

void main(){
  if(uMirror>.5 && vWorld.y<uLevel+.017)discard;
  vec3 eye=cameraPosition-vWorld;
  float distanceToEye=length(eye);
  eye/=max(.001,distanceToEye);
  vec3 n=normalize(vNormal);
  if(dot(n,eye)<0.)n=-n;
  float fresnel=pow(max(0.,1.-abs(dot(n,eye))),3.);
  float style=floor(vSurface.w+.5);
  vec4 info=floor(vDetail+.5);
  vec3 paint=vSurface.rgb/255.;
  vec2 p=style>=16.?vUV:vec2(dot(vLocal.xz,vec2(n.z,-n.x)),vLocal.y);
  float fine=texture2D(uNoise,p*.244).r-.5;
  float stain=texture2D(uNoise,p*vec2(.004,.00088)).g-.5;
  float coarse=texture2D(uNoise,p*.015).b-.5;
  paint*=1.+fine*.145+stain*.098+coarse*.064;
  vec3 glass=vec3(0.);
  if(style>=16.){
    paint=roofFinish(paint,style,p);
    paint*=1.-.05*uRain;
  }else{
    paint=cladding(paint,info.y,p,style);
    if(style!=9. && style!=12.){
      paint*=.69+.31*smoothstep(.015,.16,vLocal.y)+.08*joint(vLocal.y-.4,.023)*float(vLocal.y<.8);
      if(vLocal.y<.4)paint=mix(paint,vec3(.36,.34,.31),.44);
    }
    vec2 cell=floor(vUV),q=fract(vUV),dx=dFdx(vUV),dy=dFdy(vUV);
    float levels=mod(info.w,128.);
    if(cell.y<levels && cell.y>=0.){
      vec2 address=cell+vec2(info.x,info.x*37.);
      vec4 room=textureLod(uNoise,(address+.5)/256.,0.);
      float variant=floor(room.y*7.999);
      float row=style==3.?1.:style==4.?2.:style==5.?3.:style==6.?4.:style==7.?5.:
        (style==8. || style==10.)?6.:0.;
      bool entrance=cell.y==0. && cell.x+1.==info.z;
      bool shop=cell.y==0. && info.w>=128.;
      if(style==1.){row=7.;variant=3.;}
      else if(style==10. && cell.y==0.){row=7.;variant=7.;}
      else if(shop){row=7.;variant=4.+mod(info.x,2.);}
      else if(entrance){row=7.;variant=style==3. || style==8.?1.:style==2.?0.:2.;}
      else if(style==9.){row=7.;variant=6.;}
      vec2 a=(vec2(variant,7.-row)+.013+q*.974)*.125;
      vec4 stamp=textureGrad(uFacade,a,dx*.12175,dy*.12175);
      vec3 trim=vec3(stamp.rg,max(0.,1.65*stamp.g-.67*stamp.r));
      paint=paint*(1.-stamp.a)+trim;
      if(stamp.b>.001)glass=stamp.b*glazing(eye,n,room,q,fresnel,style,shop);
    }
    paint*=.76+.24*smoothstep(0.,2.8,vLocal.y);
  }
  vec3 col=paint*cityLight(vWorld,n)+glass;
  col+=uRain*max(n.y,0.)*vec3(.17,.21,.24)*fresnel*(1.-.65*uNight);
  col=cityHaze(col,distanceToEye);
  col=mix(vec3(.014,.028,.052),col,outsideLight(vWorld,uSun));
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
  if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
}`

const materials=new WeakMap()
export function cityMaterial(mat){
  if(materials.has(mat))return materials.get(mat)
  const atlas=typeof document==='undefined' ? null : makeAtlas()
  const material=new T.ShaderMaterial({
    vertexShader,fragmentShader,side:T.DoubleSide,
    uniforms:{...mat.uniforms,uFacade:{value:atlas}}
  })
  materials.set(mat,material)
  mat.shared.add(material)
  if(atlas){atlas.anisotropy=mat.filtering??4;mat.shared.add(atlas)}
  return material
}
