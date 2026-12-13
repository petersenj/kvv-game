import { connections,extraSections } from './regional-wayfinding-data.js'

// A platform's local_ref can name just one side of an island. A service
// track or the main line beyond the back edge must not repeat its number.
// Left and right here refer to the sign's front face, in platform yaw.
const sideLabels={
  w118899290:['22',''],   // Eppingen, stop n3251802480
  w128015313:['4',''],    // Baden-Baden, track 4 alongside the main line
  w233633281:['2',''],    // Rebland, stop n357494659
  w100664319:['','1'],    // KIT-Campus Nord, opposite the track 2 berth
  w309542276:['','12'],   // Mosbach-Neckarelz, stop n3188282864
  w995955639:['3',''],    // Eutingen im Gäu, stop n3310131595
  w1011497203:['2',''],   // Ergenzingen, stop n9332502260
  w173914908:['101',''],  // Karlsruhe, stop n2822234663
  // The KVV halt points put code 2 on the rail tagged 1 and code 1 on
  // the unnumbered rail. The two sides agree with alignedSurvey().
  w228464299:['2','1'],   // Zeutern
  w228464317:['2','1']    // Gochsheim
}

export function compressRefs(codes){
  const values=codes.split(',').filter(Boolean).map(Number)
  const groups=[]
  for(let i=0;i<values.length;i++){
    const first=values[i]
    while(i+1<values.length&&values[i+1]===values[i]+1)i++
    groups.push(first===values[i]?String(first):first+'–'+values[i])
  }
  return groups.join(', ')
}

// Each stair belongs to its own passage. Choose the board nearest its
// surveyed entrance, or the one physically attached to its far guardrail.
function accessSigns(p){
  const offered=p.fixtures.filter(([k])=>k==='exit'||k==='exitRail')
  const used=new Set()
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  for(const [j,[x,z,u,v,width]]of (p.stairs||[]).entries()){
    const flight=p.flights?.[j]
    if(flight?.bridge)continue
    let best,distance=Infinity
    for(const entry of offered){
      if(used.has(entry))continue
      const [k,a,b]=entry
      const d=k==='exitRail'?Math.hypot(a-u,b-v):Math.hypot(a-x,b-z)
      if(d<distance){distance=d;best=entry}
    }
    const codes=connections[p.osm]?.[j]
    const transfer=codes?compressRefs(codes):''
    if(distance<=8.4){
      used.add(best)
      const [k,a,b,o]=best
      const cross=(x-a)*c-(z-b)*s
      const arrow=k==='exit'&&Math.abs(cross)>Math.max(1.05,width*.48)?Math.sign(cross):0
      p.fixtures[p.fixtures.indexOf(best)]=[k,a,b,{...o,transfer,stair:j,arrow}]
    }else if(!flight?.forecourt){
      p.fixtures.push(['exitRail',u,v,{width:Math.min(2.19,width-.14),
        angle:Math.atan2(x-u,z-v),transfer,stair:j}])
    }
  }
  // Two intersecting stairways can otherwise leave a third sign floating
  // behind the shaft (e.g. the east end of Heilbronn platform 1).
  if(used.size<offered.length)p.fixtures=p.fixtures.filter(e=>!offered.includes(e))
}

export function wayfinding(p){
  const sides=sideLabels[p.osm]
  if(sides){
    p.refs=sides.filter(Boolean)
    p.fixtures=p.fixtures.map(entry=>{
      const [kind,x,z,o]=entry
      return kind==='track'?[kind,x,z,{...o,left:sides[0],right:sides[1]}]:entry
    })
  }
  for(const [node,x,z,text,ref,ceiling] of extraSections[p.osm]||[]){
    const osm='n'+node
    if(!p.fixtures.some(([,,,o])=>o?.osm===osm)){
      p.fixtures.push(['section',x,z,{text,osm,ref,ceiling}])
    }
  }
  // Opposite faces of a section may be only half a metre apart. Give
  // each mapped sign its own frame without overlapping the next one.
  const markers=p.fixtures.filter(([k])=>k==='section')
  for(const marker of markers){
    const [kind,x,z,o]=marker
    let size=.624
    for(const other of markers)if(other!==marker)size=Math.min(size,Math.hypot(other[1]-x,other[2]-z)-.055)
    const width=Math.max(.31,size)
    if(width<.624)p.fixtures[p.fixtures.indexOf(marker)]=[kind,x,z,{...o,width}]
  }
  accessSigns(p)
  return p
}
