import { inflateBytes } from '../../shared/packed-data.js'
import { riverBeds } from './river-beds.js'
import { wildbadGround } from './wildbad-ground.js'
import { durlachGround } from '../roads/durlach-underpass.js'
import { poststrasseGround } from '../roads/poststrasse.js'
import survey from '../../data/ground-data.json' with {type:'json'}
import forbach from '../../data/forbach-ground-data.json' with {type:'json'}
import { streetGround } from '../../track/gradients.js'
import { slantedGround } from './slanted-ground.js'

// Signed elevations in the DGM use Karlsruhe's local datum. Each 192 m
// tile has one extra sample along its east and south edges so that both
// neighbours reconstruct exactly the same triangles across a tile seam.
const size=192,n=97,plane=n*n
const catalogue=new Map()
function register(tiles){
  for(const [k,value] of Object.entries(tiles)){
    const [x,z]=k.split(',').map(Number)
    catalogue.set(x*65536+z,value)
  }
}
register(survey.tiles)
if(typeof __WEB__!=='undefined'&&__WEB__)globalThis.__railWeb.registerGround=register
const cache=new Map()
export function hasReliefTile(ix,iz){
  return catalogue.has(ix*65536+iz)||forbach.tiles[ix+','+iz]!==undefined
}

function decodeSurface(bytes){
  const length=bytes.length/2
  if(length%plane!==0||length>plane*3||length<plane)throw Error('Ungültige Geländedaten')
  const grid=new Int16Array(length)
  for(let i=0;i<length;i++)grid[i]=bytes[i]+256*bytes[length+i]
  for(let p=0;p<length;p+=plane){
    for(let i=p;i<p+plane;i+=4*n){
      if(i>p)grid[i]+=grid[i-4*n]
      for(let j=i+4;j<i+n;j+=4)grid[j]+=grid[j-4]
    }
  }
  for(let j=plane;j<length;j++)grid[j]+=grid[j-plane]
  for(let p=0;p<length;p+=plane){
    for(let step=2;step>=1;step>>=1){
      const stride=step*n
      for(let i=p;i<p+plane;i+=2*stride)
        for(let j=i+step;j<i+n;j+=2*step)
          grid[j]+=(grid[j-step]+grid[j+step])>>1
      for(let i=p+stride;i<p+plane;i+=2*stride)
        for(let j=i;j<i+n;j+=step)
          grid[j]+=(grid[j-stride]+grid[j+stride])>>1
    }
  }
  return grid
}

// The terrain below rails in a street lies level with them. Roads and paths
// would otherwise hover above it or sink into it by several centimetres.
// The 5 cm steps of the survey are too coarse for that.
function levelStreets(grid,ix,iz){
  let result=grid
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const street=streetGround(ix*size+2*x,iz*size+2*z)
    // At a slanted crossing only the road rises to the rails, not the ground.
    const crossing=!street&&slantedGround(ix*size+2*x,iz*size+2*z)
    if(crossing){
      // Most squares have a single field for the ground and the roads.
      if(result.length===plane){
        const both=new Float32Array(2*plane)
        both.set(result);both.set(result,plane)
        result=both
      }else if(result===grid)result=Float32Array.from(grid)
      const k=z*n+x+plane
      result[k]+=(crossing.drop/.05-result[k])*crossing.share
    }
    if(!street)continue
    if(result===grid)result=Float32Array.from(grid)
    const i=z*n+x
    // The third field holds bridges above the street. The second follows the
    // underpass below Durlacher Tor, where the street itself stays level.
    const level=Math.abs(street.drop-result[i]*.05)<.6
    for(let k=i;k<Math.min(result.length,2*plane);k+=plane){
      const change=street.drop-result[k]*.05
      if(Math.abs(change)<.6||level&&change<0)result[k]+=change/.05*street.share
    }
  }
  return result
}

