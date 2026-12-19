// Run node build.mjs --inspect first. Render a real stop on every approach
// selected for inspection. Keep screenshots outside the offline game folder.
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {inspectUrl,launchBrowser} from '../scripts/browser.mjs'
import {lines,network,stations} from '../src/network/network.js'

const folder=process.env.CAPTURES||await mkdtemp(join(tmpdir(),'vbk-stations-'))
const byStop=new Map()
for(const [line,l] of lines.entries())for(const reverse of [false,true]){
  const ids=reverse?l.back:l.stops
  for(const [index,id] of ids.entries()){
    if(process.argv.length>2&&!process.argv.slice(2).includes(id))continue
    const key=process.env.BOTH?id+'_'+Number(reverse):id
    const score=(index===ids.length-1?-3:index===0?-1:0)+(reverse?-.15:0)+(l.id.includes(' ')?-.5:0)
    if((byStop.get(key)?.score??-100)>=score)continue
    byStop.set(key,{line,id,index,reverse,score,key,name:network.stops[id][0]})
  }
}
assert.ok(byStop.size)
const browser=await launchBrowser()
let failures=[],seen=[],samples=0
const views=(process.env.VIEWS||'0,5').split(',').map(Number)
try{
  await mkdir(folder,{recursive:true})
  const page=await browser.newPage({viewport:{width:Number(process.env.W||624),height:Number(process.env.H||351)},offline:true})
  page.on('pageerror',e=>failures.push(e.message))
  page.on('console',m=>{if(m.type()==='error')failures.push(m.text().slice(-380))})
  page.on('request',req=>{if(!/^(file:|data:|blob:)/.test(req.url()))failures.push(req.url().slice(0,100))})
  await page.goto(inspectUrl)
  await page.waitForFunction(()=>window.inspectSimulation)
  for(const item of byStop.values()){
    const results=await page.evaluate(({item,views})=>{
      const a=window.inspectSimulation
      const {line,id,index,reverse}=item
      const service=a.route(line,reverse)
      service.first=Math.min(index,service.stops.length-2)
      a.start(service,false)
      a.lock()
      const {sim,world:w}=a
      sim.s=service.stops[index].pos
      sim.current=index
      if(sim.here.id!==id)throw Error('Different stop '+sim.here.id+' expected '+id)
      if(sim.here.technical){sim.doorMode='closed';sim.doors=0}
      else if(views.includes(6)){sim.doorMode='open';sim.doors=1}
      const gl=w.renderer.getContext()
      const screen=document.createElement('canvas'),g=screen.getContext('2d',{willReadFrequently:true})
      screen.width=w.canvas.width;screen.height=w.canvas.height
      const out=[]
      for(const mode of views){
        a.camera(mode===6&&sim.here.technical?0:mode)
        a.draw()
        if(mode===6&&!sim.here.technical&&!w.walk)throw Error('Missing walk surface '+id+' '+reverse)
        const hall=w.halls.get(index)
        if(!hall?.visible||!hall.children.length)throw Error('Station missing '+id)
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL '+id)
        if(!w.cam.matrixWorld.elements.every(Number.isFinite))throw Error('Bad camera '+id)
        g.drawImage(w.canvas,0,0)
        const pixels=g.getImageData(0,0,screen.width,screen.height).data
        let n=0,value=0,variance=0,yellow=0
        for(let i=0;i<pixels.length;i+=28){
          const l=(pixels[i]+2*pixels[i+1]+pixels[i+2])/4
          value+=l;variance+=l*l;n++
          if(pixels[i]>114&&pixels[i+1]>70&&pixels[i+1]>pixels[i+2]*2.05&&pixels[i]>pixels[i+1]*1.09)yellow++
        }
        const mean=value/n,sigma=Math.sqrt(Math.max(0,variance/n-mean**2))
        if(sigma<3||mean<2||mean>253)throw Error('Blank '+id+' camera '+mode)
        out.push({mode,mean:Math.round(mean),sigma:Math.round(sigma),yellow:Math.round(yellow*1000/n),
          tilt:w.sight?.tilt,scale:w.sight?.scale,faces:w.renderer.info.render.triangles,
          geometries:w.renderer.info.memory.geometries,materials:w.renderer.info.memory.textures,
          image:screen.toDataURL('image/jpeg',.84).split(',')[1]})
      }
      return out
    },{item,views}).catch(error=>{failures.push([item.id,error.message]);return []})
    for(const {image,...info} of results){
      const file=item.key.replaceAll(':','_')+'-'+info.mode+'.jpg'
      if(!process.env.NO_IMAGES)await writeFile(join(folder,file),Buffer.from(image,'base64'))
      seen.push({...item,...info,file})
    }
    if(++samples%30===0)console.log(samples,byStop.size,failures.length,'errors',folder)
    if(failures.length>20)break
  }
  await writeFile(join(folder,'report.json'),JSON.stringify({seen,failures}))
  if(failures.length)console.error(failures.slice(0,10))
  assert.equal(failures.length,0)
  assert.equal(seen.length,byStop.size*views.length)
  if(process.argv.length===2)assert.equal(new Set(seen.map(f=>f.id)).size,Object.keys(stations).length)
  console.log('Offline rendering verified for',byStop.size,'stops/directions in',seen.length,'views at',folder)
}finally{
  await browser.close()
}
