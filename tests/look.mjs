// Build first with node build.mjs --inspect. Arguments are
// line id, stop id, distance after the stop, zero-based camera, pan, tilt, reverse, weather.
import {join} from 'node:path'
import {inspectUrl,launchBrowser} from '../scripts/browser.mjs'
import {lines} from '../src/network/network.js'
const browser=await launchBrowser()
const folder=process.env.CAPTURES||'dist/captures'
const page=await browser.newPage({viewport:{width:Number(process.env.W||1440),height:Number(process.env.H||840)}})
page.on('pageerror',e=>console.log(e))
page.on('console',m=>{if(!m.text().includes('ReadPixels'))console.log(m.text().slice(-1100))})
try{
  await page.goto(inspectUrl)
  await page.waitForFunction(()=>document.querySelector('#loader').hidden,null,{timeout:25000})
  const args=process.argv.slice(2)
  for(const arg of args.length?args:['1,du,0,0']) {
    const [line,id,...numeric]=arg.split(',')
    const [ds=0,mode=0,pan=0,tilt=0,reverse=0,weather=0,zoom=1]=numeric.map(Number)
    const i=lines.findIndex(l=>l.id===line)
    if(i<0)throw Error('Linie fehlt '+line)
    const result=await page.evaluate(({i,line,id,ds,mode,pan,tilt,reverse,weather,zoom})=>{
      const a=window.inspectSimulation
      const r=a.route(i,!!reverse),idx=r.ids.indexOf(id)
      if(idx<0)throw Error(id+' fehlt in '+line)
      a.start(a.route(i,!!reverse,Math.max(0,Math.min(idx+(ds<0?-1:0),r.ids.length-2))),true)
      const {world:w,sim}=a
      sim.s=r.stops[idx].pos+ds
      if(!ds)sim.current=idx
      if(ds!==0){sim.doors=0;sim.doorMode='closed'}
      sim.rain=(weather&1)!==0;sim.night=(weather&2)!==0
      a.camera(mode);w.pan=pan;w.tilt=tilt;w.zoom=zoom
      a.lock()
      a.draw()
      return [sim.here.name,sim.next?.name,Math.round(sim.remaining),w.streets.size,w.renderer.info.memory]
    },{i,line,id,ds,mode,pan,tilt,reverse,weather,zoom})
    console.log(arg,...result)
    await page.waitForTimeout(100)
    const path=join(folder,'vbk-'+arg.replace(/[^\w.,-]/g,'_')+'.png')
    await page.screenshot({path})
    console.log(path)
  }
}finally{await browser.close()}
