import { canvas,S } from '../../rendering/geometry.js'
import { bench,platformClock,ticketMachine,wasteBin } from '../station-furniture.js'
import { stationBikes } from './station-street-details.js'
import { originFrame } from './station-street-links.js'
import { StationBatch } from '../station-geometry.js'
import { elevationNear } from '../../track/gradients.js'

// Friedrichstal (Baden) and the tram stop share an island, but the mainline
// platforms sit 42 cm higher. The OSM back edges are in metres relative to
// a straight axis through the two DB tracks. DOP20 shows white hatching over
// the full length of both platforms, with a guide strip at its outer edge.
const x0=5603.95,z0=-10735.9,angle=Math.atan2(3,16)
const c=Math.cos(angle),s=Math.sin(angle)
const steel=0x717e83,navy=0x12305b,shale=0x485763,white=0xe6e5df
const rise=.83-.375
const footing=-.99
const clearance=.24
const west=[[-108.35,-6.44],[-104.34,-6.35],[-104.24,-11.19],[-100.74,-11.03],
  [-85.58,-10.34],[-81.32,-8.47],[-29.16,-8.49],[-28.82,-8.84],[-19.45,-8.83],[-19.11,-8.49],[109.35,-8.51]]
const east=[[-102.01,9.19],[-90.15,9.18],[-90.14,8.15],[-29.85,8.16],[-8.63,8.49],
  [-1.68,8.66],[46.24,8.49],[108.98,8.45]]
function back(line,z){
  const i=line.findIndex(([u])=>u>z)
  if(i<1)return (i<0?line.at(-1):line[0])[1]
  const [a,x]=line[i-1],[b,v]=line[i]
  return x+(v-x)*(z-a)/(b-a)
}

// Fit the back edge of tram platform 3 to the adjoining 76 cm landing.
// Its boarding kerb still follows the curved tram rail, including changes
// in the separation of tracks 3 and 4 in either direction of travel.
export function friedrichstalLayout(track,stop,active,platforms){
  active.friedrichstal=track.frame(stop.pos)
  const p=platforms.find(q=>q.ref==='3')
  if(!p)return
  // A noise barrier stands on the back edge. Keep the furniture in front of
  // it, and pave the strip behind.
  p.wall={level:()=>true,strips:(a,c)=>Array.from({length:Math.ceil((c-a)/2)},(_,i)=>
    ({a:a+2*i,c:Math.min(c,a+2*i+2),first:clearance,last:clearance}))}
  let last,width
  p.fit=(x,z)=>{
    const u=p.at(x)-p.edge
    if(u<=0)return x
    if(z!==last){
      last=z
      const f=track.frame(stop.pos-z)
      const gap=p.dir===1?0:2*track.railOffset(stop.pos-z)
      const a=f.x-gap*f.c-x0,b=f.z-gap*f.b-z0
      const t=b*c-a*s
      const outer=back(east,Math.min(-29.85,t))
      width=(outer-a*c-b*s)/(p.dir*(c*f.c+s*f.b))-p.edge-clearance
    }
    return p.at(p.edge+u*width/p.width)
  }
}

function edge(dir,z){
  return dir===1?4.278+z*.00072:-3.24+z*.00021
}

function platform(b,dir,line){
  const a=line[0][0],end=line.at(-1)[0]
  for(let i=1;i<line.length;i++){
    const [z,x]=line[i-1],[v,u]=line[i]
    const w=edge(dir,z),k=edge(dir,v)
    b.quad([w,.375,z],[k,.375,v],[u,.375,v],[x,.375,z],0x989d9a,S.pavers)
    b.quad([w,footing,z],[w,.372,z],[k,.372,v],[k,footing,v],0x8c9295,S.concrete)
    b.quad([x,footing,z],[x,.375,z],[u,.375,v],[u,footing,v],0x747c7e,S.concrete)
  }
  for(const z of [a,end]){
    const x=edge(dir,z),u=back(line,z)
    b.quad([x,footing,z],[u,footing,z],[u,.375,z],[x,.375,z],0x8c9295,S.concrete)
  }
  function strip(x,u,y,color,m){
    const p=(z,d)=>[edge(dir,z)+dir*d,y,z]
    b.quad(p(a,x),p(end,x),p(end,u),p(a,u),color,m)
  }
  strip(-.017,.19,.383,0xbcbeba,S.concrete)
  strip(.19,1.48,.382,0x808689,S.asphalt)
  strip(1.48,1.86,.386,white,S.tactile)
  strip(1.86,1.982,.38,shale,S.concrete)
  for(let z=a+.02;z<end-1.11;z+=.924){
    const p=(d,u)=>[edge(dir,z)+dir*d,.388,z+u]
    b.quad(p(.192,.02),p(.192,.348),p(1.479,1.064),p(1.479,.736),white,S.paint)
  }
  for(let z=a+.13;z<end;z+=1.36){
    const x=edge(dir,z)
    b.box(x+dir*.096,.385,z,.192,.005,.012,shale)
    b.box(x-dir*.005,.217,z,.015,.327,.012,shale)
  }
  for(let x=0;x<3.36;x+=.82){
    b.box(edge(dir,end)+dir*(x+.254),.925,end-.154,.059,1.1,.059,steel,S.steel)
  }
  b.box(edge(dir,end)+dir*1.894,1.47,end-.154,3.346,.057,.058,steel,S.steel)
}

