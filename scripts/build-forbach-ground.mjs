import {writeFileSync} from 'node:fs'
import {zlibSync} from 'fflate'
import {groundElevation} from '../src/world/terrain/terrain-dem.js'
import {reliefTile} from '../src/world/terrain/relief.js'

// Extend the railway survey using the regional DEM. Match its eastern
// boundary to the existing survey and taper the correction to the west.
const tiles=[[-19,186],[-19,187],[-18,185],[-18,186],[-18,187]]
const n=97,step=2,size=192
const records={}
for(const [ix,iz] of tiles){
  const east=ix===-18?reliefTile(ix+1,iz):null
  if(ix===-18&&!east)throw Error(`Missing adjacent terrain survey at ${ix+1},${iz}`)
  const bytes=new Uint8Array(n*n*2),view=new DataView(bytes.buffer)
  for(let z=0;z<n;z++){
    const worldZ=iz*size+z*step
    const edgeX=(ix+1)*size
    const correction=east
      ? 11.3-east[z*n]*.05-groundElevation(edgeX,worldZ)
      : 0
    for(let x=0;x<n;x++){
      const elevation=groundElevation(ix*size+x*step,worldZ)+correction*x/(n-1)
      view.setInt16(2*(z*n+x),Math.round((11.3-elevation)*20),true)
    }
  }
  records[`${ix},${iz}`]=Buffer.from(zlibSync(bytes)).toString('base64')
}
writeFileSync(new URL('../src/data/forbach-ground-data.json',import.meta.url),
  JSON.stringify({source:'Mapzen Terrain Tiles, EU-DEM, https://registry.opendata.aws/terrain-tiles/; matched to LGL railway ground survey, www.lgl-bw.de, dl-de/by-2-0.',tiles:records})+'\n')
