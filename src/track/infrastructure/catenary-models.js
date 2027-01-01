import { Batch,S } from '../../rendering/geometry.js'

// All heights in this module are relative to the 11.30 m outside datum.
// Main and yard rails share the same contact-wire height. Only the upper
// carrier is higher on a high-voltage yard track.
const contact=4.96
const wire=0x343936,light=0x869289,steel=0x59645f,pitch=0x303a38,brown=0x523328
const signs=[-1,1]
const mix=(a,b,t)=>a+(b-a)*t

// Two crossing ribbons give the fine wires thickness from the driver's
// seat and from above. Wind bracing is double-sided in the main shader.
function cable(b,a,p,r,color=wire){
  const [x,y,z]=a,[u,h,v]=p
  const dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
  const sx=len>1e-4?-dz*r/len:r,sz=len>1e-4?dx*r/len:0
  b.quad([x+sx,y,z+sz],[x-sx,y,z-sz],[u-sx,h,v-sz],[u+sx,h,v+sz],color,S.steel)
  if(Math.abs(h-y)>len){
    const t=-sz,k=sx
    b.quad([x+t,y,z+k],[x-t,y,z-k],[u-t,h,v-k],[u+t,h,v+k],color,S.steel)
  }else b.quad([x,y+r,z],[x,y-r,z],[u,h-r,v],[u,h+r,v],color,S.steel)
}

// Work in the vertical plane of a support and place the whole assembly
// into the current 128 m tile. Positive X always runs from A to B.
import {elevationNear} from '../gradients.js'

function linkHeights(item){
  if(item.elevations)return item.elevations
  const {drops,dx,dz}=item
  return item.elevations=drops.map(p=>({x:p.d,h:elevationNear(p.x,p.z,dz,-dx,9,elevationNear(p.x,p.z))}))
}
function rise(item,x){
  if(item.link){
    const h=linkHeights(item.link)
    if(!h.length)return elevationNear(item.a.x,item.a.z)
    return (item.a===item.link.a?h[0]:h.at(-1)).h
  }
  const points=linkHeights(item)
  if(!points.length)return elevationNear(item.a.x,item.a.z)
  if(x<=points[0].x)return points[0].h
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i]
    if(x<=q.x)return p.h+(q.h-p.h)*(x-p.x)/Math.max(.001,q.x-p.x)
  }
  return points.at(-1).h
}
function place(b,item,ox,oz,build){
  const start=b.p.length
  build()
  const {a,dx,dz}=item
  for(let i=start;i<b.p.length;i+=3){
    const x=b.p[i],z=b.p[i+2]
    b.p[i]=a.x-ox+x*dx-z*dz
    b.p[i+1]+=rise(item,x)
    b.p[i+2]=a.z-oz+x*dz+z*dx
  }
}

function shoe(b,h,w,detail){
  const top=h?h+.149:.513,base=h?h-.04:-.089
  b.box(0,(base+top)/2,0,w,top-base,w,0x939289,S.concrete)
  b.box(0,top+.033,0,w*.852,.066,w*.851,steel,S.steel)
  if(detail){
    for(const i of signs)for(const d of signs){
      b.box(i*w*.334,top+.081,d*w*.334,.048,.045,.052,pitch,S.steel)
    }
    b.box(0,top+.108,0,w*.617,.089,w*.591,0x656f68,S.steel)
  }
  return top+.055
}

function tower(b,post,bottom,detail){
  const h=post.height,count=Math.ceil((h-bottom)/(detail?1.026:1.946))
  const half=t=>mix(.269,.133,t)
  const level=t=>mix(bottom,h,t)
  for(const d of signs)for(const i of signs){
    const a=[d*half(0),bottom,i*half(0)],c=[d*half(1),h,i*half(1)]
    if(detail)b.bar(a,c,.046,steel,S.steel,4,.038)
    else cable(b,a,c,.043,steel)
  }
  for(let j=0;j<count;j++){
    const t=j/count,k=(j+1)/count,w=half(t),m=half(k),y=level(t),top=level(k)
    const direction=j%2===0?1:-1
    for(const d of signs){
      cable(b,[-w*direction,y,d*w],[m*direction,top,d*m],.027,steel)
      cable(b,[d*w,y,w*direction],[d*m,top,-m*direction],.027,steel)
      if(detail){
        cable(b,[-w,y,d*w],[w,y,d*w],.021,light)
        cable(b,[d*w,y,-w],[d*w,y,w],.021,light)
      }
    }
  }
  b.box(0,h,0,.346,.083,.349,light,S.steel)
}

