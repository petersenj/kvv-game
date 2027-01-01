// Line 4 from Europäische Schule to Fächerbad. Each point starts a stretch of
// the middle line with the given surface, 0 for the surface from OSM.
// G: lawn, which OSM does not have. Read from the aerial photo DOP20,
// LGL Baden-Württemberg, dl-de/by-2-0.
// X: a crossing in OSM that lies within the platforms rebuilt in 2026.
// P: the crossing that replaces it, or at Jägerhaus one that OSM maps as a
// footpath only. The plan approval of 28 February 2022
// describes its place in words. The exact position is an estimate.
const G=4096,P=8192,X=1
const axis=[
  [3849.1,-4306.9,G],[3865.1,-4298.5,G],[3879.2,-4290.8,G],[3887.9,-4285.8,G],[3893.9,-4282.1,G],[3899.6,-4277.9,G],
  [3902.8,-4275.3,G],[3905,-4273.3,G],[3907.2,-4271.1,G],[3909.2,-4268.8,G],[3911.2,-4266.4,G],[3913,-4264,G],
  [3915.2,-4260.6,G],[3916.7,-4257.9,G],[3918.5,-4254.2,G],[3920,-4250.4,G],[3921,-4247.5,G],[3922,-4243.6,G],
  [3922.8,-4239.6,G],[3923.4,-4235.6,G],[3923.6,-4231.5,G],[3923.7,-4228.4,G],[3923.5,-4225.4,G],[3923.1,-4221.3,G],
  [3922.6,-4218.3,G],[3921.6,-4214.3,G],[3920.4,-4210.4,G],[3919,-4206.6,G],[3917.7,-4203.8,G],[3916.3,-4201.1,G],
  [3914.8,-4198.4,G],[3912.7,-4195,G],[3908.6,-4189.2,G],[3902.9,-4182.1,G],[3895.7,-4173.7,G],[3888.2,-4165.6,G],
  [3878.4,-4155.5,G],[3869,-4146.4,G],[3858,-4136.2,G],[3846.8,-4126.2,G],[3707.8,-4005.4,G],[3665.7,-3968.5,G],
  [3658.4,-3961.8,G],[3652.9,-3956.1,G],[3648.3,-3951,G],[3644.2,-3945.5,G],[3641.1,-3940.6,G],[3638.3,-3935.5,G],
  [3635.9,-3930.2,G],[3634.9,-3927.4,G],[3633.7,-3923.7,G],[3632.2,-3918.1,G],[3631.2,-3912.3,G],[3630.5,-3906.5,G],
  [3630.3,-3899.7,G],[3630.5,-3894.8,G],[3631,-3890,G],[3631.7,-3885.2,G],[3632.7,-3880.4,G],[3633.9,-3875.6,G],
  [3635.2,-3870.8,G],[3642,-3848.7,G],[3643.2,-3843.9,G],[3644.3,-3838.9,G],[3645.1,-3833.9,G],[3645.7,-3828.9,G],
  [3645.9,-3823.8,G],[3645.8,-3819.2,0],[3625.5,-3767.3,P],[3623.3,-3764,0],[3466.5,-3530.8,X],[3461.2,-3522.9,0],[3456.7,-3516,P],[3454.4,-3512.5,0],
  [3442.1,-3494.1,X],[3437,-3486.7,0],[3402.3,-3435.3,P],[3400.1,-3432.1,0],[3253.6,-3214.4,P],[3251.6,-3211.3,0],
  [3223.1,-3169,X],[3217.5,-3160.7,0],[3205.1,-3141.3,P],[3203.1,-3137.8,0],[3198.4,-3128.3,X],[3196.6,-3123.5,X],
  [3195.1,-3119.2,0],[3597.5,-2928.9,P],[3600.4,-2926.5,0],[3632,-2897,X],[3647.9,-2881.7,0],[3659,-2871.2,P],
  [3662.4,-2868,0],[3649.6,-2400.7,X],[3647.3,-2388.9,0],[3644.4,-2373.6,P],[3643.7,-2370.2,0]
]
const reach=4.2
const spans=axis.slice(1).flatMap(([u,v],i)=>{
  const [x,z,surface]=axis[i],len=Math.hypot(u-x,v-z)
  return surface?[{x,z,dx:(u-x)/len,dz:(v-z)/len,len,surface}]:[]
})
const box=[0,1].flatMap(i=>{
  const all=axis.map(p=>p[i])
  return [Math.min(...all)-reach,Math.max(...all)+reach]
})
// The middle line of the lawn, where the ground beside the rails is grass too.
export const lawnSpans=spans.filter(s=>s.surface===G)
const onLine=(x,z)=>x>box[0]&&x<box[1]&&z>box[2]&&z<box[3]

// The surface flags at a point on one of the two tracks.
export function waldstadtSurface(x,z,flags){
  if(!onLine(x,z)||flags&&!(flags&1))return flags
  let best=reach,surface=0
  for(const s of spans){
    const u=x-s.x,v=z-s.z,t=u*s.dx+v*s.dz
    // Crossings end square to the track, lawn may bridge the joint of a bend.
    const over=s.surface===G?.2:0
    if(t<-over||t>s.len+over)continue
    const d=Math.abs(u*s.dz-v*s.dx)
    if(d<best){best=d;surface=s.surface}
  }
  if(surface===X)return flags&~P
  if(surface===P)return flags&~G|P
  return surface&&!(flags&(P|16))?flags|G:flags
}
// Where a straight span of track changes its surface, as fractions of its
// length, or undefined away from this line.
export function waldstadtCuts(p,q,flags){
  if(!onLine(p.x,p.z)&&!onLine(q.x,q.z)||flags&&!(flags&1))return
  const at=t=>waldstadtSurface(p.x+t*(q.x-p.x),p.z+t*(q.z-p.z),flags)
  const cuts=[0,1],n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z))
  for(let i=1;i<=n;i++){
    let a=(i-1)/n,b=i/n
    const from=at(a)
    if(from===at(b))continue
    for(let j=0;j<7;j++){const t=(a+b)/2;if(at(t)===from)a=t;else b=t}
    cuts.push((a+b)/2)
  }
  return cuts.sort((a,b)=>a-b)
}
