import { clampToStart as clamp, smooth } from '../../shared/math.js'
import { Batch,S,tint,random } from '../../rendering/geometry.js'
import { Details } from '../scenery-atlas.js'
import { groundElevation } from '../terrain/terrain-dem.js'
import { portalProfile } from './line-tunnels-portals.js'
import { tunnelGrade } from './line-tunnels-grade.js'
import { cuttingWalls,hasWalls } from './walled-cuttings.js'
import { graffiti } from './graffiti.js'
import { reliefDrop } from '../terrain/relief.js'
import { elevationNear,weinwegUnderpass } from '../../track/gradients.js'

const sides=[-1,1]
const lerp=(x,y,t)=>x+t*(y-x)
const mix=(p,q,t)=>p.map((x,i)=>lerp(x,q[i],t))

function planting(ctx,point,size,tree=false,pine=false){
  const {b,detail,r}=ctx
  const [x,y,z]=point,phase=r()*Math.PI
  const h=size,w=h*(tree?(pine?.46:.787):1.57)
  const colour=tint(pine?0x749260:tree?0x92ad5d:0x819849,.81+r()*.307)
  const foot=tree?(pine?.01:.24):-.26
  if(tree)b.bar([x,y-.58,z],[x,y+h*.54,z],.019*h,0x443626,S.matte,5,.008*h)
  for(let i=0;i<3;i++){
    const a=phase+i*1.047,dx=Math.cos(a)*w*.5,dz=Math.sin(a)*w*.5
    const u=y+h*foot-.069,v=y+h*.81
    const lean=r()*.29-.146
    detail.stamp(pine?'fir':i===1?'oak':'leaves',[x-dx,u,z-dz],[x+dx,u,z+dz],
      [x+dx+lean,v,z+dz],[x-dx+lean,v,z-dz],tint(colour,.882+r()*.24),22,i===2)
  }
}

function patch(ctx,a,b,c,d,wood,amount=1){
  const {b:ground,detail,r}=ctx
  const col=tint(wood?0x62743c:0x838752,.91+r()*.137)
  ground.quad(a,b,c,d,col,S.lawn)
  for(let i=0;i<amount;i++){
    const t=r(),u=r()*.94
    const point=mix(mix(a,b,t),mix(d,c,t),u)
    if(i===0&&wood&&r()<.245){
      planting(ctx,point,5.45+r()*7.65,true,r()<ctx.pine)
    }else if(r()<.59)planting(ctx,point,.89+r()*2.12)
    else{
      const [x,y,z]=point,offset=.9+r()*.72,height=.39+r()*.59
      for(const s of sides)detail.stamp('grass',[x-offset,y-.09,z],[x+offset,y-.09,z],
        [x+offset,y+height,z+.34*s],[x-offset,y+height,z+.34*s],0xb3b675,22,s<0)
    }
  }
}

function weinwegWalls(root,tube,mat){
  const b=new Batch(),start=tube.frames[0],base=tunnelGrade(tube)(0)
  const reach=weinwegUnderpass.approach,step=2,runs=[]
  for(const last of [false,true]){
    const mouth=last?tube.length:0,dir=last?1:-1
    const portal=tunnelGrade(tube)(mouth)+portalProfile(tube,last).height-.233-base
    for(const side of sides){
      let previous
      const run={mirrored:dir*side>0,rows:[]}
      runs.push(run)
      for(let i=0;i<=Math.ceil(reach/step);i++){
        const distance=Math.min(i*step,reach)
        const s=mouth+dir*distance,f=tube.frame(s)
        const rail=elevationNear(f.x,f.z,f.b,-f.c,9,NaN)
        if(!Number.isFinite(rail))throw Error('Fehlendes Gleisprofil an der Weinweg-Unterführung')
        const x=side*(tube.half+.14),wx=f.x+x*f.c,wz=f.z+x*f.b
        const bottom=rail-base-.49
        const ground=-.2-reliefDrop(wx,wz)-base
        const top=Math.max(bottom+.12,ground+.2,lerp(portal,ground+.2,smooth(distance/12)))
        const section=(width,low,high)=>[
          [f.x-start.x+(x-width)*f.c,low,f.z-start.z+(x-width)*f.b],
          [f.x-start.x+(x+width)*f.c,low,f.z-start.z+(x+width)*f.b],
          [f.x-start.x+(x+width)*f.c,high,f.z-start.z+(x+width)*f.b],
          [f.x-start.x+(x-width)*f.c,high,f.z-start.z+(x-width)*f.b]
        ]
        const face=x-side*.246
        run.rows.push({x:f.x-start.x+face*f.c,z:f.z-start.z+face*f.b,rail:rail-base,top})
        const row=section(.221,bottom,top),cap=section(.238,top,top+.055)
        if(previous){
          // Keep the winding consistent for both travel directions.
          // Flat faces keep the board marks upright.
          const [p,q]=dir>0?[previous.row,row]:[row,previous.row]
          for(let k=0;k<4;k++)b.quad(p[k],p[(k+1)%4],q[(k+1)%4],q[k],0x8e9390,S.cast)
          b.loft(dir>0?[previous.cap,cap]:[cap,previous.cap],0x6a7479,S.steel)
        }
        previous={row,cap}
      }
    }
  }
  const mesh=b.mesh(mat.main,root)
  mesh.name='Weinweg ramp walls'
  graffiti(root,tube,runs,mat)
}

