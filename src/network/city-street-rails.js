import {streetNear,streetSurface} from './street-rails.js'
import {onWolfartsweierLine,wolfartsweierSurface} from './wolfartsweier-line.js'

// Karlstraße and Kaiserstraße between Ebertstraße and Kaiserplatz are paved
// throughout, including the junctions at Mathystraße and Karlstor. OSM tags
// embedded rails on parts of the route and at crossings only, which left
// ballast in the middle of the street. The arms in Mathystraße and
// Kriegsstraße keep their own track bed beyond the points.
const axis=[
  [-366,937],[-345.7,640],[-313.4,248],[-300.5,126],[-295,60],[-282.6,-110],[-275,-208],[-270.7,-284],
  [-257.9,-495],[-248.8,-643],[-243.8,-712],[-247,-730],[-256,-742],[-271,-746.5],[-338,-751.3],[-630,-775.5]
]
// Eastern Kaiserstraße, Fritz-Erler-Straße and Rüppurrer Straße, from
// Durlacher Tor to the curve at the end of Poststraße. Short ballast strips
// remained at the platforms and junctions here as well.
const eastern=[
  [1543,-716],[1512,-695],[1487,-680],[1454,-662],[1414,-639],[1400,-632],[1356,-625.5],[1334,-624.5],[1291,-628.5],
  [980,-651],[924,-655],[890,-657],[873,-648],[862,-630],[856,-600],[854,-560],[852.5,-502],[861,-400],
  [873,-325],[878,-256],[878.5,-200],[879,-150],[880,-88],[881,44],[886,204],[890,285],[893,380],[895,500],
  [899,600],[901,679],[898,705],[880,742],[855,790],[847,801],[830,812],[797,815],[758,817],[690,826.5],
  [630,836],[540,836],[460,834.5],[433,861],[415,885],[398,902]
]
// Kriegsstraße and Ludwig-Erhard-Allee from Karlstor to Wolfartsweierer
// Straße. The track lies in a lawn; only the crossings are paved. Read from
// the aerial photo DOP20, LGL Baden-Württemberg, dl-de/by-2-0.
const lawn=[
  [-232.2,-241],[83.8,-242.3],[111.9,-241.6],[211.6,-236.5],[431.6,-234.1],[487.6,-235.2],[551.4,-239.5],
  [610.9,-246.6],[828.2,-282.1],[852,-285.1],[883.5,-291],[899.5,-292.5],[919.5,-293.2],[939.6,-292.8],
  [963.6,-291],[983.5,-288.7],[1003.4,-285.3],[1019,-281.4],[1038.1,-275.3],[1193.2,-221.6],[1264.7,-195.9],
  [1778.7,-17.8],[1846.8,5.7],[1866,11.4],[1877.9,13.8],[1890,14.7],[1902.2,14.1],[1914.1,12],[1933.2,5.6]
]
const reach=7.5
const boxes=[
  [-368,-343,935,963.5], // curve out of Ebertstraße
  [-330,-244,55,131], // Mathystraße
  [-281,-224,-292,-203], // Karlstor
  [1345,1424,-647,-595], // Durlacher Tor
  [1420,1503,-616,-584], // Durlacher Tor, southern platforms
  [853,906,-665,-620], // Kaiserstraße and Fritz-Erler-Straße
  [835,915,-332,-244], // Mendelssohnplatz
  [842,913,-152,-86], // Baumeisterstraße
  [844,912,676,806], // Tivoli
  [424,471,800,882], // Ettlinger Straße
  [407,436,870,900], // curve into Poststraße
  [107,145,-250,-232], // Kriegsstraße at Ritterstraße
  [356,402,-244,-226], // Ettlinger Tor
  [997,1036,-296,-272], // Kapellenstraße
  [1236,1286,-213,-180] // Ostendstraße
]
function beside(axis,x,z){
  for(let i=1;i<axis.length;i++){
    const [a,b]=axis[i-1],dx=axis[i][0]-a,dz=axis[i][1]-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    if(Math.hypot(x-a-t*dx,z-b-t*dz)<reach)return true
  }
  return false
}
function inside(x,z){
  if(x<-640||x>1550||z<-790||z>970)return false
  return boxes.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d)||x>=-630&&x<0&&beside(axis,x,z)||x>0&&beside(eastern,x,z)
}

