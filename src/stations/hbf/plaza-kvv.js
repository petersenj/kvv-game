import * as T from 'three'
import { S } from '../../rendering/geometry.js'
import { complete } from '../../shared/steps.js'
import { passenger,writePose } from '../../passengers/passengers.js'
import { createSquare, face, local, print } from './hbf-square-parts.js'
import { lines } from '../../network/network.js'
import { linePaint } from '../../network/line-colors.js'
import { plazaSurvey,plazaTrack,localZ } from './plaza-survey.js'

// Coordinates and heights from OpenStreetMap contributors (ODbL),
// ways 89970073 and 274801743, entrance node 3633376974.
// The door faces the station portico. The separate map case faces the trams.
// References for the red fascia, silver blinds and the three service desks:
// A.Savin, Wikipedia, https://commons.wikimedia.org/wiki/File:Karlsruhe_asv2022-10_img17_Hauptbahnhof.jpg
// https://www.ka-news.de/region/karlsruhe/renovierung-abgeschlossen-kvv-kundenzentrum-wieder-geoeffnet-art-1314715
// https://www.kvv.de/service/kundenzentren.html
const trim=0x6d7376,ink=0x252a30,silver=0xb3b6b5,red=0xba1730
const width=6.56,depth=6.37
const panelTone=[1.18,1.14,1.07]

// North is at the top. Use the same platform polygons and simulated
// directions as the actual tracks. The case is visible from either side.
function orientationMap(g,w,h){
  g.fillStyle='#e7e8e4';g.fillRect(0,0,w,h)
  g.fillStyle='#263e57';g.fillRect(0,0,w,47)
  print(g,'Karlsruhe Hauptbahnhof',161,24,301,'650 23px Inter','#fcfdfc')
  print(g,'Bahnhofplatz',598,24,184,'600 20px Inter','#fcfdfc')
  g.fillStyle='#f6f7f3';g.fillRect(16,58,427,435)
  g.fillStyle='#bed2ac';g.fillRect(162,63,246,61)
  print(g,'Stadtgarten',286,95,187,'600 17px Inter','#53694b')
  g.fillStyle='#d3cfc5';g.fillRect(27,65,123,62);g.fillRect(26,398,405,83)
  g.fillRect(269,337,72,76)
  print(g,'Hauptbahnhof',228,436,267,'700 22px Inter')
  const project=([u,v])=>[303+u*2.7,398+v*5.7]
  for(const [color,polys] of [['#cad6d7',Object.values(plazaSurvey.platforms)],['#8d9da2',plazaSurvey.roofs]]){
    g.fillStyle=color
    for(const ring of polys){
      g.beginPath()
      for(const point of ring)g.lineTo(...project(point))
      g.closePath();g.fill()
    }
  }
  const directions={21:[],22:[],23:[],24:[]}
  for(const line of lines){
    if(!line.stops.includes('k89'))continue
    for(const [reverse,dest] of line.ends.entries()){
      const ids=reverse?[...line.stops].reverse():line.stops
      const at=ids.indexOf('k89')
      if(at===ids.length-1)continue
      const {ref}=plazaTrack(ids,at,line.id)
      directions[ref].push([line.id,dest,line.color])
    }
  }
  for(let i=0;i<4;i++){
    const ref=21+i
    g.beginPath();g.lineWidth=2.2;g.strokeStyle='#6b7779'
    for(let u=-100;u<44;u+=2)g.lineTo(...project([u,localZ(ref,u)]))
    g.stroke()
    const [x,y]=project([-77,localZ(ref,-77)])
    g.fillStyle='#325273';g.fillRect(x-14,y-11,28,21)
    print(g,String(ref),x,y,24,'bold 15px Arial','#fff')
    const row=58+i*111
    g.fillStyle='#2e5062';g.fillRect(461,row,226,19)
    print(g,'Gleis '+ref,501,row+10,76,'700 14px Inter','#fff')
    for(const [j,[id,dest,color]] of directions[ref].entries()){
      const top=row+22+j*12.7
      g.fillStyle=color;g.fillRect(461,top,32,12)
      print(g,id,477,top+6.6,26,'750 11px Inter',linePaint(id).ink)
      g.fillStyle='#232729';g.textAlign='left';g.font='550 11px Inter';g.fillText(dest,499,top+6.2,185)
    }
  }
  const [u,v]=project([-18.53,-9.375])
  g.fillStyle='#bd1235';g.fillRect(u-15,v-18,30,36)
  print(g,'KVV',u,v,26,'bold italic 12px Arial','#fff')
  print(g,'Sie sind hier',u-76,v,115,'650 15px Inter','#ae1c31')
}

