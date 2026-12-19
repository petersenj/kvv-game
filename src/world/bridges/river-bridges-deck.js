import { clampToStart as clamp } from '../../shared/math.js'
import { S,tint } from '../../rendering/geometry.js'
import { getRailGraph } from '../../network/sidetracks-graph.js'
import { catenaryCovered } from '../../track/infrastructure/catenary-data.js'
import { lift,mix } from './river-bridges-shapes.js'
import { hanger } from './river-bridges-truss.js'

const sides=[-1,1]

// Cross-section of the actual mapped deck. Its side edges need not run
// parallel to the tracks, especially at Bretten and the Heilbronn turnouts.
export function section(span,f){
  const ring=span.outline
  const hits=[]
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [x,z]=ring[j],[u,v]=ring[i]
    const lo=(x-f.x)*f.b-(z-f.z)*f.c
    const hi=(u-f.x)*f.b-(v-f.z)*f.c
    if((lo>0)===(hi>0))continue
    const t=-lo/(hi-lo)
    hits.push((x+(u-x)*t-f.x)*f.c+(z+(v-z)*t-f.z)*f.b)
  }
  return hits.length>=2?[Math.min(...hits),Math.max(...hits)]:[-span.half,span.half]
}

// A pair of schematic rails may be wider than the measured axis pair.
// Extend only an inferred edge on that side. Never move a surveyed deck.
export function fittedDeck(span,align){
  if(!align||span.decks)return span
  const extra=[0,0]
  const n=Math.max(2,Math.ceil(span.length/3.5))
  for(let i=0;i<=n;i++){
    const f=span.frame(i*span.length/n)
    for(let j=0;j<2;j++){
      const d=sides[j]
      const {dist,part}=align.nearest(f.x+d*span.half*f.c,f.z+d*span.half*f.b)
      if(dist>=2.67||Math.abs(part.dx*f.b-part.dz*f.c)<.91*part.length)continue
      const cross=(part.x-f.x)*f.c+(part.z-f.z)*f.b
      extra[j]=Math.max(extra[j],Math.min(2.42,d*cross+2.764-span.half))
    }
  }
  if(!extra[0]&&!extra[1])return span
  const outline=span.outline.map(([x,z])=>{
    const q=span.project(x,z),f=span.frame(q.s),a=q.cross<0?-extra[0]:extra[1]
    return [x+a*f.c,z+a*f.b]
  })
  return {...span,outline,width:span.width+Math.max(...extra)}
}

function occupied(x,z,dist,align){
  return (align&&align.nearest(x,z).dist<dist)||getRailGraph().nearby(x,z,dist).length>0
}

export function sidesOfDeck(b,metal,stone,align){
  const {bridge}=b,{outline}=bridge
  const colour=metal?0x66746f:stone?0x857663:0x848682
  const rail=bridge.tram?0x465964:metal?0x849791:stone?0x554d42:0x738281
  if(bridge.northPath){
    const pt=b.on(bridge),end=bridge.length
    for(const [a,c,y,h]of [[0,2.4,-.131,.08],[2.4,end-2.4,.08,.08],[end-2.4,end,.08,-.131]]){
      b.member(pt(a,-5.05,y-.14),pt(c,-5.05,h-.14),1.44,.28,0x939793,S.concrete)
    }
    b.member(pt(0,-4.89,-.75),pt(end,-4.89,-.75),.415,.422,0x86867e,S.concrete)
    for(let i=0;i<8;i++){
      const s=(i+.5)*end/8
      b.member(pt(s,-5.28,-.67),pt(s,-2.61,-1.59),.28,.33,0x828479,S.concrete)
    }
  }
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const a=outline[j],k=outline[i]
    const dx=k[0]-a[0],dz=k[1]-a[1]
    const l=Math.hypot(dx,dz)
    if(l<.09)continue
    const m=mix(a,k,.5),q=bridge.project(...m)
    const f=bridge.frame(q.s)
    if(Math.abs(f.b*dx-f.c*dz)<l*.78&&(!bridge.stairs||Math.abs(q.cross)<4))continue
    const inside=Math.sign(q.cross)||1
    const inward=(d,p)=>b.world(p[0]-d*inside*f.c,-.161,p[1]-d*inside*f.b)
    const n=Math.ceil(l/1.94)
    let start=null
    for(let i=0;i<=n;i++){
      const lo=i/n,hi=(i+1)/n
      const p=mix(a,k,lo),u=mix(a,k,.5*(lo+hi))
      const onStairs=bridge.stairs&&Math.abs(bridge.project(...u).s-209.43)<1.76
      const clear=!onStairs&&i<n&&!occupied(...p,2.524,align)&&!occupied(...u,2.527,align)&&!occupied(...mix(a,k,hi),2.524,align)
      if(clear&&start===null)start=p
      if(clear||!start)continue
      const l=inward(.03,start),r=inward(.03,p)
      const edgeA=inward(.321,start),edgeB=inward(.321,p)
      b.member(lift(edgeA,.105),lift(edgeB,.105),.721,.292,colour,metal?S.steel:S.concrete)
      b.member(lift(l,-.234),lift(r,-.234),.14,.443,tint(colour,.866),S.concrete)
      b.member(lift(l,.269),lift(r,.269),.156,.128,tint(colour,1.14))
      b.member(lift(l,.347),lift(r,.347),.083,.04,0xc0bda9)
      b.rails(lift(l,.317),lift(r,.317),rail,{height:1.101,pitch:2.245})
      if(!bridge.tram){
        const x=lift(inward(.597,start),.314),y=lift(inward(.597,p),.314)
        b.member(x,y,.111,.114,0x64645b)
        b.member(lift(x,.083),lift(y,.083),.128,.027,0x969282)
      }
      start=null
    }
  }
}

