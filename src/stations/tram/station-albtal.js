import { clampToStart as clamp } from '../../shared/math.js'
import { albtalCrossSection } from '../../track/albtal.js'
import { albtalColumns } from '../station-frontages.js'

const edge=1.425
// AVG register RKAB, platform 1 through 4. Railheads are 7 cm above
// the simulation datum. The surveyed platform includes both end ramps.
const level=.07+.15,length=80
// Outermost OSM rails beside the access ramps, as [z, x]
// in the local grid. The southern approaches to tracks 1 and 2 have
// already branched towards the yard here.
const northRails=[
  null,[[1045.25,-179.35],[1048,-180.27],[1050.5,-180.96],[1055.23,-181.93],[1062,-183]],
  null,null,[[1046.54,-167.54],[1049.44,-167.49],[1050.86,-167.39],[1054.79,-167.62],[1059.23,-167.96],[1062,-168.35]]
]
const southRails=[
  null,[[1114.13,-190.44],[1119.28,-191.38],[1127.86,-193.44],[1130.67,-194.16],[1134.98,-195.34]],
  [[1114.6,-187.27],[1119.46,-187.93],[1122.51,-188.34],[1126.38,-188.7],[1128.51,-188.73],[1131.41,-188.74],[1137.67,-188.38]],
  [[1116.77,-177.09],[1120.55,-176.68],[1127.28,-175.57],[1129.32,-175.28],[1130.57,-174.98],[1133.41,-174.37],[1137.47,-173.05]]
]

// Intersect the actual *kerb*, including its normal offset, with the
// side track. On a curve a centre-to-centre distance alone is insufficient.
function rampLimit(f,i,u,d){
  const line=f.z<1070?northRails[i]:f.z>1110?southRails[i]:null
  if(!line)return u
  const sign=i%2===1?-1:1,lip=u+d*edge
  let shift=0
  for(let k=0;k<3;k++){
    const h=f.z+(lip+shift)*f.b
    const blend=clamp(Math.min(h-line[0][0],line.at(-1)[0]-h)/3,0,1)
    if(!blend)return u
    const j=line.findIndex(p=>p[0]>=h)
    const [z,x]=line[j-1],[v,a]=line[j],slope=(a-x)/(v-z)
    const bound=x+(h-z)*slope+sign*edge*Math.hypot(1,slope)
    shift=sign*Math.max(0,(bound-f.x-lip*f.c)*sign)*blend/f.c
  }
  return u+shift
}

