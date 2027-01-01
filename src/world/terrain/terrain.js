import * as T from 'three'
import { localHeights,surveyRange } from './terrain-local.js'
import { elevationMaps } from './terrain-dem.js'
import { treeline } from './terrain-forest.js'
import { woodlandMask } from './terrain-woods.js'
import { detailRange } from '../scenery-atlas.js'
import { railProfile,railVertex,railHeight,railFragment } from './terrain-rails.js'
import { hillsideGeometry,deepest,highest,turmberg } from './terrain-roofs.js'
export { groundElevation } from './terrain-dem.js'

// View-centred annuli, drawn from the outer rim inwards. Along any sight
// line each visible strip covers the more distant strips, so the terrain
// can share the sky's depth without sacrificing precision at the rails.
const stride=32
let layout
function rings(){
  const positions=[],indices=[],radii=[],slots=[]
  for(let r=stride;r<=1536;r+=stride)radii.push(r)
  for(let r=1600;r<=3072;r+=2*stride)radii.push(r)
  for(let r=3200;r<=34000;r+=Math.min(800,r*.052))radii.push(r)
  // Use world-aligned 32 m cells close to the train. No vertex slides
  // across a ridge when the moving grid picks up another row of cells.
  function row(r){
    const first=positions.length/3,side=Math.min(96,2*Math.abs(r)/stride)
    const circle=T.MathUtils.smoothstep(r,3072,10400)
    for(let edge=0;edge<4;edge++){
      for(let i=0;i<side;i++){
        const t=2*i/side-1
        const x=edge===0?t:edge===1?1:edge===2?-t:-1
        const z=edge===0?-1:edge===1?t:edge===2?1:-t
        const k=T.MathUtils.lerp(1,1/Math.hypot(x,z),circle)
        positions.push(x*k,r,z*k)
      }
    }
    return {first,side}
  }
  function strip(a,b){
    const pad=(b.side-a.side)/2
    for(let edge=0;edge<4;edge++){
      // The next square is one cell longer at each end of an edge.
      const near=i=>a.first+(edge*a.side+i)%(a.side*4)
      const far=i=>b.first+(edge*b.side+i+pad)%(b.side*4)
      if(pad)indices.push(near(0),far(0),far(-1),near(a.side),far(a.side+1),far(a.side))
      for(let i=0;i<a.side;i++){
        indices.push(near(i),near(i+1),far(i),far(i),near(i+1),far(i+1))
      }
    }
  }
  // Extend the tree rows by two cells on both sides of each corner.
  // One cell absorbs the jump of the grid origin, the other gives both
  // directions room to blend on the diagonal. The near rows share their
  // lower vertices with the terrain. Far rows follow a fixed 64 m grid.
  function forestRow(row,r){
    const coarse=r>1536,side=coarse?r/stride:row.side
    for(let edge=0;edge<4;edge++){
      // The fractional part on upper vertices identifies the row axis.
      // A corner belongs to both rows and must not choose one by position.
      const top=-r-(edge%2?.75:.25)
      let a,b
      for(let i=-2;i<=side+2;i++){
        const t=2*i/side-1
        const x=edge===0?t:edge===1?1:edge===2?-t:-1
        const z=edge===0?-1:edge===1?t:edge===2?1:-t
        const shared=!coarse&&i>=0&&i<=side
        const foot=shared?row.first+(edge*side+i)%(side*4):positions.length/3
        if(!shared)positions.push(x,r,z)
        const tip=positions.length/3
        positions.push(x,top,z)
        if(i>-2)indices.push(a,foot,b,b,foot,tip)
        a=foot;b=tip
      }
    }
  }
  // The rows beyond the houses, from the outside in.
  slots.far=[]
  let far=row(radii.pop())
  while(radii.length){
    const r=radii.pop(),near=row(r)
    strip(near,far)
    if(r<=1536)slots[r/stride]=indices.length
    if(r>=1536)slots.far.push({radius:r,slot:indices.length})
    if(r>=160&&r<3072)forestRow(near,r)
    far=near
  }
  const Index=positions.length/3>65535?Uint32Array:Uint16Array
  return [new Float32Array(positions),new Index(indices),slots,stride]
}

const forestSurvey=/* glsl */ `
uniform sampler2D uWoodsMask;
uniform vec2 uWoodsOrigin,uTrack;
uniform float uWoodsSize;
vec2 survey(vec2 p,float d){
  if(d>=1400.)return vec2(1.);
  vec2 mask=texture2D(uWoodsMask,(p-uWoodsOrigin)/uWoodsSize).rg;
  return mix(mask,vec2(1.),smoothstep(1050.,1400.,d));
}`