function artwork({art}){
  art.tile('kvv',256,128,g=>{
    g.fillStyle='#fff'
    g.beginPath()
    g.moveTo(13,49);g.quadraticCurveTo(87,47,135,6);g.lineTo(162,6)
    g.quadraticCurveTo(135,30,99,49);g.lineTo(243,49);g.lineTo(239,67)
    g.lineTo(9,67);g.fill()
    g.beginPath()
    g.moveTo(234,72);g.quadraticCurveTo(167,76,137,123);g.lineTo(165,123)
    g.quadraticCurveTo(192,96,230,92);g.fill()
    g.transform(1,0,-.17,1,18,0)
    print(g,'KVV',78,101,142,'900 66px Inter','#fff')
  })
  art.tile('blinds',128,256,g=>{
    for(let i=0;i<32;i++){
      const y=i*8
      const fade=g.createLinearGradient(0,y,0,y+8)
      fade.addColorStop(0,'#555d62');fade.addColorStop(.33,'#bbbdb9')
      fade.addColorStop(.93,'#e1e4dc');fade.addColorStop(1,'#697073')
      g.fillStyle=fade;g.fillRect(0,y,128,8)
    }
    g.fillStyle='#31343848'
    for(const x of [18,108])g.fillRect(x,0,1.2,256)
  })
  art.tile('customer',768,94,(g,w,h)=>{
    print(g,'KVV Kundenzentrum',w/2,h*.54,w*.96,'italic 750 72px Arial','#121820')
  })
  art.tile('hours',288,312,(g,w)=>{
    g.fillStyle='#f8f6ef';g.fillRect(0,0,w,312)
    g.fillStyle='#bd0b39';g.fillRect(0,0,w,77)
    print(g,'Kundenzentrum',w/2,39,247,'750 31px Inter','#fff')
    print(g,'Öffnungszeiten',w/2,112,251,'700 27px Inter')
    print(g,'Montag bis Freitag',w/2,155,249,'500 23px Inter')
    print(g,'8 – 17 Uhr',w/2,202,248,'700 41px Inter')
    g.fillStyle='#b8b8b2';g.fillRect(23,244,242,2)
    print(g,'www.kvv.de',w/2,273,241,'650 22px Inter','#b41536')
  })
  art.tile('map',704,504,orientationMap)
  art.tile('routes',128,448,g=>{
    g.fillStyle='#f4f4ed';g.fillRect(0,0,128,448)
    g.fillStyle='#9f2335';g.fillRect(8,9,112,101);g.fillRect(15,17,98,85)
    print(g,'DB',64,60,101,'900 65px Inter','#fff')
    for(const [y,color,text] of [[169,'#008155','S'],[279,'#ae2441','Tram'],[390,'#495f83','Bus']]){
      g.fillStyle=color;g.beginPath();g.arc(64,y,49,0,Math.PI*2);g.fill()
      print(g,text,64,y,85,text==='S'?'750 76px Inter':'700 38px Inter','#fff')
    }
  })
}

// Lay each curtain wall out facing +Z, then rotate the vertices into the
// survey frame. Tinted panes and narrow mullions continue around both corners.
function curtain(ctx,w,shades,entry=false){
  const {b,glass,art}=ctx
  const bay=w/4
  b.box(0,3.719,-.073,w-.009,.261,.125,red,S.light)
  b.box(0,3.875,-.076,w-.014,.045,.147,silver,S.steel)
  b.box(0,3.566,-.097,w-.053,.046,.128,ink,S.rubber)
  for(const s of [-1,1])art.panel('kvv',s*(w*.5-.388),3.719,-.006,.418,.201,S.light)
  const posts=entry?[-2,-1.47,-.5,0,1,2]:[-2,-1,0,1,2]
  for(const i of posts){
    const x=i*bay-Math.sign(i)*(Math.abs(i)===2?.035:0)
    b.box(x,1.978,-.091,.066,3.78,.171,trim,S.steel)
    face(b,x-.022,1.974,-.004,.012,3.758,silver,S.steel)
    b.box(x,.133,-.085,.068,.186,.166,ink,S.rubber)
  }
  for(let i=0;i<posts.length-1;i++){
    const a=posts[i]*bay,c=posts[i+1]*bay,x=(a+c)*.5,l=c-a-.058
    if(entry&&i===1){
      entrance(ctx,x,l)
      continue
    }
    face(glass,x,1.829,-.054,l,3.431,0x748f8e,S.window)
    b.box(x,.137,-.094,l,.124,.139,trim,S.steel)
    const drop=shades[i]
    if(drop){
      art.panel('blinds',x,3.544-drop/2,-.159,l,drop,S.cab,panelTone)
      b.box(x,3.536-drop,-.153,l,.033,.056,trim,S.steel)
    }
    if(entry&&i===2){
      art.panel('hours',x,1.592,-.043,.481,.521,S.light,[.85,.871,.882])
    }else if(!entry){
      face(b,x,.494,-.128,l,.765,0x406367,S.cab)
      face(b,x,.89,-.128,l,.02,0xcacbc5,S.cab)
    }
  }
}

