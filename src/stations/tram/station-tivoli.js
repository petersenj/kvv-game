import { S } from '../../rendering/geometry.js'
import { originFrame } from './station-street-links.js'
import { stationBikes } from './station-street-details.js'

// The return track cuts through the eastern low platform at Tivoliplatz
// before joining the western rail towards Poststraße. Keep the two stops
// separate even though the closest piece of platform 2 is beside door 1
// on a terminating 6. The OSM way numbers are 1371145932 and 150386079.
const turnout=[
  [867.35,761.3],[871.93,753.11],[875.49,748.69],[878.8,745.32],
  [882.66,742.38],[883.69,741.69],[885.29,740.73],[886.55,740.11],
  [889.81,738.9],[892.55,738.15],[895.39,737.99]
]
const northbound=[
  [892.1,718.65],[881.84,739.23],[878.8,745.32],[875.7,751.57],
  [872.35,758.35],[871.57,759.92],[860.12,783]
]
const southbound=[[887.4,721.54],[877.73,740.47],[875.06,745.83],[872.98,750],[867.35,761.3]]

function ease(t){
  return t<=0?0:t>=1?1:t*t*(3-2*t)
}

export function tivoliLayout(track,stop,active,platforms,locate){
  const loop=!!stop.loop
  if(loop){
    // The full boarding tolerance extends onto the flush end landings.
    // A raised lip here would run across the route taken by the 3 and 17.
    const p=active,level=p.height
    p.height=z=>.016+(level(z)-.016)*ease(z+.13)*ease((36-z)/3)
    p.deck=[.48,35.9]
    p.clear=(z,r=0)=>z>1.31+r&&z<32.3-r
    p.fit=(x,z)=>x<=p.edge?x:x-(x-p.edge)*.44*ease((z-23)/12)
    p.signalZ=-1.24
    p.markerZ=.39
    p.park=track.frame(stop.pos)
    p.clocks=[11.49]
    p.access=[13.85]
    p.bins=[3.78]
  }else{
    const p=platforms.find(p=>p.ref==='2')
    if(p){
      // Lower the paving in the crossing and exclude seats, lamps and
      // waiting passengers from the entire swept area. The shelter is on
      // its own paved bay beyond the outer edge, beside the ticket machine.
      const z=locate(883.5,741.6).along,level=p.height
      p.height=d=>.016+(level(d)-.016)*ease((Math.abs(d-z)-5.44)/2.37)
      p.clear=(d,r=0)=>Math.abs(d-z)>7.91+r
      p.access=p.access.filter(d=>p.clear(d,1.42))
      p.clocks=[locate(890.55,728.85).along]
    }
  }
  if(stop.background)return
  const links=loop?[{points:northbound},{points:southbound,b:'3'}]:
    [{points:turnout,a:'1'}]
  active.branch={track,stop,base:track.frame(stop.pos),links,
    pair:{loop,running:active.ref},paved:true}
}

// Tivoliplatz (OSM 99865554) is tagged both as a plaza and a park.
// Retain the mapped paths and the small central roundel over the lawn.
const parkOutline=[
  [913.13,776.71],[900.36,782.07],[894.81,784.41],[861.14,798.55],
  [859.79,799.05],[858.35,798.67],[857.42,797.73],[857.37,796.6],
  [875.19,761.5],[879.03,753.43],[885.82,740.43],[887.11,738.02],
  [889.26,733.89],[894.96,722.67],[897.16,720.09],[898.97,719.71],
  [900.74,719.76],[903.09,720.32],[904.99,721.42],[906.94,723.24],
  [911.91,731.8],[917.37,742.35],[922.91,753.6],[927.71,764.93],
  [928.17,767.03],[928.19,769.27],[927.01,770.96],[924.22,772.74],
  [919.03,774.44],[913.13,776.71]
]

export function drawTivoliPark(batch,base){
  const b=batch.rigid(),local=originFrame(base,batch.frame)
  const lawn=(x,z)=>local(x,-.181,z)
  b.fan([lawn(896,759),...parkOutline.map(([x,z])=>lawn(x,z))],0x819d58,S.lawn)
  // The paths sit a few millimetres above the polygon in the roads layer.
  // Give them sufficient separation to survive the high overview camera.
  function path(points,r,y,color,material){
    let prev
    for(const [i,[x,z]] of points.entries()){
      const a=points[i-1]||points[i],c=points[i+1]||points[i]
      const u=c[0]-a[0],v=c[1]-a[1],k=r/Math.hypot(u,v)
      const row=[local(x-v*k,y,z+u*k),local(x+v*k,y,z-u*k)]
      if(prev)b.quad(prev[0],row[0],row[1],prev[1],color,material)
      prev=row
    }
  }
  for(const trail of [
    [[885.29,740.73],[888.06,750.1],[894.69,763]],
    [[879.03,753.43],[883.43,762.38],[894.81,784.41]],
    [[896.09,770.07],[900.36,782.07]]
  ])path(trail,.537,-.155,0xbca783,S.asphalt)
  for(const paved of [
    [[900.74,719.76],[899.76,733.11],[899.2,738.1],[897.23,761.08]],
    [[899.07,763.14],[921.82,764.8],[927.71,764.93]],
    [[875.19,761.5],[883.43,762.38],[894.69,763]],
    [[896.61,765.42],[896.09,770.07],[894.81,784.41]]
  ])path(paved,.937,-.142,0xc9beac,S.pavers)
  const circle=(i,r)=>local(896.88+r*Math.cos(i),-.138,763.25+r*Math.sin(i))
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10,c=(i+1)*Math.PI/10
    b.quad(circle(a,1.26),circle(c,1.26),circle(c,3.126),circle(a,3.126),0xc9beac,S.pavers)
  }
  stationBikes(b,local,901.89,726.27,5,.06)
}
