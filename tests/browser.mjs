// The default run is strictly offline. --live exercises the same public
// controls against the hosted build, including streamed district changes.
import assert from 'node:assert/strict'
import {mkdtemp, copyFile, rm, readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {engine,launchBrowser,testPage} from '../scripts/browser.mjs'

const live=process.argv.includes('--live')
// Without a group, keep the full journey and all transitions between scenarios.
const group=process.env.KVV_BROWSER_GROUP
const folder=live?null:await mkdtemp(join(tmpdir(),'vbk-offline-'))
const main=live?null:join(folder,'index.html')
const url=live?'https://kvv.tin.codes/':pathToFileURL(main).href
const browser=await launchBrowser()
const shots=process.env.CAPTURES
const failures=[]
const audit=req=>{
  const uri=req.url()
  if(uri===url||/^(data:|blob:)/.test(uri))return
  if(live&&(uri.startsWith(url+'assets/')||uri===url+'icon.svg'))return
  failures.push(uri.slice(0,200))
}
try{
  if(!live)await copyFile('index.html',main)
  if(group!=='touch'){
    const economy=group&&!live&&group!=='start'&&group!=='settings'
    const page=await testPage(browser,{viewport:{width:1366,height:810},offline:!live},economy)
    await desktop(page)
  }
  if(!group||group==='touch')await touch()
  assert.deepEqual(failures,[])
  console.log(engine.name(), 'OK ·',live?'public HTTPS':'isolated local HTML','· origin and runtime checks passed')
}finally{
  await browser.close()
  if(folder)await rm(folder,{recursive:true,force:true})
}

async function desktop(page){
  if(!live)await page.addInitScript(()=>{
    const fillText=CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...args){
      if(this.canvas.width===720&&this.canvas.height===288&&x===685&&y===38)
        window.__driverClock=String(text)
      return fillText.call(this,text,x,y,...args)
    }
  })
  page.on('pageerror',err=>{failures.push(err.message);console.error(err)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-800));failures.push(m.text().slice(-250))}})
  page.on('request',audit)
  const press=k=>page.keyboard.press(k)
  const click=async id=>{
    await page.locator('#'+id).click()
    if(live&&id==='depart')await page.waitForSelector('#loader',{state:'hidden',timeout:90000})
  }
  const value=id=>page.locator('#'+id).textContent()
  const wait=(cb,v)=>page.waitForFunction(cb,v)
  const capture=async name=>{
    if(!shots)return
    await page.waitForTimeout(170)
    await page.screenshot({path:join(shots,name+'.png')})
  }
  await page.goto(url)
  await wait(()=>document.querySelector('#loader').hidden)
  if(!live)assert.deepEqual(await readdir(folder),['index.html'])
  assert.equal(await page.evaluate(()=>navigator.onLine),live)
  assert(await page.evaluate(()=>!window.inspectSimulation))
  assert.equal(await page.locator('#mode').getAttribute('aria-pressed'),'false')
  assert.equal(await value('stop'),'Kronenplatz')
  assert.equal(await value('planStop'),'Durlacher Tor')
  const locations=['Ebertstraße','Bretten Bahnhof','Bretten Stadtmitte','Mühlburger Tor','Durlacher Tor','Kronenplatz']
  const openMenu=async()=>{
    await press('l')
    await page.waitForSelector('#menu[open] [data-quick="0"]')
    assert.equal(await page.locator('[data-quick]').count(),locations.length)
  }
  const quick=async (i,free)=>{
    await openMenu()
    if(free!==undefined)await page.locator('[data-free="'+Number(free)+'"]').click()
    await page.locator('[data-quick="'+i+'"]').click()
    if(live)await page.waitForSelector('#loader',{state:'hidden',timeout:90000})
    await wait(expected=>!document.querySelector('dialog').open && document.querySelector('#stop').textContent===expected,locations[i])
    await capture('quick'+i)
  }
  const scenarios={start,route,siding,starts,points,drive,settings,layout}
  if(group){
    assert(Object.hasOwn(scenarios,group),'Unknown browser group: '+group)
    await scenarios[group]()
  }else{
    for(const run of Object.values(scenarios))await run()
  }
  await page.close()

  async function start(){
    await press('i')
    await page.waitForSelector('#menu[open].schedule')
    assert.equal(await page.locator('.planScroll [aria-current] th').textContent(),'Durlacher Tor')
    assert.equal(await page.locator('.planScroll tbody tr:nth-child(2) th').textContent(),'Kronenplatz')
    await press('i')
    await page.waitForSelector('#menu:not([open])',{state:'attached'})
    await click('driverPlan')
    await click('planResume')
    await press('Escape')
    await page.waitForSelector('#menu[open] #resume')
    if(!live){
      await click('info')
      assert.equal(await page.getAttribute('.project .address','href'),'mailto:tin@tin.codes')
      await click('back')
      await click('report')
      assert.match(await page.inputValue('#reportText'),/Durlacher Tor/)
      await click('back')
    }
    await press('Escape')
    await page.waitForSelector('#menu:not([open])',{state:'attached'})
    await capture('initial')
    assert(await page.isHidden('#sprint'))
    await press('z')
    assert.equal(await page.getAttribute('#sprint','aria-pressed'),'true')
    // setupRoute updates the switch immediately. The next frame hides the schedule.
    await page.locator('#driverPlan').waitFor({state:'hidden'})
    assert.equal(await page.getAttribute('#mode','aria-pressed'),'true')
    assert.equal(await page.getAttribute('#gauge','data-units'),'4')
    await capture('sprint')
    await press('5')
    await capture('sprint-ride')
    await click('sprint')
    assert.equal(await page.getAttribute('#sprint','aria-pressed'),'false')
    assert.equal(await page.getAttribute('#gauge','data-units'),'2')
    await press('g')
    assert.equal(await page.getAttribute('#gauge','data-units'),'1')
    await press('1')
  }

  async function route(){
    await openMenu()
    await capture('netzplan')
    await click('lineSelect')
    await page.locator('[data-line="S4"]').click()
    const s4Destinations=await page.locator('#lineResults button b').allTextContents()
    assert.equal(s4Destinations.length,6)
    assert.ok(s4Destinations.includes('Bretten'))
    assert.ok(s4Destinations.includes('Flehingen'))
    await capture('linien')
    await page.fill('#lineFilter','Bretten')
    assert.match(await value('lineResults'),/Öhringen-Cappel/)
    await press('Escape')
    assert(await page.isHidden('#catalogue'))
    assert(await page.isVisible('#lineSelect'))
    await click('lineSelect')
    await page.fill('#lineFilter','S4')
    await press('Enter')
    assert.equal(await page.inputValue('#from'),'Albtalbahnhof')
    await click('swap')
    assert.equal(await page.inputValue('#to'),'Albtalbahnhof')
    await click('swap')
    await capture('strecke')
    const section=page.locator('#heightProfile canvas')
    await page.locator('.km-section').click()
    await wait(()=>document.querySelector('#heightProfile canvas').hasAttribute('aria-valuenow'))
    await section.focus()
    await press('Home')
    assert.match(await section.getAttribute('aria-valuetext'),/Albtalbahnhof/)
    for(let i=0;i<32&&!/Bretten Bahnhof/.test(await section.getAttribute('aria-valuetext'));i++)await press('ArrowRight')
    assert.match(await section.getAttribute('aria-valuetext'),/Bretten Bahnhof · \+55 m ab Start/)
    await capture('hoehenprofil')
    const stopDistance=Number(await section.getAttribute('aria-valuenow'))
    await press('Shift+ArrowLeft')
    assert.equal(Number(await section.getAttribute('aria-valuenow')),stopDistance-25)
    await press('End')
    assert.match(await section.getAttribute('aria-valuetext'),/Öhringen-Cappel/)
    assert.equal(await section.getAttribute('aria-valuenow'),await section.getAttribute('aria-valuemax'))
    await click('visits')
    assert(await section.isHidden())
    console.log('Interactive route profile and stop selection OK')
    await page.locator('#visitQuery').fill('Brett')
    await press('ArrowDown');await press('Enter')
    assert.equal(await page.locator('#visitQuery').inputValue(),'Bretten Bahnhof')
    assert.deepEqual(await page.locator('#visitTrack option').allTextContents(),['1','2','3'])
    await page.click('#trackPlates [data-track="3"]')
    assert.equal(await page.inputValue('#visitTrack'),'3')
    assert.match(await value('stationBoard'),/Flehingen/)
    assert.match(await value('stationBoard'),/08:21/)
    assert.equal(await page.getAttribute('#trackPlates [data-track="3"]','aria-pressed'),'true')
    await capture('stationswahl')
    await click('depart')
    await wait(()=>document.querySelector('#viewName').textContent==='Überblick')
    assert.equal(await value('stop'),'Bretten Stadtmitte')
    assert.equal(await page.locator('#mode').getAttribute('aria-pressed'),'false')
    await click('walk')
    await wait(()=>document.body.classList.contains('walking'))
    await wait(()=>document.querySelector('#viewName').textContent==='Bahnsteig')
    assert.equal(await value('destination'),'Bretten Bahnhof')
    assert.match(await value('line'),/Gleis 3/)
    assert(await page.locator('#speed').isHidden())
    await page.keyboard.down('w')
    await page.keyboard.down('a')
    await page.waitForTimeout(365)
    await page.keyboard.up('a')
    await page.keyboard.up('w')
    await capture('foot')
    await press('7')
    await wait(()=>document.querySelector('#viewName').textContent==='Überblick')
    assert.equal(await value('kmh'),'0')
    assert.equal(await value('state'),'Türen offen')
    await press('7')
    await click('leaveWalk')
    assert(await page.locator('#controls').isVisible())
    assert.equal(await value('stop'),'Bretten Stadtmitte')
    console.log('Platform walk, train lock, return to selected view OK')
    await press('o')
    await page.locator('#visitQuery').fill('Karlsruhe Hbf')
    await press('Enter')
    assert.equal(await page.locator('#visitQuery').inputValue(),'Hauptbahnhof')
    await click('visits')
    assert(await page.locator('#from').isVisible())
    await press('Escape')
    console.log('Station search, platform choice and return to route planner OK')
  }

  async function siding(){
    await press('o')
    await page.locator('#visitQuery').fill('Bretten Bahnhof')
    await press('Enter')
    await click('railMode')
    assert.deepEqual(await page.locator('#visitTrack option').allTextContents(),['1','2','3','5','6'])
    await page.click('#trackPlates [data-track="5"]')
    await page.selectOption('#visitDirection','1')
    assert.equal(await page.inputValue('#visitTrack'),'5')
    await capture('gleiswahl')
    await click('depart')
    await wait(()=>document.querySelector('#driveMode').textContent==='Gleisfahrt')
    // The mode label changes on click. The first frame supplies the actual
    // eastbound switch at Bretten 5, so never save the old or empty label.
    const expectTurn=target=>wait(label=>!document.querySelector('#junction').hidden &&
      document.querySelector('#pointsTarget').textContent===label,target)
    await expectTurn('Geradeaus')
    assert.equal(await value('kmh'),'0')
    await press('e')
    await expectTurn('Links')
    await press('q')
    await expectTurn('Geradeaus')
    await press('x')
    await press('7')
    await wait(()=>document.body.classList.contains('walking'))
    assert.match(await value('line'),/Gleis 5/)
    await press('7')
    await capture('bretten5')
    await press('g')
    await page.waitForSelector('#menu[open] [data-free="0"][aria-pressed="true"]')
    assert.equal(await page.inputValue('#visitQuery'),'Bretten Bahnhof')
    assert(await page.isEnabled('#depart'))
    await click('depart')
    await wait(()=>document.querySelector('#mode').getAttribute('aria-pressed')==='false')
    console.log('Physical siding start, switch, reversal, boarding and return to line mode OK')
  }

  async function starts(){
    for(let i=0;i<locations.length;i++){
      await quick(i,false)
      if(i===2||i===0)assert.equal(await value('viewName'),'Überblick')
      if(i===2){
        await press('n')
        assert.equal(await value('message'),'Nacht')
        await capture('bretten-nacht')
        await press('n')
        assert.equal(await value('message'),'Tag')
      }
      assert.equal(await page.locator('#mode').getAttribute('aria-pressed'),'false')
      assert(await page.locator('#junction').isHidden())
    }
    console.log('Six direct starts, line mode OK')
  }

  async function points(){
    await quick(1,true)
    const track=async n=>wait(id=>document.querySelector('#pointsTarget').textContent.includes('Gleis '+id),n)
    await track(2)
    await click('pointsInfo')
    assert.equal(await page.locator('#turnoutOptions [aria-pressed=true] b').textContent(),'Gleis 2')
    assert.match(await page.locator('[data-branch="1"] small').textContent(),/rechts · 55 cm/)
    await capture('weichen')
    await press('e')
    assert.equal(await page.locator('.aimed b').textContent(),'Gleis 3')
    assert.match(await page.locator('.aimed small').textContent(),/links · 55 cm/)
    await press('Escape')
    await wait(()=>!document.querySelector('dialog').open)
    await track(2)
    await click('pointsInfo')
    await press('ArrowDown')
    await press('Enter')
    await track(3)
    await press('q');await track(2)
    await press('e');await track(3)
    await press('q');await track(2)
    await click('pointsPrev');await track(1)
    await click('pointsInfo')
    await page.locator('[data-branch="2"]').click()
    await track(3)
    await capture('bretten3')
    await press('g')
    await wait(()=>document.querySelector('#junction').hidden)
    await press('g')
    await press('v')
    await wait(()=>+document.querySelector('#kmh').textContent>2)
    await page.keyboard.down('Space')
    await wait(()=>+document.querySelector('#kmh').textContent===0)
    await page.keyboard.up('Space')
    await press('x')
    await wait(()=>document.querySelector('#destination').textContent!=='Öhringen-Cappel')
    console.log('Bretten 1/2/3, emergency stop and direction OK')
  }

  async function drive(){
    await quick(5,false)
    await press('w')
    assert.equal(await value('kmh'),'0')
    await press('t')
    await wait(()=>document.querySelector('#state').textContent==='Fahrbereit')
    await press('7')
    assert(await page.locator('#walk').isHidden())
    assert(!await page.locator('body.walking').count())
    await page.keyboard.down('w')
    await wait(()=>+document.querySelector('#kmh').textContent>=3)
    await page.keyboard.up('w')
    await page.keyboard.down('s')
    try{
      await page.waitForSelector('#brake.pressed',{state:'attached'})
      console.log('Service brake engaged ·',await value('kmh'),'km/h')
      await page.waitForFunction(()=>document.querySelector('#kmh').textContent==='0',null,
        {timeout:process.env.CI?180_000:30_000})
    }finally{
      await page.keyboard.up('s')
    }
    await press('a');await wait(()=>document.querySelector('#state').textContent==='Autopilot')
    await press('a')
    console.log('Drive, service brake and autopilot OK')
    await cab()
  }

  async function cab(){
    for(const [index,label] of ['Außenansicht','Führerstand','Frontkamera','Verfolger','Fahrgastraum','Überblick'].entries()){
      await press(String(index+1))
      await wait(v=>document.querySelector('#viewName').textContent===v,label)
    }
    await press('2')
    await wait(()=>document.body.classList.contains('in-cab'))
    // Hit the rendered controls in the standard 1366 × 810 driving view.
    // This also catches HUD elements intercepting the controller.
    await page.mouse.move(858,570)
    await wait(()=>document.getElementById('cabTip').textContent.startsWith('Scheibenwischer'))
    await page.mouse.click(858,570)
    await wait(()=>document.getElementById('message').textContent==='Scheibenwischer · Ein')
    await page.mouse.click(858,570)
    await page.mouse.click(858,570)
    await wait(()=>document.getElementById('message').textContent==='Scheibenwischer · Automatik')
    await click('desk')
    await wait(()=>document.body.classList.contains('desk-view'))
    await press('d')
    await wait(()=>!document.body.classList.contains('desk-view'))
    await press('j')
    const dayHour=(await value('displayTime')).slice(0,2)
    await press('n')
    if(!live)await wait(()=>document.querySelector('#displayTime').textContent==='02:00'&&
      /^02:00:/.test(window.__driverClock))
    await capture('nacht')
    await press('j');await press('n')
    if(!live)await wait(hour=>document.querySelector('#displayTime').textContent.startsWith(hour+':')&&
      window.__driverClock?.startsWith(hour+':'),dayHour)
  }

  async function settings(){
    if(group)await quick(5,false)
    await click('pause');await click('guide');await click('credits')
    await page.locator('#menu details summary').click()
    assert(await page.isVisible('#licenseText'))
    assert.match(await value('licenseText'), /^MIT License[\s\S]*SIL Open Font License/)
    await click('back')
    await click('back');await click('settings')
    if(!live){
      await page.locator('#settingPages button').last().click()
      await page.locator('#graphics button').first().click()
      assert.equal(await value('profileName'),'Sparsam')
      await page.selectOption('#gfx-filtering','4')
      assert.equal(await value('profileName'),'Individuell')
      const canvas=await page.locator('#scene').evaluate(c=>c.width+' × '+c.height)
      assert.equal(await value('pixels'),canvas)
      await click('apply')
      await click('pause');await click('settings')
      await page.locator('#settingPages button').last().click()
      assert.equal(await page.inputValue('#gfx-filtering'),'4')
      await page.locator('#graphics button').nth(2).click()
      assert.equal(await value('profileName'),'Hoch')
    }
    await click('apply')
    if(!live){
      await quick(5,true)
      await click('pause');await click('settings')
      await page.fill('#driveTime','22:37')
      await page.fill('#driveLine','s42')
      await page.fill('#driveTarget','<b>Durlach</b>')
      await click('apply')
      await wait(()=>document.querySelector('#displayTime').textContent==='22:37')
      assert.equal(await value('lineId'),'S42')
      assert.equal(await value('destination'),'<b>Durlach</b>')
      await click('pause')
      assert.equal(await value('pauseTarget'),'<b>Durlach</b>')
      assert.equal(await page.locator('#pauseTarget b').count(),0)
      await click('free')
      assert.equal(await value('lineId'),'1')
    }
  }

  async function layout(){
    if(group)await quick(5,false)
    await openMenu()
    if(!live){
      await page.fill('#from','Durlacher Tor');await press('Enter')
      await page.fill('#to','Mühlburger Tor');await press('Enter')
      await click('addVia')
      await page.fill('#via1','Kongresszentrum (U)');await press('Enter')
      await click('addVia')
      await page.fill('#via2','Hauptbahnhof (Vorplatz)');await press('Enter')
      await click('swap')
      assert.equal(await page.inputValue('#via1'),'Hauptbahnhof (Vorplatz)')
      assert.equal(await page.inputValue('#via2'),'Kongresszentrum (U)')
      assert(await page.isEnabled('#depart'))
      await click('depart')
      await openMenu()
      assert.equal(await page.inputValue('#via1'),'Hauptbahnhof (Vorplatz)')
      await page.locator('.removeVia').first().click()
      await page.locator('.removeVia').click()
      await click('lineSelect')
      await page.fill('#lineFilter','2');await press('Enter')
      const chosen=await value('lineSelect'),summary=await value('tripSummary')
      assert.match(summary,/^43 Haltestellen/)
      await click('addVia')
      assert(await page.isDisabled('#depart'))
      await page.locator('.removeVia').click()
      assert.equal(await value('lineSelect'),chosen)
      assert.equal(await value('tripSummary'),summary)
      assert(await page.isEnabled('#depart'))
    }
    await page.locator('#from').fill('Brett')
    await press('ArrowDown');await press('Enter')
    assert.equal(await page.inputValue('#from'),'Bretten Bahnhof')
    const savedGoal=await page.inputValue('#to')
    await page.locator('#to').fill('Blaasdf')
    assert(await page.isDisabled('#depart'))
    await press('Escape')
    assert.equal(await page.inputValue('#to'),savedGoal)
    assert(await page.isVisible('#to'))
    await page.locator('#to').fill('Durlacher Tor')
    assert(await page.locator('#depart').isEnabled())
    await click('swap');await click('depart')
    await wait(()=>document.querySelector('#destination').textContent==='Bretten Bahnhof')
    for(const [width,height] of [[393,852],[844,390],[1024,768]]){
      await page.setViewportSize({width,height})
      await quick(1,true)
      await capture('hud'+width)
      await openMenu()
      await capture('menu'+width)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await press('Escape')
    }
  }
}

