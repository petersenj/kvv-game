import { platformCode } from '../network/platform-codes.js'
import { europahalleTracks } from '../stations/tram/station-europahalle.js'
import { fitWeinbrenner } from '../stations/tram/station-weinbrenner.js'
import { fitCityTurns } from './city-turns.js'

// The centre of a multi-track stop depends on the selected pair. Use
// local chain u and its right normal v for all surveyed OSM rail axes.
// This keeps the same datum for the switches, platforms and running rails.
function site(x,z,bearing,paths) {
  const c=Math.cos(bearing*Math.PI/180),s=Math.sin(bearing*Math.PI/180)
  return {x,z,c,s,paths,
    world:(u,v)=>[x+u*c-v*s,z+u*s+v*c],
    local:(a,b)=>[(a-x)*c+(b-z)*s,(b-z)*c-(a-x)*s]}
}

export const streetPlans={
  // Knielingen Rheinbergstraße. The through tracks separate again
  // immediately beyond the outer turnout at the east end of platform 3.
  'k107':site(-4501.2,-3573.1,47.5,{
    1:[[-125.81,13.3],[-106.06,8.74],[-90.38,6.14],[-78.06,4.06],[-64.62,2.16],[-56.29,.99],
      [-47.12,.06],[-39,-.64],[-35.37,-.89],[-32.17,-1.11],[-10.71,-2.57],[2.72,-2.81],
      [12.77,-2.76],[24.41,-2.43],[34.96,-1.74],[52.9,-.66],[67.73,.85],[83.53,3.04],[120.33,9.01],[137.17,12.04]],
    2:[[-128.73,17.97],[-119.22,15.58],[-106.59,12.5],[-89.79,9.18],[-69.28,5.9],[-61.61,4.85],
      [-56.19,4.11],[-51.29,3.5],[-46.9,3.05],[3.58,.34],[11.3,.63],[31.73,1.05],[35.19,1.12],
      [42.73,1.59],[53.02,2.57],[67.35,3.91],[80.19,5.55],[104.78,9.42],[117.93,11.67]]
  }),
  'k605':site(-1618.1,491.55,-85.813,europahalleTracks),
  // Lameyplatz. 4 is the inbound Knielingen arm, 5 the western link.
  'k58':site(-3197.3,-1126,24.4,{
    1:[[-156.98,4.63],[-152.42,4.58],[-148.93,4.54],[-145.43,4.4],[-124.84,3.57],[-121.35,3.44],
       [-117.85,3.21],[-111.82,2.83],[-107.64,2.59],[-91.22,2.11],[-74.8,1.63],[-48.79,1.45],[-45.29,1.43],
       [-41.79,1.3],[-38.91,1.19],[-35.07,1.24],[-6.44,1.1],[21.61,1.6],[26.92,1.69],[38.63,1.86],
       [43.45,2.2],[44.9,2.3],[46.33,2.56],[49.18,3.09],[52.62,3.73],[56.01,4.59],[61.32,5.96],
       [70.33,9.25],[76.21,11.72],[85.08,16.71],[91.48,21.18],[94.35,23.18],[97.24,25.17]],
    2:[[-170.94,8.13],[-151.29,7.72],[-147.79,7.65],[-144.3,7.49],[-123.79,6.58],[-120.29,6.43],
       [-116.79,6.29],[-97.9,5.53],[-79.01,4.76],[-62.9,4.69],[-46.79,4.61],[-43.29,4.59],[-39.79,4.51],
       [-37.07,4.46],[-10.36,4.45],[7.78,4.44],[25.92,4.44],[31.77,4.46],[37.33,4.74],[44.99,5.38],
       [46.43,5.51],[47.86,5.77],[50.83,6.34],[54.26,6.99],[57.6,8.04],[62.5,9.61],[70.52,12.43],
       [78.47,16.33],[86.83,21.62],[90.02,23.82],[92.9,25.81],[95.8,27.78]],
    3:[[-131.83,-11.35],[-129.77,-9.85],[-126.93,-7.79],[-124.96,-6.78],[-121.88,-5.13],[-121.76,-5.06],
       [-115.98,-3.47],[-109.96,-1.88],[-108.76,-1.69],[-106.85,-1.39],[-103.64,-1.07],[-92.51,-1.11],[-71.55,-1.46],[-50.58,-1.8],[-47.09,-1.87],[-43.59,-2.03],[-40.8,-2.18],
       [-37.83,-2.24],[-6.45,-2.92],[-5.14,-2.93],[11.09,-3],[27.32,-3.08],[34.17,-3.13],[38.76,-3.28],
       [40.2,-3.34],[41.63,-3.08],[44.82,-2.54],[48.28,-1.95],[51.67,-1.12],[53.86,-0.57],[59.18,1.13],
       [65.33,3.87],[71.3,7.31],[76.82,10.86],[85.08,16.71]],
    4:[[-135.58,-9.35],[-133.08,-6.89],[-130.25,-4.85],[-128.67,-3.72],[-125.95,-2.34],[-122.82,-.76],
       [-119.55,0.49],[-118.11,1.03],[-111.82,2.83],[-105.23,4.06],[-98.16,4.59],[-79.01,4.76]],
    5:[[-103.64,-1.07],[-91.61,0.49],[-74.8,1.63]]
  }),
  // Heilbronn Hbf. 4, 5 and 6 are crossovers between 1 and 2.
  '08121:1114':site(59212,-15332,-21.2,{
    1:[[-113.12,-4.33],[-101.45,-3.25],[-98.13,-3],[-94.64,-2.74],[-91.14,-2.69],
       [-84.44,-2.6],[-64.54,-3],[-61.26,-3.04],[-45.66,-3.53],[-44.21,-3.58],[-42.76,-3.63],[-38.34,-3.77],
       [-25.43,-3.98],[-4.77,-4.3],[15.9,-4.62],[22.41,-4.5],[28.9,-4.13],[36.48,-3.37],[44.63,-1.68],
       [46.04,-1.37],[47.45,-1.03],[53.12,0.35],[61.56,3.26],[83.89,11.62],[87.8,13.09],[110.49,22.08]],
    2:[[-105.43,1.91],[-99.37,2.66],[-94.14,2.92],[-90.64,2.76],
       [-81.89,2.39],[-69.03,1.92],[-45.38,0.76],[-43.93,0.69],[-42.49,0.64],[-39.37,0.51],[-38.05,0.53],
       [-6.99,0.05],[15.79,-0.31],[29.35,0.18],[39.53,1.13],[43.51,1.89],[44.94,2.17],[46.33,2.57],
       [48.67,3.25],[59.24,6.35],[69.15,9.77],[82.58,14.76],[86.95,16.5],[109.22,25.36]],
    3:[[-69.03,1.92],[-64.41,2.13],[-61.21,2.72],[-57.65,3.53],[-52.31,5.03],[-47.42,6.34],[-44.92,6.91],
       [-43.5,7.23],[-42.06,7.39],[-40.79,7.54],[-37.63,7.59],[-11.09,7.36],[15.46,7.13],[23.76,7.39],
       [36.2,7.77],[40.03,8.06],[41.55,8.23],[43,8.39],[44.45,8.49],[55.34,9.26],[66.52,10.75],
       [74.11,12.33],[82.58,14.76]],
    4:[[-61.26,-3.04],[-56.03,-2.77],[-54.16,-2.42],[-52.4,-1.93],[-49.28,-0.91],[-46.71,-0.23],[-45.4,-0.02],
       [-43.96,0.22],[-42.52,0.31],[-39.37,0.51]],
    5:[[48.67,3.25],[57.94,4.97],[64.18,6.51],[70.28,7.93],[78.27,10.02],[83.89,11.62]],
    6:[[-81.89,2.39],[-77.63,1.59],[-74.76,0.57],[-72.43,-0.55],[-70.49,-1.5],[-67.92,-2.43],[-64.54,-3]]
  }),
  // Rheinhafen. The 3 loop is in terminal-rails.json, 5 connects to 2.
  'k501':site(-3717,-1393,70.6,{
    1:[[-61.45,-6.85],[-56.3,-5.66],[-46.62,-4.09],[-41.73,-3.8],[-41.58,-3.79],[-40.28,-3.75],[-38.83,-3.72],
       [-36.67,-3.68],[-36.3,-3.7],[-34.4,-3.79],[-30.09,-3.76],[-28.64,-3.75],[-27.19,-3.71],[-23.06,-3.62],
       [-20.95,-3.64],[-19.5,-3.64],[-18.05,-3.64],[-16.24,-3.64],[9.76,-3.56],[18.65,-3.44],[20.11,-3.42],
       [21.55,-3.46],[26.57,-3.63],[31.59,-4.42],[35.97,-5.33],[40.73,-7.12]],
    2:[[-62.36,-3.32],[-47.9,0.19],[-39.96,1.81],[-34.31,2.76],[-32.88,3],[-31.46,3.23],[-29.93,3.49],
       [-28.49,3.72],[-27.05,3.86],[-22.57,4.3],[-21.09,4.4],[-19.65,4.5],[-19.18,4.51],[-18.19,4.51],
       [11.54,4.75],[15.83,4.37],[18.86,3.82],[20.29,3.56],[21.7,3.23],[28.77,0.92],[39.2,-3.02]],
    4:[[-41.38,-9.81],[-38,-6.37],[-34.4,-3.79],[-31.27,-2.23],[-30,-1.89],[-28.59,-1.51],[-27.18,-1.19],
       [-24.75,-0.61],[-20.99,-0.32],[-19.54,-0.21],[-18.09,-0.21],[11.47,-0.16],[19.01,-0.07],[19.2,-0.07],
       [20.46,-0.06],[21.91,-0.09],[22.5,-0.1],[26.79,-0.2],[32.15,-1.08],[39.2,-3.02]],
    5:[[-41.38,-9.81],[-38.58,-6.04],[-36.67,-3.68],[-34.43,-1.56],[-31.25,0.89],[-29.81,1.7],[-29.19,2.05],
       [-28.51,2.32],[-27.17,2.88],[-25.94,3.4],[-22.57,4.3]]
  })
}

