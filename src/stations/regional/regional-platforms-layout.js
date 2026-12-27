import furniture from '../../data/rail-furniture.json' with {type:'json'}
import { wayfinding } from './regional-wayfinding.js'

// The platform may carry a shorter name than the transport group's
// bus/rail interchange. Bretten's photographed sign reads "Bretten Bf".
const localNames={'08215:1551':'Bretten Bf',k90:'Karlsruhe Hbf',k801:'Karlsruhe-Durlach'}
// The mapped Bad Herrenalb canopy spans the running tracks. Its default
// height would intersect the trains and their overhead wires. The two
// outer platforms carry seven evenly spaced supports each.
const roofOverrides={w64797644:{height:8,columns:{
  count:7,inset:1.1,platforms:['w819186416','w1432785238']
}},
// The roof at Ettlingen Stadt spans all four tracks in the same way. Its
// steeper gable stands on nine cast-iron columns per side. The ridge is high
// enough to keep the slopes above the wires of the two outer tracks.
w4615192:{height:9.2,shape:'gabled',angle:16,castIron:true,columns:{
  count:9,inset:.8,margin:.6,platforms:['w289565550','w289565553']
}}}
export function stationName(stop){
  const name=localNames[stop.id]||furniture.names[stop.id]||stop.name
  return name.replace(/(\S)\(/g,'$1 (').replace(/\s+/g,' ').trim()
}

// Keep the simulation's route-adjusted survey immutable. Patches use the OSM
// platform key, so alternate tracks and opposite services share one layout.
export function stationLayout(source){
  const bridge=furniture.bridges[source.platforms[0].osm]
  const platforms=source.platforms.map((p,index)=>{
    const f=furniture.platforms[p.osm]||{}
    let fixtures=(p.fixtures||[]).filter((_,i)=>!f.omit?.includes(i))
    fixtures.push(...(f.extra||[]))
    // At Krappmühlenweg the single double-sided DFI is shared by the two
    // edges of the island. Its OSM node has no platform assignment. A
    // nearest-edge guess must not reserve the entire display for track 1.
    const shared=fixtures.findIndex(([k,,,o])=>k==='display'&&o?.osm==='n5210926268')
    if(shared>=0){
      const [k,x,z,o]=fixtures[shared]
      fixtures[shared]=[k,x,z,{...o,ref:undefined}]
    }
    const stairs=p.stairs?.map((row,j)=>{
      const offset=f.stairs?.[j]?.offset
      return offset ? row.map((n,k)=>k<4?n+offset[k%2]:n):row
    })
    let openings=p.openings
    const flights=stairs?.map((row,j)=>{
      const detail=f.stairs?.[j]||{}
      if(!bridge?.flights.some(([a,b])=>index===a&&j===b))return detail
      const [x,z,u,v,width]=row
      // The unadjusted survey cuts out every stairway. Fill the plate under
      // an overhead flight and keep its bottom landing free of exit poles.
      openings=openings?.filter(ring=>{
        const n=ring.length
        const a=ring.reduce((s,p)=>s+p[0],0)/n-x,b=ring.reduce((s,p)=>s+p[1],0)/n-z
        const len=Math.hypot(u-x,v-z)
        const t=(a*(u-x)+b*(v-z))/len
        return t<-.05 || t>len+.05 || Math.abs(a*(v-z)-b*(u-x))/len>width*.5
      })
      fixtures=fixtures.filter(([k,a,b])=>k!=='exit'||Math.hypot(a-x,b-z)>6)
      return {...detail,bridge:bridge.height,windscreen:!!bridge.pylon}
    })
    // An exit panel immediately in front of a mapped departure board would
    // obscure its text. Move that panel to the stair's far guard rail.
    const displays=fixtures.filter(([k])=>k==='display')
    for(const [j,entry] of (stairs||[]).entries()){
      if(flights[j].bridge)continue
      const [x,z,u,v,width]=entry
      if(!displays.some(([,a,b])=>Math.hypot(a-x,b-z)<4.4))continue
      const near=fixtures.findIndex(([k,a,b])=>k==='exit'&&Math.hypot(a-x,b-z)<6.4)
      if(near>=0)fixtures.splice(near,1)
      fixtures.push(['exitRail',u,v,{width:Math.min(2.19,width-.14),angle:Math.atan2(x-u,z-v)}])
    }
    const lifts=p.lifts?.map((shaft,j)=>bridge?.lifts?.some(([a,b])=>a===index&&b===j)
      ? [...shaft,bridge.height]:shaft)
    const visible=(_,j)=>!flights[j].overlay
    const refs=f.refs||[...new Set(p.edges.map(([,ref])=>ref).filter(Boolean))]
    return wayfinding({...p,fixtures,refs,surface:f.surface,flights:flights?.filter(visible),
      stairs:stairs?.filter(visible),openings,lifts})
  })
  const roofs=source.roofs?.filter(r=>!bridge?.replaced?.includes(r.osm)).map(r=>({
    ...r,...furniture.roofs[r.osm],...roofOverrides[r.osm]
  }))
  return {...source,platforms,roofs,bridge}
}

export function sameTrack(a,b){
  const ref=s=>String(s||'').replace(/[abc]$/i,'')
  return !a || !b || ref(a)===ref(b)
}

// Keep the actual edge ahead of the scheduled track. If the survey does
// not number the platforms, pair only two distinct GTFS codes.
export function boardCodes(station,stop,active){
  const running=active.ref||stop.railRef||stop.platformCode
  const paired=station.platforms.length===2&&stop.platformCode&&stop.oppositeCode&&
    !sameTrack(stop.oppositeCode,stop.platformCode)&&sameTrack(running,stop.platformCode)
  return {
    ref(p){
      return p===active.platform?running:p.refs?.join(' / ')||(paired?stop.oppositeCode:'')
    },
    inactive(p,ref){
      return p!==active.platform||!sameTrack(ref,running)
    }
  }
}

// Keep the printed timetable facing the closest boarding edge. The
// opposite face of the case carries the station plan at interchanges.
export function planSide(p,x,z){
  let nearest=Infinity,side
  for(const [i]of p.edges){
    const [a,b]=p.outline[i],[c,d]=p.outline[(i+1)%p.outline.length]
    const u=c-a,v=d-b
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
    const dx=x-a-t*u,dz=z-b-t*v,distance=dx*dx+dz*dz
    if(distance>=nearest)continue
    nearest=distance
    side=dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw)>0?1:-1
  }
  return side
}
