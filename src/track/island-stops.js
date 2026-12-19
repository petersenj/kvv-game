// OSM platform centre, long-axis bearing in the x/z plane, running-rail
// separation and boarding length. The two directions share one island.
export const islands={
  '08121:1123':[60290.6,-15218.1,5,6.48,70.3],
  '08121:31001':[60157,-16052.1,-85.7,7.24,79.9],
  '08121:31002':[60205.3,-15740.4,5.6,6,80],
  '08121:31003':[59892,-16757.6,-77.9,5.7,79.9],
  '08121:31004':[60008.3,-17525.6,-86.4,6.58,79.9],
  '08121:31501':[60364.4,-18397.8,86.8,6.7,74.5]
}

// Kaufland uses the tram island centre, Neckarsulm Süd an individual
// rail. Start the graph search on the right side of the island and allow
// the transition from tram to railway at the system boundary.
export function kauflandLink(from,to){
  return from==='08121:31501'&&to==='08125:31502'||from==='08125:31502'&&to==='08121:31501'
}
export function kauflandRail(point,north){
  const [,,bearing,gap]=islands['08121:31501']
  const angle=bearing*Math.PI/180,offset=(north?1:-1)*gap/2
  return [point[0]+Math.sin(angle)*offset,point[1]-Math.cos(angle)*offset]
}

// Split the approach at the front coupler, not the GTFS group centre.
// Retain the original path beyond the two measured platform ends.
export function islandPath(survey,incoming,outgoing){
  const [x,z,bearing,,length]=survey,a=bearing*Math.PI/180
  const p=incoming?.at(-2)??outgoing[0],q=outgoing?.[1]??incoming.at(-1)
  const sign=(q[0]-p[0])*Math.cos(a)+(q[1]-p[1])*Math.sin(a)>0?1:-1
  const dx=sign*Math.cos(a),dz=sign*Math.sin(a)
  const point=s=>[x+s*dx,z+s*dz]
  function lead(path,dir){
    if(!path)return
    const end=dir*length/2
    const n=path.findIndex(([u,v])=>dir*((u-x)*dx+(v-z)*dz)>length/2+13)
    return [point(18.5),point(end),...path.slice(n===-1?-1:n)]
  }
  return [lead(incoming?.slice().reverse(),-1)?.reverse(),lead(outgoing,1)]
}

