// Setts in segmental arcs, as laid in the old town of Durlach. Coordinates
// are metres in the plane of the map, so the pattern carries on without a
// seam from the roadway to the track bed, the footpaths and the squares.
// Returns the factor for the base colour. alpha is the depth of a joint.
export const sett=0x7d766f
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
  // Worn stones between brown and grey, a few of them darker.
  float shade=.34*(rnd.r-.5);
  shade-=.14*step(.86,rnd.g);
  vec3 hue=vec3(.09,.01,-.05)*(rnd.b-.4);
  // Worn round tops, darker towards the joints.
  float crown=.09-.26*smoothstep(-.2,.02,edge)+.12*(f.x-f.y);
  vec3 pave=vec3(1.+shade*far+crown*near)+hue*far;
  // Sand and moss in the joints, greener in some places than in others.
  float moss=smoothstep(.42,.68,texture2D(uNoise,at*.041).g);
  pave=mix(pave,mix(vec3(.4,.39,.36),vec3(.47,.55,.33),moss),joint*near);
  pave*=1.-.1*(1.-near);
  // Patches relaid over the years stay visible from further away.
  vec3 old=texture2D(uNoise,at*.0031).rgb-.5,patches=texture2D(uNoise,at*.017).rgb-.5;
  pave*=1.+.34*old.r+.3*patches.g+.2*(texture2D(uNoise,at*.09).r-.5);
  return vec4(pave,joint*near);
}
`