// Rosette with an eye bolt on the facade. Positive X points at the track
// for the first anchor of a span and away from it for the second one.
function rosette(b,post,link,detail){
  const h=post.height,out=post===link.a?1:-1
  b.bar([-.12*out,h,0],[.045*out,h,0],.15,steel,S.steel,detail?10:6)
  if(detail)b.bar([.04*out,h,0],[.24*out,h-.02,0],.032,light,S.steel,6)
}

function upright(b,post,detail,link){
  const {form,height:h}=post
  if(form===5)return rosette(b,post,link,detail)
  const y=shoe(b,post.base,form===0?.752:.535,detail)
  if(form===0)tower(b,post,y,detail)
  else if(form===2||form===3){
    const cast=form===2
    b.bar([0,y,0],[0,h,0],cast?.205:.146,cast?0x989993:steel,cast?S.concrete:S.steel,detail?9:5,cast?.137:.108)
    if(detail){
      b.box(0,h,0,.264,.052,.266,steel,S.steel)
      for(const h0 of [1.32,h-1.42,h-.68]){
        const r=cast?.18:.149
        b.bar([0,h0-.029,0],[0,h0+.029,0],r,steel,S.steel,8)
      }
    }
  }else{
    const open=form===4
    if(!detail&&!open)b.box(0,(h+y)/2,0,.203,h-y,.165,steel,S.steel)
    else{
      for(const d of signs)b.box(d*.106,(h+y)/2,0,.042,h-y,.153,steel,S.steel)
      if(open){
        for(let t=y+.29;t<h;t+=.61)b.box(0,t,0,.20,.09,.078,light,S.steel)
      }else b.box(0,(h+y)/2,0,.19,h-y,.034,0x728077,S.steel)
    }
    b.box(0,h,0,.283,.071,.203,light,S.steel)
  }
  if(!detail)return
  if(post.flags&1){
    const v=form===0?.369:.277
    b.box(0,h-1.08,-v*.5,.087,.214,v,steel,S.steel)
    b.bar([-.069,h-1.19,-v],[.068,h-1.19,-v],.182,pitch,S.steel,10)
    cable(b,[0,h-1.12,-v-.124],[0,2.38,-v-.124],.019)
    for(let i=0;i<9;i++){
      const y0=1.81+i*.128
      b.bar([0,y0,-v-.124],[0,y0+.11,-v-.124],.163,0x83827a,S.concrete,8)
    }
  }
  if(post.flags&2){
    b.box(.173,2.17,0,.207,.679,.38,0x858e89,S.steel)
    b.box(.287,2.17,0,.037,.611,.36,0x939b95,S.steel)
    b.box(.193,(h+2.42)*.5,0,.023,h-2.42,.032,pitch,S.steel)
  }
}

function insulator(b,x,y,vertical,detail){
  if(!detail)return
  const at=d=>vertical?[x,y+d,0]:[x+d,y,0]
  b.bar(at(-.212),at(.212),.041,brown,S.rubber,5)
  for(let n=-2;n<=2;n++){
    const t=n*.071
    b.bar(at(t-.017),at(t+.016),.081,0x633f30,S.paint,6,.067)
  }
}

function bracket(b,d,high,detail,direction=1){
  const h=high?5.95:5.292
  const contactSide=d-direction*.33
  cable(b,[contactSide,h,0],[d,contact+.012,0],.021,steel)
  cable(b,[d-.26,contact+.019,0],[d+.24,contact+.019,0],.024,steel)
  if(detail){
    b.box(d,contact+.03,0,.102,.056,.084,0x827467,S.steel)
    b.box(d,h,0,.104,.081,.072,pitch,S.steel)
  }
}

function arm(b,d,high,detail){
  const h=high?5.95:5.292
  const armTop=h+.55,armFoot=h-.675
  cable(b,[0,armTop,0],[d+.323,h+.076,0],.043,steel)
  cable(b,[0,armFoot,0],[d+.256,h+.078,0],.042,steel)
  cable(b,[d-.397,h+.171,0],[d,h,0],.029,steel)
  cable(b,[d-.44,h+.137,0],[d-.44,contact+.349,0],.022,steel)
  cable(b,[d-.44,contact+.349,0],[d,contact+.034,0],.023,steel)
  if(detail){
    for(const y of [armTop,armFoot])b.box(0,y,0,.302,.122,.231,light,S.steel)
    insulator(b,.475,mix(armTop,h+.076,.475/(d+.323)),false,true)
    insulator(b,.467,mix(armFoot,h+.078,.467/(d+.256)),false,true)
    b.box(d,contact+.027,0,.109,.052,.082,steel,S.steel)
    cable(b,[d-.22,contact+.018,0],[d+.21,contact+.018,0],.019,light)
  }
}

