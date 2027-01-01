// Sample the 2 m ground survey once every 32 m for the distant landscape.
// Run this again after changing ground-data.json, forbach-ground-data.json
// or one of the local corrections in src/world/terrain/relief.js.
import {readFile,writeFile} from 'node:fs/promises'
import {deflateSync} from 'node:zlib'
import {reliefTile} from '../src/world/terrain/relief.js'

const keys=new Set()
for(const name of ['ground-data','forbach-ground-data']){
  const {tiles}=JSON.parse(await readFile('src/data/'+name+'.json','utf8'))
  for(const key of Object.keys(tiles))keys.add(key)
}
const tiles=[...keys].map(key=>key.split(',').map(Number)).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
// Per tile: x and z, then six by six heights in steps of 25 cm, each as the
// difference to the one before. Low bytes first, then all high bytes.
const values=[]
for(const [x,z] of tiles){
  const grid=reliefTile(x,z)
  let last=0
  values.push(x,z)
  for(let j=0;j<6;j++)for(let i=0;i<6;i++){
    const h=Math.round(grid[(j*97+i)*16]/5)
    values.push(h-last)
    last=h
  }
}
const bytes=Buffer.from([...values.map(v=>v&255),...values.map(v=>v>>8&255)])
const records=deflateSync(bytes,{level:9}).toString('base64')
await writeFile('src/data/far-ground-data.json',JSON.stringify({count:tiles.length,records})+'\n')
console.log(tiles.length+' tiles · '+Math.round(records.length/1024)+' KiB')
