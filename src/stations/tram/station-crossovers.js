import { S } from '../../rendering/geometry.js'

// OSM switch nodes and intervening vertices on short, connected crossovers.
// The ordinary paired-track mask removes these links as well as the two
// main rails. Rebuild them only when both of their running tracks are here.
const paths={
  k11:[[[4705.45,340.59],[4687.26,331.5]]],
  k37:[[[-255.23,-582.19],[-253.8,-590.23],[-251.68,-598.38],[-250.07,-606.69]]],
  k107:[
    [[-4447.01,-3509.46],[-4444.11,-3503.75],[-4440.43,-3495.04],[-4437.36,-3489.49]],
    [[-4552.35,-3620.2],[-4556.17,-3624.38],[-4560.84,-3629.82],[-4566.79,-3635.59]]
  ],
  k206:[[[-4657.62,1204.17],[-4662.72,1213.05],[-4672.74,1228.73],[-4677.54,1236.9]]],
  k510:[[[49.02,37.62],[53.64,31.53],[57.28,26.74],[63.13,18.95],[67.01,13.52]]],
  k603:[[[-1503.15,-80.56],[-1503.87,-77.94],[-1507.02,-65.9],[-1507.97,-61.47],[-1508.79,-56.79]]],
  k622:[[[1415.78,-142.02],[1407.26,-145.55],[1403.9,-147.5],[1399.54,-149.93],[1391.92,-153.64]]],
  k1201:[
    [[-187.27,1114.6],[-186.88,1108.68],[-186.88,1100.47],[-187.08,1095.9],[-186.97,1086.91]],
    [[-190.44,1114.13],[-188.73,1107.36],[-186.88,1100.47],[-185.28,1096.28],[-182.84,1087.58]]
  ],
  '08121:137':[[[59479.37,-15347.08],[59474.46,-15347.39],[59471.79,-15347.56],[59464.59,-15348.66],[59457.24,-15349.8],[59448.92,-15350.22]]],
  '08121:173':[[[61500.99,-15064.98],[61508.08,-15062.22],[61512.82,-15060.24],[61516.81,-15058.77],[61519.34,-15058],[61522.26,-15057.24]]],
  '08121:31003':[[[59911.43,-16854.39],[59913.38,-16860.63],[59917.84,-16870.79],[59920.54,-16879.44]]]
}

function snap(track,stop,[x,z]){
  let best=Infinity,s=stop.pos
  for(let d=-194;d<=194;d+=8){
    const f=track.frame(stop.pos+d)
    const err=(x-f.x+f.offset*f.c)**2+(z-f.z+f.offset*f.b)**2
    if(err<best){s=stop.pos+d;best=err}
  }
  for(let i=0;i<4;i++){
    const f=track.frame(s)
    s+=(x-f.x)*f.b-(z-f.z)*f.c
  }
  const f=track.frame(s)
  const u=(x-f.x)*f.c+(z-f.z)*f.b
  const left=u< -f.offset
  if(Math.abs(u+(left?2*f.offset:0))>.78||f.offset<1.28||f.level<11.46)return
  if(s<track.begin+.1||s>track.finish-.1)return
  return {s,left}
}

export function crossoverSite(track,stop){
  if(stop.background||stop.counterpart||!paths[stop.id]||stop.albtalPair==='east')return
  return {track,stop,lines:paths[stop.id]}
}

function alignment(track,stop,line){
  const first=snap(track,stop,line[0]),last=snap(track,stop,line.at(-1))
  if(!first||!last||first.left===last.left)return
  const chain=[0]
  for(let j=1;j<line.length;j++){
    const [x,z]=line[j-1]
    chain.push(chain[j-1]+Math.hypot(line[j][0]-x,line[j][1]-z))
  }
  const length=Math.abs(last.s-first.s)
  if(Math.abs(length-chain.at(-1))>1.8)return
  const count=Math.ceil(length/.64),samples=[]
  let j=1
  for(let i=0;i<=count;i++){
    const t=i/count,d=chain.at(-1)*t,s=first.s+(last.s-first.s)*t
    while(j<line.length-1&&d>chain[j])j++
    const [x,z]=line[j-1],[u,v]=line[j],k=(d-chain[j-1])/(chain[j]-chain[j-1])
    const f=track.frame(s)
    const gap=f.offset*2
    if(gap<2.53||gap>4.51||f.level<11.46)return
    // Keep the measured crossing in the middle and taper the ends onto
    // the smoothed pair actually driven by the train.
    const offset=(x+(u-x)*k-f.x)*f.c+(z+(v-z)*k-f.z)*f.b
    const run=Math.min(t,1-t)*length,blend=Math.min(1,run/9)
    const target=-gap*(first.left?1-t:t)
    const p=target+(offset-target)*blend*blend*(3-2*blend)
    if(p>.025||p< -gap-.025)return
    const flags=track.bed?.[Math.round(s)+600]||0
    samples.push({x:f.x+p*f.c,z:f.z+p*f.b,run,flags,f,gap})
  }
  return samples
}

export function drawCrossovers(batch,{track,stop,lines}){
  const base=track.frame(stop.pos),b=batch.rigid()
  function local(x,y,z){
    const u=x-base.x,v=z-base.z
    return [u*base.c+v*base.b,y,v*base.c-u*base.b]
  }
  for(const [index,line] of lines.entries()){
    const samples=alignment(track,stop,line)
    if(!samples)continue
    const centres=samples.map(({x,z,f},i)=>{
      const a=samples[i-1]||samples[i],c=samples[i+1]||samples[i]
      const dx=c.x-a.x,dz=c.z-a.z,l=Math.hypot(dx,dz)
      return (w,h)=>local(x-dz*w/l,h+f.y-base.y,z+dx*w/l)
    })
    for(let i=1;i<centres.length;i++){
      const a=centres[i-1],c=centres[i]
      const {flags,f,gap}=samples[i],paved=flags&(16|8192)
      const strip=(x,w,y,color,m=S.steel)=>b.quad(a(x-w,y),a(x+w,y),c(x+w,y),c(x-w,y),color,m)
      // The scissor crossover shares its concrete sleepers. Continue them
      // across the central gap without covering the running rail fasteners.
      if(!index&&!paved&&!(flags&4096)&&gap>2.58){
        const q=(w,d)=>local(f.x+w*f.c+d*f.b,f.y-base.y-.046,f.z+w*f.b-d*f.c)
        const u=-gap+1.23,v=-1.23
        b.quad(q(u,-.112),q(v,-.112),q(v,.112),q(u,.112),0x6a6865,S.concrete)
      }
      const width=.039*Math.min(1,(samples[i].run+samples[i-1].run)*.18+.07)
      for(const dir of [-1,1]){
        const x=dir*.755
        if(paved||flags&4096)strip(x,.093,.048,0x302e2b,S.rubber)
        else{
          strip(x,.071,-.011,0x5d4c40)
          for(const d of [-.033,.033])b.quad(a(x+d,-.038),a(x+d,.061),c(x+d,.061),c(x+d,-.038),0x614d43,S.steel)
        }
        strip(x,width,.069+index*.0007,0xa7aeb1)
        strip(x,width*.52,.071+index*.0007,0xc0c6c6)
      }
    }
    for(let j=0;j<centres.length-1;j+=9){
      b.bar(centres[j](0,4.76),centres[Math.min(centres.length-1,j+9)](0,4.76),.013,0x735945,S.steel,5)
    }
  }
}
