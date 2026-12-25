import { S } from '../../rendering/geometry.js'
import { StationBatch,stationFrame } from '../station-geometry.js'

// Cars share the city-bound track. A solid line separates it from the
// outbound track, which hatching closes to cars at the eastern end. Placed
// from aerial imagery between these two points midway between the tracks.
const west=[-2129,-1529.4],east=[-2083.5,-1500.2]
const white=0xe7e2d3,level=.05,half=.06,hatch=7

export function kussmaulMarkings(root,track,stop,material){
  const b=new StationBatch(stationFrame(track,stop))
  function nearest([x,z]){
    let best=Infinity,at=0
    for(let d=-90;d<=90;d+=.25){
      const f=track.frame(stop.pos+d),r=Math.hypot(f.x-f.offset*f.c-x,f.z-f.offset*f.b-z)
      if(r<best){best=r;at=d}
    }
    return at
  }
  const from=nearest(west),to=nearest(east),city=Math.sign(to-from)
  const middle=d=>-track.frame(stop.pos+d).offset
  // Lateral positions count from the middle towards the outbound track.
  const point=(d,u)=>[middle(d)-city*u,level,-d]
  const face=(...p)=>b.quad(...p.reverse(),white,S.asphalt)
  const end=to+city*hatch
  for(let d=from;(end-d)*city>.01;d+=city){
    const next=(end-d)*city<1?end:d+city
    face(point(d,-half),point(d,half),point(next,half),point(next,-half))
  }
  for(let i=0;i<5;i++){
    const d=to+city*i*1.3
    face(point(d,.1),point(d+city*2,3),point(d+city*2.5,3),point(d+city*.5,.1))
  }
  const mesh=b.mesh(material,root)
  mesh.name='Moltkestraße lane markings'
}
