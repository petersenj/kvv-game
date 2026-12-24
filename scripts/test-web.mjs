// Static build smoke test. Intercept requests in Playwright for a local
// test without a server. --live tests the deployed custom domain instead.
import {engine,launchBrowser,testPage} from './browser.mjs'
import {createHash} from 'node:crypto'
import {readFile,mkdir} from 'node:fs/promises'
import {join,resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
import {starts} from '../web/starts.js'
const origin='https://kvv.tin.codes'
const analyticsScript='https://static.cloudflareinsights.com/beacon.min.js'
const live=process.argv[2]==='--live'
if(!process.argv[2])throw Error('Ausgabeverzeichnis oder --live angeben')
const root=live?null:resolve(process.argv[2])
const proofs=process.env.CAPTURES
const mobile=!!process.env.MOBILE||process.argv.includes('--mobile')
const group=process.env.KVV_BROWSER_GROUP
assert(!group||['home','bretten','hbf'].includes(group),'Unknown web group: '+group)
const selected=name=>!group||group===name
const retry=!live&&selected('home')&&(!!process.env.RETRY||process.argv.includes('--retry'))
const browser=await launchBrowser()
try{
  const viewport=mobile?{width:402,height:874}:{width:1400,height:840}
  const page=await testPage(browser,{viewport,isMobile:mobile,hasTouch:mobile},group==='home'&&!live)
  if(mobile&&!live&&selected('home'))await page.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:2}))
  const errors=[],requested=[]
  const shot=async label=>{
    if(!proofs)return
    await mkdir(proofs,{recursive:true})
    await page.screenshot({path:join(proofs,label+'.png')})
  }
  page.on('pageerror',err=>{console.error(err.message.slice(0,240));errors.push(err.message.slice(0,240))})
  page.on('console',m=>{
    if(m.type()==='error'&&!(retry&&m.text().includes('Failed to load resource'))){
      errors.push(m.text().slice(-240))
      console.error(errors.at(-1))
    }
  })
  page.on('request',req=>{
    if(req.url().startsWith(origin+'/'))requested.push(req.url().slice(origin.length))
    else {
      const url=new URL(req.url())
      if(req.url()===analyticsScript&&req.method()==='GET')return
      if(url.origin==='https://cloudflareinsights.com'&&/^\/cdn-cgi\/rum\/?$/.test(url.pathname)
         &&['POST','OPTIONS'].includes(req.method()))return
      if(!['blob:','data:'].includes(url.protocol))errors.push('Fremdanfrage '+url.origin+url.pathname)
    }
  })
  if(!live){
    const csp=(await readFile(join(root,'_headers'),'utf8')).match(/Content-Security-Policy: (.*)/)[1]
    let remaining=retry?3:0,offlineDistrict
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url())
      if(url.origin!==origin)return r.abort()
      if(url.pathname.includes('bezirk-')&&!offlineDistrict)offlineDistrict=url.pathname
      if(url.pathname===offlineDistrict&&remaining>0){
        remaining--
        return r.abort()
      }
      if(proofs&&url.pathname.includes('roads-data'))await new Promise(r=>setTimeout(r,1400))
      if(url.pathname.includes('/bezirk-'))await new Promise(r=>setTimeout(r,120))
      const path=join(root,url.pathname==='/'?'index.html':url.pathname+(/^\/[a-z]+$/.test(url.pathname)?'.html':''))
      assert(path.startsWith(root+sep))
      await r.fulfill({path,headers:{'Content-Security-Policy':csp}}).catch(()=>{})
    })
    await page.route(analyticsScript,r=>r.fulfill({contentType:'text/javascript',body:''}))
  }
  const etags=new Map()
  // GET revalidation uses weak comparison. The first compressed response
  // can have the W/ marker, while the 304 sends the bare validator.
  const opaqueTag=tag=>tag.replace(/^W\//,'')
  async function checkScreenshots(path){
    const start=starts.find(s=>'/'+s.path===path)
    assert(start)
    const source=async (name,suffix)=>{
      assert.match(name,/^\d\d-[a-z0-9-]+$/)
      const jpg=await readFile('web/captures/'+name+'.jpg')
      const hash=createHash('sha256').update(jpg).digest('hex').slice(0,20)
      return '/assets/'+start.image+suffix+'-'+hash+'.jpg'
    }
    const wide=await source(start.wide,''),tall=await source(start.tall,'-hoch')
    assert.equal(await page.getAttribute('#rail-art img','src'),wide)
    assert.equal(await page.getAttribute('#rail-art source','srcset'),tall)
    assert.equal(await page.getAttribute('meta[property="og:image"]','content'),origin+wide)
    assert.equal(await page.getAttribute('meta[name="twitter:image"]','content'),origin+wide)
    const img=await page.locator('#rail-art img').evaluate(async el=>{
      await el.decode()
      return [el.currentSrc,el.naturalWidth,el.naturalHeight]
    })
    assert.deepEqual(img,mobile?[origin+tall,1080,1350]:[origin+wide,1600,900])
  }
  const go=async hash=>{
    const start=Date.now()
    const resp=await page.goto(origin+'/'+hash,{waitUntil:'domcontentloaded',timeout:90000})
    const path=new URL(resp.url()).pathname
    // WebKit exposes a real 304 when a different fragment reuses the
    // previous page after successful validation of the cached document.
    if(resp.status()===304){
      assert(live&&etags.has(path))
      const current=await resp.headerValue('etag')
      if(current)assert.equal(opaqueTag(current),opaqueTag(etags.get(path)))
    }else{
      assert.equal(resp.status(),200)
      const etag=await resp.headerValue('etag')
      if(etag)etags.set(path,etag)
    }
    if(proofs){
      await page.waitForTimeout(380)
      await shot(!hash?'ladebild':hash.startsWith('#')?'ladebild-ziel':'ladebild-'+hash)
    }
    await page.waitForFunction(()=>document.querySelector('#loader').hidden||!document.querySelector('#rail-retry').hidden,null,{timeout:120000})
    if(retry&&!hash){
      assert(await page.isVisible('#rail-retry'))
      assert.equal(await page.textContent('#kmh'),'0')
      await shot('wiederholen')
      await page.click('#rail-retry')
      await page.waitForFunction(()=>document.querySelector('#loader').hidden,null,{timeout:90000})
    }
    if(await page.isVisible('#rail-retry'))throw Error(await page.textContent('#loadText'))
    const report=await page.evaluate(()=>({
      next:document.querySelector('#stop').textContent,
      limit:document.querySelector('#limit').textContent,
      camera:document.querySelector('#viewName').textContent,
      canvas:document.querySelector('#scene').width,
      districts:Object.keys(globalThis.__railWeb.data['ground-data'].tiles).length,
      inspect:!!window.inspectSimulation
    }))
    console.log(engine.name(),Date.now()-start+' ms',requested.length,'requests',report)
    assert(report.canvas>300&&report.districts>0&&!report.inspect)
    await checkScreenshots(path)
    return report
  }
  const press=key=>page.keyboard.press(key)
  const wait=()=>page.waitForFunction(()=>document.querySelector('#loader').hidden&&!document.querySelector('dialog').open,null,{timeout:90000})
  const quick=async i=>{
    await press('l')
    await page.click('[data-quick="'+i+'"]')
    await wait()
  }
  if(selected('home')){
    const start=await go('')
    assert.equal(start.next,'Kronenplatz')
    assert.equal(start.limit,'60')
    assert.equal(await page.getAttribute('#mode','aria-pressed'),'false')
    assert(requested.filter(name=>name.includes('bezirk-')).length<50)
    await shot('durlacher-tor')
    assert.equal(await page.getAttribute('#rail-foot a:first-child','href'),'/info')
    await press('Escape')
    assert.equal(await page.getAttribute('#info','href'),'/info')
    assert.equal(await page.getAttribute('#info','target'),'_blank')
    await shot('pause')
    await page.click('#report')
    assert.match(await page.inputValue('#reportText'),/Durlacher Tor/)
    await page.fill('#description','Weiche fehlt')
    await page.fill('#reportText','Gleis 2 & 3?\nÄnderung + #1')
    const draft=new URL(await page.getAttribute('#compose','href'))
    assert.equal(draft.protocol,'mailto:')
    assert.equal(draft.pathname,'tin@tin.codes')
    assert.equal(draft.searchParams.get('body'),'Weiche fehlt\r\n\r\nGleis 2 & 3?\r\nÄnderung + #1')
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
      writeText(text){window.copiedReport=text}
    }}))
    await page.click('#copyReport')
    assert.equal(await page.evaluate(()=>window.copiedReport),'Weiche fehlt\n\nGleis 2 & 3?\nÄnderung + #1')
    await page.click('#back')
    if(mobile&&!live){
      await page.click('#settings')
      assert.ok(await page.isVisible('#picture'))
      assert.equal(await page.textContent('#profileName'),'Sparsam')
      assert.equal(await page.inputValue('#gfx-resolution'),'720')
      await page.click('#graphics button[data-index="1"]')
      await page.click('#apply')
    }else await page.click('#resume')
    if(!mobile){
      await quick(0)
      await shot('vorplatz')
      assert.equal(await page.textContent('#stop'),'Ebertstraße')
      await quick(1)
      assert.equal(await page.textContent('#stop'),'Bretten Bahnhof')
      await press('z')
      assert.equal(await page.getAttribute('#sprint','aria-pressed'),'true')
      await shot('bretten')
      await press('v')
      await page.waitForFunction(()=>Number(document.querySelector('#kmh').textContent)>2,null,{timeout:90000})
      await press('c')
      await shot('fahrt')
      await press('Escape')
      await page.waitForSelector('#menu[open]')
    }
    await page.goto('about:blank')
    const sprint=await go('#linie=S4&start=de:08215:1550:1:1&sprint&kamera=4')
    assert.equal(sprint.next,'Bretten Bahnhof')
    assert.equal(sprint.limit,'100')
    assert.match(await page.getAttribute('#limit','aria-label'),/OpenStreetMap.*100 km\/h/)
    assert.equal(await page.getAttribute('#sprint','aria-pressed'),'true')
    await shot('sprint')
  }
  const entries=[
    ['bretten','sprint','Bretten Bahnhof','sprint'],
    ['bretten','bretten','Bretten Stadtmitte','bretten'],
    ['hbf','hbf','Ebertstraße','hauptbahnhof']
  ]
  for(const [area,path,stop,image] of entries){
    if(!selected(area))continue
    const check=await go(path)
    assert.equal(check.next,stop)
    if(path==='bretten')assert.equal(check.limit,'80')
    if(path==='sprint')assert.equal(check.limit,'100')
    assert.equal(check.camera,path==='sprint'?'Verfolger':'Überblick')
    assert.equal(await page.getAttribute('#sprint','aria-pressed'),String(path==='sprint'))
    assert.equal(await page.getAttribute('link[rel="canonical"]','href'),origin+'/'+path)
    const cover=await page.getAttribute('meta[property="og:image"]','content')
    assert(cover.startsWith(origin+'/assets/'+image+'-'))
    await shot('ziel-'+path)
    if(path==='bretten'){
      await press('Escape')
      await page.click('#report')
      const report=await page.inputValue('#reportText')
      assert.match(report,/S4 Richtung/)
      assert.match(report,/Bretten Bahnhof · Gleis 2/)
      assert.match(report,/Überblick/)
      await shot('bericht')
    }
  }
  if(selected('hbf')){
    const beforeInfo=requested.length
    await page.goto(origin+'/info')
    assert.equal(await page.getAttribute('.address','href'),'mailto:tin@tin.codes')
    assert.equal(await page.getAttribute('nav a','href'),'/')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert(!requested.slice(beforeInfo).some(path=>/\.(js|json)$/.test(path)))
    await shot('info')
  }
  assert.deepEqual(errors,[])
  console.log('OK',live?'öffentlich':'lokal',mobile?'mobil':'Desktop')
}finally{
  await browser.close()
}
