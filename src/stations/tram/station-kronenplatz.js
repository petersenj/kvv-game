import { S,canvas } from '../../rendering/geometry.js'
import { originFrame } from './station-street-links.js'

// The Brückenhaus is centred over both tracks in Fritz-Erler-Straße.
// Use one local orthogonal frame for its LoD2 footprint and OSM stairways.
// The elevated Zähringerstraße footway connects to both block arcades.
const x0=857.93,z0=-585.92,c=.99747,s=.07112
const concrete=0xc6c7c0,steel=0x9ca5a3,iron=0x343a3e,rail=0x465059,light=0xfff9df
const floor=.41,walk=5.93

export function kronenLayout(track,stop,active,platforms,locate){
  const pos=(u,v)=>locate(x0+c*u-s*v,z0+s*u+c*v)
  for(const p of platforms){
    const q=pos(0,0),clear=p.clear
    // Keep poles and passenger groups out of the stair entrance and the
    // narrow strip between the building piers and the running tracks.
    p.clear=(z,r=0)=>Math.abs(z-q.along)>10.85+r&&clear(z,r)
    p.access=[]
    p.rail=true
    p.fences=[]
    for(const [a,d] of [[p.minZ,q.along-10.12],[q.along+10.12,p.maxZ]]){
      if(d-a>2)p.fences.push([a,d])
    }
  }
  active.bridge={base:track.frame(stop.pos),faces:[-1,1].map(d=>{
    const {along,f,gap}=pos(0,d*9.408)
    const yaw=Math.atan2(d*(c*f.b-s*f.c),d*(c*f.c+s*f.b))
    return {along,x:-gap,yaw}
  })}
}

function balustrade(b,a,end,count,high=1.09){
  const f=(t,h)=>a.map((v,i)=>v+(end[i]-v)*t+(i===1?h:0))
  for(let i=0;i<=count;i++)b.bar(f(i/count,0),f(i/count,high),.026,rail,S.steel,5)
  for(const y of [.14,high*.54,high])b.bar(f(0,y),f(1,y),y===high?.033:.017,rail,S.steel,6)
}

// OSM ways 155005190, 323072444, 323072451 and 323072446 each have
// 16 risers. The middle landing lies just north of the bridge centre.
function platformAccess(b,d){
  const u=d*5.07,reach=1.633,rise=(walk-floor)/32
  const flights=[[-8.37,-2.62],[-.04,6.27]]
  b.box(u,.089,-9.62,2.24,.634,2.539,0x939698,S.concrete)
  b.box(u,.412,-9.62,2.24,.016,2.54,0xa5a4a0,S.pavers)
  for(const [j,[start,end]] of flights.entries()){
    const step=(end-start)/16,h=floor+j*16*rise
    for(let i=0;i<16;i++){
      const v=start+(i+.5)*step,y=h+(i+1)*rise
      b.box(u,y-.142,v,reach,.284,step+.003,0x898c8b,S.concrete)
      b.box(u,y-.012,v-step*.5+.026,reach,.032,.048,i===0||i===15?0xf9eed6:0xc2c4bd,S.concrete)
    }
    for(const side of [-.748,.748]){
      const x=u+side
      balustrade(b,[x,h+.07,start],[x,h+16*rise+.07,end],5,.922)
      b.bar([x,h-.107,start],[x,h+16*rise-.107,end],.09,rail,S.steel,5)
      b.box(x,1.3+h,start+.64,.027,.063,.186,light,S.light)
    }
  }
  b.box(u,floor+16*rise-.128,-1.33,reach,.256,2.58,0xb7b5ac,S.concrete)
  for(const x of [u-.748,u+.748])balustrade(b,[x,3.24,-2.62],[x,3.24,-.04],2,.922)
  b.box(d*4.651,walk-.153,7.26,2.864,.307,2.028,concrete,S.concrete)
  balustrade(b,[d*5.832,walk,6.27],[d*5.832,walk,8.255],2)
  // Slender concrete ribs leave a full passage at the track-facing edge.
  for(const x of [4.041,6.166]){
    for(const v of [-8.568,2.877,8.44]){
      b.box(d*x,4.323,v,.247,8.901,.368,concrete,S.concrete)
      b.box(d*x,.474,v,.288,1.281,.407,0x8e9294,S.concrete)
    }
  }
  for(const v of [-8.58,8.43]){
    // Semicircular opening above the lower and upper stair landings.
    for(let i=0;i<16;i++){
      const p=t=>[d*(5.099+1.06*Math.cos(t)),3.63+1.32*Math.sin(t),v]
      const a=p(i*Math.PI/16),e=p((i+1)*Math.PI/16)
      const top=f=>[f[0],8.942,f[2]]
      if(v<0)b.quad(a,e,top(e),top(a),concrete,S.concrete)
      else b.quad(top(a),top(e),[e[0],8.091,v],[a[0],8.091,v],concrete,S.concrete)
    }
  }
}