function field(b,item,drops,detail){
  const {mode,a,b:other,length}=item
  const high=drops.some(p=>p.high)
  // Two wire planes support the head span. The upper one sags under the
  // weight of the individual drops. The lower tie holds their registration.
  const level=mode===3?6.952:high?6.523:6.14
  const cross=mode===2
  const top=d=>{
    const f=d/length
    if(mode===3)return 10.891
    const lattice=mix(a.height,other.height,f)-.276
    const sag=Math.min(Math.min(a.height,other.height)-7.69,.55+length*.064)
    return lattice-(cross?0:4*sag*f*(1-f))
  }
  if(mode!==3){
    const count=Math.ceil(length/(detail?2.54:6))
    for(let i=0;i<count;i++){
      const x=length*i/count,z=length*(i+1)/count
      const h=top(x),u=top(z)
      cable(b,[x,h,0],[z,u,0],cross?.054:.023,cross?steel:wire)
      if(cross){
        cable(b,[x,h-.66,0],[z,u-.66,0],.051,steel)
        cable(b,[x,h-(i%2?.66:0),0],[z,u-(i%2?0:.66),0],.037,steel)
      }
    }
    if(detail){
      for(const x of [0,length]){
        b.box(x,top(x),0,.403,.148,.42,light,S.steel)
        b.box(x,level,0,.419,.107,.415,steel,S.steel)
        insulator(b,x+(x===0?.71:-.71),level,false,true)
      }
    }
  }
  cable(b,[0,level,0],[length,level,0],.023)
  cable(b,[0,level-.313,0],[length,level-.313,0],.016)
  for(const [i,p]of drops.entries()){
    const x=p.d,h=p.high?5.95:5.292
    if(mode===3){
      // Suspend the wire from the transverse tie at every fourth truss.
      for(const d of signs){
        cable(b,[x+d*.528,top(x),0],[x,level,0],.022,steel)
        if(detail)b.box(x+d*.528,top(x),0,.166,.134,.159,steel,S.steel)
      }
    }else cable(b,[x,top(x),0],[x,level,0],.018)
    cable(b,[x,level,0],[x,h,0],.018)
    if(detail){
      b.box(x,level,0,.14,.121,.121,light,S.steel)
      b.box(x,level-.309,0,.172,.095,.073,steel,S.steel)
      insulator(b,x,level-.268,true,true)
    }
    bracket(b,x,p.high,detail,i%2?1:-1)
  }
}

// A single wire from house to house carries both contact wires. It falls
// from the anchors to the first rail and runs level between the two.
function streetSpan(b,item,drops,detail){
  const {a,b:other,length}=item,level=6.12
  const points=[[.2,a.height],...drops.map(p=>[p.d,level]).sort((p,q)=>p[0]-q[0]),[length-.2,other.height]]
  for(let i=1;i<points.length;i++)cable(b,[...points[i-1],0],[...points[i],0],.017)
  if(detail)for(const [p,q] of [[points[0],points[1]],[points.at(-1),points.at(-2)]]){
    // Insulated against the building a good metre in front of the facade.
    const t=1.3/Math.abs(q[0]-p[0])
    insulator(b,mix(p[0],q[0],t),mix(p[1],q[1],t),false,true)
  }
  for(const [i,p]of drops.entries()){
    cable(b,[p.d,level,0],[p.d,5.292,0],.018)
    if(detail){
      b.box(p.d,level,0,.13,.1,.1,light,S.steel)
      insulator(b,p.d,level-.3,true,true)
    }
    bracket(b,p.d,false,detail,i%2?1:-1)
  }
}

export function buildCatenaryTile(items,alignment,ox,oz,detail,material,parent){
  const b=new Batch()
  for(const item of items){
    if(item.links){
      const link=item.links.find(alignment.enabled)
      if(!link)continue
      place(b,{a:item,dx:link.dx,dz:link.dz,link},ox,oz,()=>upright(b,item,detail,link))
    }else if(alignment.enabled(item)){
      const drops=item.drops.map(p=>alignment.register(item,p))
      place(b,item,ox,oz,()=>{
        if(item.mode===0)arm(b,drops[0].d,drops[0].high,detail)
        else if(item.mode===4)streetSpan(b,item,drops,detail)
        else field(b,item,drops,detail)
      })
    }
  }
  const mesh=b.mesh(material,parent)
  if(mesh){
    mesh.position.set(ox,11.3,oz)
    mesh.name='Fahrleitung '+ox+','+oz
  }
  return mesh
}