// The middle Albtal platform widens sharply towards the switches to the
// south. A fixed-width island would either foul rail 3 at the north portal
// or leave a metre-wide gap near the outbound doors at the opposite end.
export function albtalProfiles(track,stop){
  const base=track.frame(stop.pos)
  // During reversal a custom itinerary can already expose the outbound
  // frame while the stop still has the inbound rail code. Read the heading
  // from that frame, and the pair from the selected branch.
  const east=Number(stop.railRef)>2,south=base.c<0,axis=south?-1:1
  const n=(east?3:1)+(south?0:1),opposite=south?n+1:n-1
  const nominal=[0,0,3.8,11.1,14.45]
  const origin=i=>axis*(nominal[i]-nominal[n])
  const dir=i=>i%2===1?-axis:axis
  const onRail=(f,i)=>{
    if(i===n)return 0
    if(i===opposite)return -2*f.offset
    // Intersect this sample's local normal with the surveyed inactive pair.
    let x=origin(i)
    for(let k=0;k<3;k++){
      const [m,gap]=albtalCrossSection(i>2,f.z+x*f.b)
      x=(m+(i%2===1?-.5:.5)*gap-f.x)/f.c
    }
    return x
  }
  const along=(worldZ,index)=>{
    let z=(worldZ-base.z)/base.c
    for(let k=0;k<4;k++){
      const f=track.frame(stop.pos-z)
      z+=(worldZ-f.z-onRail(f,index)*f.b)/f.c
    }
    return z
  }
  // Derived frontage lines of the two preserved service buildings. The
  // canopy columns are intentionally on the platforms. Do not truncate
  // the platform there, leave only the seat and passenger positions open.
  function rear(i,worldZ){
    if(i===1){
      if(worldZ<=1074)return -187.15-(worldZ-1052)*.154
      return -190.92-(worldZ-1076)*.156
    }
    if(worldZ<1082)return -164.1-(worldZ-1056)*.144
    if(worldZ<=1097)return -167.99-(worldZ-1082)*.147
    return -169.94-(worldZ-1097)*.069
  }
  const cache=[]
  function sample(z){
    const f=track.frame(stop.pos-z)
    const rails=[0,0,0,0,0]
    for(let i=1;i<=4;i++)rails[i]=rampLimit(f,i,onRail(f,i),dir(i))
    return rails.map((u,i)=>{
      if(i===0)return
      const d=dir(i)
      const inner=u+edge*d
      const point={inner,x:f.x+inner*f.c,z:f.z+inner*f.b}
      const prev=cache.at(-1)?.[i]
      point.distance=prev?prev.distance+Math.hypot(point.x-prev.x,point.z-prev.z):0
      if(i===2||i===3)return {...point,width:Math.max(.69,Math.abs(rails[3]-rails[2])-edge*2)}
      let wall=u+d*5
      for(let k=0;k<2;k++)wall=(rear(i,f.z+wall*f.b)-f.x)/f.c
      const width=clamp((wall-inner)*d-.144,1.22,i===1?4.12:2.86)
      return {...point,width}
    })
  }
  for(let z=-85;z<=85;z++)cache.push(sample(z))
  // Measure along each edge, not the current running rail. On the flared
  // island the two lengths differ by up to three metres in track space.
  const ends=[null]
  for(let i=1;i<=4;i++){
    const north=[0,1048.4,1049.11,1049.48,1049.86][i]
    const j=cache.findIndex(q=>(q[i].z-north)*axis>=0)
    const a=cache[j-1][i],b=cache[j][i],t=(north-a.z)/(b.z-a.z)
    const target=a.distance+t*(b.distance-a.distance)+axis*length
    const k=cache.findIndex(q=>q[i].distance>=target)
    const u=cache[k-1][i].distance,v=cache[k][i].distance
    ends.push([j-86+t,k-86+(target-u)/(v-u)].sort((a,b)=>a-b))
  }
  function section(i,z){
    const s=clamp(z+85,0,169.9999),j=Math.floor(s),t=s-j,a=cache[j][i],b=cache[j+1][i]
    return {inner:a.inner+(b.inner-a.inner)*t,width:a.width+(b.width-a.width)*t}
  }
  const columns=albtalColumns.map(([x,z])=>{
    let s=(z-base.z)/base.c,f
    for(let i=0;i<4;i++){
      f=track.frame(stop.pos-s)
      s+=(z-f.z)*f.c-(x-f.x)*f.b
    }
    return {z:s,x:(x-f.x)*f.c+(z-f.z)*f.b}
  })
  function platform(i){
    const d=dir(i),island=i===2||i===3
    const width=island?4.45:i===1?3.725:2.26,outer=edge+width
    const at=x=>origin(i)+d*x
    const [start,end]=ends[i],[farStart,farEnd]=island?ends[5-i]:ends[i]
    // At the board for a single unit on track 1 its last door stands two
    // metres short of the mapped northern end. The ramp there is shorter.
    const steep=i===1?1.1:0
    const frontRamp=3.12+Math.abs(farStart-start)/2-(south?0:steep)
    const backRamp=3.12+Math.abs(farEnd-end)/2-(south?steep:0)
    const minZ=(start+farStart)/2+frontRamp,maxZ=(end+farEnd)/2-backRamp
    const height=z=>level-(level+.128)*clamp(Math.max((minZ-z)/frontRamp,(z-maxZ)/backRamp),0,1)
    const fit=(x,z)=>{
      const part=section(i,z)
      const q=(x-at(edge))*d
      if(i===n&&q<0)return x
      return part.inner+d*q*part.width/width
    }
    const blocked=columns.filter(p=>{
      const part=section(i,p.z)
      const q=(p.x-part.inner)*d
      return q>-.34&&q<part.width+.4
    }).map(p=>p.z)
    const clear=(z,r=0)=>!blocked.some(v=>Math.abs(v-z)<r+.61)&&section(i,z).width>=1.46
    const pos=list=>list.map(v=>along(v,i)).filter(q=>q>minZ+.6&&q<maxZ-.6)
    return {
      dir:d,at,active:i===n,width,edge,outer,minZ,maxZ,height,frontRamp,backRamp,fit,clear,
      base:level,ref:String(i),farRef:island?String(5-i):'',centre:(minZ+maxZ)/2,
      hall:true,columns:blocked,modern:true,plain:true,low:false,shield:false,island,
      biome:'city',regional:true,flags:119,surveyed:true,rail:false,extra:null,
      lamps:[],steps:[],roofs:[],stairs:[],access:[],clocks:[],red:[],fences:[],lifts:[],
      benches:pos(island?[1064.06,1070.98,1077.9,1084.59]:i===1?[1080.69,1087.27]:[1060.05,1094.71,1097.3,1101.99]),
      bins:pos(island?[1053.66,1074.21,1093]:i===1?[1071,1098]:[1072.41]),
      boards:pos(island?[1058.85,1089.1]:i===1?[1077,1092]:[1056.9]),
      displays:pos([1061.7,1098.3]),machines:[],
      section:z=>section(i,z)
    }
  }
  const platforms=[platform(1),platform(east?3:2),platform(4)]
  const active=platforms.find(p=>p.active)
  const left=platforms.find(p=>p.ref===String(opposite))
  const bands=platforms.map(p=>({p,mid:p.at(edge+p.width*.5)}))
  function nearest(x){
    let best=Infinity,found
    for(const {p,mid} of bands){
      const dist=Math.abs(x-mid)-p.width*.5
      if(dist<best){best=dist;found=p}
    }
    return best<.71?found:null
  }
  const fit=(x,z)=>nearest(x)?.fit(x,z)??x
  // Keep the shared ramp continuous while its two ends follow their
  // individual stop lines. The flat waiting area is left untouched.
  const island=platforms[1]
  const near=ends[island.ref],far=ends[island.farRef]
  fit.along=(x,z)=>{
    const {at,dir,width,minZ,maxZ,frontRamp,backRamp}=island
    if(z>=minZ&&z<=maxZ)return z
    const u=dir*(x-at(edge))/width
    if(u<-.04||u>1.04)return z
    const d=z<minZ?(far[0]-near[0])*Math.min(1,(minZ-z)/frontRamp):
      (far[1]-near[1])*Math.min(1,(z-maxZ)/backRamp)
    return z+(u-.5)*d
  }
  const height=(x,z)=> (nearest(x)?.height(z)??.375)-.375
  function at(x,d){
    const p=d===1?active:left
    return p.at(edge+clamp(x-1.621,.923,Math.min(p.width-1.01,1.853)))
  }
  return {active,right:active,left,side:1,single:false,separation:0,platforms,at,height,fit,grass:false}
}

// Vary the mask radius as the island broadens. Keeping the last reserve
// smaller than the physical gauge clearance leaves all four rails visible.
export function albtalSpans(stop,platforms){
  const spans=[]
  for(const p of platforms){
    const end=stop.pos-p.minZ+p.frontRamp
    for(let start=stop.pos-p.maxZ-p.backRamp;start<end;start+=5){
      const next=Math.min(end,start+5)
      const position=s=>{
        const {inner,width}=p.section(stop.pos-s)
        return inner+p.dir*width*.5
      }
      const radius=.5*Math.max(p.section(stop.pos-start).width,p.section(stop.pos-next).width)+.92
      spans.push({start,end:next,offset:position,radius})
    }
  }
  return spans
}
