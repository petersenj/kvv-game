import data from '../data/street-rails.json' with {type:'json'}
import {smooth} from '../shared/math.js'

// Streets that carry tram rails, straight from the OSM tags embedded_rails
// and surface, and rails mapped inside a carriageway. See scripts/build-street-rails.py. Paved track is drawn 20 cm
// above the road mesh elsewhere. Here the rails come down to the street.
export const SETT=65536,STREET=131072
export const streetRailDrop=.2
// Rails inside a junction, where the asphalt carries on between the tracks.
export const junctionRails=[]
// The smoothed rails stray up to a metre from a coarsely mapped bend.
const own=1.2
// Across a level crossing the two rails also cover the middle between them.
const pair=2
const RAIL=4,CARRIAGEWAY=8,JUNCTION=16,CROSSING=32,reach=3.45,ramp=24,size=64
export const railRoadArea={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity}
const cells=new Map(),key=(a,b)=>a*65536+b,tile=v=>Math.floor(v/size)
for(const [,kind,...path] of data.ways){
  let x=0,z=0
  for(let i=0;i<path.length;i+=2){
    const u=x+path[i]/data.scale,v=z+path[i+1]/data.scale
    if(i){
      const len=Math.hypot(u-x,v-z)
      const span={x,z,dx:(u-x)/len,dz:(v-z)/len,len,sett:(kind&3)===2,road:!!(kind&CARRIAGEWAY),reach:kind&CROSSING?pair:kind&RAIL?own:reach}
      if(kind&JUNCTION)junctionRails.push(span)
      const margin=reach+ramp,area=railRoadArea
      if(span.road){
        area.minX=Math.min(area.minX,x,u);area.maxX=Math.max(area.maxX,x,u)
        area.minZ=Math.min(area.minZ,z,v);area.maxZ=Math.max(area.maxZ,z,v)
      }
      for(let a=tile(Math.min(x,u)-margin);a<=tile(Math.max(x,u)+margin);a++)
        for(let b=tile(Math.min(z,v)-margin);b<=tile(Math.max(z,v)+margin);b++){
          if(!cells.has(key(a,b)))cells.set(key(a,b),[])
          cells.get(key(a,b)).push(span)
        }
    }
    x=u;z=v
  }
}

// Rails that cars drive on, in the direction of travel.
export const streetRailLanes=(data.lanes||[]).map(([id,speed,...path])=>{
  const points=[]
  for(let i=0,x=0,z=0;i<path.length;i+=2)
    points.push([(x+=path[i])/data.scale,(z+=path[i+1])/data.scale])
  return {id,speed,points}
})

// Marked pedestrian crossings of the roads. The road tiles leave out those
// close to the rails.
export const markedCrossings=(data.crossings||[]).map(([id,kind,x,z])=>
  ({id,zebra:kind===2,x:x/data.scale,z:z/data.scale}))

// The nearest such street, with the distance from the rails it carries.
export function streetNear(x,z){
  const list=cells.get(key(tile(x),tile(z)))
  if(!list)return
  let best,distance=Infinity
  for(const span of list){
    const u=x-span.x,v=z-span.z,t=Math.max(0,Math.min(span.len,u*span.dx+v*span.dz))
    const d=Math.max(0,Math.hypot(u-t*span.dx,v-t*span.dz)-span.reach)
    if(d<distance){distance=d;best=span}
  }
  return best&&{distance,sett:best.sett,dx:best.dx,dz:best.dz}
}
export function streetSurface(x,z){
  const street=streetNear(x,z)
  if(street?.distance===0)return 16|STREET|(street.sett?SETT:0)
}
// Metres the rails lie lower than usual, easing out beyond the street.
export function streetDrop(x,z){
  const street=streetNear(x,z)
  return street&&street.distance<ramp?streetRailDrop*smooth(1-street.distance/ramp):0
}

// Rails inside the carriageway of an ordinary road, parallel to dx, dz.
// `side` is the way over to the rail, positive to the right, and `past` the
// distance to its end for places before or beyond it.
export function railInRoad(x,z,dx,dz,within=7,beyond=0){
  let best
  for(const span of cells.get(key(tile(x),tile(z)))||[]){
    if(!span.road||Math.abs(dx*span.dx+dz*span.dz)<.9)continue
    const u=span.x-x,v=span.z-z
    const t=Math.max(0,Math.min(span.len,-u*span.dx-v*span.dz))
    const a=u+t*span.dx,b=v+t*span.dz
    const side=b*dx-a*dz,past=Math.abs(a*dx+b*dz)
    if(Math.abs(side)>within||past>beyond+.5)continue
    if(!best||past+Math.abs(side)<best.past+Math.abs(best.side))best={side,past}
  }
  return best
}

// Stone streets, paths and squares around the setts, also as mapped.
const AREA=4,stones=new Map(),squares=[]
const names=[,'sett','pavers','gravel']
for(const [,kind,...path] of data.paving||[]){
  const points=[],surface=names[kind&3]
  for(let i=0,x=0,z=0;i<path.length;i+=2)
    points.push([(x+=path[i])/data.scale,(z+=path[i+1])/data.scale])
  if(kind&AREA){
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
    squares.push({surface,points,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)})
  }
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i],len=Math.hypot(u-x,v-z)
    const span={x,z,dx:(u-x)/len,dz:(v-z)/len,len,surface,area:!!(kind&AREA)},margin=25
    for(let a=tile(Math.min(x,u)-margin);a<=tile(Math.max(x,u)+margin);a++)
      for(let b=tile(Math.min(z,v)-margin);b<=tile(Math.max(z,v)+margin);b++){
        if(!stones.has(key(a,b)))stones.set(key(a,b),[])
        stones.get(key(a,b)).push(span)
      }
  }
}
const apart=(span,x,z)=>{
  const u=x-span.x,v=z-span.z,t=Math.max(0,Math.min(span.len,u*span.dx+v*span.dz))
  return Math.hypot(u-t*span.dx,v-t*span.dz)
}
// The mapped surface of a way through x, z in the direction dx, dz.
export function stoneWay(x,z,dx,dz){
  let best,distance=.45
  for(const span of stones.get(key(tile(x),tile(z)))||[]){
    if(span.area||Math.abs(dx*span.dx+dz*span.dz)<.96)continue
    const d=apart(span,x,z)
    if(d<distance){distance=d;best=span.surface}
  }
  return best
}
export const nearStones=(x,z,reach=25)=>
  !!stones.get(key(tile(x),tile(z)))?.some(span=>apart(span,x,z)<reach)
export function squareSurface(x,z){
  return squares.find(({points,x0,x1,z0,z1})=>{
    if(x<x0||x>x1||z<z0||z>z1)return false
    let inside=false
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,b]=points[i],[c,d]=points[j]
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
    }
    return inside
  })?.surface
}
