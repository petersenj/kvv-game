import { S,tint } from '../../rendering/geometry.js'

// Primary spans and construction types of the three Gäubahn viaducts:
// https://www.karl-gotsch.de/Album/D_EB_BW-Schwarzwald.htm
// Murgtalbahn, chainages, elevations and principal spans:
// https://www.klauserbeck.de/Kilometrierung/Tabelle1/RastattFreudenstadt/RastattFreudenstadt.htm
// Other intermediate supports are estimates, not surveyed foundations.
// Visible heights vary with the simulator's streambed and terrain relief.
const structures={
  24241726:{form:'lattice',spans:[50,60,60,60,50],height:45},
  24241728:{form:'box',spans:[49.5,53,74,53,49.5],height:42},
  24241730:{form:'lattice',spans:[50,60,50],height:25},
  729403092:{form:'arch',spans:Array(10).fill(16),height:27},
  120529144:{form:'arch',spans:Array(8).fill(12),height:22},
  4283115:{form:'arch',spans:[23,42,23],height:20},
  4283147:{form:'truss',spans:[36,67,48],height:25,through:[35,102,10]},
  116986044:{form:'truss',spans:[13,65,12],height:8,through:[13,78,11]},
  4367316:{form:'truss',spans:[44,21],height:8,through:[.75,45.42,8]},
  4281498:{form:'beam',spans:[14.1,15.2,15.2,14.1],height:7},
  4281492:{form:'beam',spans:[13.6,16.6,13.6],height:7}
}

export function profile(bridge){
  const special=structures[bridge.ways[0]]
  if(special)return special
  if(bridge.quay)return {form:'quay',spans:[4.61,31.98,29.68,33.3,bridge.length-99.57],height:4.92}
  if(bridge.stairs){
    // Clear the Schenkenburgstraße, DB line 4215, Bannwaldallee, the
    // two carriageways of the Südtangente and the footway at the east
    // end. Only w568740913 has a surveyed outline. Over the parking
    // aisle, station exit and Karl-Wolf-Weg use paired side columns.
    const pier=bridge.supports[0].at
    const stations=[0,29,49,73,98,126,151,176,201.9,235.6,pier,310,341,375,bridge.length]
    return {form:'beam',spans:stations.slice(1).map((s,i)=>s-stations[i]),height:10.1,paired:[1,2,9,13]}
  }
  const form=bridge.structure==='arch'?'arch':'beam'
  const n=Math.max(1,Math.ceil(bridge.length/(form==='arch'?32:bridge.tram?29:48)))
  return {form,spans:Array(n).fill(bridge.length/n),height:bridge.length<32?4.7:8.7}
}

const sides=[-1,1]
function arc(b,a,c,half,deep){
  const {bridge}=b,pt=b.on(bridge),n=22
  const w=(c-a)-Math.min(1.63,(c-a)*.078),top=-1.24,colour=0x8c8271
  const m=(a+c)*.5,h=Math.min(deep*.73,Math.max(3.2,w*.47))
  const p=(angle,x,r=0)=>pt(m-(w*.5+r)*Math.cos(angle),x,top-h+(h+r)*Math.sin(angle))
  for(let i=0;i<n;i++){
    const u=i*Math.PI/n,v=(i+1)*Math.PI/n
    b.quad(p(u,-half),p(v,-half),p(v,half),p(u,half),0x554f46,S.concrete)
    for(const d of sides){
      const x=d*half
      const k=pt(m-w*.5*Math.cos(u),x,-.542),l=pt(m-w*.5*Math.cos(v),x,-.542)
      b.quad(p(u,x),p(v,x),l,k,colour,S.concrete)
      const off=x+d*.035
      const tinting=.92+.142*Math.sin((a+i)*632.047)
      b.quad(p(u+.002,off),p(v-.002,off),p(v-.002,off,.47),p(u+.002,off,.47),
        tint(0xb7af97,tinting),S.concrete)
    }
  }
}

