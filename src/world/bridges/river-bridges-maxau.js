import { S } from '../../rendering/geometry.js'
import { bridgePath } from './river-bridges-data.js'
import { lift } from './river-bridges-shapes.js'
import { flight } from './river-bridges-stairs.js'

const top=11.334-11.5,edge=0x8d9996,stone=0x96948a

// The approach from Maximiliansau is a separate beam bridge. Its southern
// footpath turns off toward the railway, leaving the edge of the road.
function approach(b,road){
  const {outline}=b.bridge.road.approach
  const pt=b.on(road)
  b.deck(outline,top-.041,.511,stone,road,-178,6)
  for(const d of [-1,1]){
    const x=-1.28+7.61*d
    b.member(pt(-177.25,x,top-1.11),pt(6.11,x+.42,top-1.11),7.994,1.167,0x787971,S.concrete)
    for(const s of [-152,-120,-87,-54,-21,4.7]){
      const v=x+.42*(s+177)/182
      const f=road.frame(s)
      const bottom=Math.min(-11.742,-1.34-b.drop(f.x+v*f.c,f.z+v*f.b))
      b.member(pt(s,v,bottom),pt(s,v,-2.16),2.16,2.77,stone,S.concrete)
      b.member(pt(s,v,-3.21),pt(s,v,-1.789),2.21,2.81,0x89887c,S.concrete,2.34,6.53)
    }
  }
  for(let i=0;i<outline.length;i++){
    if(i<4||i>=14&&i<=17||i===6)continue
    const [x,z]=outline[i],[u,v]=outline[(i+1)%outline.length]
    const a=b.world(x,top+.011,z),c=b.world(u,top+.011,v)
    b.member(lift(a,-.267),lift(c,-.267),.183,.663,edge,S.concrete)
    if(i===18||i===19){
      // The private steps to the maintenance path open to the north.
      const path=bridgePath([[x,z],[u,v]]),leg=b.on(path)
      const left=i===18?0:.972,right=path.length-(i===18?.947:0)
      b.rails(leg(left,0,top),leg(right,0,top),edge,{height:1.188,pitch:2.86})
    }else b.rails(a,c,edge,{height:1.188,pitch:2.86})
  }
  // The mapped main span starts just beyond the western deck joint.
  // Continue the underside to the bearings at the Karlsruhe bank too.
  b.member(pt(3.41,-.754,top-.339),pt(6.16,-.754,top-.339),35.29,.571,edge)
  b.member(pt(297.43,-.754,top-.579),pt(313.12,-.754,top-.579),35.29,.989,stone,S.concrete)
  b.member(pt(301.14,-15.977,-4.287),pt(301.14,14.61,-4.287),1.622,6.437,0x837f71,S.concrete)
  for(const d of [-1,1]){
    const x=d*17.65-.772
    b.member(pt(297.23,x,top-.423),pt(311.491,x,top-.423),.22,.81,0x717e7e)
    b.rails(pt(297.94,x,top+.059),pt(310.45,x,top+.059),edge,{pitch:2.436})
  }
}

function west(b,path){
  const pt=b.on(bridgePath(path.points)),run=bridgePath(path.points).length
  const access=b.bridge.road.paths.find(p=>p.way===991536468)
  const landing=bridgePath(access.points.slice(1)),arm=b.on(landing)
  b.member(arm(-.19,0,top-.174),arm(landing.length,0,top-.174),1.515,.274,stone,S.concrete)
  for(const d of [-1,1])b.rails(arm(.012,d*.734,top),arm(landing.length-.598,d*.734,top),edge)
  const low=-.18-b.drop(...path.points.at(-1),true)
  const y=k=>top+(low-top)*k/3
  for(let i=0;i<3;i++){
    const a=i*run/3+.593,c=(i+1)*run/3-.593
    const p=pt(a,0,y(i)),q=pt(c,0,y(i+1))
    flight(b,q,p,20,1.423,0x52615d,false)
    const start=pt(a-1.21,0,y(i))
    b.member(lift(start,-.142),lift(p,-.142),1.61,.274,stone,S.concrete)
    b.member(pt(a-.594,0,low-.39),pt(a-.594,0,y(i)-.192),.493,.49,0x838981,S.concrete)
    b.rails(pt(a-1.21,-.714,y(i)),pt(a,-.714,y(i)),edge)
    if(i)b.rails(pt(a-1.21,.714,y(i)),pt(a,.714,y(i)),edge)
  }
  b.member(pt(run-.69,0,low-.114),pt(run+.469,0,low-.114),1.624,.232,stone,S.concrete)
}

function east(b,path){
  const pts=path.points,low=-.18-b.drop(...pts[0],true)
  // The lower four turns are at the base of the embankment. The
  // last segment is level with the upper cycleway behind the guardrail.
  const counts=[0,12,25,42,57,path.count,path.count],w=1.469
  const y=i=>low+(top-low)*counts[i]/path.count
  for(let i=0;i<pts.length;i++){
    const [x,z]=pts[i],p=b.world(x,y(i),z)
    b.box(p[0],p[1]-.153,p[2],1.73,.311,1.707,stone,S.concrete)
    if(i<5){
      let base=p[1]-.65
      for(const dx of [-.42,.42])for(const dz of [-.46,.46]){
        base=Math.min(base,-.62-b.drop(x+dx,z+dz))
      }
      const height=p[1]-.17-base
      b.box(p[0],base+height/2,p[2],.823,height,.903,0x827e77,S.concrete)
    }
    if(!i)continue
    const run=bridgePath([pts[i-1],pts[i]]),pt=b.on(run)
    const a=pt(.685,0,y(i-1)),c=pt(run.length-.676,0,y(i))
    if(i<6)flight(b,a,c,counts[i]-counts[i-1],w,0x535e5f,false)
    else{
      b.member(lift(a,-.128),lift(c,-.128),w,.264,stone,S.concrete)
      for(const d of [-1,1])b.rails(pt(.682,d*.746,y(i)),pt(run.length-.673,d*.746,y(i)),edge)
    }
    if(i===6)continue
    // Alternate right and left turns. The outside rail continues around
    // the landing between each pair of cast stair flights.
    const side=i%2?1:-1
    const next=b.on(bridgePath([pts[i],pts[i+1]]))
    const corner=pt(run.length+.74,.74*side,y(i))
    b.rails(pt(run.length-.675,.74*side,y(i)),corner,edge,{height:1.099})
    b.rails(corner,next(.683,.74*side,y(i)),edge,{height:1.099})
  }
}

export function maxauApproach(b,road){
  approach(b,road)
  const [a,c]=b.bridge.road.steps
  west(b,a)
  east(b,c)
}
