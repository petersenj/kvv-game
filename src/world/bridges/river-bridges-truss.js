import { S,tint } from '../../rendering/geometry.js'
import { lift,mix } from './river-bridges-shapes.js'
import { maxauApproach } from './river-bridges-maxau.js'
import { profileAlong } from './river-bridges-grade.js'
import { reliefDrop } from '../terrain/relief.js'

// All longitudinal dimensions in the following models are in projected m.
// Sources for Maxau: Karl Gotsch, May 2026, and the LGL / LVermGeoRP DOP20
// on each side of the state boundary. No photographic assets are bundled.
// https://www.karl-gotsch.de/Monatsbruecken/2026Mai.htm
const sides=[-1,1]

function link(b,p,q,colour,thickness=.021){
  b.bar(p,q,thickness,colour,S.steel,5)
}

export function hanger(b,pt,s,x,h,lateral=0){
  const upper=0x5a5c51
  const p=(u,y)=>pt(s,x+u,y)
  link(b,p(lateral,h),p(lateral,5.24),upper,.036)
  if(h>6.49){
    const y=h-.62
    for(const d of sides)link(b,p(lateral,h-1.6),p(lateral+d*.91,h-.18),upper,.049)
    link(b,p(lateral-.383,y),p(lateral+.383,y),0x6a716b,.037)
  }
  for(let i=0;i<5;i++){
    link(b,p(lateral,5.24+i*.054),p(lateral,5.27+i*.054),i===2?0x412b20:0x5c4737,.094)
  }
  link(b,p(lateral,5.26),p(0,5.09),upper,.022)
  link(b,p(lateral,5.22),p(.31,4.78),upper,.019)
  link(b,p(-.31,4.791),p(.31,4.79),0x847361,.017)
  link(b,p(.025,5.08),p(.025,4.771),0x63544b,.011)
}

// The two Maxau spans share piers, but not side girders or overhead
// cross-bracing. Each through truss has its own continuous welded boxes.
export function throughTruss(b,path,start,end,options={}){
  const {maxau=false,count=9,radius=2.906,colour=0x778481,top=6.9}=options
  const pt=b.on(path),step=(end-start)/count
  const w=radius,h=maxau?10.95:top,low=maxau?-1.05:-.539
  const dw=maxau?.65:.283,dh=maxau?.878:.405
  const tone=tint(colour,.765)
  const beam=(a,c,q,r,col=colour)=>b.member(a,c,q,r,col)
  const range=Array.from({length:count+1},(_,i)=>start+i*step)
  for(const s of range){
    const joint=s===start||Math.abs(s-end)<.01
    beam(pt(s,-w,h),pt(s,w,h),joint?dw:.302,joint?dh:.296)
    beam(pt(s,-w,low),pt(s,w,low),.36,.41,tone)
    for(const d of sides){
      const x=d*w
      if(!maxau||joint){
        beam(pt(s,x,low),pt(s,x,h),dw,dh)
        beam(pt(s,x,h),pt(s,x*.611,h),dw,.55)
      }
      if(!maxau){
        beam(pt(s,x,5.49),pt(s,x*.51,h),.196,.224)
        beam(pt(s,x,.6),pt(s,x,1.21),.34,.425,tone)
      }
    }
  }
  for(const [i,s]of range.slice(0,-1).entries()){
    const k=range[i+1],m=(s+k)*.5
    for(const d of sides){
      const x=d*w
      beam(pt(s,x,low),pt(k,x,low),dw+.094,dh*1.075)
      beam(pt(s,x,h),pt(k,x,h),dw+.024,dh)
      beam(pt(s,x,h),pt(k,-x,h),maxau?.185:.117,maxau?.186:.134,tint(colour,.86))
      if(maxau){
        // No intermediate verticals in the welded Warren system.
        beam(pt(s,x,h),pt(m,x,low),dw*.972,dh*.98)
        beam(pt(m,x,low),pt(k,x,h),dw*.972,dh*.98)
        const joint=pt(m,x,low)
        for(const u of [-1,1])beam(joint,pt(m+u*.802,x,low+1.399),dw*1.016,dh*1.034)
        beam(pt(s,x,h),pt(s+1.02,x*.74,h),.239,.29)
        beam(pt(k,x,h),pt(k-1.02,x*.74,h),.239,.29)
      }else{
        const flip=i<count*.5
        beam(pt(s,x,flip?h:low),pt(k,x,flip?low:h),.23,.245)
        for(const y of [low+.43,h-.21]){
          const a=pt(s,x,y)
          beam(lift(a,-.435),lift(a,.435),.38,.449,tint(colour,.966))
          for(const j of [-.26,0,.26])link(b,pt(s,x-d*.19,y+j),pt(s,x-d*.224,y+j),tone,.034)
        }
      }
    }
  }
  const pitch=Math.ceil(count*step/(maxau?40:32))
  for(let i=0;i<pitch;i++){
    const j=Math.round(count*(i+.5)/pitch)
    hanger(b,pt,range[j],0,h-.107,i%2?.24:-.24)
  }
  if(maxau){
    // Fasten the inspection walks to the outside of each separate truss.
    for(const d of sides){
      const x=d*(w+.492)
      const n=Math.ceil((end-start)/28)
      for(let j=0;j<n;j++){
        const s=start+(end-start)*j/n,k=start+(end-start)*(j+1)/n
        beam(pt(s,x,-.311),pt(k,x,-.311),.792,.236,tone)
        beam(pt(s,x+d*.38,-.351),pt(k,x+d*.38,-.351),.119,.574,colour)
        b.rails(pt(s,x+d*.273,-.169),pt(k,x+d*.273,-.169),tint(colour,.888),{height:1.074,pitch:2.55})
        const r=x-d*1.266
        b.member(pt(s,r,.018),pt(k,r,.018),.694,.163,tint(colour,.857),S.concrete)
        beam(pt(s,r-d*.236,.093),pt(k,r-d*.236,.093),.048,.116,0x645c51)
      }
    }
  }
}

