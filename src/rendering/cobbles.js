// Setts in segmental arcs, as laid in the old town of Durlach. Coordinates
// are metres in the plane of the map, so the pattern carries on without a
// seam from the roadway to the track bed, the footpaths and the squares.
// Returns the factor for the base colour. alpha is the depth of a joint.
export const sett=0x7a7a7a
export const cobbles=`
vec4 cobbles(vec2 at){
  const float arc=1.44,stone=.12;
  float bow=fract(at.y/arc)-.5;
  vec2 q=vec2(at.x+arc*.92*bow*bow,at.y)/stone;
  vec2 dx=dFdx(at),dy=dFdy(at);
  float texel=max(length(dx),length(dy))/stone;
  // Running bond, each row starts a little off the one before.
  float row=floor(q.x);
  q.y+=.5*mod(row,2.)+.16*(textureLod(uNoise,vec2(row+.5,.5)/256.,0.).r-.5);
  vec2 cell=vec2(row,floor(q.y)),f=fract(q)-.5;
  vec4 rnd=textureLod(uNoise,(cell+.5)/256.,0.);
  vec2 side=vec2(.455)-.06*rnd.ba;
  vec2 d=abs(f)-side+.13;
  float edge=length(max(d,0.))+min(max(d.x,d.y),0.)-.13;
  float soft=.03+.5*texel;
  float joint=smoothstep(-soft,soft,edge);
  float near=1.-smoothstep(.3,.95,texel),far=1.-smoothstep(.75,2.4,texel);
  // Medium greys only, with a few darker stones.
  float shade=.52*(rnd.r-.5);
  shade-=.2*step(.86,rnd.g);
  // Worn round tops, darker towards the joints.
  float crown=.09-.26*smoothstep(-.2,.02,edge)+.12*(f.x-f.y);
  vec3 pave=vec3(1.+shade*far+crown*near);
  pave=mix(pave,vec3(.39),joint*near);
  pave*=1.-.1*(1.-near);
  // Patches relaid over the years stay visible from further away.
  vec3 old=texture2D(uNoise,at*.0031).rgb-.5,patches=texture2D(uNoise,at*.017).rgb-.5;
  pave*=1.+.34*old.r+.3*patches.g+.2*(texture2D(uNoise,at*.09).r-.5);
  return vec4(pave,joint*near);
}
`
