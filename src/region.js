import {unzlibSync} from 'fflate'
import region from './region-data.json' with {type:'json'}
import forbach from './forbach-town-data.json' with {type:'json'}

// Each 192 m tile is independently compressed. Keep the polygon whole in
// its centroid tile, so vertices may extend beyond the tile on any side.
function decodeTile(data,ix,iz) {
  const tile=data.tiles[ix+','+iz]
  if(!tile)return []
  const binary=atob(tile)
  const compressed=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)compressed[i]=binary.charCodeAt(i)
  const bytes=unzlibSync(compressed)
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const buildings=[]
  let offset=0
  while(offset<view.byteLength){
    const n=view.getUint16(offset,true)
    const height=view.getUint16(offset+2,true)/10
    offset+=4
    // Signed deltas in 5 cm units, starting at the tile origin for each ring.
    const coords=new Array(2*n)
    let x=0,z=0
    for(let i=0;i<coords.length;i+=2){
      x+=view.getInt16(offset,true)
      z+=view.getInt16(offset+2,true)
      coords[i]=x/20
      coords[i+1]=z/20
      offset+=4
    }
    buildings.push([height,coords])
  }
  return buildings
}

export function regionalBuildings(ix,iz) {
  return decodeTile(region,ix,iz)
}

export function forbachTownBuildings(ix,iz) {
  return decodeTile(forbach,ix,iz)
}
