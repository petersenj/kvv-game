import * as T from 'three'
import data from '../../data/surface-data.json' with {type:'json'}

// The atlas contains only low-frequency ground colour, at 1.7–2.7 m per
// texel. Its north-up cells share the horizontal CRS of the vector layers.
// Every tile sees *all* cells touching it, even at the edge of two stations.
// This keeps the material stationary as the train crosses tile boundaries.
export const surfaceBins=new Map()
for(const [x,z,r,col,row] of Object.values(data.index)){
  for(let i=Math.floor((x-r)/192);i<=Math.floor((x+r)/192);i++){
    for(let j=Math.floor((z-r)/192);j<=Math.floor((z+r)/192);j++){
      const key=i+','+j
      if(!surfaceBins.has(key))surfaceBins.set(key,[])
      surfaceBins.get(key).push(x,z,1/r,col+row*data.cols)
    }
  }
}
const count=Math.max(...Array.from(surfaceBins.values(),a=>a.length))/4
const none=new Float32Array(count*4)
for(const [key,areas] of surfaceBins){
  const packed=new Float32Array(count*4)
  packed.set(areas)
  surfaceBins.set(key,packed)
}
export const surfaceUniforms={uSurvey:{value:null},uAreas:{value:none}}
export async function loadSurfaces(){
  const photo=new Image()
  photo.src='data:image/webp;base64,'+data.webp
  await photo.decode()
  if(photo.naturalWidth!==data.cols*data.edge||photo.naturalHeight!==data.rows*data.edge)
    throw Error('Unerwartete Größe der Luftbilddaten')
  const map=new T.Texture(photo)
  map.name='DOP20 · Bahnhofsumgebung'
  map.flipY=false
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  map.needsUpdate=true
  surfaceUniforms.uSurvey.value=map
}

export function assignSurfaces(mesh,ix,iz){
  const areas=surfaceBins.get(ix+','+iz)||none
  mesh.onBeforeRender=()=>{
    if(surfaceUniforms.uAreas.value===areas)return
    surfaceUniforms.uAreas.value=areas
    mesh.material.uniformsNeedUpdate=true
  }
}

export const groundColor=`
  uniform sampler2D uSurvey;
  uniform vec4 uAreas[${count}];
  vec3 surveyedGround(vec2 p,vec3 base,float grain,float strength){
    vec3 tint=vec3(0.);
    float total=0.,opacity=0.;
    const vec2 grid=vec2(${data.cols}.,${data.rows}.);
    for(int i=0;i<${count};i++){
      vec4 area=uAreas[i];
      if(area.z==0.)break;
      vec2 relative=(p-area.xy)*area.z;
      float radius=max(abs(relative.x),abs(relative.y));
      if(radius>.99)continue;
      float amount=1.-smoothstep(.72,.99,radius);
      vec2 corner=vec2(mod(area.w,grid.x),floor(area.w/grid.x));
      vec2 uv=(corner+.5+.5*relative)/grid;
      float w=amount*(1.-radius*.70);
      tint+=texture2D(uSurvey,uv).rgb*w;
      total+=w;
      opacity=max(opacity,amount);
    }
    if(total<.001)return base;
    vec3 albedo=tint/total;
    albedo=(albedo*1.04+.028)*(1.+grain*.2)*(1.-.146*uRain);
    return mix(base,albedo,opacity*strength);
  }
`