const vertexShader=/* glsl */ `
${forestSurvey}
uniform sampler2D uRegional,uDetail,uNoise;
uniform sampler2D uBedHeights,uLocalGround;
uniform float uStride;
uniform vec2 uLocalOrigin,uTreeRange;
// Correct the elevation model by the survey, up to and under the train.
// Fading towards the train's own level would sink a hill on approach.
float localSurface(vec2 p,float h){
  float range=length(p-uTrack);
  if(range>=${surveyRange[1]}.)return h;
  vec2 texel=(p-uLocalOrigin)/uStride,f=fract(texel);
  ivec2 cell=ivec2(floor(texel));
  vec2 a=texelFetch(uLocalGround,cell,0).rg,b=texelFetch(uLocalGround,cell+ivec2(1,0),0).rg;
  vec2 c=texelFetch(uLocalGround,cell+ivec2(0,1),0).rg,d=texelFetch(uLocalGround,cell+ivec2(1,1),0).rg;
  vec4 weight=vec4(a.y,b.y,c.y,d.y)*vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
  return h+dot(weight,vec4(a.x,b.x,c.x,d.x)-h)*(1.-smoothstep(${surveyRange[0]}.,${surveyRange[1]}.,range));
}
uniform vec2 uBedOrigin;
attribute vec3 houseOrigin;
uniform vec2 uRegionalOrigin,uDetailOrigin,uCity;
uniform float uDatum,uStep;
varying vec3 vLand,vNormal,vWorld;
varying float vRange;
varying vec2 vTree;
flat varying float vHouse,vFade;
vec4 sampleGrid(sampler2D grid,vec2 origin,vec2 p,float stepSize,out vec3 n){
  vec2 texel=1./vec2(textureSize(grid,0));
  vec2 uv=((p-origin)/stepSize+.5)*texel;
  float dx=texture2D(grid,uv-vec2(texel.x,0.)).r-texture2D(grid,uv+vec2(texel.x,0.)).r;
  float dz=texture2D(grid,uv-vec2(0.,texel.y)).r-texture2D(grid,uv+vec2(0.,texel.y)).r;
  n=vec3(dx,2.*stepSize,dz)/(2.*stepSize);
  return texture2D(grid,uv);
}
vec4 landAt(vec2 p,float d,out vec3 n){
  vec3 coarseN;
  vec4 land;
  if(d<2400.)land=sampleGrid(uDetail,uDetailOrigin,p,uStep,n);
  if(d>1450.){
    vec4 farLand=sampleGrid(uRegional,uRegionalOrigin,p,4.*uStep,coarseN);
    if(d>=2400.){
      land=farLand;n=coarseN;
    }else{
      float w=smoothstep(1450.,2400.,d);
      land=mix(land,farLand,w);
      n=mix(n,coarseN,w);
    }
  }
  return land;
}
void main(){
  float r=position.y<0.?floor(-position.y):position.y;
  // World.draw shifts the scene by the eye position before every pass.
  vec2 eye=cameraPosition.xz-modelMatrix[3].xz;
  vFade=1.;
  ${railVertex}
  // Half a metre in z marks a church, three quarters the Turmberg.
  vHouse=dot(houseOrigin.xz,houseOrigin.xz)>0.?1.+2.*fract(houseOrigin.z):0.;
  if(vHouse>.5){
    // Buildings without a detailed version stay, see terrain-roofs.js. The
    // others go once the detailed one in front is opaque, see landscape.js.
    bool stays=fract(houseOrigin.x)>.25;
    vec2 home=floor(houseOrigin.xz),offset=home-eye;
    float d=length(offset);
    float h=localSurface(home,houseOrigin.y);
    float near=smoothstep(uTreeRange.x,mix(uTreeRange.x,uTreeRange.y,.28),length(home-uTrack));
    vFade=(stays?1.:near)*(1.-smoothstep(1280.,1460.,d));
    vec3 part=position;
    if(part.y<=${highest}.){
      float land=localSurface(home+part.xz,houseOrigin.y+part.y);
      part.y=clamp(land-h-.5,-${deepest}.,${highest}.);
    }
    if(vHouse>2.25){
      // The tower outlasts the houses. Stand it on the coarser land drawn
      // below it from afar, not on the survey used close to the hill.
      vec3 slope;
      h+=landAt(home,d,slope).r-uDatum+11.30-houseOrigin.y-d*d/12742000.;
      vFade=1.-smoothstep(${turmberg.range-900}.,${turmberg.range-100}.,d);
    }
    vec3 ray=vec3(offset.x,h-cameraPosition.y,offset.y)+part;
    vTree=vec2(fract(dot(home,vec2(.37597,.08833))),0.);
    vWorld=part;
    vRange=d;
    vNormal=vec3(0.,1.,0.);vLand=vec3(0.);
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
    gl_Position.z=gl_Position.w;
    return;
  }
  float spacing=r>1536.?2.*uStride:uStride;
  vec2 center=mix(floor(uTrack/spacing+.5)*spacing,eye,smoothstep(3072.,10400.,r));
  // Keep the landscape continuous right under the eye when the overview
  // camera swings past the edge of the detailed OSM road survey.
  vec2 p=mix(eye+position.xz*max(0.,r-uStride),center+position.xz*r,smoothstep(uStride,160.,r));
  vec2 offset=p-eye;
  float d=length(offset);
  vec3 n;
  vec4 land=landAt(p,d,n);
  float city=smoothstep(uCity.x,uCity.x+uCity.y,length(p));
  // The regional DEM, the survey and the railway share a fixed datum. No
  // term may follow the train, or the landscape heaves as it passes.
  float relief=(land.r-uDatum)*city+11.30;
  // Keep the surface buildings at grade. Woodland has a small, irregular
  // crown above the already filtered surface sampled by EU-DEM.
  float crown=texture2D(uNoise,p/(256.*19.)).a;
  float woodland=smoothstep(.04,.39,survey(p,length(p-uTrack)).r);
  float h=relief+woodland*land.g*(2.+5.*crown)-d*d/12742000.;
  // Keep the continuous surface of the Rhine below the approaches to
  // Maxau as the foreground mesh blends into the far elevation data.
  float rhine=(1.-smoothstep(610.,1170.,length(p-vec2(-6921.,-3748.))))*smoothstep(.42,.85,land.a);
  h=mix(localSurface(p,h),4.35,rhine);
  ${railHeight}
  vTree=position.y<0.?vec2(fract(-position.y)-.5,1.):vec2(0.);
  float woods=smoothstep(.02,.36,land.g);
  // Only low trees grow around the tower. Full rows would hide it.
  woods*=mix(.35,1.,smoothstep(50.,150.,length(p-vec2(${turmberg.x},${turmberg.z}))));
  vec2 separation=abs(p-uTrack);
  float rowFade=1.-smoothstep(2340.,3024.,max(separation.x,separation.y));
  h+=vTree.y*rowFade*woods*(15.+8.*crown);
  vLand=land.gba;
  vNormal=normalize(n);
  vWorld=vec3(p.x,land.r,p.y);
  vRange=d;
  vec3 ray=vec3(offset.x,h-cameraPosition.y,offset.y);
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
  gl_Position.z=gl_Position.w;
}`