export function reliefTile(ix,iz){
  const key=ix*65536+iz,surveyed=catalogue.get(key),raw=surveyed||forbach.tiles[ix+','+iz]
  if(!raw)return null
  let grid=cache.get(key)
  if(!grid){
    const bytes=inflateBytes(raw)
    if(surveyed)grid=decodeSurface(bytes)
    else{
      if(bytes.length!==plane*2)throw Error('Ungültige Forbacher Geländedaten')
      const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
      grid=Int16Array.from({length:plane},(_,i)=>view.getInt16(i*2,true))
    }
    riverBeds(grid,ix,iz)
    if(ix===56&&iz>=145&&iz<=147)wildbadGround(grid,ix,iz,n)
    durlachGround(grid,ix,iz,n)
    poststrasseGround(grid,ix,iz,n)
    if(cache.size>=100)cache.delete(cache.keys().next().value)
    cache.set(key,grid=levelStreets(grid,ix,iz))
  }
  return grid
}

// Interpolate in the same pair of triangles as the visible ground. The
// second field follows the streets, the third the road bridges above.
export function reliefDrop(x,z,onRoad=false){
  let ix=Math.floor(x/size),iz=Math.floor(z/size),grid=reliefTile(ix,iz)
  // The clipped outer edge belongs to the last loaded square as well.
  // At a tile seam an unloaded eastern neighbour must not drop a road,
  // tree or railing hundreds of metres down to the city datum.
  if(!grid){
    const east=x===ix*size,south=z===iz*size
    if(east&&hasReliefTile(ix-1,iz))grid=reliefTile(--ix,iz)
    else if(south&&hasReliefTile(ix,iz-1))grid=reliefTile(ix,--iz)
    else if(east&&south)grid=reliefTile(--ix,--iz)
  }
  if(!grid)return 0
  const u=(x-ix*size)*.5,v=(z-iz*size)*.5
  const j=Math.min(95,Math.floor(u)),k=Math.min(95,Math.floor(v))
  const i=Math.min(grid.length-plane,onRoad===2?2*plane:onRoad?plane:0)+k*n+j,a=u-j,b=v-k
  if(a+b<=1)return (grid[i]*(1-a-b)+grid[i+1]*a+grid[i+n]*b)*.05
  return (grid[i+n+1]*(a+b-1)+grid[i+1]*(1-b)+grid[i+n]*(1-a))*.05
}

export const roadDrop=(x,z)=>reliefDrop(x,z,true)

// Several road bridges have a street running beneath them. Match both
// direction and distance before lifting traffic onto the upper pavement.
const flyovers=new Map()
for(const path of survey.roads){
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[u,v]=path[i],length=Math.hypot(u-x,v-z)
    if(length<.1)continue
    const span=[x,z,(u-x)/length,(v-z)/length,length]
    for(let a=Math.floor((Math.min(x,u)-8)/64);a<=Math.floor((Math.max(x,u)+8)/64);a++)
      for(let b=Math.floor((Math.min(z,v)-8)/64);b<=Math.floor((Math.max(z,v)+8)/64);b++){
        const k=a*65536+b
        if(!flyovers.has(k))flyovers.set(k,[])
        flyovers.get(k).push(span)
      }
  }
}
export function vehicleLayer(x,z,dx,dz){
  const spans=flyovers.get(Math.floor(x/64)*65536+Math.floor(z/64))
  if(spans)for(const [a,b,c,s,len] of spans){
    const u=x-a,v=z-b,t=u*c+v*s
    if(t>=-.8&&t<=len+.8&&Math.abs(u*s-v*c)<5.4&&Math.abs(dx*c+dz*s)>.952)return 2
  }
  return 1
}

// Lower a rigid object about its contact point. Anchoring the whole
// object keeps a tree upright even on a steep bank.
export function lower(batch,first,drop){
  if(!drop)return
  for(let i=first+1;i<batch.p.length;i+=3)batch.p[i]-=drop
}