export function lateral(path,u){
  let j=1
  while(j<path.length-1&&path[j][0]<u)j++
  const [a,b]=path[j-1],[x,y]=path[j]
  return b+(u-a)*(y-b)/(x-a)
}

// The active rail is always on the right of the selected pair. A service
// turning in the harbour loop follows one running rail throughout.
export function streetPair(ids,i,key,choice){
  const id=ids[i],prev=ids[i-1],next=ids[i+1],plan=streetPlans[id]
  if(!plan)return
  const p=plan.paths,has=k=>k===prev||k===next
  let dir,outer=false,left=1,right=2,from,to
  if(id==='k107'){
    if((!prev||!next)&&has('k106'))return
    dir=prev==='k106'||next==='k1700'?-1:1
    from=-99
    to=103
  }else if(id==='k605'){
    if((!prev||!next)&&has('k604'))return
    dir=next==='k604'||!next&&prev==='k606'?1:-1
    from=-181
    to=130
  }else if(id==='k58'){
    const west=k=>k==='k101'||k==='k501'
    dir=west(next)||!next&&!west(prev)?-1:1
    outer=has('k101')||!has('k501')&&/^S5(?:1)?(?: |$)/.test(key)
    if(outer)left=3
    from=outer?-131:-154
    to=96
  }else if(id==='08121:1114'){
    dir=next==='08121:137'||!next&&prev!=='08121:137'?1:-1
    const ref=next==='08121:137'&&(choice==='2'||choice==='3')?choice:platformCode(id,prev,next,key)
    outer=dir>0&&ref==='3'
    if(outer)right=3
    from=-100
    to=103
  }else{
    const yard=k=>k==='k990'||k==='k991'
    const loop=(!prev||!next)&&!yard(prev||next)
    dir=loop||yard(prev)||!prev&&!yard(next)?1:-1
    if(loop){
      const running=(choice||platformCode(id,prev,next,key))==='2'?2:4
      return {plan,dir,running,loop,other:1}
    }
    from=-61
    to=40
  }
  function v(n,u){
    if(id==='k58'&&outer){
      if(n===2&&u< -79.01)n=4
      if(n===3&&u>85.08)n=1
    }
    if(id==='08121:1114'&&n===3&&(u< -69.03||u>82.58))n=2
    return lateral(p[n],u)
  }
  const mid=u=>(v(left,u)+v(right,u))*.5
  const width=u=>(v(right,u)-v(left,u))/Math.hypot(1,(mid(u+2)-mid(u-2))*.25)
  return {plan,dir,from,to,v,mid,width,outer,running:dir>0?right:left,other:dir>0?left:right}
}

