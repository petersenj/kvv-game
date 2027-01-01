import {S} from '../../rendering/geometry.js'
import {kerb,narrow,platformDepth,wideFrom} from '../../world/roads/poststrasse.js'

// © OpenStreetMap contributors, 2026-12-25, ODbL 1.0 (node 1534526087)
const signals={1:[329.1,926],2:[407.6,899.39]}

// Platform 2 has room to wait only along its fence. The western part is a
// plain kerb, level with the street behind it, and the doors open there too.
// Keep the full length for boarding and shorten the furnished platform.
export function poststrasseLayout(track,stop,platforms,locate){
  // The departure signal stands ahead of the cab at the stop position: signal
  // 155 as mapped on platform 2, estimated on platform 1.
  const active=platforms.find(p=>p.active),site=active&&signals[active.ref]
  if(site)active.signalZ=locate(track,stop,...site).along
  const p=platforms.find(p=>p.ref==='2')
  if(!p)return
  const [[a,c],[u,v]]=kerb
  const west=locate(track,stop,a,c).along,east=locate(track,stop,u,v).along
  const sign=Math.sign(west-east)
  const x=z=>u+(a-u)*(z-east)/(west-east)
  const joint=locate(track,stop,wideFrom,c+(v-c)*(wideFrom-a)/(u-a)).along
  p.depth=z=>platformDepth(x(z),p.width)
  const clear=p.clear
  p.clear=(z,r=0)=>(joint-z)*sign>r&&clear(z,r)
  p.access=p.access.filter(z=>p.clear(z,1.3))
  // Riders beside the kerb wait close to the train, out of the traffic.
  p.reach=z=>p.edge+Math.max(.6,p.depth(z)-.35)
  p.wide=sign>0?{maxZ:joint,backRamp:0}:{minZ:joint,frontRamp:0}
  p.narrow=[joint,sign>0?p.maxZ:p.minZ]
  if(sign>0)p.backRamp=0
  else p.frontRamp=0
}

// The tapering paving, then only the kerbstone with its white line.
export function narrowKerb(b,p){
  const [from,to]=p.narrow,{at,edge}=p,dir=Math.sign(to-from),n=Math.ceil(Math.abs(to-from))
  for(let i=0;i<n;i++){
    const a=from+(to-from)*i/n,c=from+(to-from)*(i+1)/n,z=(a+c)*.5,len=Math.abs(c-a)
    const u=edge+p.depth(a),v=edge+p.depth(c),outer=Math.min(u,v)
    const [s,e,g,h]=dir>0?[a,c,u,v]:[c,a,v,u]
    if(outer>edge+narrow+.02)b.quad([at(edge),.374,s],[at(g),.374,s],[at(h),.374,e],[at(edge),.374,e],0x999fa1,S.pavers)
    b.box(at(edge+narrow*.5),-.22,z,narrow,1.18,len,0x9c9d98,S.concrete)
    b.box(at(edge+.075),.373,z,.15,.014,len,0xe9e8e1,S.concrete)
    b.box(at(edge-.006),.225,c-dir*.006,.005,.24,.012,0x525b5b,S.concrete)
  }
}