function approach(tube,p,last,root,mat,reach){
  const ctx={b:new Batch(),detail:new Details(),r:random((tube.ways[0]+351+Number(last))%2147483645+1),pine:.3}
  const {b,detail,r}=ctx
  const w=p.half
  const concrete=tube.underpass||p.pf
  const wall=concrete?0x8d8f8b:0x6d6c60
  const grade=tunnelGrade(tube),f=tube.frames.at(last?-1:0),dir=last?-1:1
  const base=grade(f.s)
  const ground=(x,z)=>clamp(-.2-base-reliefDrop(
    f.x+dir*(f.c*x-f.b*z),f.z+dir*(f.b*x+f.c*z)),-16,26)
  // At the eastern end of Wörth the cut continues between two elevated
  // parallel roads. Join their retaining walls with a short concrete return
  // instead of running a grass bank across the road soffit.
  if(tube.underpass==='Wörth'&&last){
    for(const d of sides){
      const w=tube.half+.032,end=d<0?2.54:3.58
      const point=(u,y,inset=0)=>[d*(w+u*(end-w)-inset),y,.015+5.25*u]
      b.quad(point(0,-.52),point(1,-.52),point(1,5.64),point(0,6.06),0x8e928b,S.concrete)
      for(const h of [.31,1.63,3.04,4.46])
        b.quad(point(0,h,.009),point(1,h,.009),point(1,h+.021,.009),point(0,h+.021,.009),0x555853,S.concrete)
      b.bar(point(0,6.06),point(1,5.64),.113,p.trim,S.concrete,5)
    }
    b.mesh(mat.main,root)
    return
  }
  for(const d of sides){
    let prev=null
    const count=Math.ceil(reach/2.1)
    for(let i=0;i<=count;i++){
      const t=i/count,z=reach*t
      const fade=1-smooth(t)
      const x=w-.348+1.79*t
      const rise=elevationNear(f.x-dir*f.b*z,f.z+dir*f.c*z,f.b,-f.c,9,base)-base
      const offset=lerp(grade(f.s,dir*d*w)-base,rise,1-fade)
      const h=(p.height-.233)*fade-.051*(1-fade)+offset
      const end=tube.underpass?6:15
      const foot=(w+end)*d,outer=ground(foot,z)-.14
      // Share the portal rim with the first cover section, even where
      // the ground beyond the wing wall is much lower than the tracks.
      const shoulder=h*.83-.07+.17*lerp(outer,offset,fade)
      const row=[[x*d,h,z],[(w+end*.36)*d,shoulder,z],[foot,outer,z]]
      if(prev){
        const edge=prev[0],below=[edge[0],Math.min(-.38,ground(edge[0],edge[2])-.18),edge[2]]
        const here=row[0]
        b.quad(below,[here[0],Math.min(-.38,ground(here[0],z)-.18),z],here,edge,tint(wall,.89+r()*.133),S.concrete)
        if(concrete||p.weinsberg){
          b.bar(edge,here,.123,p.trim,S.concrete,5)
          if(z<reach-.5)b.bar([here[0],-.2,z],here,.061,tint(wall,.731),S.concrete,4)
        }else{
          // Moss and scree cover the exposed outer section of the wing wall.
          for(let j=0;j<2;j++){
            const [u,v,k]=mix(edge,here,r())
            planting(ctx,[u-d*.16,r()*v*.53,k],.92+2.03*r())
          }
        }
        for(let j=0;j<2;j++)patch(ctx,prev[j],prev[j+1],row[j+1],row[j],!concrete,j+1)
      }
      prev=row
    }
    if(!tube.underpass){
      for(let j=0;j<6;j++){
        const point=[d*(w-.2+r()*.82),p.height-.226,.021+r()*.324]
        planting(ctx,point,.64+r()*1.34)
      }
      // Small, hanging sprays break up the regular parapet on the older
      // wooded approaches. Keep the inner opening clear of their tips.
      if(!p.pf&&!p.bridge)for(let k=0;k<8;k++){
        const x=d*(tube.half+p.band+.58+r()*(w-tube.half-p.band-.85))
        const h=.55+2.67*r(),z=.372+r()*.25,y=p.height+.53
        detail.stamp('leaves',[x-.34,y-h,z],[x+.34,y-h,z],[x+.77,y,z],[x-.77,y,z],
          tint(0x71924a,.8+r()*.28),22,k%2)
      }
    }
  }
  b.mesh(mat.main,root)
  detail.finish(mat,root)
}

