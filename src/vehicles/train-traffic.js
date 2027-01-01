import { Batch, S, decal } from '../rendering/geometry.js'
import { sideDisplay } from './vehicle-layout.js'
import { gt70Band,gt70Cantrail,gt70Display,gt70Fairing,gt70JointEdge,gt70Skirt,gt70Wall,red as gt70Red,roofSpan,roofTop,shellSpan,signMesh,singleArm,yellow as gt70Yellow } from './models/gt-70-body.js'

// Passing and parked trains keep their full nose contours, glazing, number
// and destination. Fixed door outlines and a common window belt replace
// individual fittings that are only visible from the player's platform.
export class TrafficBatch extends Batch {
  bar(a,b,r,c,m=0,k=8,r2=r){
    super.bar(a,b,r,c,m,Math.min(7,k),r2)
  }
  sphere(x,y,z,w,h,d,c,m=0,k=10){
    super.sphere(x,y,z,w,h,d,c,m,Math.min(7,k))
  }
}

export function windowWallSpans(start,end,windows){
  const spans=[]
  let at=start
  for(const [from,to] of windows){
    const lo=Math.max(start,from),hi=Math.min(end,to)
    if(lo>at)spans.push([at,lo])
    at=Math.max(at,hi)
  }
  if(at<end)spans.push([at,end])
  return spans
}

export const closedDoorWindows=(windows,openings)=>
  [...windows,...openings.map(z=>[z-.72,z+.72])].sort((a,b)=>a[0]-b[0])

export function trafficCab(b,tail){
  b.box(0,1.671,1.723,2.351,2.128,.074,0x293540,S.cab)
  b.box(0,2.588,1.063,2.071,.074,1.243,0x303b43,S.cab)
  b.box(0,1.338,.695,1.971,.392,.692,0x343d44,S.cab)
  b.box(0,1.596,.514,1.052,.199,.085,0x677278,S.cab)
  b.box(0,1.657,1.484,.523,.768,.102,0x171d24,S.cab)
  if(tail)return
  b.bar([0,1.404,1.266],[0,1.796,1.214],.193,0x304353,S.cab)
  b.sphere(0,1.971,1.176,.099,.149,.109,0xbb9074,S.cab)
  b.sphere(0,2.069,1.185,.104,.082,.114,0x392d29)
  b.sphere(0,1.975,1.064,.014,.028,.024,0xb47c5b)
  b.bar([-.027,1.929,1.074],[.027,1.929,1.074],.004,0x80483b,S.cab,5)
  for(const d of [-1,1]){
    b.box(d*.038,1.999,1.071,.029,.009,.012,0x36302a,S.cab)
    b.bar([d*.181,1.732,1.236],[d*.236,1.583,.967],.069,0x304353,S.cab,6)
  }
}