// Paths are [flags,x,z,dx,dz,...] in 1/scale metres. 1 is a tram track and
// 16 an embedded one, 4096 lies in a lawn and 8192 in a crossing. A path counts only if it lies in the street entirely.
export function cityStreetRail(path,scale){
  if(!(path[0]&1)||path[0]&16)return path
  let x=path[1],z=path[2]
  const grass=(x,z)=>x>-235&&x<1935&&z>-300&&z<20&&!(path[0]&8192)&&beside(lawn,x,z)
  let paved=inside(x/scale,z/scale),green=grass(x/scale,z/scale)
  for(let i=3;i<path.length&&(paved||green);i+=2){
    x+=path[i];z+=path[i+1]
    paved&&=inside(x/scale,z/scale)
    green&&=grass(x/scale,z/scale)
  }
  return paved||green?[path[0]|(paved?16:4096),...path.slice(1)]:path
}

// Philipp-Reis-Straße and the line on to Tullastraße. Single OSM ways cover
// both lawn and roads there, so the surface follows the position along the
// track instead: [west, east, north, south, flag]. Mapped crossings remain.
// Read from the same aerial photo.
const sections=[
  [895,926,-130,-108,16],[926,1066,-130,-108,4096],[1072,1092,-130,-108,4096],[1107,1142,-130,-108,4096],
  [1142,1152.5,-125,-100,16],[1152.5,1235,-122,-92,4096],[1205,1235,-147,-127,4096],[1225,1260,-192,-147,16],
  [1876,1914,5,22,4096],[1938,2299,-70,8,4096],
  [2300,2385,-132,-89,4096],[2300,2385,-176,-142,4096],[2300,2385,-237.5,-189,4096]
]
export function surfaceAt(x,z,flags){
  const street=(!flags||flags&1)&&streetSurface(x,z)
  if(street)return flags&~(4096|8192)|street
  if(flags&&!(flags&1)||flags&8192)return flags
  if(x>2385){
    const surface=flags&(16|4096)?0:wolfartsweierSurface(x,z)
    return surface?flags|surface:flags
  }
  if(x<895||z<-238||z>22)return flags
  const part=sections.find(([a,b,c,d])=>x>=a&&x<b&&z>=c&&z<d)
  return part?flags&~(16|4096)|part[4]:flags
}
// Where a straight span enters or leaves one of the sections, as fractions of
// its length from 0 to 1. The surface is uniform between two of them.
export function surfaceCuts(p,q,flags){
  const cuts=[0,1],tram=!flags||flags&1
  const line=tram&&!(flags&8192)&&(onWolfartsweierLine(p.x,p.z)||onWolfartsweierLine(q.x,q.z))
  if(line||tram&&(streetNear(p.x,p.z)||streetNear(q.x,q.z))){
    // The surface changes where one mapped street ends and the next begins.
    const surface=line?(x,z)=>surfaceAt(x,z,flags):streetSurface
    const at=t=>surface(p.x+t*(q.x-p.x),p.z+t*(q.z-p.z))
    const n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z))
    for(let i=1;i<=n;i++){
      let a=(i-1)/n,b=i/n
      const from=at(a)
      if(from===at(b))continue
      for(let j=0;j<7;j++){const t=(a+b)/2;if(at(t)===from)a=t;else b=t}
      cuts.push((a+b)/2)
    }
    if(cuts.length>2)return cuts.sort((a,b)=>a-b)
  }
  if(flags&&!(flags&1)||flags&8192||Math.max(p.x,q.x)<895||Math.min(p.x,q.x)>2385)return cuts
  for(const [west,east,north,south] of sections){
    let from=0,to=1
    for(const [a,b,lo,hi] of [[p.x,q.x,west,east],[p.z,q.z,north,south]]){
      if(a===b){
        if(a<lo||a>=hi)to=-1
        continue
      }
      const t=(lo-a)/(b-a),u=(hi-a)/(b-a)
      from=Math.max(from,Math.min(t,u));to=Math.min(to,Math.max(t,u))
    }
    if(from<to)cuts.push(from,to)
  }
  return [...new Set(cuts)].sort((a,b)=>a-b)
}

// The survey of the curve off Karlstor (way 822870404) turns by 14° at a
// single node, which puts a wave into the rail. Spread the change over the
// nodes around it, for drawing only: speeds are tied to the surveyed spans.
const bent=[
  [-273.14,-212.3,-273.28,-212.3],[-272.86,-213.72,-273.02,-213.72],[-272.24,-215.03,-272.6,-215.1],
  [-270.29,-219.13,-270.6,-219.25],[-269.93,-219.91,-270.2,-220]
]
export function evenRail(point){
  if(!point||point[0]< -274||point[0]> -269||point[1]< -221||point[1]> -211)return point
  const node=bent.find(([x,z])=>Math.hypot(point[0]-x,point[1]-z)<.03)
  return node?[node[2],node[3]]:point
}