function wiresAt(span,tracks,f){
  const offsets=[]
  for(const [i,t] of tracks.entries()){
    if(span.unpowered?.includes(i))continue
    const u=t.project(f.x,f.z)
    if(u.depth<-.51)continue
    const p=t.frame(u.s)
    const d=(p.x-f.x)*f.c+(p.z-f.z)*f.b
    if(!offsets.some(x=>Math.abs(x-d)<.83))offsets.push(d)
  }
  return offsets.sort((a,b)=>a-b)
}

export function gantries(b,tracks,overhead,align){
  const {bridge}=b,pt=b.on(bridge)
  if(bridge.length<19)return
  const edges=overhead?[0,overhead[0],overhead[1],bridge.length]:[0,bridge.length]
  for(let j=1;j<edges.length;j+=2){
    const l=edges[j]-edges[j-1]
    if(l<19)continue
    const n=Math.ceil(l/(bridge.tram?34:38.5))
    for(let i=0;i<n;i++){
      const s=edges[j-1]+(i+.5)*l/n
      const f=bridge.frame(s)
      const [a,c]=section(bridge,f)
      const arms=wiresAt(bridge,tracks,f)
      if(!arms.length||arms.every(d=>catenaryCovered(f.x+f.c*d,f.z+f.b*d)))continue
      const height=bridge.tram?5.939:6.255
      const tone=bridge.tram?0x42545b:0x667268
      const post=[]
      const free=(d)=>arms.every(u=>Math.abs(u-d)>2.139)&&!occupied(f.x+f.c*d,f.z+f.b*d,2.197,align)
      const single=arms.length===1
      for(const d of (i%2===0?sides:sides.slice().reverse())){
        const x=(d<0?a:c)-d*.066
        if(!free(x))continue
        const base=pt(s,x,.028),mast=pt(s,x,height+.229)
        b.member(base,mast,.213,.191,tone,S.steel,.144,.158)
        b.member(base,lift(base,.527),.468,.492,0x787c77,S.concrete)
        b.member(lift(base,.501),lift(base,.585),.351,.337,0x424746)
        b.member(lift(mast,-.043),mast,.19,.202,0x333e3e)
        b.bar(pt(s,x,height-.938),pt(s,x-1.42*d,height-.066),.044,tone,S.steel,5)
        post.push(x)
        if(single)break
      }
      if(!post.length)continue
      const u=Math.min(...post,arms[0]-.52),v=Math.max(...post,arms.at(-1)+.52)
      b.member(pt(s,u,height),pt(s,v,height),.152,.163,tone)
      if(v-u>8.5){
        b.member(pt(s,u,height+.399),pt(s,v,height+.399),.082,.071,tone)
        const n=Math.ceil((v-u)/.451)
        for(let i=0;i<n;i++){
          b.bar(pt(s,u+(v-u)*i/n,height+(i%2)*.399),
            pt(s,u+(v-u)*(i+1)/n,height+((i+1)%2)*.399),.035,tone,S.steel,4)
        }
      }
      for(const [k,x]of arms.entries()){
        const off=clamp(x,k?arms[k-1]+.3:u+.27,v-.27)-x
        hanger(b,pt,s,x,height,off)
      }
    }
  }
}
