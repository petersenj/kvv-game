import { getRailGraph } from './sidetracks-graph.js'
import { measure, sample } from '../track/alignment.js'
import { surveyedRef } from './berths.js'
import spans from '../data/berths.json' with {type:'json'}

// Measured rail positions, in the same orientation as the directed run.
// All routing is over shared OSM nodes, including crossings and buffers.
export const trainLength=37
const anchors=new Map(),onEdge=new Map()
const dirNames=['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten']
const compass=(dx,dz)=>dirNames[(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8]
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const unnumbered='–'

function stopIndex(){
  if(anchors.size)return
  const g=getRailGraph()
  for(const [id,berths] of Object.entries(spans)){
    const row=[]
    for(const [label,p] of berths){
      const shape=measure(p)
      if(shape.metres<17)continue
      // The west platform at Schloss Rüppurr has a gap near its centre.
      // Anchor both travel directions on the longer continuous section.
      const shift=id==='k1207'&&p[0][0]>377?18.5:0
      const center=sample(shape,shape.metres*.5+shift)
      const candidates=[]
      const a=sample(shape,shape.metres*.5-7),b=sample(shape,shape.metres*.5+7)
      for(const edge of g.nearby(...center,.5)){
        if(edge.flags&1)continue
        const hit=g.project(edge,...center)
        let i=1
        while(i<edge.chain.length-1&&edge.chain[i]<hit.s)i++
        const [u,v]=edge.points[i-1],[x,z]=edge.points[i]
        const dx=(x-u)/(edge.chain[i]-edge.chain[i-1]),dz=(z-v)/(edge.chain[i]-edge.chain[i-1])
        const dot=(dx*(b[0]-a[0])+dz*(b[1]-a[1]))/near(a,b)
        if(Math.abs(dot)<.97)continue
        const cost=hit.distance+1-Math.abs(dot)
        candidates.push({edge,at:hit.s,cost,dx,dz})
      }
      const best=candidates.sort((a,b)=>a.cost-b.cost)[0]
      if(!best)continue
      const ref=surveyedRef(id,center,label)||unnumbered
      const entry={id,ref,span:shape.metres,...best}
      if(!onEdge.has(best.edge.id))onEdge.set(best.edge.id,[])
      onEdge.get(best.edge.id).push(entry)
      const old=row.findIndex(r=>r.ref===ref)
      if(old<0)row.push(entry)
      else if(row[old].span<entry.span)row[old]=entry
    }
    if(!row.length)continue
    row.sort((a,b)=>a.ref.localeCompare(b.ref,'de',{numeric:true}))
    // Give the same compass direction to parallel platforms, even when
    // individual OSM ways were digitised in opposite directions.
    if(row.length>1&&row[0].ref===unnumbered)row.shift()
    const lead=row[0]
    for(const b of row)b.back=b.dx*lead.dx+b.dz*lead.dz<0
    anchors.set(id,row)
  }
}

export function railStarts(id){
  if(!spans[id])return []
  stopIndex()
  return anchors.get(id)||[]
}

function along(edge,reverse,start=0,end=edge.length){
  return {edge,reverse,start,end}
}
function invert(o){
  return along(o.edge,!o.reverse,o.edge.length-o.end,o.edge.length-o.start)
}
export const flipRuns=runs=>runs.slice().reverse().map(invert)
function advance(run){
  if(run.end<run.edge.length-.001)return []
  const g=getRailGraph()
  return g.options(run.edge.id,run.reverse)
    .filter(q=>!(g.edges[q.id].flags&1)&&Math.abs(q.yaw)<.71)
    .map(q=>({...q,edge:g.edges[q.id]}))
}
function preference(q){
  return Math.abs(q.yaw)+(q.edge.flags&4?.045:0)
}
function follow(options){
  return options.reduce((a,b)=>preference(a)<=preference(b)?a:b)
}

// Keep whole edges on both ends. Extending an existing run never changes
// the chainage of a previously selected switch.
export function extend(runs,metres){
  let run=runs.at(-1)
  for(let i=0;i<320&&metres>.01;i++){
    const options=advance(run)
    if(!options.length)break
    const next=follow(options)
    run=along(next.edge,next.reverse)
    runs.push(run)
    metres-=run.end
  }
  return runs
}

export function starter(b,reverse){
  const back=!!reverse!==b.back,s=back?b.edge.length-b.at:b.at
  const first=along(b.edge,back,s)
  const tail=extend([invert(along(b.edge,back,0,s))],190-s)
  const leading=extend([first],4300-(b.edge.length-s))
  const metres=tail.reduce((n,p)=>n+p.end-p.start,0)
  const front=leading.reduce((n,p)=>n+p.end-p.start,0)
  if(metres<19.7||front<23)return
  const runs=flipRuns(tail)
  // Recombine the two halves of the edge carrying the origin.
  runs.pop()
  runs.push(along(b.edge,back),...leading.slice(1))
  return {runs,start:metres+(b.span<24?8.125:trainLength/2),direction:compass(b.dx*(back?-1:1),b.dz*(back?-1:1))}
}

function aheadName(choice,number){
  const g=getRailGraph()
  const possibilities=[]
  let run=choice
  for(let i=0,dist=0;i<20&&dist<1250;i++){
    const edge=run.edge
    const anchor=(onEdge.get(edge.id)||[])[0]
    if(anchor)return {id:anchor.id,ref:anchor.ref}
    if(edge.ref&&!possibilities.includes(edge.ref))possibilities.push(edge.ref)
    const forks=g.options(edge.id,run.reverse).filter(o=>Math.abs(o.yaw)<.7&&!(g.edges[o.id].flags&1))
    if(!forks.length)return {text:edge.flags&(run.reverse?64:128)?'Prellbock':'Kartenrand'}
    if(forks.length>1)break
    dist+=edge.length
    run={edge:g.edges[forks[0].id],reverse:forks[0].reverse}
  }
  return possibilities.length?{ref:possibilities[0]}:{text:'Weg '+number}
}

function fork(passes,index,metres,stationIndex){
  const current=passes[index],next=passes[index+1]
  if(!next)return
  const choices=advance(current)
  if(choices.length<2)return
  const selected=choices.findIndex(q=>q.edge===next.edge&&q.reverse===next.reverse)
  if(selected<0)return
  const options=choices.map((q,i)=>{
    const straight=Math.abs(q.yaw)<.025
    const side=straight?'Geradeaus':q.yaw<0?'Links':'Rechts'
    const {id,ref,text}=aheadName(q,i+1)
    return {id:q.id,reverse:q.reverse,side,ref,stopId:id,yaw:q.yaw,text,services:[]}
  })
  for(const [i,o] of options.entries()){
    if(options.filter(v=>v.side===o.side).length>1)
      o.side=i===0?'Links':i===options.length-1?'Rechts':'Mitte'
  }
  return {kind:'rail',stationIndex,run:index,pos:metres,options,index:selected}
}

export function turnRuns(runs,branch,turn){
  const options=branch.options
  const q=options[(options.length+branch.index+turn)%options.length]
  const prefix=runs.slice(0,branch.run+1)
  const edge=getRailGraph().edges[q.id]
  prefix.push(along(edge,q.reverse))
  return extend(prefix,4300-edge.length)
}

export function surveyRun(runs,start){
  const stops=[],branches=[],points=[],chain=[],flags=[]
  let metres=0
  for(const [j,run] of runs.entries()){
    const {edge,reverse,start:from,end}=run
    for(const b of onEdge.get(edge.id)||[]){
      const loc=reverse?edge.length-b.at:b.at
      if(loc<from-.01||loc>end+.01)continue
      const pos=metres+loc-from+(b.span<24?8.125:trainLength/2)
      if(pos>=start+45)stops.push({id:b.id,ref:b.ref,pos})
    }
    // Starts and ends lie on full edges. Both orientations share the
    // same physical switch point, with no second sample at that node.
    for(let i=0;i<edge.points.length;i++){
      const n=reverse?edge.points.length-1-i:i
      const d=(reverse?edge.length-edge.chain[n]:edge.chain[n])-from
      if(i===0&&points.length){flags[flags.length-1]=edge.flags;continue}
      points.push(edge.points[n]);chain.push(metres+d);flags.push(edge.flags)
    }
    metres+=end-from
    if(metres>start+2){
      const branch=fork(runs,j,metres,stops.length)
      if(branch)branches.push(branch)
    }
  }
  const last=runs.at(-1)
  const open=advance(last).length>0
  const buffer=!!(last.edge.flags&(last.reverse?64:128))
  return {runs,points,chain,flags,metres,start,stops,branches,open,buffer}
}