function b10(b,road){
  const pt=b.on(road),span=292,w=17.65
  const [pier]=b.bridge.road.supports
  const pylon=pier.at,centre=pylon-175,right=pylon+117
  const deck=-.16,paint=0x657476,light=0xa7b0aa
  const mid=(x,h)=>pt(pylon,x,deck+h)
  const beam=(a,c,w,h,col)=>b.member(a,c,w,h,col)
  // The driving surface and traffic remain in roads.js. The steel fascia,
  // footpaths and median sit outside the two groups of three traffic lanes.
  beam(pt(centre,0,deck-1.597),pt(right,0,deck-1.597),12,2.939,paint)
  beam(pt(centre,-.772,deck-.331),pt(right,-.772,deck-.331),w*2,.594,0x626765)
  for(const d of sides){
    const x=d*w-.772
    beam(pt(centre,x,deck-.281),pt(right,x,deck-.281),.28,.738,paint)
    beam(pt(centre,x-1.429*d,deck+.022),pt(right,x-1.429*d,deck+.022),2.901,.163,0xa7a596)
    b.rails(pt(centre,x,deck+.075),pt(right,x,deck+.075),0x9ca6a4,{height:1.25,pitch:2.226,dense:true})
    for(const off of [1.315,w-2.807]){
      const x=d*off
      beam(pt(centre,x,deck+.49),pt(right,x,deck+.49),.22,.263,0x8c9492)
      beam(pt(centre,x,deck+.366),pt(right,x,deck+.366),.216,.056,0x56595a)
      for(let j=0;j<=80;j++){
        const s=centre+span*j/80
        beam(pt(s,x,deck-.021),pt(s,x,deck+.466),.114,.088,paint)
      }
    }
    for(let i=0;i<=52;i++){
      const s=centre+i*span/52
      beam(pt(s,5.8*d,deck-2.77),pt(s,17.4*d,deck-.5),.328,.48,tint(paint,.76))
    }
  }
  beam(pt(centre,0,deck-.021),pt(right,0,deck-.021),2.57,.289,0x8d8c85)
  const heights=[0,5.11,18,30.5,35,39.6,44.4,48]
  for(let j=1;j<heights.length;j++){
    const a=heights[j-1],c=heights[j]
    const profile=y=>2.562-y*.015
    b.member(mid(0,a),mid(0,c),profile(a),profile(a)*1.27,tint(light,j%2?.994:1),S.steel,profile(c),profile(c)*1.27)
  }
  b.member(mid(0,47.91),mid(0,48.14),2.038,2.544,paint)
  b.bar(mid(0,48.14),mid(0,48.388),.129,0xa82d19,S.light)
  for(const d of sides){
    for(let i=0;i<3;i++){
      const h=34.42+i*5.45,s=pylon+d*(39+i*38.1)
      const cable=0x829092
      // Twin ropes are confined to the median. Slight cable sag is most
      // visible when viewing the two bridges together from the river.
      const offset=pt(s+1.64*d,0,deck+.541)
      beam(offset,pt(s-1.67*d,0,deck+.541),1.389,1.056,paint)
      beam(mid(0,h),pt(pylon+2.041*d,0,deck+h-.875),1.369,1.044,paint)
      for(const u of sides){
        const anchor=pt(s,u*.214,deck+.68),tip=mid(u*.214,h)
        const rope=t=>{
          const p=mix(anchor,tip,t)
          return lift(p,b.rise(anchor)*(1-t)+b.rise(tip)*t-b.rise(p)-.431*t*(1-t))
        }
        for(let j=0;j<7;j++)b.bar(rope(j/7),rope((j+1)/7),.134,cable,S.steel,7)
        b.bar(rope(.005),rope(.027),.208,paint,S.steel,7)
        b.bar(rope(.973),rope(.997),.189,paint,S.steel,7)
      }
    }
  }
  b.mappedPier(pier,deck-3.344,-14.53)
  beam(mid(-7,-3.244),mid(5,-3.244),3.893,.474,0x6a6b63)
  for(const s of [centre,centre+39,centre+78,right]){
    const base=pt(s,0,deck+.147)
    link(b,base,lift(base,10.72),paint,.084)
    for(const d of sides){
      link(b,lift(base,10.28),pt(s,d*2.087,deck+10.98),0x879597,.053)
      beam(pt(s,d*1.877,deck+10.955),pt(s,d*2.914,deck+11.014),.432,.215,paint)
      beam(pt(s,d*2.04,deck+10.83),pt(s,d*2.9,deck+10.886),.412,.041,0xe6e4cc)
    }
  }
}

