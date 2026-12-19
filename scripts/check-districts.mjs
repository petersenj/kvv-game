// Compare every survey layer with the offline source. Then exercise the
// streamer's readiness gate at 320 km/h and 8x over both directions.
import {readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {deepStrictEqual,strictEqual,ok} from 'node:assert/strict'
import {layers,districtKey,regions} from '../web/regions.js'
import {lines,route,Track} from '../src/simulation/simulation.js'
if(!process.argv[2])throw Error('Ausgabeverzeichnis angeben')
const dir=join(process.argv[2],'assets')
const names=await readdir(dir)
const districts=names.filter(s=>s.startsWith('bezirk-'))
const contents=layers.map(()=>({})),catalogue={}
const read=async file=>JSON.parse(await readFile(file,'utf8'))
for(const file of districts){
  let area
  for(const [i,entries] of (await read(join(dir,file))).entries()){
    for(const [key,value] of Object.entries(entries)){
      const tile=districtKey(...key.split(',').map(Number))
      area??=tile
      strictEqual(area,tile)
      ok(!contents[i][key],'Doppelte Kachel '+key)
      contents[i][key]=value
    }
  }
  ok(!catalogue[area]&&area)
  catalogue[area]=area
}
for(const [i,n] of layers.entries()){
  const source=await read('src/data/'+n+'.json')
  const meta=await read(join(dir,names.find(s=>s.startsWith(n+'-'))))
  deepStrictEqual({...meta,tiles:contents[i]},source)
  console.log(n,Object.keys(contents[i]).length)
}

const tick=()=>new Promise(resolve=>setImmediate(resolve))
let samples=0,runs=0,loads=0
for(const [i] of lines.entries())for(const reverse of [false,true]){
  const service=route(i,reverse)
  const data=Object.fromEntries(layers.map(name=>[name,{tiles:{}}]))
  const loaded=new Set()
  const stream=regions(catalogue,data,async key=>{
    ok(!loaded.has(key))
    loaded.add(key)
    loads++
    return layers.map(()=>({}))
  },()=>{},()=>{})
  const train={service,v:320/3.6,s:0}
  let first=0
  do{
    const track=train.track=new Track(service,null,undefined,first)
    const end=service.stops[track.high].pos
    // Include every station centre, the largest step possible between
    // frames and a sub-72 m step that exercises the cached position.
    const probes=new Set(service.stops.slice(first,track.high+1).map(s=>s.pos))
    for(let s=service.stops[first].pos;s<end;s+=142){
      probes.add(s)
      if(s+63<end)probes.add(s+63)
    }
    for(const s of [...probes].sort((a,b)=>a-b)){
      train.s=s
      if(!stream.ready(train,8)){
        await tick()
        ok(stream.ready(train,8))
      }
      const {x,z}=track.frame(s)
      for(let u=Math.floor((x-620)/192);u<=Math.floor((x+620)/192);u++)
        for(let v=Math.floor((z-620)/192);v<=Math.floor((z+620)/192);v++){
          const key=districtKey(u,v)
          if(catalogue[key]&&!loaded.has(key))throw Error(service.key+' '+s+' m, '+key)
        }
      samples++
    }
    ok(track.high>first)
    first=track.high
  }while(first<service.stops.length-1)
  runs++
}
console.log({districts:districts.length,runs,samples,loads})
