import { Group } from 'three'
import { Batch,S,random,tint,canvas,decal } from '../../rendering/geometry.js'
import { boreSection } from './line-tunnels-lining.js'
import { tunnelGrade } from './line-tunnels-grade.js'

// Profiles interpreted from the portal photographs in Lothar Brill's
// railway tunnel archive, routes 4111, 4200, 4201, 4240, 4851 and 4950.
// https://eisenbahntunnel-portal.de/lb/inhalt/tunnelportale/4240.html
// Pforzheim is the 2018 bore, not the former sandstone portal on route 4200.
// Only generated masonry and lettering are rendered. Dimensions other than
// the mapped Pforzheim bore width are estimates from those elevations.
const both=[-1,1]
const yellow=0xc4b698
export function portalProfile(tube,last){
  const name=tube.name,blackForest=tube.ref==='4240'
  const weinsberg=tube.ref==='4950',pf=name==='Pforzheimer Tunnel'
  const murgConcrete=name==='Mähderbuckeltunnel'
  const concrete=pf||murgConcrete||!!tube.underpass
  const dressed=name==='Gausbacher Tunnel'||name==='Brachtunnel'||name==='Stiehltunnel'||name==='Spielraintunnel'||name==='Hackentunnel'||name==='Rappentunnel'
  const granite=blackForest&&!concrete&&!dressed
  const schw=blackForest&&!concrete
  const light=weinsberg||tube.ref==='4201'||name==='Ersinger Tunnel'
  const rise=weinsberg?4.7:pf?2.54:name==='Brachtunnel'&&!last?3.88:name==='Gausbacher Tunnel'&&last?2.34:
    name==='Füllentunnel'&&!last?3.15:tube.underpass?.84:schw?1.99:2.67
  const half=tube.half+(tube.underpass==='Ubstadt'?.354:tube.underpass?1.27:weinsberg?4:pf?4.15:schw?2.18:3.31)
  const wall=concrete?(pf?0xb5b7b2:0x8e918c):granite?0x68676a:light?yellow:tube.ref==='4111'?0x77746b:0x77726c
  const trim=concrete?0x969b98:light?0x91806a:granite?0x696b6c:0x595852
  const stepped=name==='Ersinger Tunnel'||(name==='Brettener Tunnel'&&!last)||name==='Sulzfelder Tunnel'||name==='Jöhlinger Tunnel'
  const teeth=weinsberg||name==='Sulzfelder Tunnel'||name==='Jöhlinger Tunnel'||(name==='Brettener Tunnel'&&!last)
  const wide=weinsberg||name==='Böttinger Tunnel'||tube.ref==='4201'
  const band=concrete?.165:granite?.54:weinsberg?.71:light?.78:.56
  return {rise,half,wall,trim,band,teeth,stepped,granite,concrete,schw,weinsberg,pf,wide,
    height:tube.height+rise,bridge:name==='Gausbacher Tunnel'&&last}
}