function girder(b,a,c,half,lattice,steel){
  const {bridge}=b,pt=b.on(bridge)
  const n=Math.ceil((c-a)/(lattice?3.81:5.7))
  const h=lattice?Math.min(6,(c-a)*.112):steel?2.708:Math.min(1.895,(c-a)*.059)
  const paint=lattice?0x718679:steel?0x687470:0x797b75
  const mat=lattice||steel?S.steel:S.concrete
  const w=half*(lattice?.762:.69)
  const top=-.599,low=top-h
  for(let i=0;i<n;i++){
    const u=a+i*(c-a)/n,v=a+(i+1)*(c-a)/n
    for(const d of sides){
      const x=d*w
      if(lattice){
        b.member(pt(u,x,top),pt(v,x,top),.396,.484,paint)
        b.member(pt(u,x,low),pt(v,x,low),.395,.475,paint)
        b.member(pt(u,x,low),pt(u,x,top),.225,.266,paint)
        b.member(pt(u,x,i%2?low:top),pt(v,x,i%2?top:low),.221,.296,tint(paint,.955))
        if(bridge.ref==='4880')
          b.member(pt(u,x,i%2?top:low),pt(v,x,i%2?low:top),.137,.154,tint(paint,.872))
        b.member(pt(u,x,low),pt(v,-x,low),.116,.118,tint(paint,.84))
      }else{
        const y=(top+low)*.5
        b.member(pt(u,x,y),pt(v,x,y),steel?.369:.737,h,tint(paint,.94),mat)
        b.member(pt(u,x,low),pt(v,x,low),steel?.82:1.04,.132,paint,mat)
        b.member(pt(u,x,low),pt(u,x,top),.142,steel?.57:.797,tint(paint,.821),mat)
      }
    }
    b.member(pt(u,-w,top),pt(u,w,top),.266,.42,tint(paint,.847),mat)
  }
  return low
}

export function supports(b,profile){
  const {bridge}=b,{form,spans,height}=profile
  const arch=form==='arch'
  const w=Math.min(bridge.half-.22,bridge.width*.91)
  const pt=b.on(bridge)
  const d=bridge.length/spans.reduce((a,t)=>a+t,0)
  let a=0
  for(const [i,l]of spans.entries()){
    const c=a+l*d
    if(arch)arc(b,a,c,w,height)
    const head=arch?-.6:girder(b,a,c,w,form==='lattice',form==='box')-.24
    if(i>0){
      const pier=arch?w:Math.max(w*.64,2.1)
      const width=arch?Math.min(l*.142,2.48):Math.max(1.19,Math.min(l*.069,3.8))
      const survey=bridge.supports?.find(s=>Math.abs(s.at-a)<.1)
      const bottom=b.foundation(a,w,width,height)
      if(profile.paired?.includes(i)){
        for(const d of sides){
          const x=w*.801*d
          b.member(pt(a,x,bottom),pt(a,x,head-.23),1.31,1.31,0x89887e,S.concrete)
          b.member(pt(a,x,head-1.11),pt(a,x,head-.19),1.351,1.351,0x79796f,S.concrete,2.1,2.1)
        }
      }else if(survey)b.mappedPier(survey,head-.305,bottom,0x89887e)
      else b.pier(bridge,a,pier,width,head-.305,bottom,arch?0x89816d:0x89887e)
      b.member(pt(a,-w,head),pt(a,w,head),width+.314,.65,0x848682,S.concrete)
    }
    a=c
  }
  for(const s of [.5,bridge.length-.5]){
    const x=bridge.half
    const h=Math.max(arch?height-.575:3.161,-b.foundation(s,x,1.1)-.575)
    b.member(pt(s,-x,-.575-h/2),pt(s,x,-.575-h/2),1.032,h,0x77786f,S.concrete)
    b.member(pt(s,-x,-.65),pt(s,x,-.65),1.17,.41,0x96948b,S.concrete)
  }
}
