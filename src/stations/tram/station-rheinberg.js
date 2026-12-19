import { clampToStart as clamp } from '../../shared/math.js'
import { stationFrame,StationBatch } from '../station-geometry.js'
import { streetPlans } from '../../track/street-junctions.js'
import loops from '../../data/terminal-rails.json' with {type:'json'}
import { polePlate } from '../station-pole.js'
import { departureBoard } from '../../rendering/signage.js'
import { elevationNear } from '../../track/gradients.js'

const plan=streetPlans.k107
const loop=loops.k107
const path2=plan.paths[2].map(([u,v])=>plan.world(u,v))
const path3=[...loop.link.slice(-16),...loop.leave.slice(1,7)]
const crossing=[-4520.76,-3562.38]

// There is a second, short section behind the pedestrian crossing on 3.
// Both sections are on the outside of the same left-hand curve.
export function rheinbergRow(rows,ref,along){
  const row=rows.find(p=>p.ref===ref)
  if(ref!=='3')return row
  return {...row,extra:rows.find(p=>p.ref==='3'&&p!==row),splitPath:along(...crossing)}
}

function trim(p,uAt){
  const {minZ,maxZ,edge,at,clear,dir}=p
  if(p.ref==='3'){
    p.stopEnd=p.centre-10.74
    p.signalZ=-1.52
    p.markerZ=-.393
    p.deck=[p.centre-18.2,p.extra.along+14.76]
    p.poleX=p.outer-.41
    p.clear=(z,r=0)=>clear(z,r)&&z>p.deck[0]+r+1&&z<p.deck[1]-r-1
    const level=p.height
    p.height=z=>.016+(level(z)-.016)*clamp(Math.min(z-p.deck[0],p.deck[1]-z)/2.51,0,1)
    return
  }
  const first=p.ref==='1'
  const sign=first?-dir:dir
  const toZ=u=>{
    let z=p.centre-sign*(u-uAt(p.centre))
    for(let i=0;i<4;i++)z+=sign*(uAt(z)-u)
    return z
  }
  // The crossing at the east exit passes between the ends of platforms
  // 2 and 3. Taper platform 2 before the two tracks meet at the turnout.
  const [a,b]=(first?[-32.61,46.94]:[-46.62,30.77]).map(toZ).sort((a,b)=>a-b)
  // The GTFS stop marker for 2 is on the crossing. Continue only the
  // flush landing under the first door when a long car stops late.
  p.deck=(first?[-33.11,46.94]:[-46.62,34.35]).map(toZ).sort((a,b)=>a-b)
  p.minZ=Math.min(p.deck[0],minZ)
  p.maxZ=Math.max(p.deck[1],maxZ)
  p.frontRamp=p.backRamp=0
  p.height=z=>.012+(p.base-.012)*clamp(Math.min(z-a,b-z)/2.92,0,1)
  p.clear=(z,r=0)=>clear(z,r)&&z>a+r+1.91&&z<b-r-1.91&&(first||uAt(z)<20-r)
  p.poleX=p.outer-.37
  p.stopEnd=toZ(first?-23.55:17.2)
  p.signalZ=first?-2.07:-1.42
  p.markerZ=first?-.236:.39
  if(first)return
  const width=z=>clamp(2.62-Math.max(0,uAt(z)-6)*.065,1.02,2.62)
  p.fit=(x,z)=>at(x)<=edge?x:at(edge+(at(x)-edge)*width(z)/p.width)
  p.lamps=[toZ(-39.9),toZ(-21.33),toZ(9.4)]
}

