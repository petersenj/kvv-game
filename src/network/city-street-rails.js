// Karlstraße and Kaiserstraße between Ebertstraße and Kaiserplatz are paved
// throughout, including the junctions at Mathystraße and Karlstor. OSM tags
// embedded rails on parts of the route and at crossings only, which left
// ballast in the middle of the street. The arms in Mathystraße and
// Kriegsstraße keep their own track bed beyond the points.
const axis=[
  [-366,937],[-345.7,640],[-313.4,248],[-300.5,126],[-295,60],[-282.6,-110],[-275,-208],[-270.7,-284],
  [-257.9,-495],[-248.8,-643],[-243.8,-712],[-247,-730],[-256,-742],[-271,-746.5],[-338,-751.3],[-630,-775.5]
]
const reach=7.5
const boxes=[
  [-368,-343,935,963.5], // curve out of Ebertstraße
  [-330,-244,55,131], // Mathystraße
  [-281,-224,-292,-203] // Karlstor
]
function inside(x,z){
  if(boxes.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d))return true
  for(let i=1;i<axis.length;i++){
    const [a,b]=axis[i-1],dx=axis[i][0]-a,dz=axis[i][1]-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    if(Math.hypot(x-a-t*dx,z-b-t*dz)<reach&&x>=-630)return true
  }
  return false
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
