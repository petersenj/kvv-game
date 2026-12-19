// Coordinates are midpoints of the two OSM rails, projected at the
// surveyed platform centres. The directions are east or south. Keeping
// a single hall origin prevents platforms from drifting on the way back.
// © OpenStreetMap contributors, Geofabrik 2026-12-11, EPSG:25832.
import {marketLeg} from '../stations/tunnel/market-layout.js'
const halls={
  du:[1380.07,-610.46,11.70],
  kr:[883.75,-659.35,3.98],
  ka:[313.17,-699.97,4.61],
  eu:[-289.10,-746.31,4.35],
  py:[395.91,-607.30,90.57],
  et:[377.28,-235.20,94.57],
  ko:[348.73,85.99,94.02]
}
export const hallCenter=12
export const hallHalf=53

function platformPoint([x,z,a],along){
  const angle=a*Math.PI/180
  return [x+along*Math.cos(angle),z+along*Math.sin(angle)]
}
function direction(hall,point){
  const [x,z,a]=hall,angle=a*Math.PI/180
  return Math.sign((point[0]-x)*Math.cos(angle)+(point[1]-z)*Math.sin(angle))||1
}
function join(points,hall,end){
  const out=end?points.slice().reverse():points
  const side=direction(hall,out.at(-1))
  const outer=platformPoint(hall,side*hallHalf)
  const nose=platformPoint(hall,side*(end?-hallCenter:hallCenter))
  const at=out.findIndex((p,i)=>i>0&&Math.hypot(p[0]-hall[0],p[1]-hall[1])>hallHalf+2)
  if(at<0)return points
  const result=[nose,outer,...out.slice(at)]
  return end?result.reverse():result
}
export function tunnelPaths(ids,paths){
  for(const [i,id] of ids.entries()){
    if(!halls[id])continue
    if(i>0)paths[i-1]=join(paths[i-1],halls[id],true)
    if(i<paths.length)paths[i]=join(paths[i],halls[id],false)
  }
  for(let i=0;i<paths.length;i++)paths[i]=marketLeg(ids[i],ids[i+1])||paths[i]
  return paths
}

export function straightenHall(x,z,stop){
  const hall=halls[stop.id]
  if(!hall)return
  const k=stop.pos+600
  const side=direction(hall,[x[k+21],z[k+21]])
  const angle=hall[2]*Math.PI/180,dx=side*Math.cos(angle),dz=side*Math.sin(angle)
  for(let d=-hallHalf-23;d<=hallHalf+23;d++){
    const i=k-hallCenter+d
    const t=Math.max(0,Math.min(1,(hallHalf+23-Math.abs(d))/23))
    const weight=t*t*(3-2*t)
    x[i]+=(hall[0]+d*dx-x[i])*weight
    z[i]+=(hall[1]+d*dz-z[i])*weight
  }
}