async function touch(){
  const phone=await testPage(browser,{viewport:{width:393,height:852},hasTouch:true,offline:!live})
  phone.on('pageerror',err=>failures.push(err.message))
  phone.on('request',audit)
  if(group&&!live&&!shots&&process.env.CI)await phone.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:2}))
  await phone.goto(url)
  await phone.waitForSelector('#loader',{state:'hidden'})
  await stationSearch(phone)
  await narrowScreen(phone)
}

async function stationSearch(phone){
  await phone.tap('#line')
  if(!live){
    await phone.tap('#addVia')
    await phone.fill('#via1','Kongresszentrum (U)')
    await phone.tap('#via1ListItem0')
    await phone.tap('#addVia')
    await phone.fill('#via2','Hauptbahnhof (Vorplatz)')
    await phone.tap('#via2ListItem0')
    assert(await phone.evaluate(()=>{
      const menu=document.querySelector('#menu')
      return menu.scrollWidth<=menu.clientWidth&&menu.scrollHeight<=menu.clientHeight
    }))
  }
  await phone.tap('#lineSelect')
  await phone.tap('[data-line="S4"]')
  await phone.tap('#lineResults button')
  assert.match(await phone.innerText('#lineSelect'),/Öhringen-Cappel/)
  assert.equal(await phone.locator('.viaStop').count(),0)
  assert(await phone.isHidden('#catalogue'))
  await phone.fill('#from','Bretten B')
  await phone.tap('#fromListItem0')
  assert.equal(await phone.inputValue('#from'),'Bretten Bahnhof')
  await phone.tap('#visits')
  await phone.tap('#visitQuery')
  await phone.fill('#visitQuery','Bretten B')
  await phone.tap('#result0')
  assert.equal(await phone.inputValue('#visitQuery'),'Bretten Bahnhof')
  await phone.selectOption('#visitTrack','3')
  assert.equal(await phone.inputValue('#visitTrack'),'3')
  await phone.tap('#depart')
  await phone.tap('#walk')
  await phone.waitForSelector('#walkPad')
  const headers=await phone.evaluate(()=>['line','view','sound','pause'].map(id=>{
    const r=document.getElementById(id).getBoundingClientRect()
    return [r.left,r.right]
  }))
  assert(headers.every(([x,r],i)=>x>=0&&r<=393&&(!i||x>=headers[i-1][1])))
  await phone.tap('#walkPad',{position:{x:51,y:10}})
  assert(await phone.isHidden('#controls'))
  if(shots)await phone.screenshot({path:join(shots,'foot393.png')})
  await phone.tap('#leaveWalk')
  assert(await phone.isVisible('#controls'))
  console.log('Mobile station search, tap, virtual joystick and return OK')
}

