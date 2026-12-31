import {getRailGraph} from './sidetracks-graph.js'

// Both heights and speed limits use these same survey spans. A train can
// be on either of two tracks in the same cell, or cross on a different level.
// Each cell also lists the rails up to 16 m outside it, the widest search.
const tile=x=>Math.floor(x/64)
const key=(a,b)=>a*65536+b
export class RailSegments {
  constructor(){this.cells=new Map();this.count=0}
  near(x,z){return this.cells.get(key(tile(x),tile(z)))}
  add(x,z,u,v,{edge=null,s=0,len=Math.hypot(u-x,v-z),index=this.count}={}){
    this.count++
    if(len<.001)return
    const seg={index,edge,s,len,x,z,dx:(u-x)/len,dz:(v-z)/len}
    for(let a=tile(Math.min(x,u)-16);a<=tile(Math.max(x,u)+16);a++)
      for(let b=tile(Math.min(z,v)-16);b<=tile(Math.max(z,v)+16);b++){
        const cell=key(a,b)
        let list=this.cells.get(cell)
        if(!list)this.cells.set(cell,list=[])
        list.push(seg)
      }
  }
}

let survey
export function railSegments(){
  if(survey)return survey
  survey=new RailSegments()
  const {edges}=getRailGraph()
  survey.starts=new Uint32Array(edges.length)
  for(const edge of edges){
    survey.starts[edge.id]=survey.count
    const {points,chain}=edge
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],[u,v]=points[j]
      survey.add(x,z,u,v,{edge,s:chain[j-1],len:chain[j]-chain[j-1]})
    }
  }
  return survey
}