const fragmentShader=/* glsl */ `
${forestSurvey}
uniform sampler2D uNoise,uWoodline;
uniform vec3 uSunDirection;
uniform vec2 uTreeRange;
uniform float uSun,uRain,uNight,uLinear,uStride;
uniform vec4 uOppositeMouth;
varying vec3 vLand,vNormal,vWorld;
varying float vRange;
varying vec2 vTree;
flat varying float vHouse,vFade;
${railFragment}
// Rough red sandstone in courses, with a pale coping below the railing.
vec3 keep(vec3 n){
  vec2 q=vec2(dot(vWorld.xz,vec2(n.z,-n.x)),vWorld.y)/vec2(1.1,.55);
  q.x+=.5*mod(floor(q.y),2.);
  float fine=1.-smoothstep(.25,.9,max(fwidth(q.x),fwidth(q.y)));
  float stone=texture2D(uNoise,(floor(q)+.5)/256.).r-.5;
  vec2 edge=abs(fract(q)-.5);
  float joint=max(smoothstep(.40,.49,edge.x),smoothstep(.36,.47,edge.y));
  vec3 base=mix(vec3(.60,.375,.285),vec3(.70,.53,.39),.35+stone*fine);
  base*=1.-.3*joint*fine;
  base=mix(base,vec3(.56,.54,.50),step(${turmberg.h-.5},vWorld.y));
  float lit=max(dot(n,uSunDirection),0.);
  vec3 day=base*(vec3(.567,.645,.736)+vec3(.735,.651,.432)*lit);
  day=mix(day,base*vec3(.65,.717,.756),uRain);
  // Warm floodlights at the foot light the tower at night.
  float flood=1.45-.7*smoothstep(0.,${turmberg.h}.,vWorld.y);
  flood*=step(n.y,.5)*(.8+.2*abs(n.x));
  return mix(day,base*(.149+vec3(1.25,.93,.56)*flood),uNight);
}
vec3 town(){
  vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  if(vHouse>2.25)return keep(n);
  float colour=vTree.x;
  vec3 brick=mix(vec3(.541,.48,.392),vec3(.783,.75,.692),colour);
  vec3 roof=mix(vec3(.492,.218,.153),vec3(.215,.216,.213),smoothstep(.34,.91,colour));
  bool church=vHouse>1.5;
  if(church){
    brick=vec3(.62,.375,.275);roof=vec3(.29,.285,.285);
  }else if(n.y>.96)roof=vec3(.388,.385,.368);
  vec2 q=vec2(dot(vWorld.xz,vec2(n.z,-n.x)),vWorld.y)/(church?vec2(5.45,17.):vec2(3.1,3.05));
  vec2 panes=1.-smoothstep(vec2(.12),vec2(.245)+min(fwidth(q)*.19,vec2(.16)),abs(fract(q)-.5));
  float glass=panes.x*panes.y*step(.5,vWorld.y)*step(n.y,.2);
  float blind=fract(colour+dot(floor(q),vec2(.307,.228)));
  vec3 base=mix(brick,roof,step(.2,n.y))*(1.-(.37+.32*blind)*glass);
  base*=.69+.31*smoothstep(-1.,4.5,vWorld.y);
  float lit=max(dot(n,uSunDirection),0.);
  vec3 day=base*(vec3(.567,.645,.736)+vec3(.735,.651,.432)*lit);
  day=mix(day,base*vec3(.65,.717,.756),uRain);
  float lamp=step(.66,fract(colour*9.153+dot(floor(q),vec2(.19,.328))));
  return mix(day,base*.149+vec3(.969,.664,.37)*glass*lamp,uNight);
}
vec3 landColour(){
  vec3 n=normalize(vNormal);
  float light=clamp(dot(n,uSunDirection),0.,1.);
  vec2 p=vWorld.xz;
  vec3 groves=texture2D(uNoise,p/(256.*94.)).rgb-.5;
  vec3 boughs=texture2D(uNoise,p/(256.*13.)).rgb-.5;
  vec3 crowns=texture2D(uNoise,p/(256.*4.2)).rgb-.5;
  float wood=smoothstep(.15,.83,vLand.x+.32*groves.y+.31*boughs.b+.18*crowns.g);
  float crop=max(0.,vLand.y),town=max(0.,-vLand.y);
  float fir=smoothstep(190.,645.,vWorld.y+groves.g*151.);
  vec3 canopy=mix(vec3(.241,.318,.142),vec3(.119,.208,.146),fir);
  if(vTree.y>0.){
    // Clip the coarse treeline at the actual railway, footpath and road
    // clearings. Test per fragment since terrain vertices are 32 m apart.
    float reach=length(p-uTrack);
    if(reach<=uTreeRange.x)discard;
    vec2 surveyed=survey(p,reach);
    if(surveyed.r<.091 || surveyed.g<.24)discard;
    vec2 grid=vTree.x>0.?p.yx:p;
    // The blend follows the actual train continuously. Snapping a 32 m
    // terrain square can no longer turn a complete row through 90 degrees.
    vec2 gap=abs(p-uTrack);
    float lead=vTree.x>0.?gap.x-gap.y:gap.y-gap.x;
    if(lead<uStride){
      if(lead<=-uStride)discard;
      vec2 patchIndex=floor(vec2(grid.x*.72,vTree.y*19.+grid.y));
      float rank=textureLod(uNoise,(patchIndex+.5)/256.,0.).b;
      if(rank>=smoothstep(-uStride,uStride,lead))discard;
    }
    float row=round(grid.y/uStride);
    // Outside the 1.5 km detail grid only even-numbered rows continue.
    // Retire the other rows in place before the sampling step doubles.
    float span=vTree.x>0.?gap.x:gap.y;
    if(span>1280. && mod(row,2.)>0.){
      vec2 index=floor(vec2(grid.x*.35,vTree.y*9.+grid.y));
      if(textureLod(uNoise,(index+.5)/256.,0.).g<smoothstep(1280.,1504.,span))discard;
    }
    float phase=fract(row*.381966);
    float density=smoothstep(.13,.56,wood+.15*crowns.g);
    density*=smoothstep(.091,.165,surveyed.r)*smoothstep(.24,.74,surveyed.g);
    vec2 uv=vec2(grid.x/252.+phase,vTree.y/max(.05,density));
    float mip=clamp(log2(vRange*.0058),0.,4.);
    vec4 leaf=textureLod(uWoodline,uv,mip);
    vec2 tree=mix(leaf.ba,leaf.rg,smoothstep(.21,.57,fir+groves.b+.17));
    if(uv.y>1. || tree.y<.5 || density<.08)discard;
    // Distant crowns have a fixed height. Let the individual foreground
    // trees take over in small, world-anchored patches without shrinking.
    if(reach<uTreeRange.y){
      vec2 patchUV=vec2(grid.x*.96,vTree.y*22.+grid.y);
      float grain=textureLod(uNoise,patchUV/256.,0.).r;
      if(smoothstep(0.,1.,grain)>=smoothstep(uTreeRange.x,uTreeRange.y,reach))discard;
    }
    float sun=tree.x/max(tree.y,.01);
    float needles=texture2D(uNoise,uv*vec2(1.46,.153)).r;
    float shade=.29+sun*1.52+(needles-.5)*.51;
    canopy*=mix(1.,shade,smoothstep(.04,.44,vTree.y));
    wood=1.;
  }
  else if(wood>.01){
    vec2 gap=survey(p,length(p-uTrack));
    wood*=smoothstep(.067,.27,gap.r)*(.23+.77*gap.g);
  }
  canopy*=.96+groves.r*.358+boughs.g*.32+crowns.r*.39;
  vec3 grass=mix(vec3(.48,.546,.297),vec3(.671,.604,.345),crop);
  grass*=.92+groves.b*.36+boughs.r*.14;
  vec3 village=vec3(.542,.524,.471)*(.96+groves.g*.128+boughs.r*.137+crowns.g*.149);
  vec3 albedo=mix(mix(grass,village,smoothstep(.26,.64,town)),canopy,wood);
  float water=smoothstep(.55,.88,vLand.z)*smoothstep(.972,.999,n.y)*(1.-wood);
  albedo=mix(albedo,vec3(.279,.392,.423),water);
  float clouds=texture2D(uNoise,p/(256.*432.)).r;
  float sun=light*smoothstep(.13,.74,clouds+.17);
  vec3 day=albedo*(vec3(.505,.596,.765)+vec3(.971,.772,.389)*sun);
  day=mix(day,albedo*vec3(.62,.705,.744),uRain);
  // Town lights only where WorldCover identified built-up land.
  float windows=smoothstep(.316,.474,boughs.r)*smoothstep(.28,.91,town)*(1.-wood);
  vec3 night=albedo*vec3(.095,.144,.247)+vec3(.97,.672,.357)*windows*.83;
  return mix(day,night,uNight);
}
void main(){
  if(vFade<=0.)discard;
  vec3 paint=vHouse>.5?town():vHouse<-.5?railColour():landColour();
  vec3 air=mix(vec3(.64,.756,.847),vec3(.87,.884,.875),smoothstep(2200.,28400.,vRange));
  air=mix(air,vec3(.787,.827,.866),uRain);
  air=mix(air,vec3(.096,.14,.212),uNight);
  float clear=mix(.84,.59,uRain)*exp(-vRange*mix(.000131,.00055,uRain));
  vec3 rgb=mix(air,paint,clear);
  rgb=mix(vec3(.042,.069,.113),rgb,smoothstep(.005,.32,max(uSun,uOppositeMouth.w)));
  gl_FragColor=vec4(rgb,vFade);
  if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
}`