function pedestrianBridge(b,d){
  const a=6.02,end=d>0?27.26:27.18,outer=2.237
  const q=(t,v,y)=>[d*(a+(end-a)*t),walk-2.855*t+y,v]
  b.quad(q(0,-outer,0),q(0,outer,0),q(1,outer,0),q(1,-outer,0),0xb9afa1,S.pavers)
  b.quad(q(0,-outer,-.48),q(1,-outer,-.48),q(1,outer,-.48),q(0,outer,-.48),0xaba8a1,S.concrete)
  for(const v of [-outer,outer]){
    b.quad(q(0,v,0),q(1,v,0),q(1,v,-.48),q(0,v,-.48),0xc4b1a1,S.concrete)
    balustrade(b,q(0,v,0),q(1,v,0),15,1.113)
    b.bar(q(0,v,-.38),q(1,v,-.38),.044,0x797777,S.steel,6)
  }
  for(const t of [.655,.972]){
    const [x,y]=q(t,0,-.441)
    for(const v of [-1.485,1.485])b.box(x,y*.5-.147,v,.482,y+.321,.465,0xb9aca0,S.concrete)
    b.box(x,y-.222,0,.68,.447,4.387,0xb9aca0,S.concrete)
  }
  b.box(d*6.002,walk-.16,0,4.16,.33,5.08,concrete,S.concrete)
}

// Standing seam copper barrel roofs meet at right angles above the bridge.
function barrel(b,across){
  const span=across?7.34:9.685,r=across?4.713:4.428
  const spring=across?12.314:13.12,rise=across?3.664:4.459
  const p=(a,t,offset=0)=>{
    const x=(r+offset)*Math.cos(a),y=spring+(rise+offset)*Math.sin(a)
    return across?[t,y,x]:[x,y,t]
  }
  for(let i=0;i<24;i++){
    const a=i*Math.PI/24,e=(i+1)*Math.PI/24
    b.quad(p(a,-span),p(e,-span),p(e,span),p(a,span),i%4?0x77968b:0x708e82,S.steel)
    for(const d of [-1,1]){
      const end=span*d
      b.quad(p(a,end),p(e,end),p(e,end,-.174),p(a,end,-.174),across?rail:0x7d3931,S.steel)
      b.quad(p(a,end,-.174),p(e,end,-.174),p(e,end-.978*d,-.174),p(a,end-.978*d,-.174),0x463c39,S.steel)
    }
  }
  for(let i=-6;i<=6;i++){
    const v=i*span/6
    for(let j=0;j<16;j++)b.bar(p(j*Math.PI/16,v,.031),p((j+1)*Math.PI/16,v,.031),.022,rail,S.steel,4)
  }
}

function facade(b,glass,d){
  const face=8.802*d
  b.box(0,10.919,face,7.844,4.495,.069,0x273136,S.glass)
  const ridge=x=>13.03+Math.sqrt(Math.max(0,14.917-x*x))*.953
  for(let i=0;i<10;i++){
    const x=-3.87+i*.774,v=x+.774
    b.quad([x,13.104,face],[v,13.104,face],[v,ridge(v),face],[x,ridge(x),face],0x526069,S.glass)
    const colour=i%4===0?0x799097:0x465762
    b.box(x+.387,11.065,face+d*.045,.735,3.926,.02,colour,S.glass)
    for(const y of [10.05,12.976])b.box(x+.387,y,face+d*.067,.79,.064,.043,iron,S.steel)
  }
  for(let i=-5;i<=5;i++){
    const x=i*.774
    b.box(x,(8.997+ridge(x))*.5,face+.071*d,.052,ridge(x)-8.997,.082,iron,S.steel)
    if(i%2!==0){
      b.bar([x,8.522,d*9.057],[x,ridge(x),d*9.057],.045,steel,S.steel,6)
      b.bar([x,ridge(x),d*9.057],[x,ridge(x)+.51,d*9.637],.04,steel,S.steel,6)
    }
  }
  for(const y of [9.106,12.387]){
    b.box(0,y-.103,d*9.075,7.97,.146,.514,rail,S.steel)
    for(const x of [-3.76,-1.865,0,1.865,3.76])b.box(x,y+.561,d*9.277,.037,1.1,.048,steel,S.steel)
    for(const h of [.178,.556,1.044])b.box(0,y+h,d*9.269,7.818,.045,.045,0xd3dad8,S.steel)
  }
  b.box(0,8.927,d*9.308,7.971,.553,.116,0x2a2a29,S.steel)
  for(let i=-4;i<=4;i++)b.box(i*.811,8.722,d*9.383,.163,.046,.048,light,S.light)
  if(d<0){
    // Closed north wind break behind the first pedestrian gallery.
    glass.box(0,7.16,d*8.789,7.813,2.468,.038,0x577079,S.window)
    for(let i=-4;i<=4;i++)b.box(i*.946,7.16,d*8.833,.044,2.52,.05,iron,S.steel)
    b.box(0,6.56,d*8.853,7.864,1.272,.088,0x35444a,S.steel)
  }else balustrade(b,[-5.884,walk,8.244],[5.884,walk,8.244],12)
  for(const side of [-1,1]){
    const x=side*4.032
    b.box(x,9.71,face,.172,7.824,.187,concrete,S.concrete)
    b.box(x*.948,7.283,d*5.27,.094,2.697,6.08,iron,S.steel)
    b.box(side*5.49,10.864,d*4.053,3.041,4.355,.14,concrete,S.concrete)
    b.box(side*5.49,11.253,d*4.163,2.009,1.978,.078,0x53626b,S.glass)
    for(const offset of [-.465,.465])b.box(side*5.49+offset,11.253,d*4.218,.059,2.007,.064,concrete,S.concrete)
  }
}

