import { S } from '../../rendering/geometry.js'
import { clamp } from '../../shared/math.js'
import { bench,ticketMachine,wasteBin } from '../station-furniture.js'
import { streetPole } from '../station-pole.js'

const steel=0x777e81,trim=0x525b60,glassTint=0x91a3a6

// Heilbronn platforms have a single accessible island. Both edges need a
// door clearance, so the load-bearing posts and furniture form a central row.
export function islandPlatform(b,glass,signs,p,art,benchSpots,shadow){
  const {minZ,maxZ,frontRamp,backRamp,width,edge,outer,at,dir}=p
  const centre=edge+width*.5,x=at(centre)
  const longRoof=p.roofs.some(r=>r.length>20)
  const surface=longRoof?0xc2c3bc:0xb0b1ad
  for(const [a,c] of [[minZ-frontRamp,minZ],[minZ,maxZ],[maxZ,maxZ+backRamp]]){
    const len=c-a,z=(a+c)*.5
    if(len<.01)continue
    b.box(x,.042,z,width,.649,len,0x93968f,S.concrete)
    b.quad([at(edge),.375,a],[at(outer),.375,a],[at(outer),.375,c],[at(edge),.375,c],surface,S.pavers)
    for(const d of [-1,1]){
      const inset=v=>at(centre+d*(width*.5-v))
      b.box(inset(.084),.367,z,.169,.028,len,0xcacbc6,S.concrete)
      b.box(inset(.005),.216,z,.017,.26,len,0xb7b9b3,S.concrete)
      b.box(inset(.575),.381,z,.312,.011,len,longRoof?0x55595b:0xe6e7dc,S.tactile)
      if(!longRoof)b.box(inset(.393),.379,z,.051,.009,len,0x646b6b,S.concrete)
    }
  }
  for(const z of [minZ+.45,maxZ-.45]){
    b.box(x,.384,z,width-.754,.012,.459,longRoof?0x535856:0xdfdfdb,S.tactile)
    for(let i=-3;i<=3;i++)b.box(x,.396,z+i*.06,width-.77,.014,.026,longRoof?0x6a6f6f:0xc2c4bf,S.concrete)
  }

  const occupied=[]
  p.obstacles=[]
  // Reserve only the centre strip. There is a boarding lane on each side.
  function free(target,radius,depth,limit=4.5){
    for(let i=0;i<limit*5;i++){
      const z=clamp(target,minZ+radius+.94,maxZ-radius-.94)+Math.ceil(i*.5)*(i%2?.4:-.4)
      if(z<minZ+radius+.72||z>maxZ-radius-.72||!p.clear(z,radius))continue
      if(occupied.some(([q,r])=>Math.abs(q-z)<radius+r))continue
      occupied.push([z,radius])
      p.obstacles.push([z,radius,width*.5+depth])
      return z
    }
  }
  const lamp=(z,y)=>{
    b.box(x,(y+.375)*.5,z,.098,y-.375,.115,trim,S.steel)
    for(const d of [-1,1]){
      b.box(x+d*.365,y,z,.798,.093,.194,trim,S.steel)
      b.box(x+d*.467,y-.054,z,.453,.031,.138,0xfffcdd,S.light)
    }
  }
  if(p.hall){
    // The existing Albtalhalle supplies the roof and the columns. Keep the
    // two-way boards and the light strips below the lower truss members.
    for(const target of p.displays){
      const z=free(target,.35,.184)
      if(z===undefined)continue
      b.box(x,1.874,z,.116,2.96,.104,trim,S.steel)
      b.box(x,3.535,z,2.727,1.315,.166,trim,S.steel)
      for(const d of [-1,1]){
        signs.add(art.name,[x,3.903,z+.094*d],2.65,.513,d===1?0:Math.PI)
        signs.add(d===dir?art.screen:art.farScreen||art.screen,[x,3.278,z+.094*d],2.62,.695,d===1?0:Math.PI)
      }
    }
    for(let u=minZ+5;u<maxZ-1;u+=6.8){
      const z=free(u,.122,.106,2.1)
      if(z!==undefined)lamp(z,4.412)
    }
  }
  for(const roof of p.roofs){
    const {z,length,depth}=roof,h=longRoof?3.556:3.353
    const n=Math.max(2,Math.round((length-1.11)/3.96)),delta=(length-1.11)/n
    const start=z-(length-1.11)*.5
    b.box(x,h,z,.23,.197,length,trim,S.steel)
    for(const d of [-1,1]){
      const v=x+d*depth*.5
      const end=z+length*.5,begin=end-length
      glass.quad([x,h+.07,begin],[v,h+.211,begin],[v,h+.211,end],[x,h+.07,end],glassTint,S.window)
      b.box(v,h+.154,z,.064,.163,length,trim,S.steel)
      b.box(x+d*.371,h-.124,z,.078,.035,length-.7,0xf5f6e5,S.light)
      for(let j=0;j<=2*n;j++){
        const a=begin+.052+j*(length-.104)/(2*n)
        b.bar([x,h+.061,a],[v,h+.193,a],.039,steel,S.steel,5)
      }
    }
    for(let i=0;i<=n;i++){
      const u=start+i*delta
      b.box(x,(h+.31)*.5,u,.154,h-.41,.159,trim,S.steel)
      b.box(x,.483,u,.24,.214,.245,steel,S.steel)
      b.box(x,h-.018,u,depth-.08,.165,.099,steel,S.steel)
      for(const d of [-1,1])b.bar([x,h-.494,u],[x+d*depth*.36,h-.066,u],.054,trim,S.steel,6)
      p.obstacles.push([u,.12,width*.5+.106])
      occupied.push([u,.103])
      if(i>=n||longRoof&&i%3===0)continue
      glass.quad([x,.524,u],[x,h-.266,u],[x,h-.266,u+delta],[x,.524,u+delta],glassTint,S.window)
      for(const y of [.515,h-.275])b.box(x,y,u+delta*.5,.052,.04,delta,steel,S.steel)
      for(let j=0;j<20;j++)b.box(x,1.444,u+(j+.5)*delta/20,.024,.065,delta*.031,0xe5e7e6)
    }
    // A name sign for both approach directions; no supports at the lip.
    for(const d of [-1,1]){
      const z0=z+d*(length*.5-.072),w=Math.min(depth-.067,3.126)
      b.box(x,h-.248,z0,w,.594,.143,trim,S.steel)
      signs.add(art.name,[x,h-.248,z0+d*.08],w-.021,.558,d===1?0:Math.PI)
    }
    shadow(x,z,1.66,length+.5)
  }
  for(const target of p.machines){
    const z=free(target,.688,.368)
    if(z===undefined)continue
    ticketMachine(b,signs,art.machine,v=>at(v-6.794+centre),z,dir)
    shadow(x,z,1.58,2.1)
  }
  const positions=p.benches.length?p.benches:longRoof?[p.roofs[0].z-7,p.roofs[0].z+6]:[]
  for(const [i,target] of positions.entries()){
    const z=free(target,1.474,.735,3.65)
    if(z===undefined)continue
    const d=i%2===0?dir:-dir,v=x-d*.414
    bench(b,v,z,d,0x737973)
    benchSpots.push({x:v,z,dir:d})
    shadow(v,z,1.315,3.74)
  }
  for(const target of p.bins){
    const z=free(target,.335,.245)
    if(z===undefined)continue
    wasteBin(b,x,z,dir)
    shadow(x,z,1.037,1.096)
  }
  const z=free(p.boards[0]??p.centre,.72,.166,24)
  if(z!==undefined){
    b.box(x,1.578,z,.153,2.394,1.314,trim,S.steel)
    for(const d of [-1,1]){
      signs.add(d===-dir?art.map:art.print,[x+d*.086,1.635,z],1.212,1.947,d*Math.PI/2)
      b.box(x+d*.099,2.689,z,.075,.026,1.208,0xf3faeb,S.light)
    }
  }
  const stop=free(minZ+4.1,.453,.35,22)
  if(stop!==undefined)streetPole(b,signs,art,{...p,outer:centre+.325},stop)
  const time=free(maxZ-4.8,.439,.422,18)
  if(time!==undefined){
    b.box(x,1.628,time,.849,2.505,.254,steel,S.steel)
    b.bar([x,2.369,time-.13],[x,2.369,time+.13],.388,trim,S.steel,24)
    for(const d of [-1,1])signs.add(art.clock,[x,2.369,time+d*.135],.741,.741,d===1?0:Math.PI)
  }
  if(!p.hall)for(let u=minZ+9.4;u<maxZ-2;u+=17.3){
    if(p.roofs.some(r=>Math.abs(u-r.z)<r.length*.5+2.25))continue
    const z=free(u,.243,.126,2.05)
    if(z!==undefined)lamp(z,4.96)
  }
}
