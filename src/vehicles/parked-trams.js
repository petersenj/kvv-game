import { Group } from 'three'
import { S } from '../rendering/geometry.js'
import { getRailGraph } from '../network/sidetracks-graph.js'
import { makeTrain } from './train.js'
import { railLine } from './yard-trains-path.js'

// NET 2012 trams stabled in Ettlingen, switched off and without a driver. Each
// siding is given by its buffer stop, `gaps` are metres from there to a tram.
// Reported on site on 2026-12-27. The exact positions are estimates.
export const sidings=[
  // Where there are two, the second tram leaves the foot crossing free.
  {name:'Ettlingen Stadt · Gleis 5',end:[680.3,7187.4],gaps:[2,72]},
  {name:'Ettlingen Stadt · Gleis 6',end:[606.4,7154.2],gaps:[2]},
  {name:'Ettlingen Albgaubad',end:[1209.3,7392.5],gaps:[1.2,45]}
]
const length=37.2,firstNumber=352

// Follow the rails from the buffer stop to the first turnout.
function sidingPath([x,z]){
  const g=getRailGraph()
  let node=[...g.nodes.values()].find(n=>n.edges.length===1&&Math.hypot(n.x-x,n.z-z)<.5)
  if(!node)throw Error(`Missing buffer stop at ${x},${z}`)
  let edge=g.edges[node.edges[0]]
  const points=[[node.x,node.z]],edges=new Set()
  for(;;){
    const reverse=edge.to===node.id
    edges.add(edge.id)
    points.push(...(reverse?[...edge.points].reverse():edge.points).slice(1))
    node=g.nodes.get(reverse?edge.from:edge.to)
    if(node.edges.length!==2)break
    edge=g.edges[node.edges.find(id=>id!==edge.id)]
  }
  return {...railLine(points),edges}
}

let plan
export function parkedPlan(){
  return plan??=sidings.flatMap(({name,end,gaps})=>{
    const path=sidingPath(end)
    return gaps.map(gap=>{
      const samples=Array.from({length:20},(_,i)=>path.at(gap+length*i/19)).map(([x,,z])=>[x,z])
      return {name,path,head:gap+length,samples,x:samples[10][0],z:samples[10][1]}
    })
  }).map((spot,i)=>({...spot,number:firstNumber+i}))
}

// Keep the lenses, but let nothing glow.
function switchOff(group){
  const glows=[]
  group.traverse(o=>{
    if(o.isSprite)glows.push(o)
    const tone=o.geometry?.attributes.tone
    if(!tone)return
    for(let i=0;i<tone.count;i++)if(tone.getW(i)===S.light)
      tone.setXYZW(i,tone.getX(i)*.24,tone.getY(i)*.24,tone.getZ(i)*.24,S.rubber)
  })
  for(const o of glows){
    o.removeFromParent()
    o.material.dispose()
  }
}

// The player can take any track. A tram standing in the way is left out.
export function inTheWay(track,{x,z,samples}){
  for(let s=track.begin;s<=track.finish;s+=40){
    const f=track.frame(s)
    if(Math.hypot(f.x-x,f.z-z)>70)continue
    for(let t=s-20;t<s+20;t+=2){
      const p=track.frame(t)
      if(samples.some(([u,v])=>Math.hypot(p.x-u,p.z-v)<2.75))return true
    }
  }
  return false
}

export function buildParkedTrams(mat){
  const root=new Group(),slots=parkedPlan().map(spot=>({spot}))
  root.name='Abgestellte Bahnen'
  let track
  root.userData.update=sim=>{
    const f=sim.track.frame(sim.s)
    if(sim.track!==track){
      track=sim.track
      for(const slot of slots)slot.blocked=undefined
    }
    for(const slot of slots){
      const {spot}=slot,near=Math.hypot(f.x-spot.x,f.z-spot.z)<680
      if(near)slot.blocked??=inTheWay(track,spot)
      const show=near&&!slot.blocked
      if(show&&!slot.train){
        const train=slot.train=makeTrain(mat,{id:'',destination:'',number:spot.number,parked:true},true)
        switchOff(train.group)
        train.group.name=spot.name
        train.move(spot.path,spot.head)
        root.add(train.group)
      }
      if(slot.train)slot.train.group.visible=show
    }
  }
  return root
}