function face(b,tube,p,rnd){
  const {height:h,spring,half:r}=tube
  const w=p.half,cap=p.height
  const radius=y=>{
    if(y<spring)return r
    return y>=h?0:r*Math.sqrt(1-((y-spring)/(h-spring))**2)
  }
  const tone=p.concrete?0x686968:0x403f3c
  // Backing and top returns. The open cut follows the same arch samples
  // as the tube, including the flat soffit of the two short underpasses.
  const profile=boreSection(tube)
  const cut=(z,i)=>[profile[i][0],profile[i][1],z]
  for(let i=1;i<profile.length;i++){
    const a=cut(.071,i-1),c=cut(.071,i)
    b.quad(a,c,cut(-.74,i),cut(-.74,i-1),p.trim,S.concrete)
    const dir=a[0]+c[0]>0?1:-1
    if(a[1]!==c[1])b.quad(a,c,[w*dir,c[1],.071],[w*dir,a[1],.071],tone,S.concrete)
  }
  b.box(0,(cap+h)*.5,-.35,w*2,cap-h,.842,tone,S.concrete)
  for(const d of both)b.box(d*(w-.094),cap*.5,-.603,.186,cap+.27,1.276,p.wall,S.concrete)

  // Each stone has a slightly different size and relief, recessed bed and
  // vertical joint. Larger staggered concrete shuttering replaces stone on
  // newer structures and on both Mähderbuckel portals.
  let y=-.31,row=0
  while(y<cap-.03){
    const dh=p.concrete?1.43:p.granite?.58+rnd()*.21:.318+rnd()*.098
    const top=Math.min(y+dh,cap),a=radius(y),c=radius(top)
    const g=p.concrete?.004:.011
    for(const dir of both){
      let x=Math.max(a,c)
      const skew=p.concrete?0:(rnd()-.5)*(p.granite?.182:.035)
      let s=skew
      while(x<w-.02){
        let size=p.concrete?3.39:p.granite?.58+.432*rnd():.658+.673*rnd()
        if(x===Math.max(a,c)&&row%2)size*=.66
        let end=x+size
        if(end>w-.21)end=w
        const e=p.concrete||end===w?0:(rnd()-.5)*(p.granite?.226:.048)
        const z=p.concrete?.087:.096+rnd()*.049
        const u=(x===a?a:x-s)+g,v=(x===a?c:x+s)+g
        const bl=[(u)*dir,y+g,z],br=[(end-e-g)*dir,y+g,z]
        const tr=[(end+e-g)*dir,top-g,z],tl=[v*dir,top-g,z]
        const k=(p.concrete?.943+.07*rnd():.792+.303*rnd())*(.78+.22*Math.min(1,(y+1)/2.3))
        if(p.granite){
          const mid=[dir*(u+end)*.5,(top+y)*.5,z+.02+rnd()*.07]
          b.fan([bl,br,mid],tint(p.wall,k*.91),S.concrete)
          b.fan([tr,tl,mid],tint(p.wall,k*1.14),S.concrete)
          b.fan([br,tr,mid],tint(p.wall,k),S.concrete)
          b.fan([tl,bl,mid],tint(p.wall,k*.89),S.concrete)
        }else b.quad(bl,br,tr,tl,tint(p.wall,k),S.concrete)
        if(!p.concrete){
          b.quad(bl,br,[br[0],br[1]-.012,.07],[bl[0],bl[1]-.012,.07],tint(p.wall,k*.54),S.concrete)
          b.quad(tr,tl,[tl[0],tl[1]+.012,.07],[tr[0],tr[1]+.012,.07],tint(p.wall,k*.83),S.concrete)
        }else if(end-u>1.3&&y>spring&&top-y>.39){
          for(let index=0;index<2;index++){
            const cx=dir*(u+.3+index*(end-u-.6))
            b.bar([cx,y+.23,.088],[cx,y+.23,.096],.026,0x535550,S.matte,6)
          }
        }
        x=end;s=e
      }
    }
    y=top;row++
  }
}

function voussoirs(b,tube,p,rnd){
  const {height:h,half:r,spring}=tube
  const w=p.band,depth=p.concrete?.141:.241
  if(!tube.underpass){
    const count=p.concrete?33:r>4?33:25
    const pt=(a,d,z)=>[(r+d)*Math.cos(a),spring+(h-spring+d)*Math.sin(a),z]
    for(let i=0;i<count;i++){
      const gap=p.concrete?0:.0023
      const a=i*Math.PI/count+gap,c=(i+1)*Math.PI/count-gap
      const key=!p.concrete&&i===(count-1)/2
      const v=w+(key?.145:p.concrete?0:rnd()*.068)
      const z=depth+(key?.067:p.concrete?0:rnd()*.047)
      const col=tint(p.trim,p.concrete?1:.91+rnd()*.28)
      const bl=pt(a,-.018,z),br=pt(c,-.018,z),tr=pt(c,v,z),tl=pt(a,v,z)
      b.quad(bl,br,tr,tl,col,S.concrete)
      b.quad(bl,br,pt(c,-.018,.021),pt(a,-.018,.021),tint(col,.63),S.concrete)
      b.quad(tr,tl,pt(a,v,.091),pt(c,v,.091),tint(col,.83),S.concrete)
      if(!p.concrete)b.quad(tl,bl,pt(a,-.018,.069),pt(a,v,.069),tint(col,.6),S.concrete)
    }
  }else b.box(0,h+.155,.154,2*r+.34,.31,.149,p.trim,S.concrete)
  for(const d of both){
    const count=p.concrete?1:Math.ceil(spring/.43)
    for(let j=0;j<count;j++){
      const size=w+(p.concrete?0:rnd()*.049+(j%2?.085:0))
      b.box(d*(r+size*.5-.017),(j+.5)*spring/count,.139,size,spring/count-.014,
        depth+.012,tint(p.trim,p.concrete?1:.86+rnd()*.29),S.concrete)
    }
    b.box(d*(r+w*.5),.173,.161,w+.161,.369,.32,p.trim,S.concrete)
  }
}

