import * as T from 'three'
import { Batch,S } from '../../rendering/geometry.js'
import { urbanLighting } from '../../rendering/lens-light.js'
import { cobbles } from '../../rendering/cobbles.js'
import { surfaceUniforms,assignSurfaces,groundColor } from '../terrain/surfaces.js'
import { reliefTile } from '../terrain/relief.js'
import { detailRange } from '../scenery-atlas.js'
import { drape } from '../terrain/relief-mesh.js'

// A field and a town can overlap their OSM parent land-use polygons. Their
// millimetre offsets cease to be distinguishable in the depth buffer from
// the overhead camera. Paint them in map order, over the real terrain and
// behind all three-dimensional objects, with no writes to the depth buffer.
// Draped tiles are a single surface with the map painted into a texture.
// They do write depth, otherwise the far side of a hill shows through it.
const regular=new WeakMap(),banks=new WeakMap()
function coverMaterial(mat,raised=false){
  const materials=raised?banks:regular
  if(materials.has(mat.main))return materials.get(mat.main)
  const material=new T.ShaderMaterial({
    uniforms:{...mat.main.uniforms,...surfaceUniforms,uGroundRange:detailRange(mat),uCover:{value:null}},side:T.DoubleSide,transparent:true,depthWrite:raised,
    defines:raised?{BANKS:1}:{},
    depthFunc:T.LessDepth,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:1,
    vertexShader:`
      attribute float missing;
      varying vec3 vWorld,vPlan;
      #ifdef BANKS
      varying vec3 vSlope;
      #else
      attribute vec4 tone;
      flat varying vec4 vTone;
      #endif
      flat varying float vMissing;
      void main(){
        vPlan=position;
        vMissing=missing;
        #ifdef BANKS
          vSlope=normal;
          vec4 p=modelMatrix*vec4(position.x,position.y-.012,position.z,1.);
        #else
          vTone=tone;
          vec4 p=modelMatrix*vec4(position.x,-.012,position.z,1.);
        #endif
        vWorld=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 vWorld,vPlan;
      vec3 vLocal;
      float vSett;
      #ifdef BANKS
        uniform sampler2D uCover;
        varying vec3 vSlope;
        vec4 vTone;
        // A filtered material number would turn the border between
        // ballast and grass into unrelated asphalt, water or pavement.
        // Interpolate coverage and colour, never the material IDs.
        vec4 coverAt(ivec2 cell){
          return texelFetch(uCover,clamp(cell,ivec2(0),textureSize(uCover,0)-1),0);
        }
        vec4 parts(vec4 block){
          float code=floor(block.a*255.+.5);
          bool lawn=code==0.||code==3.||code==7.||code==18.;
          float photo=code==0.||code==2.?.77:code==10.?.38:lawn?.56:.19;
          return vec4(lawn?1.:0.,code==10.?1.:0.,code==25.?1.:0.,photo);
        }
        vec4 coverMix(vec2 point){
          vec2 pos=point*2.-.5;
          ivec2 cell=ivec2(floor(pos));
          vec2 f=fract(pos);
          vec4 a=coverAt(cell),b=coverAt(cell+ivec2(1,0));
          vec4 c=coverAt(cell+ivec2(0,1)),d=coverAt(cell+ivec2(1,1));
          vec4 nearest=f.y<.5?(f.x<.5?a:b):(f.x<.5?c:d);
          if(dot(nearest.rgb,vec3(1.))<.001)discard;
          float code=floor(255.*nearest.a+.5);
          vLocal.y=code==25.?.013:code==0.?0.:code==3.?.004:code==7.?.008:code==2.?.003:.006;
          vec4 setts=step(abs(vec4(a.a,b.a,c.a,d.a)*255.-${S.sett}.),vec4(.5));
          vSett=mix(mix(setts.x,setts.y,f.x),mix(setts.z,setts.w,f.x),f.y);
          vTone=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
          return mix(mix(parts(a),parts(b),f.x),mix(parts(c),parts(d),f.x),f.y);
        }
      #else
        flat varying vec4 vTone;
      #endif
      flat varying float vMissing;
      uniform float uSun,uRain,uRainTime,uNight,uMirror,uLinear,uShadows;
      uniform vec3 uSunDirection,uOrigin,uHead,uForward;
      uniform highp sampler2DShadow uShadowMap;
      uniform mat4 uShadowTransform;
      uniform sampler2D uNoise,uStone,uGrass,uGravel,uConcrete;
      uniform bool uPhoto;
      uniform vec2 uGroundRange;
      uniform sampler2D uRock,uWall;
      // Use vertical projections on cuts. A top-down aerial photograph
      // stretches across a steep slope and cannot show its exposed face.
      vec3 bankFace(vec2 p,vec3 n,vec3 base,float range){
        vec3 face=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        float slope=mix(abs(face.y),abs(n.y),.52);
        float rock=1.-smoothstep(.59,.82,slope);
        if(rock<=.001)return base;
        vec3 stone=vec3(.368,.343,.315);
        if(uPhoto){
          float side=smoothstep(.35,.68,abs(n.x));
          vec2 a=vec2(p.x,vWorld.y),b=vec2(p.y,vWorld.y);
          vec3 cliff=mix(texture2D(uRock,a*.137).rgb,texture2D(uRock,b*.137).rgb,side);
          cliff=cliff*vec3(.95,1.02,1.12)+vec3(.038,.049,.044);
          vec3 blocks=mix(texture2D(uWall,a*.24).rgb,texture2D(uWall,b*.24).rgb,side);
          blocks*=vec3(.874,.956,1.07);
          float sheer=1.-smoothstep(.43,.64,slope);
          stone=mix(cliff,blocks,sheer);
        }
        return mix(base,stone,rock*(1.-smoothstep(100.,230.,range)*.42));
      }
      ${cobbles}
      ${urbanLighting}
      ${groundColor}
      // Only soften a surveyed border. Neighbouring full tiles share the
      // original polygon edges, down to small islands between pavements.
      float boundary(vec2 p){
        vec2 q=192.-p;
        vec4 side=mod(floor(vMissing/vec4(1.,2.,4.,8.)),2.);
        vec4 sides=mix(vec4(192.),vec4(p,q),side);
        vec4 cut=mod(floor(vMissing/vec4(16.,32.,64.,128.)),2.);
        vec4 corners=sqrt(vec4(dot(p,p),dot(vec2(q.x,p.y),vec2(q.x,p.y)),
          dot(q,q),dot(vec2(p.x,q.y),vec2(p.x,q.y))));
        vec4 d=min(sides,mix(vec4(192.),corners,cut));
        return min(min(d.x,d.y),min(d.z,d.w));
      }
      // Project ripple coordinates into the same CRS as the fields. Water
      // sits above riverbanks but below mapped paved areas and bridges.
      vec3 water(vec2 p){
        vec3 eye=cameraPosition-vWorld;
        vec3 view=normalize(eye);
        vec2 a=texture2D(uNoise,p*vec2(.004,.019)+vec2(.0007,.0021)*uRainTime).xy;
        vec2 b=texture2D(uNoise,p*vec2(.018,.006)-vec2(.003,.0004)*uRainTime).yz;
        vec2 slope=(a+b-1.)*(.126+.084*uRain);
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        float fresnel=pow(1.-clamp(dot(view,n),0.,1.),3.);
        vec3 reflected=reflect(-view,n);
        float glint=pow(max(0.,dot(reflected,uSunDirection)),148.);
        vec3 sky=mix(vec3(.81,.85,.85),vec3(.29,.57,.79),smoothstep(.05,.81,reflected.y));
        sky=mix(sky,vec3(.55,.62,.68),uRain)*mix(1.,.096,uNight);
        vec3 body=vec3(.145,.318,.341)*cityLight(vWorld,n);
        return mix(body,sky,.122+.52*fresnel)+vec3(1.,.94,.76)*glint*(1.-uNight)*(1.-uRain);
      }
      vec3 ground(vec2 p,float range,vec3 field,vec3 tuft,vec4 area){
        float grains=texture2D(uNoise,p*.239).r-.5;
        vec3 flecks=texture2D(uNoise,p/(256.*.39)).rgb-.5;
        vec3 color=vTone.rgb*(.855+grains*.185+tuft.x*.054+field.b*.079+flecks.b*.055)*(1.-.205*uRain);
        if(area.x>0.){
          vec3 grass=vTone.rgb*vec3(.925,.974,.961)*(.845+field.x*.112+tuft.y*.107+grains*.344+flecks.g*.209);
          grass+=vec3(.028,.014,-.027)*(tuft.z+flecks.b);
          // On surveyed arable land, keep the pattern fixed in world space.
          // Suppress narrow furrows once they are less than two pixels wide.
          if(abs(vLocal.y-.004)<.0001){
            float row=dot(p,vec2(.85817,-.51337))+.37*field.r;
            float texel=fwidth(row);
            float line=abs(abs(fract(row/21.6)-.5)*21.6-.935);
            float rut=(1.-smoothstep(.085,.167+texel,line))*(1.-smoothstep(.21,.98,texel));
            grass*=1.-.145*rut+.062*cos(18.48*row)*(1.-smoothstep(.09,.17,texel));
          }
          if(abs(vLocal.y-.008)<.0001)
            grass*=vec3(.95,.879,.908)*(.972+.181*flecks.r+.182*tuft.g);
          color=mix(color,grass*(1.-uRain*.115),area.x);
        }
        if(area.y>0.){
          vec3 stones=texture2D(uStone,p*.423).rgb;
          color=mix(color,vTone.rgb*(.17+stones.r*1.51+grains*.341+tuft.b*.085),area.y);
        }
        if(vSett>0.)color=mix(color,vTone.rgb*cobbles(p).rgb*(.95+grains*.14)*(1.-.2*uRain),vSett);
        color=surveyedGround(p,color,grains,area.w*(1.-vSett));
        // Keep the aerial colour. Add detail after blending so the coarse
        // survey cannot wash out close grass, ballast or station paving.
        if(uPhoto){
          vec2 uv=p;
          #ifdef BANKS
            if(abs(vSlope.y)<.72)uv=vec2(abs(vSlope.x)>abs(vSlope.z)?p.y:p.x,vWorld.y);
          #endif
          float turf=texture2D(uGrass,uv*.246).g-.514;
          float grit=texture2D(uGravel,uv*.155).g-.646;
          float stone=texture2D(uConcrete,uv*.54).g-.45;
          float detail=mix(mix(.71*stone*(1.-vSett),1.42*turf,area.x),1.46*grit,area.y);
          color*=clamp(1.+detail,.53,1.53);
        }
        #ifdef BANKS
          vec3 n=normalize(vSlope);
          color=bankFace(p,n,color,range);
          vec3 light=cityLight(vWorld,n);
        #else
          vec3 light=cityLight(vWorld,vec3(0.,1.,0.));
        #endif
        if(uNight>.001 && range<76.){
          vec3 rel=vWorld-uHead;
          float ahead=dot(rel,uForward);
          float across=abs(dot(rel.xz,vec2(-uForward.z,uForward.x)));
          vec2 offset=vec2(across-.77,rel.y)/ (vec2(.92,.64)+vec2(.135,.077)*max(ahead,0.));
          float beam=(1.-smoothstep(.48,1.58,length(offset)))*smoothstep(0.,2.1,ahead)*(1.-smoothstep(20.,72.,ahead));
          light+=uNight*beam*vec3(.404,.452,.507);
        }
        return color*light;
      }
      void main(){
        if(uMirror>.5)discard;
        vLocal=vPlan;
        float range=length(vWorld.xz-uHead.xz);
        float reach=uGroundRange.y;
        if(range>reach)discard;
        #ifdef BANKS
          vec4 area=coverMix(vPlan.xz);
        #else
          vSett=vTone.w==${S.sett}.?1.:0.;
          vec4 area=vec4(vTone.w==18.?1.:0.,vTone.w==10.?1.:0.,abs(vLocal.y-.013)<.0001?1.:0.,
            vLocal.y<.0033?.77:vTone.w==10.?.38:vTone.w==18.?.56:.19);
        #endif
        vec2 p=vWorld.xz-uOrigin.xz;
        vec3 field=texture2D(uNoise,p/(256.*32.)).rgb-.5;
        vec3 tuft=texture2D(uNoise,p/(256.*4.75)).rgb-.5;
        float jitter=field.g*19.+tuft.b*8.;
        float edge=vMissing>0.?boundary(vLocal.xz):192.;
        float weight=smoothstep(0.,54.+jitter,edge)*(1.-smoothstep(uGroundRange.x+jitter,reach,range));
        if(vLocal.y<.0001)weight*=1.-smoothstep(.39*reach+jitter,.92*reach,range);
        if(weight<.003)discard;
        vec3 color=area.z>=1.?water(p):ground(p,range,field,tuft,area);
        if(area.z>0.&&area.z<1.)color=mix(color,water(p),area.z);
        color=cityHaze(color,length(cameraPosition-vWorld))*outsideLight(vWorld,uSun);
        gl_FragColor=vec4(clamp(color,0.,1.),weight);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      }`
  })
  material.forceSinglePass=true
  mat.shared.add(material)
  materials.set(mat.main,material)
  return material
}