function entrance({b,glass,art},x,w){
  b.box(x,2.573,-.123,w,.216,.138,trim,S.steel)
  face(b,x,2.551,-.048,.182,.056,ink,S.rubber)
  face(b,x,2.552,-.044,.033,.016,0x72cf77,S.light)
  face(glass,x,3.111,-.081,w,.853,0x7f9199,S.window)
  face(b,x,3.064,-.117,w-.042,.265,0xb6c1bd,S.cab)
  art.panel('customer',x,3.064,-.112,w-.081,.184,S.cab)
  for(const d of [-1,1]){
    const u=x+d*w/4
    face(glass,u,1.252,-.081,w*.5,2.391,0x75908b,S.window)
    b.box(u,.065,-.076,w*.5,.086,.117,trim,S.steel)
    b.box(x+d*.014,1.25,-.086,.027,2.412,.051,ink,S.steel)
    for(const y of [1.01,1.452]){
      for(let i=-3;i<=3;i++)face(b,u+i*w*.064,y,-.066,.054,.032,0xf5f2ea,S.cab)
    }
  }
  b.box(x,.026,-.119,w,.026,.228,silver,S.steel)
  b.box(x,.03,-.659,w,.018,.843,ink,S.rubber)
}

function serviceDesk({b,art}){
  // Three workstations behind a white counter, red chairs, wood kickboard
  // and a continuous bank of dark cupboards with a return-air grille.
  b.box(0,.587,0,5.51,1.079,.681,0xdddfde,S.cab)
  b.box(0,.27,.347,5.518,.409,.037,0x97795c,S.cab)
  b.box(0,.503,.375,5.532,.052,.095,silver,S.steel)
  b.box(0,1.136,0,5.594,.083,.786,0xf1eddd,S.cab)
  b.box(0,.496,-1.974,5.937,.912,.581,0x565052,S.cab)
  b.box(0,.987,-1.94,5.975,.066,.661,0xc4b9a2,S.cab)
  b.box(0,1.837,-2.262,5.919,3.123,.059,0x545153,S.cab)
  b.box(0,1.406,-2.218,5.846,.777,.063,0x8e8073,S.cab)
  b.box(0,1.79,-1.971,5.817,.027,.059,0xffefcf,S.light)
  for(let j=0;j<8;j++){
    const x=(j-3.5)*.735
    b.box(x,2.269,-2.047,.725,.908,.425,0x494447,S.cab)
    b.box(x+.304,1.916,-1.828,.027,.039,.014,silver,S.steel)
    for(let i=0;i<4;i++){
      const u=x+(i-1.5)*.168
      b.box(u,1.236,-1.774,.149,.301,.073,0xe4e4da,S.cab)
      face(b,u,1.256,-1.732,.143,.08,[red,0x64abca,0x4c825b,0xd18d35][(j+i)%4],S.cab)
    }
  }
  b.box(0,3.092,-2.073,5.91,.713,.388,ink,S.cab)
  for(let i=0;i<18;i++)face(b,0,2.76+i*.037,-1.875,5.874,.013,0x686566,S.cab)
  for(const x of [-1.76,0,1.76]){
    b.box(x,.899,-1.209,.528,.796,.122,0xae2040,S.cab)
    b.box(x,.508,-.956,.511,.11,.507,red,S.cab)
    b.bar([x,.11,-.956],[x,.48,-.956],.053,ink,S.steel,6)
    b.box(x+.326,1.288,-.128,.062,.243,.092,0x64666a,S.steel)
    b.box(x+.326,1.425,-.128,.454,.294,.046,0x383c3d,S.cab)
    face(b,x+.326,1.423,-.097,.098,.034,0x99a3a2,S.cab)
    b.box(x-.331,1.208,.19,.172,.074,.178,0x2d3539,S.cab)
    face(b,x-.332,1.215,.281,.11,.035,0x71a1b4,S.light)
    b.bar([x,3.5,.5],[x,2.419,.5],.006,silver,S.steel,4)
    b.box(x,2.361,.5,.206,.191,.047,0xe0ded2,S.cab)
    face(b,x,2.355,.525,.086,.01,0x343338,S.rubber)
  }
  art.label('Auskunft',-2.127,1.275,.305,.435,.115,'#242a2c','#f6f3eb','italic bold 45px Arial',S.cab)
}

