// Run node build.mjs --inspect first. The in-game renderer supplies every pixel.
// For small proofs set PROOF=1. Use CAPTURES to select the output directory.
import {inspectUrl,launchBrowser} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {lines} from '../src/network.js'
const dir=process.env.CAPTURES||'dist/produktbilder'
const proof=!!process.env.PROOF
await mkdir(dir,{recursive:true})
const shots={
  // line, stop, metres from stop, camera, variations in the game's own controls
  '01-durlacher-tor':['1','du',0,0,{zoom:1.04}],
  '02-bahnhofsvorplatz':['2','k89',0,5,{}],
  '03-ueber-bretten':['S4','08215:1551',-1100,5,{zoom:1.16}],
  '04-fuehrerstand':['1','du',-72,1,{hud:true}],
  '05-sprint-320':['S4','08215:1551',340,3,{sprint:true,zoom:1.13}],
  '06-bretten-nacht':['S4','08215:1551',0,5,{night:true,zoom:1.22}],
  '07-schwarzwald':['S8','08216:32191',167,5,{}],
  '08-regen':['2','k89',0,0,{rain:true,night:true}],
  '09-karlsruhe':['2','py',-75,2,{speed:32}],
  '10-u-bahn':['1','eu',-86,1,{speed:30}],
  '11-nachtfahrt':['2','go',-70,1,{night:true,rain:true,hud:true,speed:30}],
  '12-turmberg':['1','k18',0,0,{night:true,rain:true}],
  '13-sprint':['S4','08215:1551',440,3,{sprint:true,hud:true}],
  '14-murgtal':['S8','08216:32191',1129,3,{speed:52}],
  '15-augarten':['2','au',210,3,{speed:35}],
  '16-netz':['S4','08215:1551',-1448,1,{hud:true}],
  '17-marktplatz':['1','ka',0,0,{rain:true}],
  '18-schwarzwald':['S8','08216:32191',1129,1,{speed:38,hud:true}],
  '19-bad-wildbad':['S6','08235:8960',0,5,{night:true,rain:true,zoom:1.24}],
  '20-vorplatz-nacht':['2','k89',0,5,{night:true,rain:true}],
  '21-durlacher-tor-hoch':['1','du',0,0,{portrait:true,pan:-.032,zoom:.8}],
  '22-sprint-hoch':['S4','08215:1551',387,3,{portrait:true,sprint:true,zoom:1.05}],
  '23-bretten-hoch':['S4','08215:1551',-1100,5,{portrait:true,zoom:1.12}],
  '24-bahnhof-hoch':['2','k89',0,5,{portrait:true,zoom:1.04}],
  '25-sprint-rinklingen':['S4','de:08215:1550:1:1',0,0,{sprint:true,zoom:1.06}],
  '26-bretten-bahnhof':['S4','08215:1551',0,5,{zoom:1.06}],
  '27-bretten-bahnhof-hoch':['S4','08215:1551',0,5,{portrait:true,zoom:1.04}],
  '28-sprint-rinklingen-hoch':['S4','de:08215:1550:1:1',0,0,{portrait:true,sprint:true,zoom:.8}],
}
const args=process.argv.slice(2)
const browser=await launchBrowser()
const errors=[]
try{
  const page=await browser.newPage({offline:true,viewport:{width:1920,height:1080},deviceScaleFactor:proof?1:2})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-210))})
  await page.goto(inspectUrl)
  await page.waitForFunction(()=>window.inspectSimulation)
  for(const [name,[id,stop,ds,mode,opts]] of Object.entries(shots)){
    if(args.length&&!args.some(a=>name.startsWith(a)))continue
    const ratio=proof?.5:1
    const width=(opts.portrait?1080:1920)*ratio,height=(opts.portrait?1350:1080)*ratio
    await page.setViewportSize({width,height})
    const meta=await page.evaluate(({line,stop,ds,mode,o})=>{
      const a=window.inspectSimulation
      const r=a.route(line,!!o.rev),index=r.ids.indexOf(stop)
      if(index<0)throw Error('Missing stop '+stop)
      const s=r.stops[index].pos+ds
      let i=r.stops.findLastIndex(st=>st.pos<=s)
      i=Math.max(0,Math.min(i,r.stops.length-2))
      a.start(a.route(line,!!o.rev,i),!!(o.sprint||o.free),mode,!!o.sprint)
      const {world:w,sim}=a
      sim.s=s
      sim.current=ds===0?index:i
      if(ds!==0){sim.doors=0;sim.doorMode='closed';sim.v=(o.speed??(o.sprint?320:52))/3.6}
      sim.rain=!!o.rain;sim.night=!!o.night
      sim.time=o.time??174
      a.camera(mode)
      w.pan=o.pan||0;w.tilt=o.tilt||0;w.zoom=o.zoom||1
      w.quality=window.devicePixelRatio/Math.min(window.devicePixelRatio,1.65,2260/innerWidth)
      w.resize()
      a.lock()
      document.body.classList.toggle('hide-hud',!o.hud)
      a.draw()
      return [sim.here.name,sim.next?.name,w.canvas.width,w.canvas.height]
    },{line:lines.findIndex(l=>l.id===id),stop,ds,mode,o:opts})
    await page.waitForTimeout(100)
    await page.evaluate(()=>window.inspectSimulation.draw())
    await page.screenshot({path:join(dir,name+'.png'),animations:'disabled'})
    if(errors.length)throw Error(errors.join('\n'))
    console.log(name,...meta)
  }
}finally{await browser.close()}
