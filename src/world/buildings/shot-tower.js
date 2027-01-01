import * as T from 'three'
import { Batch,S } from '../../rendering/geometry.js'
import { reliefDrop } from '../terrain/relief.js'

// The shot tower "Zündhütle" of the former munitions factory in Wolfartsweier,
// OSM way 100323876: 40 m high, radius 2.67 m. The city model has an angular
// prism there. Taper, cabin and lantern are estimated from photographs
// (Wikimedia Commons, category Zündhütle).
const tower={x:4647.55,z:2451.21,radius:2.65,height:40}
const size=192,sides=28
const cx=tower.x-size*Math.floor(tower.x/size),cz=tower.z-size*Math.floor(tower.z/size)
export const shotTowerTile=(ix,iz)=>ix===Math.floor(tower.x/size)&&iz===Math.floor(tower.z/size)

const concrete=0xb4b1a9,plinth=0x9d9b94,white=0xdedfda,red=0x7d2f28,dark=0x2c3032,glass=0x4c5c63
export function buildShotTower(mat){
  const group=new T.Group(),b=new Batch()
  group.name='Zündhütle'
  // Measured from the corner of the tile, as the fading shader needs it.
  const ring=(y,r,n=sides)=>Array.from({length:n},(_,i)=>{
    const a=2*Math.PI*i/n
    return [cx+r*Math.cos(a),y,cz-r*Math.sin(a)]
  })
  // [height, radius] from the bottom to the top, every band shaded on its own.
  const wall=(profile,color,surface=S.concrete)=>b.loft(profile.map(([y,r])=>ring(y,r)),color,surface)
  const disc=(y,r,color,surface)=>b.fan(ring(y,r),color,surface)
  const shaft=y=>2.58-.36*(y-2.9)/31
  wall([[-3,tower.radius],[2.9,tower.radius]],plinth)
  wall([[2.9,tower.radius],[2.9,2.58]],plinth)
  wall([[2.9,2.58],[33.9,2.22]],concrete)
  // Three rings of small round glass blocks.
  for(const y of [15.4,23.6,28])for(let i=0;i<12;i++){
    const a=2*Math.PI*(i+.5)/12,r=shaft(y)+.012,c=Math.cos(a),s=-Math.sin(a),w=.085
    const p=(u,v)=>[cx+r*c-u*s,y+v,cz+r*s+u*c]
    b.quad(p(w,-w),p(-w,-w),p(-w,w),p(w,w),0xd9d7bd,S.paint)
  }
  // Cabin on a red soffit: two white parapet bands, a strip of windows.
  wall([[33.9,2.22],[34.5,2.9],[34.95,3.3]],red,S.paint)
  wall([[34.95,3.3],[35.55,3.3]],white,S.paint)
  wall([[35.55,3.27],[35.63,3.27]],dark,S.paint)
  wall([[35.63,3.3],[36.25,3.3]],white,S.paint)
  wall([[36.25,3.2],[38.15,3.2]],glass,S.glass)
  for(const [x,,z] of ring(0,3.22,20))b.bar([x,36.2,z],[x,38.2,z],.035,dark,S.steel,4)
  wall([[38.15,3.32],[38.4,3.32]],white,S.paint)
  wall([[38.4,3.42],[38.5,3.42]],dark,S.paint)
  wall([[38.5,3.42],[38.62,1.5]],dark,S.matte)
  wall([[38.62,1.4],[39.75,1.4]],glass,S.glass)
  for(const [x,,z] of ring(0,1.42,10))b.bar([x,38.6,z],[x,39.8,z],.03,dark,S.steel,4)
  wall([[39.75,1.52],[39.85,1.52]],dark,S.paint)
  disc(39.85,1.52,dark,S.matte)
  b.bar([cx,39.8,cz],[cx,42.2,cz],.035,dark,S.steel,5)
  b.mesh(mat.main,group)
  group.position.set(tower.x-cx,11.295-reliefDrop(tower.x,tower.z),tower.z-cz)
  return group
}
