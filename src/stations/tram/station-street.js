import { clampToStart as clamp } from '../../shared/math.js'
import { streetPlans,streetPair,lateral } from '../../track/street-junctions.js'
import { streetLinks } from './station-street-links.js'
import { reliefDrop } from '../../world/terrain/relief.js'

// The concourse side of the northern platform follows the angled canopy
// between the crossing and the cycle tower. Measured local OSM boundary.
const frontage=[[-36.29,-9.07],[-23.53,-9.91],[4.62,-11.65],[16.2,-12.36],[19.83,-11.78],[39.27,-6.55]]
const loopEntrance=[[16.8,-12.53],[20.41,-9.87],[24.11,-8.02],[27.79,-6.84],[32.27,-6.15]]

// The boarding side of a third track can face across a narrow kerb, or
// share an island with the next track. One sample table drives all meshes,
// door projections, passenger paths, access ramps and siding masks.
export function streetProfiles(track,stop,rows,makePlatform){
  const {id,index,pos}=stop
  if(!streetPlans[id]||id==='k107')return
  const pair=streetPair(track.route.ids,index,stop.pattern||track.route.key,stop.railRef)
  if(!pair)return
  const {plan,dir,running,other}=pair
  const heilbronn=id==='08121:1114',port=id==='k501',europabad=id==='k605'
  const refs=heilbronn?[1,running===3?3:2]:[1,2,port?4:3]
  const side=heilbronn&&running===3?-1:1
  const axes=heilbronn?[1,2,3]:refs
  const sign=i=>(i===2||i===4||europabad&&i===3?1:-1)*dir
  const base=track.frame(pos)
  function sample(z){
    const f=track.frame(pos-z)
    const [u,v]=plan.local(f.x,f.z)
    const du=f.c*plan.c+f.b*plan.s,dv=f.b*plan.c-f.c*plan.s
    // Intersect the actual local normal with each dormant track.
    // The tight curve into the harbour is beyond the last platform.
    function at(line){
      if(Math.abs(dv)<.58)return 0
      let x=0
      for(let j=0;j<4;j++)x=clamp((lateral(line,u+x*du)-v)/dv,-22,22)
      return x
    }
    const a=[]
    for(const i of axes){
      a[i]=i===running?0:i===other&&!pair.loop?-2*f.offset:at(plan.paths[i])
    }
    if(heilbronn)a[0]=at(frontage)
    if(port){
      a[0]=at(loopEntrance)
      a[5]=u< -21.4?at(plan.paths[5]):a[2]
      a[6]=at(plan.paths[2])
    }
    return a
  }
  const samples=Array.from({length:157},(_,i)=>sample(i-78))
  function rail(i,z){
    const f=clamp(z+78,0,155.99999),j=Math.floor(f)
    return samples[j][i]+(samples[j+1][i]-samples[j][i])*(f-j)
  }
  function along(x,z){
    let d=17.6-dir*plan.local(x,z)[0]
    for(let i=0;i<5;i++){
      const f=track.frame(pos-d)
      d=clamp(d+(z-f.z)*f.c-(x-f.x)*f.b,-46,72)
    }
    return d
  }
  function platform(i){
    const d=sign(i)
    const active=i===running
    const row={...(europabad?rows.find(r=>r.ref===(i===3?'siding':String(i))):heilbronn?rows[i===1?1:0]:port?rows.find(r=>r.ref===String(i)):rows[i-1])}
    row.ref=String(i)
    row.sign=-dir
    row.along=along(row.x,row.z)
    if(heilbronn){
      // A single cable-suspended canopy covers tracks 1, 2 and 3.
      row.shelters=[]
      row.flags|=8
      row.benches=[-13,-3.6,6.9,17]
      row.displays=[-19.8,12.5]
      row.bins=[-10.1,14.4]
      row.boards=[3.75]
    }else if(europabad){
      row.cm=i===3?15:34
      row.width=i===1?2.16:i===2?2.44:1.55
      if(i!==3)row.apron={x:i===1?3.35:5.34}
    }else{
      row.cm=9
      if(port){
        row.width=i===4?1.92:i===1?2.16:2.41
        if(i===2)row.apron={x:3.88}
      }else if(i===2){
        row.apron={x:5.04,machine:5.65}
        row.displays=[-1.6]
      }else if(i===3){
        row.apron={x:4.81}
        row.shelters=[[-9.66,9.79,1.69]]
        row.displays=[20]
      }
    }
    const p=makePlatform(d,row,active)
    p.ref=String(i)
    if(europabad&&i===3){
      p.ref=''
      p.siding=true
      p.frontRamp=p.backRamp=1.77
    }
    if(id==='k58'&&i===1){
      p.width=1.1
      p.outer=p.edge+p.width
      p.poleX=p.edge+p.width*.5
    }
    p.oneWay=d===1
    p.at=x=>samples[78][i]+d*x
    if(port){
      // The short low platforms end in paved crossings on both sides.
      // Keep their transition out of the diverging route to the depot.
      p.frontRamp=i===4?.38:1.04
      p.backRamp=i===4?.68:1.04
    }
    if(heilbronn){
      p.modern=true
      p.hall=true
      p.heilbronn=true
      p.island=i!==1
      p.farRef=p.island?String(5-i):''
      p.roofs=[]
      p.shield=!p.island
    }
    p.section=z=>{
      let inner=rail(i,z)+d*p.edge
      let width=p.width
      if(heilbronn)width=i===1?clamp((rail(0,z)-inner)*d,2.1,6.35):
        Math.max(1.12,Math.abs(rail(2,z)-rail(3,z))-2*p.edge)
      else if(europabad&&i===3)width=clamp(Math.abs(rail(2,z)-rail(3,z))-2*p.edge-.05,.17,p.width)
      else if(port&&i===1)width=clamp((rail(0,z)-inner)*d-1.54,.21,p.width)
      else if(port&&i===2&&active&&pair.loop&&z>36){
        inner=Math.max(inner,rail(6,z)+p.edge*clamp((z-36)/2,0,1))
      }else if(i===4||id==='k58'&&i===1){
        const span=i===4?Math.min(...[2,5,6].map(k=>(rail(k,z)-rail(4,z))*d)):
          Math.abs(rail(1,z)-rail(3,z))
        width=clamp(span-2*p.edge-(i===4?.18:.038),.09,i===4?2.11:1.22)
      }
      return {inner,width}
    }
    p.fit=(x,z)=>{
      const q=(x-p.at(p.edge))*d
      if(active&&q<0)return x
      const {inner,width}=p.section(z)
      return inner+d*q*width/p.width
    }
    // At a fork the landing may be on the far side of the third track.
    // Take its elevation at the centre of its own surveyed cross-section.
    function foot(z){
      const {inner,width}=p.section(z),x=inner+d*width*.5
      const f=track.frame(pos-z)
      return f.level==null?-.128:clamp(11.348-reliefDrop(f.x+x*f.c,f.z+x*f.b)-f.y,-.52,-.065)
    }
    let front,back
    const height=p.height
    p.height=z=>{
      if(z<p.minZ)return height(p.minZ)+((front??=foot(p.minZ-p.frontRamp))-height(p.minZ))*clamp((p.minZ-z)/p.frontRamp,0,1)
      if(z>p.maxZ)return height(p.maxZ)+((back??=foot(p.maxZ+p.backRamp))-height(p.maxZ))*clamp((z-p.maxZ)/p.backRamp,0,1)
      return height(z)
    }
    const clear=p.clear
    p.clear=(z,r=0)=>clear(z,r)&&p.section(z).width>=Math.min(.86,p.width*.7)
    return p
  }
  const platforms=refs.map(platform)
  const active=platforms.find(p=>p.active)
  const opposite=platforms.find(p=>p.ref===String(other))||platforms.find(p=>!p.active)
  const left=opposite,right=active
  const links=stop.background?[]:streetLinks(track,stop,pair)
  active.street={plan,pair,links,base,stop,track}
  const bands=platforms.map(p=>({p,mid:p.at(p.edge+p.width*.5)}))
  function nearest(x){
    let dist=Infinity,found
    for(const {p,mid} of bands){
      const err=Math.abs(x-mid)-p.width*.5
      if(err<dist){dist=err;found=p}
    }
    return found
  }
  const fit=(x,z)=>nearest(x).fit(x,z)
  const height=(x,z)=>nearest(x).height(z)-.375
  function at(x,d){
    const p=d===side?active:opposite
    const near=Math.min(1.028,p.width*.45)
    return p.at(p.edge+near+clamp((x-2.6)/1.1,0,1)*clamp(p.width-1.18-near,.05,1.14))
  }
  return {active,right,left,side,single:!!pair.loop,separation:0,platforms,at,height,fit,grass:false}
}