export function buildTerrain(mat){
  const group=new T.Group()
  layout??=rings()
  const local=localHeights(stride)
  const maps=elevationMaps(),crown=treeline(),woods=woodlandMask(),rail=railProfile(stride)
  const terrain=hillsideGeometry(...layout,rail)
  const track=new T.Vector2()
  const material=new T.ShaderMaterial({
    vertexShader,fragmentShader,
    uniforms:{...mat.uniforms,...maps.uniforms,...local.uniforms,...woods.uniforms,...rail.uniforms,
      uWoodline:{value:crown},uStride:{value:stride},uTrack:{value:track},uTreeRange:detailRange(mat)},
    depthTest:true,depthWrite:false,
    // Only distant buildings blend, over the land drawn behind them.
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor
  })
  // The program outlives this terrain, see shader-warmup.js.
  terrain.geometry.addEventListener('dispose',()=>{maps.dispose();local.dispose();crown.dispose();woods.dispose();rail.dispose()})
  const mesh=new T.Mesh(terrain.geometry,material)
  mesh.frustumCulled=false
  mesh.renderOrder=981
  group.add(mesh)
  group.visible=false
  group.userData.update=sim=>{
    const {x,y,z,level=y}=sim.track.frame(sim.s)
    group.visible=level>3.4
    if(!group.visible)return
    track.set(x,z)
    maps.update(x,z)
    local.update(x,z)
    woods.update(x,z)
    terrain.update(x,z,rail.update(sim,x,z))
  }
  return group
}