async function narrowScreen(phone){
  await phone.tap('#mode')
  await phone.tap('#sprint')
  assert.equal(await phone.getAttribute('#sprint','aria-pressed'),'true')
  await phone.setViewportSize({width:320,height:662})
  const options=await phone.evaluate(()=>{
    const mode=document.getElementById('driveMode').getBoundingClientRect()
    const sprint=document.getElementById('sprint').getBoundingClientRect()
    return mode.height<20&&sprint.right<innerWidth&&sprint.left>mode.right
  })
  assert.ok(options,'Keep both vehicle controls on one line on a narrow phone')
  await phone.tap('#mode')
  assert(await phone.isHidden('#sprint'))
  await phone.tap('#line')
  await phone.tap('#visits')
  await phone.fill('#visitQuery','Langensteinbach Schießhüttenäcker')
  await phone.tap('#result0')
  await phone.tap('#depart')
  await phone.tap('#walk')
  const longName=phone.locator('#destination .sign-text[data-overflow]')
  await longName.waitFor({state:'visible'})
  assert.equal(await longName.textContent(),'Langensteinbach Schießhüttenäcker')
  await phone.emulateMedia({reducedMotion:'reduce'})
  await phone.waitForFunction(()=>!document.querySelector('#destination .sign-text').getAnimations().length)
  if(shots)await phone.screenshot({path:join(shots,'foot320.png')})
  console.log('Narrow controls, long station name and reduced motion OK')
}
