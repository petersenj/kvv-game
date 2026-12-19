import {elevationNear} from '../../track/gradients.js'
import {approaches,approachHeight,bank,bridge} from '../terrain/wildbad-ground.js'

// Mapped junctions on the Enz. The roads coming down the hillside meet
// the S6 at grade. Only the continuation over the river is a bridge.
const north=[10867.8125,27952.625]
const near=(x,z,[u,v])=>Math.hypot(x-u,z-v)<.1
const mix=(a,b,t)=>a+(b-a)*Math.max(0,Math.min(1,t))
const rail=(x,z)=>11.5+elevationNear(x,z,0,0,.8,NaN)-.05

export function fitWildbadStreet({ix,iz},path,elevated){
  const first=path[0],last=path.at(-1),length=last.start
  const x=p=>ix*192+p.x,z=p=>iz*192+p.y
  const endsAt=(p,node)=>near(x(p),z(p),node)
  const along=(p,origin)=>Math.abs(p.start-origin.start)
  const set=(p,h)=>{
    p.drop=11.3-h
    p.fixedDrop=true
  }
  // Both ends of the street are on the running rail, including the
  // short continuation across the tile boundary south of Uhlandplatz.
  if(!elevated&&Number.isFinite(rail(x(first),z(first)))&&Number.isFinite(rail(x(last),z(last)))){
    for(const p of path){
      const h=rail(x(p),z(p))
      if(Number.isFinite(h))set(p,h)
    }
    return
  }
  for(const a of [first,last]){
    const b=a===first?last:first
    const approach=approaches.find(k=>endsAt(a,k.from)&&endsAt(b,k.to))
    if(approach){
      for(const p of path)set(p,approachHeight(approach,x(p),z(p)))
    }else if(endsAt(a,north)){
      const h=rail(...north)
      const target=endsAt(b,bridge)?bridge[2]:bank[2]
      for(const p of path)set(p,mix(h,target,(along(p,a)-2.5)/(length-2.5)))
    }else continue
    return
  }
}
