import {S,tint} from '../../rendering/geometry.js'
import {lift,mix} from './river-bridges-shapes.js'

const signs=[-1,1]

// Bretten, Kraichgaubahn over the two Westbahn tracks. The asymmetry of
// the maintenance paths follows the surveyed edges of way 494752438.
// The flat profile is visible in DOP20. Beam sections and joints are
// modelled details, not measurements of the steelwork.
function bretten(b,depth){
  const {length}=b.bridge,at=b.on(b.bridge)
  const steel=0x5c6865,edge=0x747f7c
  for(const sign of signs){
    const side=sign<0?-2.334:2.63
    const band=(d,y,w,h,tone)=>b.member(at(.08,d,y),at(length-.08,d,y),w,h,tone)
    band(side,-.75,.11,.744,steel)
    band(side,-1.093,.393,.068,0x444c4a)
    band(side,-.426,.407,.072,edge)
    const count=16
    for(let i=0;i<=count;i++){
      const s=.45+(length-.9)*i/count
      b.member(at(s,side,-1.1),at(s,side,-.41),.064,.38,edge)
      b.member(at(s,sign*1.092,-.986),at(s,side,-.627),.153,.295,steel)
      b.member(at(s,side,-1.086),at(s,side+sign*.515,-.404),.061,.12,edge)
      if(i<count)b.member(at(s,sign*1.032,-depth+.106),
        at(s+(length-.9)/count,0,-depth+.106),.073,.089,0x454e4a)
      if(i%4)continue
      b.member(at(s-.166,side+sign*.062,-.72),at(s+.166,side+sign*.062,-.72),.047,.582,0x65706b)
      for(const x of [-.106,.106])for(let n=0;n<3;n++){
        const height=-.941+n*.222
        b.bar(at(s+x,side+sign*.085,height),at(s+x,side+sign*.107,height),.027,0x3c4746,S.steel,6)
      }
    }
    for(const s of [.301,length-.305]){
      const d=sign<0?-2.893:3.26
      b.member(at(s,d,.013),at(s,sign*1.994,.013),.093,.027,0x252928,S.rubber)
      b.member(at(s,d,-.42),at(s,d,-.01),.11,.072,0x393d3b)
    }
  }
}

// The equal concrete box girder fields follow both the horizontal bend
// and the vertical profile, with continuous chamfered webs between piers.
function bauerbach(b,depth){
  const path=b.bridge,at=b.on(path)
  const outline=[[-6.94,-.39],[-5.93,-.62],[-3.89,-1.05],[-3.13,-depth+.18],
    [-2.94,-depth],[2.94,-depth],[3.13,-depth+.18],[3.89,-1.05],[5.93,-.62],[6.94,-.39]]
  const colours=[0x99978c,0x858173,0x99978a,0x8c8879,0x79786f,0x8c8879,0x99978a,0x858173,0x99978c]
  const n=Math.ceil(path.length/5.6)
  let prev=outline.map(([x,h])=>at(0,x,h))
  for(let i=1;i<=n;i++){
    const ring=outline.map(([x,h])=>at(path.length*i/n,x,h))
    for(let j=0;j<ring.length-1;j++){
      b.quad(prev[j],prev[j+1],ring[j+1],ring[j],colours[j],S.concrete)
    }
    prev=ring
  }
  for(const [s]of path.piers){
    b.member(at(s,-3.18,-depth+.19),at(s,3.18,-depth+.19),3.37,.38,0x89887c,S.concrete)
    b.member(at(s,-6.76,-.028),at(s,6.76,-.028),.036,.05,0x45413c,S.rubber)
  }
}

// Half-frames and diagonal gussets. The Karlsruhe deck has three spans
// offset by roughly ten metres. Neither the tracks nor their walkways
// run along a common centreline. The northern frame spans two tracks.
function karlsruhe(b,depth){
  const at=b.on(b.bridge)
  for(const [start,end,d,radius,count,colour]of [
    [18.25,74.55,-5.844,4.323,9,0x515e5d],
    [9.965,56.84,1.9,2.52,8,0x869896],
    [.04,46.34,7.719,2.593,8,0x96a6a4]
  ]){
    const double=radius>4,low=-.457,base=tint(colour,.75)
    const pt=(i,sign,y)=>at(start+(end-start)*i/count,d+sign*radius,y)
    const top=i=>(double?6.6:6.16)+(double?1.32:.4)*Math.sin(i*Math.PI/count)
    for(let i=0;i<=count;i++){
      const h=top(i),endFrame=i===0||i===count
      b.member(pt(i,-1,h),pt(i,1,h),.269,.294,colour)
      b.member(pt(i,-1,-depth+.136),pt(i,1,-depth+.136),.319,.268,base)
      for(const side of signs){
        const foot=pt(i,side,low),cap=pt(i,side,h)
        const width=endFrame?.311:.217
        b.member(foot,cap,width,.282,colour)
        b.member(pt(i,side,.413),pt(i,side,1.141),.335,.365,base)
        b.member(pt(i,side,h-.968),pt(i,side*.644,h),.172,.18,colour)
        for(const y of [low+.522,h-.22]){
          b.member(pt(i,side,y-.353),pt(i,side,y+.353),.356,.451,tint(colour,.947))
        }
        if(i===count)continue
        const next=pt(i+1,side,top(i+1))
        b.member(foot,pt(i+1,side,low),.419,.676,base)
        b.member(cap,next,.322,.389,colour)
        b.member(cap,pt(i+1,-side,top(i+1)),.114,.131,tint(colour,.908))
        const a=i<count/2?cap:foot,q=i<count/2?pt(i+1,side,low):next
        b.member(a,q,.213,.237,colour)
        for(const t of [0,.9])b.member(mix(a,q,t),mix(a,q,t+.1),.266,.295,colour)
      }
    }
  }
}