export function maxau(b,tracks,road){
  const {bridge}=b,[west,pier,east]=bridge.supports,mid=pier.at
  for(const track of tracks){
    const start=mid-175
    throughTruss(b,track,start,start+292,{maxau:true,count:25,radius:3.022,colour:0x8a9b91})
    const pt=b.on(track)
    for(const d of sides){
      const x=d*3.022
      for(const s of [start,mid,start+292]){
        b.member(pt(s-1.29,x,-1.717),pt(s+1.29,x,-1.717),1.452,.503,0x495151)
        b.member(pt(s-.89,x,-2.059),pt(s+.89,x,-2.059),1.657,.212,0x323836)
      }
      b.member(pt(mid+116.06,x,-1.225),pt(east.at,x,-1.225),.877,1.346,0x747c75)
    }
  }
  for(const foot of bridge.supports)b.mappedPier(foot,-2.143,-14.92,0xb5a991)
  const pt=b.on(bridge)
  for(const [a,c]of [[west.at-2.27,mid-174.48],[mid+115.96,east.at+1.524]])
    b.member(pt(a,0,-1.91),pt(c,0,-1.91),16.279,.471,0x96938a,S.concrete)
  // Both Rhine crossings share a vertical curve. Beyond the railway
  // abutment only the B10 continues on the western approach viaduct.
  const height=b.heightAt
  b.heightAt=profileAlong(road,-178,314,f=>f.s<0?
    -reliefDrop(f.x,f.z,2):height(f.x,f.z)).height
  b10(b,road)
  maxauApproach(b,road)
  b.heightAt=height
}