function cornice(b,tube,p,rnd){
  const h=p.height,w=p.half
  const trim=tint(p.trim,.917)
  const step=p.stepped?.56:0
  b.box(0,h,-.174,2*w+.228,.196,1.082,trim,S.concrete)
  if(p.stepped)b.box(0,h+step*.5,-.252,w*1.196,step,.931,p.wall,S.concrete)
  if(!p.concrete){
    const span=p.stepped?w*.622:w
    const n=Math.max(5,Math.round(2*span/1.055))
    for(let i=0;i<n;i++)b.box(-span+(i+.5)*span*2/n,h+.184+step,-.194,span*2/n-.017,.272,.994,tint(p.trim,.92+rnd()*.18),S.concrete)
    if(p.teeth){
      const decorated=p.weinsberg?w-2.27:span-.234
      const pitch=tube.name==='Brettener Tunnel'?1.9:.594
      const count=Math.floor(2*decorated/pitch)
      for(let j=0;j<count;j++){
        const x=decorated*((j+.5)*2/count-1)
        b.box(x,h-.272,.226,.312,.471,.321,p.trim,S.concrete)
        b.box(x,h-.554,.181,.235,.127,.204,trim,S.concrete)
      }
    }
  }
  if(p.weinsberg){
    b.box(0,h-.84,.17,w*2+.44,.23,.429,trim,S.concrete)
    b.box(0,h-.65,.18,w*2+.55,.18,.57,p.trim,S.concrete)
    for(const d of both){
      const x=d*(tube.half+1.452)
      for(let j=0;j<20;j++)b.box(x,(j+.5)*h/20,.255,1.15,h/20-.023,.61,tint(p.trim,1+rnd()*.16),S.concrete)
      b.box(x,h+.092,.176,1.537,.53,.868,trim,S.concrete)
      b.box(x,h+.48,.19,1.331,.445,.736,p.wall,S.concrete)
      b.box(x,h-1.304,.19,1.343,.421,.784,p.wall,S.concrete)
    }
  }
  if(p.bridge){
    b.box(0,h-.34,.521,w*1.58,.582,1.24,0x777c81,S.steel)
    for(const k of both)b.box(k*(w-.78),h-.438,.32,1.68,1.12,1.04,p.trim,S.concrete)
  }
  if(tube.underpass||p.bridge||p.pf){
    const level=h+(p.bridge?.336:.103)
    const x=w+.046
    b.bar([-x,level+1.11,0],[x,level+1.11,0],.035,0x555d5d,S.steel)
    b.bar([-x,level+.61,0],[x,level+.61,0],.022,0x636b69,S.steel)
    for(let a=-x;a<=x;a+=1.38)b.bar([a,level,0],[a,level+1.131,0],.031,0x575e5c,S.steel)
  }
}

function plaque(b,tube,group,p){
  if(!tube.name||!tube.nominal||!p.schw&&tube.name!=='Mähderbuckeltunnel')return
  const w=1.27,x=tube.half+p.band+.834,y=1.913
  b.box(x,y,.321,w+.048,.556,.08,0x394550,S.steel)
  if(typeof document==='undefined')return
  const art=canvas(480,192,(g,w,h)=>{
    g.fillStyle='#153473';g.fillRect(0,0,w,h)
    g.lineWidth=7;g.strokeStyle='#c2cade';g.strokeRect(4,4,w-8,h-8)
    g.fillStyle='#eef1ed';g.textAlign='center'
    g.font='625 49px Inter, sans-serif';g.fillText(tube.name,w/2,80,w-34)
    g.font='600 51px Inter, sans-serif';g.fillText(tube.nominal+' m',w/2,152,w-34)
  })
  decal(group,art,[x,y,.364],w,.508,0,0,false)
}

export function portal(root,tube,last,mat){
  const p=portalProfile(tube,last)
  const f=tube.frames.at(last?-1:0),start=tube.frames[0]
  const rnd=random((tube.ways[0]*2+Number(last))%2147483646+1)
  const group=new Group(),b=new Batch()
  group.name=last?'Portal B':'Portal A'
  const grade=tunnelGrade(tube)
  group.position.set(f.x-start.x,grade(f.s)-grade(0),f.z-start.z)
  group.rotation.y=-Math.atan2(last?-f.b:f.b,last?-f.c:f.c)
  face(b,tube,p,rnd)
  voussoirs(b,tube,p,rnd)
  cornice(b,tube,p,rnd)
  plaque(b,tube,group,p)
  const rise=x=>grade(f.s,last?-x:x)-grade(f.s)
  for(let i=0;i<b.p.length;i+=3)b.p[i+1]+=rise(b.p[i])
  for(const sign of group.children)sign.position.y+=rise(sign.position.x)
  b.mesh(mat.main,group)
  root.add(group)
  return group
}
