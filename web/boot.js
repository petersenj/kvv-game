import {regions} from './regions.js'

// The shell, vehicle and street network are shared across journeys. Only
// this initial set contributes to the progress bar on the loading screen.
const {core,districts,game}=__MANIFEST__
const byId=id=>document.getElementById(id)
const loader=byId('loader'),status=byId('loadText'),retry=byId('rail-retry')
const progress=byId('rail-progress'),percent=byId('rail-percent')
const data={}
let first=true,finished=false,progressValue=-1
function update(n,message){
  if(n!==progressValue){
    progressValue=n
    progress.style.setProperty('--progress',n+'%')
    progress.setAttribute('aria-valuenow',n)
    percent.textContent=n+' %'
  }
  if(message&&status.textContent!==message)status.textContent=message
}
function fail(message,action=()=>location.reload()){
  loader.hidden=false
  retry.hidden=false
  status.textContent=message
  retry.onclick=()=>{
    retry.hidden=true
    action()
  }
}
function show(count,total,again){
  finished=false
  loader.hidden=false
  if(!first)loader.classList.add('rail-resume')
  const n=Math.floor(first?90+9*count/total:99*count/total)
  update(n,first?'Gleise und Gelände':'Strecke wird geladen')
  if(again)fail('Strecke konnte nicht geladen werden.',again)
  else retry.hidden=true
}
function drawn(){
  if(finished)return
  finished=true
  first=false
  update(100)
  loader.hidden=true
}

async function download(asset,onBytes){
  for(let i=0;i<3;i++){
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),30000)
    try{
      const response=await fetch(asset.url,{signal:controller.signal})
      if(!response.ok)throw Error('HTTP '+response.status)
      if(!onBytes||!response.body)return await response.json()
      const reader=response.body.getReader(),raw=new Uint8Array(asset.bytes)
      let n=0
      for(;;){
        const {value,done}=await reader.read()
        if(done)break
        raw.set(value,n)
        onBytes(n+=value.length)
      }
      if(n!==asset.bytes)throw Error('Unvollständige Datei')
      return JSON.parse(new TextDecoder().decode(raw))
    }catch(error){
      if(i===2)throw error
      await new Promise(resolve=>setTimeout(resolve,450*(i+1)))
    }finally{
      clearTimeout(timeout)
    }
  }
}

async function boot(){
  const lengths=Object.values(core).reduce((n,asset)=>n+asset.bytes,0)
  let received=0
  await Promise.all(Object.entries(core).map(async([name,asset])=>{
    let last=0
    data[name]=await download(asset,n=>{
      received+=n-last
      last=n
      update(Math.floor(received*86/lengths))
    })
  }))
  update(87,'Fahrzeug wird vorbereitet')
  const stream=regions(districts,data,download,show,()=>window.dispatchEvent(new Event('rail-district')))
  globalThis.__railWeb=Object.assign(stream,{data,fail,drawn,route:loader.dataset.route})
  const script=document.createElement('script')
  script.src=game.url
  script.onerror=()=>fail('Simulator konnte nicht geladen werden.')
  document.body.append(script)
}
if(__ANALYTICS_SITE__ && location.hostname==='kvv.tin.codes'){
  const beacon=document.createElement('script')
  beacon.type='module'
  beacon.src='https://static.cloudflareinsights.com/beacon.min.js'
  beacon.dataset.cfBeacon=JSON.stringify({token:__ANALYTICS_SITE__})
  document.head.append(beacon)
}

boot().catch(()=>fail('Verbindung unterbrochen. Bitte versuche es erneut.'))
