import { getRailGraph } from '../../network/sidetracks-graph.js'

// Wolfartsweier Nord and Spöck have an additional platform on a siding,
// outside the single running rail in the terminal loop. Recover the exact
// spacing from that siding without replacing it by another main track.
export function terminalSiding(track,stop){
  if(!stop.loop||!['k4500','08215:32296'].includes(stop.id))return
  return parallelRail(track,stop,e=>e.flags&4,-1,2.55,3.97)
}

// Intersect the other mapped rail with normals to the actual metre chain.
// The spacing can change even across a single 90 m straight platform.
function parallelRail(track,stop,accept,side,min,max){
  const p=track.frame(stop.pos-17)
  const lines=[]
  for(const edge of getRailGraph().nearby(p.x,p.z,70)){
    if(!accept(edge))continue
    for(let i=1;i<edge.points.length;i++){
      const [x,z]=edge.points[i-1],[u,v]=edge.points[i]
      lines.push([x,z,u-x,v-z])
    }
  }
  const low=-43,high=87
  const samples=new Float64Array(high-low+1)
  let first=Infinity,last=-Infinity
  for(let d=low;d<=high;d++){
    const f=track.frame(stop.pos-d)
    for(const [x,z,dx,dz] of lines){
      const cross=dx*f.b-dz*f.c
      if(Math.abs(cross)<.01)continue
      const t=((z-f.z)*f.c-(x-f.x)*f.b)/cross
      if(t<0||t>1)continue
      const gap=side*((x+dx*t-f.x)*f.c+(z+dz*t-f.z)*f.b)
      if(gap<min||gap>max)continue
      samples[d-low]=gap
      first=Math.min(first,d)
      last=Math.max(last,d)
    }
  }
  if(last-first<39)return
  let i=first-low
  while(i<last-low){
    let j=i+1
    while(!samples[j])j++
    for(let k=i+1;k<j;k++)samples[k]=samples[i]+(samples[j]-samples[i])*(k-i)/(j-i)
    i=j
  }
  const offset=z=>{
    const f=Math.max(first,Math.min(last-.0001,z))-low
    const j=Math.floor(f)
    return samples[j]+(samples[j+1]-samples[j])*(f-j)
  }
  return {offset,first,last}
}

// Both Turmberg tracks run clockwise and board on the right. The low
// strip for 8 and 18 lies between the tracks. The gabled shelter belongs
// to the platform outside track 1 and stays there whichever line is driven.
export function turmbergProfiles(track,stop,rows,makePlatform){
  const second=stop.platformCode==='2'
  const other=second?'1':'2'
  const survey=parallelRail(track,stop,e=>e.ref===other,second?1:-1,3.48,4.98)
  const gap=survey?.offset??(()=>4.18),nominal=gap(0)
  const inner=makePlatform(rows.find(r=>r.ref==='2'),second)
  const outer=makePlatform(rows.find(r=>r.ref==='1'),!second)
  const platforms=[inner,outer]
  for(const p of platforms){
    const side=p.active?0:p===inner?-1:1
    p.at=x=>side*nominal+x
    p.oneWay=true
    p.section=z=>({
      inner:side*gap(z)+p.edge,
      width:p===inner?Math.min(1.51,gap(z)-2*p.edge-.023):p.width
    })
    p.fit=(x,z)=>{
      const q=x-p.at(p.edge)
      if(p.active&&q<0)return x
      const s=p.section(z)
      return s.inner+q*s.width/p.width
    }
  }
  const right=second?inner:outer,left=second?outer:inner
  const band=x=>x<outer.at(0)?inner:outer
  const fit=(x,z)=>band(x).fit(x,z)
  const height=(x,z)=>band(x).height(z)-.375
  const at=(x,dir)=>{
    const p=dir===1?right:left
    return p.at(p.edge+Math.min(p.width-.38,.63+Math.max(0,x-2.6)*.33))
  }
  return {active:right,right,left,side:1,single:true,separation:0,platforms,at,height,fit,grass:false}
}