export function streetJunctionLegs(ids,i,key,selected,connect){
  const pair=streetPair(ids,i,key,selected)
  if(!pair||pair.loop)return
  const {plan,dir,from,to,mid}=pair
  function arm(end){
    const u0=ids[i]==='k107'?(dir>0?31.86:-30.38):dir*17.6
    const count=Math.ceil(Math.abs(end-u0)/4)
    return Array.from({length:count+1},(_,j)=>{
      const u=u0+(end-u0)*j/count
      return plan.world(u,mid(u))
    })
  }
  const back=arm(from),ahead=arm(to)
  if(ids[i]==='k107'){
    connect('k106',ahead,([x])=>x> -4432)
    connect('k1700',back,([x])=>x< -4570)
  }else if(ids[i]==='k605'){
    connect('k604',ahead,([,z])=>z<337)
    connect('k606',back,([,z])=>z>688)
  }else if(ids[i]==='k58'){
    connect('k101',back,([x])=>x< -3314.9)
    connect('k501',back,([x])=>x< -3340)
    for(const k of ['k51','k51w'])connect(k,ahead,([,z])=>z> -1050)
  }else if(ids[i]==='08121:1114'){
    for(const k of ['08121:77','08125:7401','08125:8155'])connect(k,back,([x])=>x<59112)
    connect('08121:137',ahead,([x])=>x>59300)
  }else{
    for(const k of ['k990','k991'])connect(k,back,([,z])=>z< -1460)
    for(const k of ['k58','k101'])connect(k,ahead,([,z])=>z> -1348)
  }
}

