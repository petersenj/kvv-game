import { S } from '../../rendering/geometry.js'
import { bridgePath } from './river-bridges-data.js'
import { section } from './river-bridges-deck.js'
import { lift } from './river-bridges-shapes.js'

const rail=0x5b6d74
const stone=0x9b9b93
const directions=[-1,1]
const top=.22

function stairs(b,ends,start,end,count,width){
  // The mapped points lie at the centres of the landings. Set the
  // first and final tread flush with their actual concrete edges.
  const alignment=bridgePath(ends)
  const path=bridgePath([alignment.sample(.932),alignment.sample(alignment.length-.878)])
  const pt=b.on(path)
  const tread=path.length/count,depth=(start-end)/count
  for(let i=0;i<count;i++){
    const s=i*tread,y=start-i*depth
    b.member(pt(s,0,y-depth*.5-.014),pt(s+tread,0,y-depth*.5-.014),width,depth+.028,stone,S.concrete)
    b.member(pt(s+.04,0,y+.004),pt(s+.079,0,y+.004),width-.09,.009,
      i===0||i===count-1?0xedece3:0xbdb9ad,S.concrete)
  }
  b.member(pt(0,0,start-.254),pt(path.length,0,end-.254),width+.082,.255,0x737877,S.concrete)
  for(const d of directions){
    const x=d*(width*.5-.035)
    const a=pt(0,x,start),c=pt(path.length,x,end)
    b.member(lift(a,-.08),lift(c,-.08),.167,.411,0x767d79,S.concrete)
    b.rails(lift(a,.112),lift(c,.112),rail,{height:1.021,pitch:1.35,dense:true})
    b.member(pt(0,x-.137*d,start+.885),pt(path.length,x-.137*d,end+.885),.067,.061,0x8e9794)
  }
}

function landing(b,centre,h,half,r){
  const f=b.bridge.frame(b.bridge.project(...centre).s)
  const [x,z]=centre
  b.member(b.world(x-half*f.c,h-.188,z-half*f.b),b.world(x+half*f.c,h-.188,z+half*f.b),
    r*2,.372,stone,S.concrete)
}

function deckPaths(b){
  const span=b.bridge,pt=b.on(span)
  // The paths continue beside the platform paving. Recess the strip under
  // the platform slightly to avoid flicker at the passenger boarding edge.
  for(const [a,c]of [[0,132.15],[132.15,204.36],[204.36,span.length]]){
    const rows=[[],[]]
    const n=Math.ceil((c-a)/2.3)
    for(let i=0;i<=n;i++){
      const s=a+(c-a)*i/n
      const f=span.frame(s)
      const w=section(span,f)
      for(const [j,d]of directions.entries()){
        const outer=d*Math.min(6.88,Math.abs(w[j])-.113)
        const inner=d*Math.min(Math.abs(outer)-.076,4.145)
        const t=Math.max(0,Math.min(1,s/9,(span.length-s)/9))
        const h=-.143+t*(top+.143)-(a===132.15?.026:0)
        rows[j].push([pt(s,inner,-.182),pt(s,inner,h),pt(s,outer,h),pt(s,outer,-.182)])
      }
    }
    for(const row of rows)b.loft(row,0x989992,S.concrete,false)
  }
}

// OSM w253084758 and w253084759 meet on a single transverse landing.
// The first 30 steps descend on opposite sides, the last 32 below the
// railway are shared. Do not duplicate the lower stair or fence its entry.
export function bannwald(b){
  const [west,east]=b.bridge.stairs
  const street=-.181-b.drop(...east.points.at(-1))
  const level=top+(street-top)*west.count/east.count
  const width=1.743
  deckPaths(b)
  for(const side of [west,east]){
    const [a,c]=side.points
    const path=bridgePath([side.start,a]),pt=b.on(path)
    b.member(pt(0,0,top-.176),pt(path.length,0,top-.176),2.212,.339,stone,S.concrete)
    landing(b,a,top,1.015,.965)
    // The flight turns to the right from the western path and to the
    // left from the eastern one. The return railing belongs opposite it.
    const edge=side===west?-1:1
    const x=1.044*edge
    b.rails(pt(.897,x,top),pt(path.length+.97,x,top),rail,{dense:true})
    b.rails(pt(path.length+.89,-.88,top),pt(path.length+.89,.88,top),rail,{dense:true})
    stairs(b,[a,c],top,level,west.count,width)
    landing(b,c,level,.986,.976)
    const p=b.world(c[0],level-.24,c[1])
    b.member(p,b.world(c[0],-1.23-b.drop(...c),c[1]),.624,.781,0x818781,S.concrete)
  }
  const [a,c]=[west.points[1],east.points[1]]
  const path=bridgePath([a,c]),pt=b.on(path)
  const split=path.project(...east.points[2]).s
  b.member(pt(0,0,level-.213),pt(path.length,0,level-.213),1.966,.414,stone,S.concrete)
  b.rails(pt(.94,.941,level),pt(path.length-.94,.941,level),rail,{dense:true})
  for(const s of [-.88,path.length+.88])b.rails(pt(s,-.941,level),pt(s,.941,level),rail,{dense:true})
  b.rails(pt(-.82,-.941,level),pt(split-1,-.941,level),rail,{dense:true})
  b.rails(pt(split+1,-.941,level),pt(path.length+.82,-.941,level),rail,{dense:true})
  stairs(b,east.points.slice(2),level,street,east.count-west.count,width)
  landing(b,east.points.at(-1),street,1.041,.887)
}