// The loop diagrams in the KVV plan show three stopping faces. One is
// independent of the current pair. Sample its actual OSM curve, so that
// exchanging a through S5 for a terminating S2 preserves all three faces.
function reserveAxis(points){
  const d=[0]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i]
    d.push(d[i-1]+Math.hypot(u-x,v-z))
  }
  function point(s){
    let i=1
    while(i<points.length-1&&s>d[i])i++
    const [x,z]=points[i-1],[u,v]=points[i],t=(s-d[i-1])/(d[i]-d[i-1])
    return [x+t*(u-x),z+t*(v-z)]
  }
  function frame(s){
    const [x,z]=point(s),[a,b]=point(s-1.4),[u,v]=point(s+1.4)
    const angle=Math.atan2(u-a,b-v)
    return {x,z,a:angle,b:Math.sin(angle),c:Math.cos(angle),offset:0}
  }
  function along(x,z){
    let best=Infinity,at=0
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[u,v]=points[i],span=d[i]-d[i-1]
      const s=d[i-1]+clamp(((x-a)*(u-a)+(z-b)*(v-b))/span,0,span)
      const [m,n]=point(s),r=(x-m)**2+(z-n)**2
      if(r<best){best=r;at=s}
    }
    return -at
  }
  return {frame,railOffset:()=>0,along}
}
const rails={2:reserveAxis(path2),3:reserveAxis(path3)}

export function rheinbergLayout(track,stop,active,platforms,rows,makePlatform){
  for(const p of platforms){
    trim(p,z=>{
      const f=track.frame(stop.pos-z),w=p.dir===1?0:-2*f.offset
      return plan.local(f.x+w*f.c,f.z+w*f.b)[0]
    })
  }
  if(stop.counterpart)return
  if(stop.loop&&active.branch){
    // The approach on track 1 is already visible behind a departing S2.
    const links=active.branch.links.filter(q=>{
      const [x,z]=q.points[0]
      return Math.hypot(x+4527.07,z+3602.29)>.3||q.points.at(-1)[0]<x
    })
    // At the west exit track 2 crosses the returning rail. Its end is
    // split into three OSM ways at the path and the flat crossing.
    links.push({points:[[-4534.1,-3604.6],[-4535.14,-3605.62],[-4536.22,-3606.58],
      [-4538.43,-3608.55],[-4542.19,-3611.75],[-4546.4,-3615.24]],
      flags:[true,true,false,false,false]})
    active.branch={...active.branch,links}
  }
  const ref=stop.loop?'2':'3',axis=rails[ref]
  const origin=axis.along(...(ref==='2'?[-4509.3,-3576.4]:loop.leave[0]))
  const along=(x,z)=>axis.along(x,z)-origin
  const data=rows.map(q=>({...q,along:along(q.x,q.z),sign:-1}))
  const p=makePlatform(rheinbergRow(data,ref,along))
  p.ref=ref
  trim(p,z=>{
    const f=axis.frame(-origin-z)
    return plan.local(f.x,f.z)[0]
  })
  const base=track.frame(stop.pos)
  // The other track turns independently. Sample its own longitudinal
  // grade and retain the stop datum at gaps beyond the mapped rails.
  const reserve={...axis,frame(s){
    const f=axis.frame(s)
    const y=base.level==null?base.y:base.level+elevationNear(f.x,f.z,f.b,-f.c,9,base.y-base.level)
    return {...f,y}
  }}
  const frame=stationFrame(reserve,{pos:-origin},(_,z)=>p.height(z)-.375,null,0,p.fit,base)
  active.reserve={frame,p,route:track.route,stop}
}

export function rheinbergReserve(b,glass,signs,art,site,draw){
  const {frame,p,route,stop}=site
  const solid=new StationBatch(frame),panes=new StationBatch(frame)
  const labels={add(map,[x,y,z],w,h,yaw=0){
    const q=frame.project(x,z,yaw,y)
    signs.addFixed(map,[q.x,y+q.y,q.z],w,h,q.yaw)
  }}
  const pole=polePlate(route,stop,true,p.ref)
  const screen=p.flags&32?departureBoard(route,true,null,stop,p.ref):null
  draw(solid,panes,labels,p,{...art,screen,pole},[],()=>{})
  solid.appendTo(b)
  panes.appendTo(glass)
}