// Viewed from the raised footway the transverse barrel terminates in a
// glazed gable. The balcony and the two side doors face Zähringerstraße.
function sideGallery(b,d){
  const face=d*7.124
  const crown=z=>12.316+3.377*Math.sqrt(Math.max(0,1-(z/4.55)**2))
  for(let i=0;i<12;i++){
    const z=(i-6)*.69,v=z+.69
    const color=i%3===0?0x4a5861:0x53626c
    b.quad([face,8.94,z],[face,8.94,v],[face,crown(v),v],[face,crown(z),z],color,S.glass)
    b.box(d*7.16,(8.94+crown(z))*.5,z,.067,crown(z)-8.94,.054,iron,S.steel)
    b.bar([face,crown(z),z],[face,crown(v),v],.047,iron,S.steel,5)
  }
  for(const h of [8.948,10.177,12.338,13.312]){
    b.box(d*7.182,h,0,.076,.07,8.287,rail,S.steel)
  }
  b.box(d*7.414,8.773,0,.782,.266,8.528,0x737777,S.steel)
  balustrade(b,[d*7.734,8.89,-4.18],[d*7.734,8.89,4.18],8)
  for(const t of [-1,1]){
    b.box(d*7.749,8.493,t*4.017,.142,.549,.198,steel,S.steel)
    b.box(d*7.152,7.237,t*3.679,.144,2.994,.145,concrete,S.steel)
    b.box(d*6.546,8.111,t*2.08,.928,.039,.127,light,S.light)
    b.box(d*5.87,7.059,t*3.056,.114,2.259,1.762,0x374850,S.glass)
    for(let i=-1;i<=1;i++)b.box(d*5.955,7.059,t*3.056+i*.836,.063,2.286,.051,iron,S.steel)
    b.box(d*5.971,6.912,t*3.056,.069,.096,1.758,steel,S.steel)
  }
}

export function bridgeHouse(batch,glazing,signs,site){
  const b=batch.rigid(),glass=glazing.rigid()
  const mainStart=b.p.length,glassStart=glass.p.length
  // The soffit is 5.47 m over the rail datum. The wire passes below it.
  b.box(0,walk-.232,0,8.247,.464,17.713,0x858580,S.concrete)
  b.box(0,8.587,0,8.257,.458,18.336,0x777e81,S.steel)
  b.box(0,10.978,0,7.83,4.454,17.542,0xb4bbbc,S.concrete)
  for(const d of [-1,1]){
    b.box(d*4.03,5.675,0,.234,.63,18.031,rail,S.steel)
    b.box(d*6.16,10.965,0,1.855,4.587,8.241,concrete,S.concrete)
    for(let i=-2;i<=2;i++){
      const v=i*3.367
      b.box(d*3.413,5.424,v,.227,.091,1.983,iron,S.steel)
      b.box(d*3.413,5.366,v,.189,.022,1.898,light,S.light)
    }
    platformAccess(b,d)
    pedestrianBridge(b,d)
    facade(b,glass,d)
    sideGallery(b,d)
  }
  barrel(b,true)
  barrel(b,false)
  const local=originFrame(site.base,batch.frame)
  // Keep the bridge level. Only its ground-level stairs and columns
  // follow the gradient of Fritz-Erler-Straße.
  const top=batch.frame.surfaceAt(x0,z0)
  for(const [array,start] of [[b.p,mainStart],[glass.p,glassStart]]){
    for(let i=start;i<array.length;i+=3){
      const x=array[i],z=array[i+2]
      const [u,y,v]=local(x0+c*x-s*z,0,z0+s*x+c*z)
      const t=Math.max(0,Math.min(1,(array[i+1]-floor)/(walk-floor)))
      array[i+1]+=y+(top-y)*t
      array[i]=u;array[i+2]=v
    }
  }
  const label=canvas(1024,72,(g,w,h)=>{
    g.fillStyle='#242626';g.fillRect(0,0,w,h)
    g.textBaseline='middle';g.textAlign='center';g.fillStyle='#f8f6ec'
    g.font='650 60px Inter';g.fillText('Brücken-Restaurant',w*.5,h*.535,w-68)
  })
  for(const {along,x,yaw} of site.faces)signs.add(label,[x,8.927,along],7.812,.526,yaw)
}
