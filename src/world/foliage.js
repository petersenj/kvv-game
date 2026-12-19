import { tint } from '../rendering/geometry.js'

// Patch centres are in local metres. The rise and run of each spray are
// independent, so a crown has an underside and a top as well as a profile.
// Patches share the road detail batch, including in the shadow passes.
const foliage=22

// All external lighting, including cascade shadows and night lamps, is
// applied by the common cityLight function after this material response.
// The rounded vertex normals replace the abrupt sun/shade boundaries
// of crossed billboards. The same normal field is used from either side.
export const foliageLighting=/* glsl */ `
vec3 leafLight(vec3 base,vec4 leaf,vec3 ray,inout vec3 normal){
  bool tree=vSheet.x<.625 && vSheet.y>.5;
  vec3 n=tree?vWorldNormal:normal;
  // Keep the lobe facing the viewer on an oblique spray. Otherwise the
  // back of the intersecting sheet cuts a dark line through the crown.
  n-=ray*dot(n,ray)*.79;
  vec3 axis=normalize(n-ray*(.594-.226*min(1.,dot(n,n)))+vec3(.0001,.213,.0));
  float upper=clamp(.507+axis.y*.558,.0,1.);
  float coverage=1.+.581*(1.-leaf.a);
  // The scene follows the camera. Undo that translation so leaf colour
  // and branch highlights remain anchored to the crown while driving.
  vec2 p=vWorld.xz-uOrigin.xz+vWorld.y*vec2(.497,-.704);
  vec3 noise=texture2D(uNoise,p*.0077).rgb-.5;
  vec3 fine=texture2D(uNoise,p*.0637).rgb-.5;
  normal=normalize(axis+noise*.414+fine*.31);
  float speckle=.094*noise.b+.18*fine.g+.168*noise.r;
  float day=(1.-uNight)*(1.-uRain);
  float rim=max(.0,dot(ray,uSunDirection));
  float transmission=day*rim*rim*(.175+leaf.g*.397);
  vec3 tint=mix(vec3(.719,.858,.958),vec3(.936,.982,.914),upper);
  tint+=vec3(.316,.297,.051)*transmission;
  float bark=tree?smoothstep(.056,.136,leaf.r-leaf.g):0.;
  vec3 diffuse=mix(base*tint,vec3(.427,.363,.269),bark);
  return diffuse*coverage*(.631+.261*upper+speckle+.119*transmission);
}
`
export function spray(d,tile,x,z,y,w,rise,angle,run,tone,flip=false){
  const u=Math.cos(angle)*.5,v=Math.sin(angle)*.5
  const x0=x-v*run,x1=x+v*run,z0=z+u*run,z1=z-u*run
  const a=y-rise*.5,b=y+rise*.5,dx=u*w,dz=v*w
  const bend=run*(.059+v*.055)
  d.stamp(tile,[x0-dx,a+bend,z0-dz],[x0+dx,a-bend,z0+dz],
    [x1+dx,b+bend,z1+dz],[x1-dx,b-bend,z1-dz],tone,foliage,flip)
}

// No extra vertex buffers. Give each spray in a crown the same elliptical
// normal field, so the sun lights a whole tree instead of a pile of cards.
// Some trees have a trunk and grass in a different batch or outside the
// spray interval. Their ordinary face normals are left alone.
export function roundCrown(d,start,x,z,y,w,h){
  if(!d.crowns)d.crowns=[]
  d.crowns.push(start,d.p.length,x,y,z,1/w,1/h)
}

export function crownNormals(mesh,crowns){
  if(!crowns)return
  const a=mesh.geometry.attributes,p=a.position.array,n=a.normal.array
  for(let j=0;j<crowns.length;j+=7){
    const end=crowns[j+1],x=crowns[j+2],y=crowns[j+3],z=crowns[j+4]
    const u=crowns[j+5],v=crowns[j+6]
    for(let i=crowns[j];i<end;i+=3){
      const dx=(p[i]-x)*u,dy=(p[i+1]-y)*v,dz=(p[i+2]-z)*u
      const length=Math.sqrt(dx*dx+dy*dy+dz*dz)
      if(length<.0001)continue
      n[i]=dx/length;n[i+1]=dy/length;n[i+2]=dz/length
    }
  }
}

export function shrub(d,x,z,h,a,color){
  const start=d.p.length
  // Interleave three banks, with their tips overlapping at the centre.
  // The base extends just under the surface to meet the soil on all sides.
  for(let i=0;i<3;i++){
    const t=a+2.0944*i,q=x+Math.sin(t)*.31,p=z-Math.cos(t)*.31
    spray(d,i===1?'leaves':'oak',q,p,h*.352,3.509,h*(1.053+i*.03),
      t,-1.162,tint(color,.938+i*.033),i===2)
  }
  spray(d,'leaves',x+.056,z-.063,h*.623,3.429,h*.561,a-.839,2.81,color)
  roundCrown(d,start,x,z,h*.424,3.875,h)
}

// Tapered open boughs meet the trunk at one end and disappear into the
// spray at the other. Branch junctions are hidden, so end caps add no detail.
export function bough(b,base,knee,tip,r,bark){
  const dx=tip[0]-base[0],dz=tip[2]-base[2],dy=tip[1]-base[1]
  const length=Math.sqrt(dx*dx+dz*dz)||1
  const u=dx/length,v=dz/length,d=1/Math.sqrt(length*length+dy*dy)
  const ring=(p,w)=>{
    const x=p[0],y=p[1],z=p[2]
    const l=w*dy*d*.866,h=w*length*d*.866
    return [[x-v*w,y,z+u*w],
      [x+v*w*.5+u*l,y-h,z-u*w*.5+v*l],
      [x+v*w*.5-u*l,y+h,z-u*w*.5-v*l]]
  }
  b.loft([ring(base,r),ring(knee,r*.588),ring(tip,r*.116)],bark,0)
}