function nameBoard(b,signs,texture,dir,x,z){
  for(const d of [-1,1])b.box(x,1.456,z+1.539*d,.082,2.184,.082,steel,S.steel)
  b.box(x,2.688,z,.128,.502,3.696,navy,S.steel)
  signs.add(texture,[x-dir*.069,2.688,z],3.64,.466,-dir*Math.PI/2)
}

function shelter(b,glass,x,z,dir){
  const rear=x+dir*1.01,front=x-dir*.997
  for(const d of [-1,1]){
    for(const u of [front,rear])b.box(u,1.598,z+d*2.965,.059,2.459,.063,steel,S.steel)
    for(const h of [.598,1.461,2.772])b.box(x,h,z+d*2.965,2.057,.05,.057,steel,S.steel)
    glass.box(x,1.684,z+d*2.966,1.958,2.161,.014,0x749499,S.window)
  }
  for(const dz of [-1.465,0,1.465])b.box(rear,1.669,z+dz,.059,2.236,.058,steel,S.steel)
  for(const h of [.596,1.46,2.765])b.box(rear,h,z,.047,.044,5.93,steel,S.steel)
  glass.box(rear,1.684,z,.021,2.161,5.896,0x839da0,S.window)
  b.box(rear-dir*.047,1.694,z-1.81,.091,1.167,.871,shale,S.steel)
  b.box(rear-dir*.104,1.697,z-1.81,.035,1.047,.79,0xdedacc,S.paint)
  for(let i=0;i<18;i++)b.box(rear-dir*.127,2.16-i*.053,z-1.819,.012,.014,.683,i?steel:0x9b3441)
  b.box(x,2.866,z,2.291,.159,6.287,0x6a7579,S.steel)
  b.box(x,2.957,z,2.218,.041,6.19,0xc0c4c0,S.steel)
  b.box(front,2.77,z,.09,.033,5.09,0xfff7dc,S.light)
  bench(b,x+dir*.597,z+.738,dir,0x848e94)
}

function access(b,x,w,z,h,v,k){
  const a=x-w/2,d=x+w/2
  b.quad([a,h,z],[a,k,v],[d,k,v],[d,h,z],0xb0b1aa,S.pavers)
  for(const u of [a,d]){
    b.quad([u,footing,z],[u,h,z],[u,k,v],[u,footing,v],0x8d9597,S.concrete)
    for(let i=0;i<=4;i++){
      const y=h+(k-h)*i/4
      b.box(u,y+.517,z+(v-z)*i/4,.053,1.047,.055,steel,S.steel)
    }
    for(const dy of [.59,1.044])b.bar([u,h+dy,z],[u,k+dy,v],.026,steel,S.steel,6)
  }
}

