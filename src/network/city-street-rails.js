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
  [424,471,800,882] // Ettlinger Straße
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
// 16 an embedded one. A path counts only if it lies in the street entirely.
export function cityStreetRail(path,scale){
  if(!(path[0]&1)||path[0]&16)return path
  let x=path[1],z=path[2]
  if(!inside(x/scale,z/scale))return path
  for(let i=3;i<path.length;i+=2){
    x+=path[i];z+=path[i+1]
    if(!inside(x/scale,z/scale))return path
  }
  return [path[0]|16,...path.slice(1)]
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
