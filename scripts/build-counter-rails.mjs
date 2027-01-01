// Run after a change to the regional alignments or the platform routing.
// Finding paths through a mainline station can take several frames. Store
// each direction separately so a drive only decodes the nearby segments.
import {writeFile} from 'node:fs/promises'
import {deflateSync} from 'node:zlib'
import {makeService,lines} from '../src/network/network.js'
import {hasRegionalPlatforms} from '../src/stations/regional/regional-platforms-data.js'

const rails={}
for(const line of lines){
  if(line.counter===false)continue
  for(const path of [line.stops,line.back])for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],key=a+'/'+b
    if(rails[key]||!hasRegionalPlatforms({id:a})||!hasRegionalPlatforms({id:b}))continue
    const route=makeService([a,b],line.id)
    if(route.stops.some(s=>s.loop))continue
    const points=route.legs[0].points
    let x=0,z=0
    const deltas=points.flatMap(([u,v])=>{
      const fromX=x,fromZ=z
      x=Math.round(u*100)
      z=Math.round(v*100)
      return [x-fromX,z-fromZ]
    })
    rails[key]=deflateSync(JSON.stringify(deltas),{level:9}).toString('base64')
  }
}
await writeFile(new URL('../src/data/counter-rails.json',import.meta.url),JSON.stringify(rails,null,1)+'\n')
console.log(Object.keys(rails).length,'regional directions')