// Reuse the seated pose for the daytime staff. The screen and keyboard are
// on the desk, so the handheld phone following the arms is left out.
function staff(b,x,id,turn,shirt){
  const model=passenger(id,'sitting')
  let end=0
  for(const section of model.sections)if(section.part==='arm')end=section.end
  const p=new Float32Array(model.position.length)
  const attributes={position:{array:p},normal:{array:new Float32Array(p.length)}}
  writePose({model,offset:0,scale:.98,floor:.218},attributes,x,-.964,Math.PI/2+turn)
  const start=b.p.length/3
  const tone=model.tone,coat=model.upper/3*4
  for(let i=0;i<end;i+=3){
    const j=i/3*4
    const uniform=Math.abs(tone[j]-tone[coat])+Math.abs(tone[j+1]-tone[coat+1])+Math.abs(tone[j+2]-tone[coat+2])<.12
    const color=uniform?shirt:[tone[j],tone[j+1],tone[j+2]]
    b.vertex([p[i],p[i+1],p[i+2]],color,S.cab)
  }
  for(const i of model.index)if(i<end/3)b.idx.push(start+i)
}

// This fixed building reflects the forecourt in its own local frame. The
// bands of light on the north side follow the shelter opposite the windows.
function paneMaterial(mat){
  return new T.ShaderMaterial({
    uniforms:mat.uniforms,vertexShader:mat.main.vertexShader,
    transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide,
    fragmentShader:/* glsl */ `
      varying vec3 vEye,vP,vN,vWorld;
      uniform float uNight,uRain,uRainTime,uMirror,uLevel,uLinear;
      uniform sampler2D uNoise;
      void main(){
        if(uMirror>.5 && vWorld.y<uLevel+.017)discard;
        vec3 eye=normalize(vEye),n=normalize(vN);
        vec3 ray=reflect(-eye,n);
        float fres=pow(max(0.,1.-abs(dot(eye,n))),3.);
        float t=(ray.z>0.?14.6-vP.z:51.+vP.z)/max(.01,abs(ray.z));
        float d=(ray.x>0.?47.-vP.x:31.+vP.x)/max(.01,abs(ray.x));
        vec3 hit=vP+ray*min(t,d);
        float x=t<d?hit.x:hit.z;
        float roof=t<d && ray.z>0.?max(9.8,18.-abs(x-18.5)*.49):12.6+3.4*sin(floor(x/19.));
        float sky=smoothstep(roof-.34,roof+.35,hit.y);
        vec2 bay=vec2(x*.284,hit.y*.244);
        vec2 sash=abs(fract(bay)-.5);
        float opening=1.-smoothstep(.154,.269,max(sash.x,sash.y*.67));
        float occupied=texture2D(uNoise,(floor(bay)+.5)/256.).b;
        vec3 building=mix(vec3(.421,.487,.504),vec3(.169,.234,.273),opening);
        vec3 color=mix(building,vec3(.669,.818,.931),sky);
        color=mix(color,vec3(.068,.102,.136)+vec3(.743,.559,.329)*opening*
          (1.-sky)*smoothstep(.61,.93,occupied),uNight);
        color=mix(vec3(.121,.174,.183),color,smoothstep(-1.,1.,hit.y));
        if(ray.z<-.04){
          float strip=vP.y+ray.y*(8.66+vP.z)/(-ray.z);
          color*=.99-.46*(1.-smoothstep(.043,.124,abs(strip-3.03)));
          color+=vec3(.857,.932,.946)*(1.-smoothstep(.024,.078,abs(strip-2.885)));
        }
        float alpha=.235+.477*fres;
        if(uRain>.001){
          vec2 uv=vec2(abs(n.z)>.5?vP.x:vP.z,vP.y);
          vec2 drops=texture2D(uNoise,uv*vec2(.205,.083)+vec2(0.,uRainTime*.004)).rg;
          color+=uRain*.21*smoothstep(.86,.99,drops.x);
          alpha+=uRain*(.04+drops.y*.061);
        }
        // Less glare on the map case to keep its small lettering readable.
        if(vP.x>3.65)alpha*=.39;
        gl_FragColor=vec4(clamp(color,0.,1.),alpha);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      }
    `
  })
}