// A run to Tullastraße depot shares the regular tracks until the two
// turnouts east of 1b/2b. The depot route is traced on just one of these
// rails. Fit its paired part to the surveyed centre and preserve the fork.
const tullaMedian=[
  [2430,-310.04],[2468,-299.08],[2496,-290.95],[2506,-287.91],
  [2531.8,-280.39],[2556.7,-272.8],[2573.7,-267.5]
]
function depotApproach(stop,ids,x,z,gap){
  const i=stop.index
  if(![ids[i-1],ids[i+1]].some(id=>id?.startsWith('de:k904')))return
  const k=stop.pos+600
  for(let j=k-161;j<=k+161;j++){
    const t=Math.max(0,Math.min(1,(x[j]-2427)/30,(2590-x[j])/19))
    if(!t||Math.abs(z[j]-lateral(tullaMedian,x[j]))>5)continue
    const f=t*t*(3-2*t)
    z[j]+=(lateral(tullaMedian,x[j])-z[j])*f
    gap[j]+=(3.235-gap[j])*f
  }
}

export function fitStreetJunctions(service,x,z,gap,bed){
  fitCityTurns(x,z)
  for(const stop of service.stops){
    if(stop.id==='k603')fitWeinbrenner(stop,service.ids,x,z,gap)
    if(stop.id==='k7')depotApproach(stop,service.ids,x,z,gap)
    if(stop.id==='k107'){
      // The unserved stretch connecting arrival and departure receives no
      // road flags from the timetable leg. Preserve its public crossings.
      const k=stop.pos+600
      for(let i=k-224;i<=k+224;i++){
        if(Math.hypot(x[i]+4520.76,z[i]+3562.38)<3.54||
           Math.hypot(x[i]+4551.98,z[i]+3608.42)<1.62||
           Math.hypot(x[i]+4534.19,z[i]+3606.67)<2.78||
           Math.hypot(x[i]+4478.55,z[i]+3546.12)<3.72)bed[i]|=8192
      }
    }
    // The full length of the Kronenplatz platforms has embedded rails.
    if(stop.id==='k80')for(let d=-64;d<=64;d++)bed[stop.pos+600+d]|=16
    const pair=streetPair(service.ids,stop.index,stop.pattern||service.key,stop.railRef)
    const smallLoop=(stop.id==='k84'||stop.id==='k605'||stop.id==='k107')&&stop.loop
    if(!pair&&!smallLoop)continue
    if(pair?.loop||smallLoop){
      // On the tight terminal loops smoothing moves
      // the rail 1.45 m inside the measured bend. Apply the matching
      // second difference first. Read the original samples in both
      // directions, including the tail of a trip starting at the loop.
      for(const path of [x,z]){
        const k=stop.pos+600,before=stop.id==='k107'?229:smallLoop?177:246
        const raw=path.slice(k-before,k+(stop.id==='k107'?230:67))
        if(!raw[0]||!raw.at(-1))continue
        for(let i=8;i<raw.length-8;i++){
          const w=Math.min(1,(i-8)/17,(raw.length-9-i)/17)
          path[k+i-before]+=.57*w*(2*raw[i]-raw[i-8]-raw[i+8])
        }
      }
      continue
    }
    const {plan,from,to,mid,width}=pair
    if(stop.id==='08121:1114'){
      // An S41 or S42 starting here can have the western switches behind
      // the rear cab. Continue the same measured pair to the tile seam.
      for(const sign of [-1,1]){
        if(sign<0?stop.index!==0:stop.index<service.stops.length-1)continue
        let u=17.6*pair.dir
        for(let d=1;d<=135;d++){
          const i=600+stop.pos+sign*d
          u+=pair.dir*sign/Math.hypot(1,(mid(u+2)-mid(u-2))*.25)
          const [a,b]=plan.world(u,mid(u))
          x[i]=a;z[i]=b;gap[i]=width(u)
        }
      }
    }
    for(let d=-183;d<=183;d++){
      const i=600+stop.pos+d
      const [u,v]=plan.local(x[i],z[i])
      if(u<from-8||u>to+8)continue
      const center=mid(u)
      if(Math.abs(center-v)>11)continue
      const t=Math.min(1,(u-from+8)/19,(to+8-u)/19),w=t*t*(3-2*t)
      // Counter the alignment smoother at the two throats. At a turnout
      // the generic nearest-pair match may jump to a different track.
      const shift=(center-v+.49*(2*center-mid(u-8)-mid(u+8)))*w
      x[i]-=shift*plan.s
      z[i]+=shift*plan.c
      const g=width(u)
      gap[i]+=w*(Math.max(2.94,g+.39*(2*g-width(u-8)-width(u+8)))-gap[i])
      if(stop.id==='08121:1114'&&Math.abs(u)<52)bed[i]=1049
      if(stop.id==='k58'&&Math.abs(u)<38)bed[i]=9
    }
  }
}