// The roof follows the rail profile, plus the relief above the two mouths.
// Sink the outer rim just into the ground triangles on either side.
export function slopes(root,tube,mat,point,ends){
  // The road and the pavement already lie level above this short bore.
  if(hasWalls(tube))return cuttingWalls(root,tube,mat)
  const start=portalProfile(tube,false),end=portalProfile(tube,true)
  const ctx={b:new Batch(),detail:new Details(),r:random(tube.ways[0]%2147483646+1),
    pine:tube.ref==='4240'?.71:.182}
  const {b,r}=ctx
  const grade=tunnelGrade(tube)
  const base=tube.frames.map(f=>groundElevation(f.x,f.z)-grade(f.s))
  const count=tube.frames.length
  const cover=(f,j)=>{
    const t=f.s/tube.length,v=smooth(Math.min(f.s,tube.length-f.s)/16)
    const w=lerp(start.half,end.half,t)
    const land=base[j]-lerp(base[0],base[count-1],t)
    const cap=lerp(start.height,end.height,t)-.233
    const h=tube.underpass?cap:cap+v*(clamp(land*.63,0,26)+.53)
    const extent=tube.underpass?6:15+v*clamp(h*.61,4,15)
    const row=[point(f,0,tube.underpass?h:h+v*(.79+r()*.55))]
    for(const d of sides){
      const outer=groundElevation(f.x+f.c*d*extent*.8,f.z+f.b*d*extent*.8)-grade(f.s)-base[j]
      const side=clamp(outer*.51,-.39*h,.36*h)*v
      const a=point(f,d*(w-.348),h)
      const u=point(f,d*(w+extent*.36),Math.max(h*.327,h*.83+side-.07))
      const x=d*(w+extent)
      const surface=clamp(-.2-grade(f.s,x)-reliefDrop(f.x+x*f.c,f.z+x*f.b),-16,26)
      const edge=point(f,x,surface-.14)
      if(d<0)row.unshift(edge,u,a)
      else row.push(a,u,edge)
    }
    return row
  }
  let prev
  for(const [j,f]of tube.frames.entries()){
    const current=cover(f,j)
    if(prev)for(let k=0;k<current.length-1;k++){
      const crest=k===2||k===3
      // The two field paths at Ubstadt pass beneath the railway in
      // their own adjacent openings. Their shared walls flank this slab.
      if(tube.underpass==='Ubstadt'&&!crest)continue
      if(tube.underpass&&crest){
        b.quad(prev[k],prev[k+1],current[k+1],current[k],0x828580,S.concrete)
        continue
      }
      const close=Math.min(f.s,tube.length-f.s)<66
      const density=tube.underpass?0:close?(crest?1:3):crest?0:1
      patch(ctx,prev[k],prev[k+1],current[k+1],current[k],!tube.underpass,density)
    }
    prev=current
  }
  b.mesh(mat.main,root)
  ctx.detail.finish(mat,root)
  if(tube.underpass==='Ubstadt')return
  if(tube.underpass==='Weinweg'){
    weinwegWalls(root,tube,mat)
    return
  }
  for(const [i,p]of [start,end].entries()){
    const tight=tube.name==='Hackentunnel'&&i===1
    const station=tube.name==='Ersinger Tunnel'&&i===0
    const reach=tight?1.13:tube.underpass?4.7:station?7:p.wide?14.6:10.7
    approach(tube,p,i===1,ends[i],mat,reach)
  }
}