function mapCase({b,glass,art}){
  // The orientation map stands separately between the DB entrance and KVV.
  b.box(0,.068,0,1.55,.144,.364,ink,S.rubber)
  b.box(0,1.734,0,1.69,3.29,.378,0x777a7b,S.cab)
  b.box(0,3.431,0,1.71,.12,.43,trim,S.steel)
  for(const d of [-1,1]){
    const z=d*.197,x=.103*d
    face(b,0,2.928,z,1.685,.018,ink,S.rubber)
    face(b,0,.958,z,1.685,.018,ink,S.rubber)
    face(b,0,3.155,z,1.67,.411,0x9ca1a1,S.cab)
    art.panel('customer',.083*d,3.135,z+d*.004,1.407*d,.185,S.cab)
    art.panel('routes',-.697*d,2.36,z+d*.004,.185*d,.647,S.light,[.731,.756,.759])
    b.box(x,1.969,z,1.362,1.186,.042,ink,S.steel)
    art.panel('map',x,1.969,z+.027*d,1.286*d,.973,S.light,[.787,.817,.823])
    face(glass,x,1.969,z+.036*d,1.322,1.12,0x778987,S.window)
    for(const y of [1.393,2.538])for(const i of [-1,1])
      face(b,x+i*.629,y,z+.024*d,.025,.02,silver,S.steel)
    b.box(x,2.504,z+.025*d,1.309,.019,.016,0xfffcdd,S.light)
  }
}

export function buildPlazaKvv(mat){
  const root=new T.Group(),ctx=createSquare()
  root.name='Karlsruhe Hbf · KVV-Kundenzentrum'
  root.userData.plazaKvv=true
  root.position.set(-18.53,-.086,-9.375)
  const {b,glass,art}=ctx
  artwork(ctx)
  b.box(0,-.006,0,width-.162,.061,depth-.175,0x948e83,S.concrete)
  b.box(0,3.584,0,width-.139,.18,depth-.155,0xc6beb1,S.cab)
  b.box(0,3.911,0,width,.078,depth,trim,S.steel)
  b.box(0,3.939,0,width-.18,.06,depth-.19,0x616969,S.concrete)
  for(let i=-3;i<=3;i++)b.box(i*.856,3.977,0,.019,.033,depth-.252,0x889291,S.steel)
  for(const s of [-1,1]){
    b.box(0,3.971,s*(depth*.5-.043),width,.056,.076,silver,S.steel)
    b.box(s*(width*.5-.041),3.971,0,.075,.056,depth-.126,silver,S.steel)
  }
  for(const x of [-1.646,.168,1.942])for(const z of [-2.129,0,2.129]){
    b.box(x,3.48,z,.331,.039,.316,0x68594d,S.steel)
    b.box(x,3.453,z,.28,.019,.275,0xffedcd,S.light)
  }
  local(ctx,0,-depth/2,Math.PI,()=>curtain(ctx,width,[1.44,.276,.261,.945]))
  local(ctx,0,depth/2,0,()=>curtain(ctx,width,[1.32,1.11,1.326,.778]))
  local(ctx,-width/2,0,Math.PI/2,()=>curtain(ctx,depth,[1.526,1.527,1.526,1.524]))
  local(ctx,width/2,0,-Math.PI/2,()=>curtain(ctx,depth,[1.248,0,.742,1.244,.623],true))
  local(ctx,-.69,0,-Math.PI/2,()=>serviceDesk(ctx))
  local(ctx,4.76,2.366,Math.PI,()=>mapCase(ctx))
  const fixed=b.idx.length
  local(ctx,-.69,0,-Math.PI/2,()=>{
    staff(b,-1.76,9,-.24,0xc22c40)
    staff(b,0,3,-.17,0xcdd8e1)
  })
  const solid=b.mesh(mat.main,root)
  solid.onBeforeRender=(_,scene,camera,geometry)=>{
    const m=solid.matrixWorld.elements,e=camera.matrixWorld.elements
    const near=(m[12]-e[12])**2+(m[14]-e[14])**2<42**2
    const open=near && !camera.isOrthographicCamera && mat.uniforms.uNight.value<.5
    geometry.setDrawRange(0,open?geometry.index.count:fixed)
  }
  glass.mesh(typeof document==='undefined'?mat.glazing:paneMaterial(mat),root)
  if(typeof document!=='undefined')complete(art.finish(root,mat))
  return root
}