const neighbors=[[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[1,1],[-1,1]]
export class LandCover extends Batch {
  constructor(){
    super()
    this.layers=new Map()
  }
  layer(y){
    if(!this.layers.has(y))this.layers.set(y,[])
    this.idx=this.layers.get(y)
    return this
  }
  finish(mat,root,ix,iz,available){
    if(!this.p.length)return
    this.idx=[...this.layers.keys()].sort((a,b)=>a-b).flatMap(y=>this.layers.get(y))
    const relief=reliefTile(ix,iz),material=coverMaterial(mat,!!relief)
    const {mesh,tex}=relief?drape(this,relief,material,root):{mesh:this.mesh(material,root)}
    assignSurfaces(mesh,ix,iz)
    if(tex){
      const assign=mesh.onBeforeRender
      mesh.onBeforeRender=()=>{
        assign()
        material.uniforms.uCover.value=tex
        material.uniformsNeedUpdate=true
      }
    }
    const bits=neighbors.reduce((n,[x,z],i)=>n+(available(ix+x,iz+z)?0:1<<i),0)
    const mask=new Uint8Array(mesh.geometry.attributes.position.count).fill(bits)
    mesh.geometry.setAttribute('missing',new T.BufferAttribute(mask,1))
    mesh.name='OSM Landnutzung'
    mesh.userData.reflectionRange=260
    mesh.renderOrder=-2
    return tex?.image.data
  }
}