// Three main Warren truss fields at Germersheim, using the mapped stone
// piers. The approach is offset from the old two-track bridge centre.
// https://www.vrn.de/mam/aktionen/tagung/vos_firnkes_rheinbruecke-germersheim.pdf
function germersheim(b,depth){
  const span=b.bridge,at=b.on(span)
  const colour=0x718481,dark=0x4c5c5a,top=9.18,low=-.82
  const width=4.75
  const pt=(s,d,y)=>at(s,2.084+d,y)
  const ring=[pt(4.93,-4.99,0),pt(4.93,4.99,0),pt(31.09,5.35,0),pt(30.74,-4.89,0)]
  b.deck(ring.map(([x,,z])=>[x+b.origin[0],z+b.origin[1]]),0,.583,0xa69e8a,span,5,31)
  for(const d of signs){
    const edge=d*4.85
    b.member(pt(5,edge,-.611),pt(31,edge,-.611),.553,1.176,dark)
    b.rails(pt(5,edge,.03),pt(30.94,edge,.03),colour)
  }
  const supports=[37.42,103.77,239.54,305.6]
  const points=[supports[0]]
  for(let i=1;i<supports.length;i++){
    const n=i===2?10:5
    for(let j=1;j<=n;j++)points.push(supports[i-1]+(supports[i]-supports[i-1])*j/n)
  }
  for(const [i,s]of points.entries()){
    const end=i===0||i===points.length-1
    b.member(pt(s,-width,top),pt(s,width,top),end?.673:.322,end?.723:.383,colour)
    b.member(pt(s,-width,-depth+.25),pt(s,width,-depth+.25),.42,.482,dark)
    for(const sign of signs){
      const d=sign*width
      if(end)b.member(pt(s,d,low),pt(s,d,top),.508,.65,colour)
      if(i===points.length-1)continue
      const u=points[i+1],m=(s+u)/2
      b.member(pt(s,d,low),pt(u,d,low),.728,.753,dark)
      b.member(pt(s,d,top),pt(u,d,top),.617,.714,colour)
      b.member(pt(s,d,top),pt(u,-d,top),.198,.219,colour)
      b.member(pt(s,d,top),pt(m,d,low),.554,.551,colour)
      b.member(pt(m,d,low),pt(u,d,top),.554,.551,colour)
      for(const side of signs)b.member(pt(m,d,low),pt(m+side*1.038,d,low+1.546),.671,.716,colour)
      b.member(pt(s,d,top),pt(s+1.1,d*.693,top),.213,.251,colour)
      b.member(pt(u,d,top),pt(u-1.1,d*.693,top),.213,.251,colour)
    }
  }
  const finish=pt(305.55,0,-depth)
  const h=Math.max(2.4,b.foundation(305.55,4.98,2.55,2)*-1-depth)
  b.member(lift(pt(305.55,-4.98,-depth),-h/2),lift(pt(305.55,4.98,-depth),-h/2),2.34,h,0x9a8269,S.concrete)
  b.member(lift(finish,-.084),lift(finish,.063),.72,.66,dark)
}

// Heilbronn harbour railway. The 105 m steel arch has eight transverse
// braces visible in DOP20, with the railway between the two bowstrings.
// https://www.karl-gotsch.de/Flusslisten/Neckar.htm
function harbour(b){
  const at=b.on(b.bridge),steel=0x849598,n=36
  const arch=t=>.319+4*15.42*t*(1-t)
  const pt=(t,sign,h)=>at(5.3+t*105,.63+t*.31+sign*3.271,h)
  for(const sign of signs){
    b.member(pt(0,sign,.143),pt(1,sign,.143),.583,1.315,0x65777b)
    for(let i=0;i<n;i++){
      const t=i/n,s=(i+1)/n
      b.member(pt(t,sign,arch(t)),pt(s,sign,arch(s)),.467,.706,steel)
      if(i&&i%2===0)b.bar(pt(t,sign,.383),pt(t,sign,arch(t)),.066,0x535f64,S.steel,7)
    }
  }
  for(let i=0;i<8;i++){
    const t=(4+i*4)/n
    b.member(pt(t,-1,arch(t)),pt(t,1,arch(t)),.447,.566,steel)
  }
}

function sideArches(b){
  const at=b.on(b.bridge)
  for(const sign of signs){
    const d=sign*3.86,length=16.09,start=.06-sign*1.4
    const arch=t=>at(start+length*t,d,.124+5.865*t*(1-t))
    for(let i=0;i<16;i++){
      b.member(arch(i/16),arch((i+1)/16),.207,.236,0x728a92)
      if(i%2)b.member(at(start+length*i/16,d,0),arch(i/16),.116,.122,0x626e76)
    }
    b.member(at(start,d,-.133),at(start+length,d,-.133),.293,.637,0x677c83)
  }
}

export function specialSpan(b,depth){
  switch(b.bridge.id){
    case 129253934:return bretten(b,depth)
    case 5121304:return bauerbach(b,depth)
    case 4525510:return karlsruhe(b,depth)
    case 24583564:return germersheim(b,depth)
    case 164525118:return harbour(b)
    case 23461636:return sideArches(b)
  }
}