export function friedrichstalPlatforms(batch,glazing,labels,base,art){
  const local=originFrame(base)
  // The DB tracks run beside the S2, with a different vertical profile
  // on either side of the island. Split even the continuous 218 m stripes
  // and use the height of the corresponding DB rail at each cross section.
  const datum=base.y-base.level
  const grades=[-1,1].map(dir=>Array.from({length:61},(_,i)=>{
    const z=i*4-120,x=edge(dir,z)-dir*1.66
    return base.level==null?0:elevationNear(x0+x*c-z*s,z0+x*s+z*c,-s,c,5,datum)-datum
  }))
  const point=(x,y,z)=>{
    const row=grades[x>0?1:0],d=Math.max(0,Math.min(59.999,(z+120)/4))
    const i=Math.floor(d),h=row[i]+(row[i+1]-row[i])*(d-i)
    return local(x0+x*c-z*s,y+rise+h,z0+x*s+z*c)
  }
  const frame={bend(array){
    for(let i=0;i<array.length;i+=3){
      const [x,y,z]=point(array[i],array[i+1],array[i+2])
      array[i]=x;array[i+1]=y;array[i+2]=z
    }
  }}
  const b=new StationBatch(frame),glass=new StationBatch(frame)
  const signs={add(map,[x,y,z],w,h,yaw=0){
    labels.addFixed(map,point(x,y,z),w,h,yaw+base.a-angle)
  }}
  const name=canvas(1024,128,(g,w,h)=>{
    g.fillStyle='#132e60';g.fillRect(0,0,w,h)
    g.textBaseline='middle';g.textAlign='center';g.fillStyle='white'
    g.font='660 95px Inter';g.fillText('Friedrichstal (Baden)',w/2,h*.519,w-53)
  })
  for(const dir of [-1,1]){
    const westSide=dir<0,line=westSide?west:east
    platform(b,dir,line)
    const number=canvas(160,160,(g,w,h)=>{
      g.fillStyle='#132e60';g.fillRect(0,0,w,h)
      g.textBaseline='middle';g.textAlign='center';g.fillStyle='white'
      g.font='700 142px Inter';g.fillText(westSide?'1':'2',w/2,h*.535)
    })
    for(const z of [-78.4,-10.63,58.8]){
      const x=back(line,z)-dir*.577
      nameBoard(b,signs,name,dir,x,z)
    }
    for(const z of [-99.84,8.8,94.64]){
      const x=back(line,z)-dir*.635
      b.box(x,1.723,z,.077,2.71,.077,steel,S.steel)
      b.box(x,3.142,z,.711,.711,.144,navy,S.steel)
      for(const d of [-1,1])signs.add(number,[x,3.142,z+d*.078],.68,.68,d===1?0:Math.PI)
    }
    const x=westSide?-6.2:6.28,z=westSide?-68.61:-70.79
    b.box(x,1.62,z,.088,2.527,.089,steel,S.steel)
    platformClock(b,signs,art.clock,x,3.182,z,2.872)
    for(const v of [-82,-58,-34,-10,14,38,62,86]){
      const u=back(line,v)-dir*(westSide?.147:.3)
      b.bar([u,.375,v],[u,5.72,v],.071,steel,S.steel,7,.046)
      b.box(u-dir*.447,5.721,v,.921,.107,.253,shale,S.steel)
      b.box(u-dir*.549,5.653,v,.673,.026,.186,0xfff5dc,S.light)
    }
    shelter(b,glass,westSide?-8.97:7.46,westSide?-89.2:-94.28,dir)
    const machine=westSide?-9.36:7.633
    ticketMachine(b,signs,art.machine,x=>machine+dir*(x-6.794),westSide?-93.23:-97.96,dir)
  }
  bench(b,-8.11,-26.66,-1,0x889093)
  for(const [x,z] of [[-8.16,-30.25],[-9.05,-85.15],[7.4,-90.92]])wasteBin(b,x,z,Math.sign(x))
  // North ramps to the passage and to the public crossing of tracks 3/4.
  access(b,7.63,2.35,-102.01,.375,-108.36,-.045)
  access(b,-8.66,3.768,-104.24,.375,-110.33,.374)
  access(b,-11.63,2.194,-110.33,.374,-117.86,-.59)
  b.box(-11.63,-.173,-109.004,2.205,1.098,2.65,0xa0a5a1,S.pavers)
  b.box(9.374,-.383,-108.974,5.836,.673,1.231,0xa1a3a2,S.pavers)
  b.appendTo(batch)
  glass.appendTo(glazing)
  const bikes=batch.rigid(),paving=originFrame(base,batch.frame)
  stationBikes(bikes,paving,5646.55,-10834.43,8,angle)
  stationBikes(bikes,paving,5608.58,-10847.91,8,angle)
  stationBikes(bikes,paving,5629.6,-10749.06,5,angle)
}