export function trafficBody(group,b,glass,car,a,c,openings,regional,sign,windows=null,gt70=null,parked=false){
  const rightOnly=!!gt70
  const mid=(c+a)/2,len=c-a,h=regional?.2:0
  const sill=regional?1.445:1.168,rail=regional?2.894:2.603
  const roof=regional?3.336:3.309,redLine=regional?.789:.51
  const yellow=regional?0xffaf02:rightOnly?gt70Yellow:0xffbd05,red=regional?0xc41121:rightOnly?gt70Red:0xc21b24
  const rim=0x171e23,dark=0x263039
  b.box(0,.333+h,mid,2.532,.171,len,0x383e44,S.cab)
  b.box(0,.279,mid,2.017,.301,len-.421,0x161b22,S.rubber)
  b.box(0,rail+.214,mid,2.528,.329,len,0xbbbdbb,S.cab)
  if(gt70){
    const top=roofTop(gt70.len)
    gt70Fairing(b,...roofSpan(car,...shellSpan(car,a,c),gt70.len),gt70.len)
    if(len>3.5)b.box(0,top+.1,mid,1.62,.2,len*.5,0x353c41,S.steel)
  }else{
    b.box(0,roof+.023,mid,2.217,.143,len,0x57616a,S.steel)
    b.box(0,roof+.156,mid,1.776,.186,len*.63,0x657077,S.steel)
  }
  const display=car===1?(len>8?mid:null):!regional&&(windows||len<11.5)?sideDisplay(car,a,c,openings):null
  const displays=[]
  for(const d of [-1,1]){
    const sideOpenings=rightOnly&&d<0?[]:openings
    const sideWindows=rightOnly&&d<0?closedDoorWindows(windows,openings):windows
    const segments=[a,...sideOpenings.flatMap(z=>[z-.721,z+.721]),c]
    const box=(x,y,z,w,dy,dz,color,m=S.paint)=>b.box(x*d,y,z,w,dy,dz,color,m)
    const redBottom=.247
    if(rightOnly){
      const [from,to]=shellSpan(car,a,c)
      gt70Skirt(b,d,from,to);gt70Wall(b,d,from,to);gt70Cantrail(b,d,from,to)
      gt70JointEdge(b,d,car,a,c)
      const posts=windowWallSpans(from,to,closedDoorWindows(windows,openings))
      for(const [lo,hi] of posts)gt70Band(b,d,lo,hi)
      for(const z of sideOpenings)box(1.25,.311,z,.121,.222,1.442,0x6a7579,S.steel)
    }else{
      box(1.249,(redBottom+redLine)*.5,mid,.121,redLine-redBottom,len,red)
      box(1.253,(sill+redLine)*.5,mid,.109,sill-redLine,len,yellow)
    }
    if(!regional&&!rightOnly)box(1.309,.671,mid,.014,.049,len,red)
    box(1.261,sill+.026,mid,.093,.074,len,rim,S.rubber)
    box(1.262,rail-.042,mid,.098,.095,len,rim,S.rubber)
    box(.724,rail+.033,mid,.234,.035,len-.237,0xf5ebd6,S.light)
    const edge=[[1.306,rail],[1.317,rail+.034],[1.298,roof-.126],[1.197,roof],[1.028,roof+.019]]
    if(!rightOnly)b.loft([a,c].map(z=>edge.map(([w,y])=>[d*w,y,z])),yellow,S.paint,false)
    const x=1.285*d
    if(!sideWindows)glass.quad([x,sill,a],[x,rail,a],[x,rail,c],[x,sill,c],0x172731,S.glass)
    for(let i=0;i<segments.length-1;i+=2){
      const lo=segments[i],hi=segments[i+1],n=Math.max(1,Math.round((hi-lo)/1.59))
      box(1.298,rail-.28,(lo+hi)/2,.027,.02,hi-lo,rim,S.rubber)
      const panes=sideWindows?sideWindows.filter(([from,to])=>from>=lo-.001&&to<=hi+.001):
        Array.from({length:n},(_,j)=>[lo+(hi-lo)*j/n,lo+(hi-lo)*(j+1)/n])
      if(sideWindows)for(const [from,to] of windowWallSpans(lo,hi,panes))
        box(1.235,(sill+rail)*.5,(from+to)/2,.06,rail-sill,to-from,rim,S.rubber)
      for(const [j,[from,to,cab]] of panes.entries()){
        if(sideWindows)glass.quad([x,sill,from],[x,rail,from],[x,rail,to],[x,sill,to],0x172731,S.glass)
        if(sideWindows||j===0)box(1.263,(sill+rail)*.5,from,.108,rail-sill,.074,rim,S.rubber)
        box(1.263,(sill+rail)*.5,to,.108,rail-sill,.074,rim,S.rubber)
        if(cab&&car===0)continue
        const u=(from+to)/2
        const lift=gt70&&(car===0?u<5.8:car===2&&u>gt70.len-5.8)?.27:0
        box(.934,1.076+h+lift,u,.434,.732,.112,regional?0xaa3031:gt70?0xb52630:0x255674,S.cab)
        if(regional)box(.934,1.547+h,u,.329,.184,.131,0xc83531,S.cab)
        box(.604,1.533+h,u,.033,2.144,.033,regional?0xb7babe:gt70?0xe9e6da:0xf5bb20,S.cab)
      }
    }
    for(const z of sideOpenings){
      if(sideWindows)glass.quad([x,sill,z-.721],[x,rail,z-.721],[x,rail,z+.721],[x,sill,z+.721],0x172731,S.glass)
      for(const k of [-1,0,1]){
        box(1.314,1.508+h,z+.702*k,.037,2.15,k===0?.049:.072,rim,S.rubber)
      }
      box(rightOnly?1.216:1.316,.432+h,z,.059,.067,1.458,0x828f98,S.steel)
      box(1.314,1.232+h,z,.023,.024,1.352,0xb5b0a7,S.steel)
      box(1.31,rail-.061,z,.056,.117,1.449,rim,S.rubber)
      box(1.349,rail-.032,z,.013,.022,1.349,0xf6f5da,S.light)
    }
    if(gt70){
      const at=gt70Display(car,gt70.len,d,openings)
      if(at!==null){
        box(1.312,2.806,at,.044,.3,1.5,0x0c1116,S.rubber)
        displays.push([[d*1.338,2.806,at],1.42,.244,d*Math.PI/2])
      }
    }else if(display!==null){
      box(1.294,rail-.203,display,.042,.29,1.647,0x0e171c,S.rubber)
      decal(group,sign,[d*1.319,rail-.201,display],1.496,.254,d*Math.PI/2,0,false)
    }
  }
  if(gt70){
    signMesh(group,sign,displays)
    if(gt70.pantograph)singleArm(b,roofTop(gt70.len),true)
    return
  }
  if(car!==(regional?1:0))return
  const k=roof+.246
  if(parked){
    // Folded flat on the roof.
    for(const d of [-1,1]){
      b.bar([d*.437,k,mid+.89],[d*.328,k+.09,mid-.725],.043,dark,S.steel,5)
      b.bar([d*.328,k+.09,mid-.725],[d*.232,k+.17,mid+.716],.03,dark,S.steel,5)
    }
    b.box(0,k+.19,mid+.716,1.567,.041,.086,0x252c31,S.steel)
    return
  }
  for(const d of [-1,1]){
    b.bar([d*.437,k,mid+.89],[d*.328,4.118,mid-.725],.043,dark,S.steel,5)
    b.bar([d*.328,4.118,mid-.725],[d*.232,4.714,mid+.716],.03,dark,S.steel,5)
  }
  b.box(0,4.725,mid+.716,1.567,.041,.086,0x252c31,S.steel)
}
