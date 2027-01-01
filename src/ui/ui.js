import {eventStatus} from '../simulation/driver-plan.js'
import {linePaint} from '../network/line-colors.js'
import { label } from '../network/network.js'
import {modes} from '../world/world.js'
import {canWalk} from '../simulation/walk.js'
import {hazard} from '../simulation/turn-signals.js'
import {timetableTime,preciseClock,countdown,punctuality} from '../simulation/timetable.js'
const paths={
 info:'M22 12a10 10 0 11-20 0 10 10 0 0120 0ZM12 11v6M12 7v.25',
 schedule:'M4 5h16v15H4zM4 10h16M9 10v10M4 15h16M8 3v4m8-4v4',
 walk:'M15 5a1.65 1.65 0 1 1 0-3.3A1.65 1.65 0 0 1 15 5ZM5 12l1.5-3 5.3-2.2 3.8 4.7L19 13M12 7l-2 7 4 3 1 5M10 14l-2 5-4 2',
 left:'M15 5l-7 7 7 7',
 right:'M9 5l7 7-7 7',
 switch:'M12 21v-7c0-6-4-7-8-10m0 7V4h7M12 15c0-6 4-8 8-11m0 7V4h-7',
 sun:'M17 12a5 5 0 11-10 0 5 5 0 0110 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 moon:'M21 13A9 9 0 0111 3a9 9 0 1010 10Z',
 rain:'M6 16a5 5 0 011-10 7 7 0 0113 3 4 4 0 01-1 7M10 15l-1 4m6-4-1 4m-2 2-.3 1',
 chevron:'M6 9l6 6 6-6',
 camera:'M9 4h6l2 3h3a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2h3ZM16 13a4 4 0 11-8 0 4 4 0 018 0',
 volume:'M11 4 5.5 9H2v6h3.5l5.5 5ZM15 8a6 6 0 010 8M18 5a10 10 0 010 14',
 mute:'M11 4 5.5 9H2v6h3.5l5.5 5ZM16 9l6 6m-6 0 6-6',
 expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
 pause:'M7 5h3v14H7zM15 5h3v14h-3z',
 pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1116 0ZM15 10a3 3 0 11-6 0 3 3 0 016 0Z',
 map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zm7-3v17m6-14v17',
 train:'M12 2C5 2 4 3 4 7v9a3 3 0 003 3h10a3 3 0 003-3V7c0-4-1-5-8-5ZM4 12h16M8 15h.5m7 0h.5M8 19l-3 3m11-3 3 3M5 6h14',
 play:'M6 3l15 9-15 9z',close:'M5 5l14 14M5 19 19 5',
 swap:'M3 7h17l-4-4M21 17H4l4 4',
 arrow:'M4 12h16m-7-7 7 7-7 7',
 clock:'M22 12a10 10 0 11-20 0 10 10 0 0120 0ZM12 6v6l4 3',
 check:'M4 13l5 5L20 6',
 back:'M20 12H4m7-7-7 7 7 7',
 auto:'M3 18a10 10 0 1118 0M12 14l5-6M14 15a2 2 0 11-4 0 2 2 0 014 0Z',
 gear:'M4 6h6m4 0h6M4 12h2m4 0h10M4 18h10m4 0h2M10 4v4m0 2v4m6 2v4',
 reset:'M4 11a8 8 0 11.6 5M4 4v7h7',
 help:'M22 12a10 10 0 11-20 0 10 10 0 0120 0ZM9.1 9a3 3 0 115.1 2.2Q12 12 12 14m0 3v.1'
}
export const $=id=>document.getElementById(id)
export function icon(name){
  return '<svg viewBox="0 0 24 24" fill="'+(['pause','play'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
}
export function initUI(){
  document.querySelectorAll('[data-icon]').forEach(n=>n.outerHTML=icon(n.dataset.icon))
  for(const id of ['destination','pointsTarget','stop'])fitSign($(id))
  $('clock').innerHTML=`<circle cx="40" cy="40" r="39" fill="#fafbf8"/>
    ${Array.from({length:60},(_,i)=>`<path d="M40 4v${i%5?4:11}" stroke="#141716" stroke-width="${i%5?1.18:4.2}" transform="rotate(${i*6} 40 40)"/>`).join('')}
    <path id="hours" d="M40 47V18" stroke="#131517" stroke-width="5.8"/>
    <path id="minutes" d="M40 47V7" stroke="#131517" stroke-width="3.3"/>
    <g id="seconds" fill="#e52b29"><path d="M40 49V12" stroke="#e52b29" stroke-width="1.8"/><circle cx="40" cy="16" r="4.5"/><circle cx="40" cy="40" r="3.45"/></g>`
  gauge(1)
}
const gaugeUnits=sim=>sim.maxSpeed>160||sim.speed>160?4:sim.free||sim.speed>80?2:1
function gauge(units){
  const g=$('gauge')
  g.dataset.units=units
  const lines=Array.from({length:41},(_,i)=>`<path d="M${2+i*5.4} 18v-${i%5?7:13}"/>`).join('')
  g.innerHTML=`<defs><clipPath id="progress"><rect id="fill" x="0" y="0" width="0" height="21"/></clipPath></defs>
  <g stroke="#ffffff72" stroke-width="2">${lines}</g>
  <g clip-path="url(#progress)" stroke="currentColor" stroke-width="3.7">${lines}</g>
  <path id="tick" d="M-4 0H4L0 5Z" fill="#ff6554"/>
  <path id="needle" d="M0 5V19" stroke="currentColor" stroke-width="3.8"/>`
}

function clock(seconds){
  const t=8*3600+12*60+Math.floor(seconds)
  const face=$('clock')
  if(+face.dataset.second===t)return
  face.dataset.second=t
  const turn=v=>'rotate('+v+' 40 40)'
  $('hours').setAttribute('transform',turn((t%43200)/120))
  $('minutes').setAttribute('transform',turn(Math.floor(t/60)%60*6))
  $('seconds').setAttribute('transform',turn(t%60*6))
  const two=n=>String(Math.floor(n)%60).padStart(2,'0')
  write('displayTime',two(t/3600%24)+':'+two(t/60))
}

// The yellow blade indicates the choice the train will take. The
// order of branches here is the same as the Q / E input sequence.
function turnout(junction){
  const el=$('fork'),count=junction.options.length
  const id=count+'-'+junction.index
  if(el.dataset.key===id)return
  el.dataset.key=id
  const branch=(i,color)=>{
    const x=3+(count===1?14:28*i/(count-1))
    return `<path d="M17 34V27C17 17 ${x} 16 ${x} 8V3" stroke="${color}" stroke-width="3" fill="none" stroke-linecap="round"/>`
  }
  el.innerHTML=Array.from({length:count},(_,i)=>branch(i,'#ffffff8f')).join('')+branch(junction.index,'var(--accent)')
}

// A long name has to fit beside a line or platform number. Condense
// a near miss slightly. For longer names, pause at both ends like a
// destination display. ResizeObserver keeps this out of the frame loop.
const signs=new Map()
function fitSign(el){
  const text=document.createElement('span')
  text.className='sign-text'
  text.textContent=el.textContent
  el.replaceChildren(text)
  signs.set(el.id,text)
  const sizes=new ResizeObserver(()=>{
    const available=el.clientWidth,full=text.scrollWidth
    if(!available||!full)return
    const overflow=full-available
    const pan=available/full<.88
    text.toggleAttribute('data-overflow',pan)
    text.style.transform=overflow>1&&!pan?'scaleX('+available/full+')':''
    if(pan){
      text.style.setProperty('--travel',-overflow+'px')
      text.style.setProperty('--duration',Math.max(4.6,overflow/20)+'s')
    }
  })
  sizes.observe(el)
  sizes.observe(text)
}
export function write(id,value){
  const sign=signs.get(id),el=sign||$(id)
  if(el.textContent===String(value))return
  el.textContent=value
  if(sign){
    el.parentElement.title=value
    for(const animation of el.getAnimations())animation.currentTime=0
  }
}
export function setupRoute(sim) {
  gauge(gaugeUnits(sim))
  $('sprint').hidden=!sim.free
  $('sprint').setAttribute('aria-pressed',String(!!sim.service.sprint))
  $('sprint').title=sim.service.sprint?'Zum Linienfahrzeug wechseln (Z)':'Zum Sprint 320 wechseln, 20 m lang, 320 km/h (Z)'
  $('mode').setAttribute('aria-pressed',String(sim.free))
  write('driveMode',sim.service.rail?'Gleisfahrt':'Freie Fahrt')
  $('mode').title=sim.free?'Zur Linienfahrt wechseln (G)':'Freie Fahrt einschalten (G)'
  write('lineId',sim.lineId);write('destination',sim.destination)
  const paint=linePaint(sim.lineId)
  $('lineId').style.background=sim.service.rail?sim.service.color:paint.fill
  $('lineId').style.color=paint.ink
  document.documentElement.style.setProperty('--route',paint.highlight)
  $('lineId').dataset.length=sim.lineId.length
  document.body.classList.toggle('fast',!!sim.service.sprint)
}
function updatePlan(sim,wait){
  const button=$('driverPlan'),event=eventStatus(sim,wait)
  button.hidden=!event
  if(!event)return
  write('planStop',label(event.stop))
  write('planTime',(event.departing?'Abfahrt ':'Ankunft ')+event.clock)
  write('planDelta',event.text)
  button.classList.toggle('late',event.late)
}

export function legProgress(sim,next,remaining) {
  if(!next)return 1
  const distance=sim.boardingLoop?sim.here.loop.length:sim.stopTarget(next)-sim.stopTarget(sim.here)
  return Math.max(0,Math.min(1,1-remaining/Math.max(1,distance)))
}

export function drivingState(sim,input,wait=sim.counterWait){
  if(sim.emergency)return 'Notbremsung'
  if(wait>0)return 'Gegenverkehr'
  if(sim.auto)return 'Autopilot'
  if(sim.doorMode==='open')return sim.partialRelease?'Kurzer Bahnsteig':'Türen offen'
  if(sim.doorMode==='closing')return 'Türen schließen'
  if(sim.doorMode==='opening')return 'Türen öffnen'
  if(sim.missed)return 'Halt verpasst'
  if(sim.inZone)return 'Am Haltepunkt'
  if(sim.cue)return sim.cue
  if(sim.cruise)return 'Dauerfahrt'
  return input.brake?'Bremsen':input.power?'Beschleunigen':sim.speed>.1?'Rollen':'Fahrbereit'
}

export function updateUI(sim,input,mode) {
  const {speed,limit,remaining,next,doorMode,counterWait}=sim
  const units=gaugeUnits(sim)
  if(+$('gauge').dataset.units!==units)gauge(units)
  $('kmh').classList.toggle('triple',speed>=99.5)
  const ratioSpeed=Math.max(0,Math.min(1,speed/(80*units)))
  const limitX=2+216*Math.min(1,limit/(80*units))
  $('tick').setAttribute('transform','translate('+limitX+' 0)')
  $('tick').style.display=limit>80*units?'none':''
  $('needle').setAttribute('transform','translate('+(2+216*ratioSpeed)+' 0)')
  $('fill').setAttribute('width',216*ratioSpeed+2)
  $('speed').classList.toggle('over',speed>limit+1)
  clock(timetableTime(sim))
  updatePlan(sim,counterWait)
  const grade=Math.round(sim.track.grade(sim.s)*1000)
  write('incline',grade?(grade>0?'↗ ':'↘ ')+Math.abs(grade)+' ‰':'')
  // Show 0 only when standstill actions (doors, cab change) are available.
  write('kmh',speed>0?Math.max(1,Math.round(speed)):0)
  const sign=$('limit'),estimated=sim.limitEstimated
  if(sign.textContent!==String(limit)||sign.classList.contains('estimated')!==estimated){
    write('limit',limit)
    sign.classList.toggle('estimated',estimated)
    sign.classList.toggle('threeDigits',limit>=100)
    sign.title=(estimated?'Geschätztes Streckenlimit':'Streckenlimit laut OpenStreetMap')+': '+limit+' km/h'
    sign.setAttribute('aria-label',sign.title)
  }
  const change=sim.nextLimit
  $('advance').hidden=!change
  if(change){
    const lower=change.limit<limit
    $('advance').classList.toggle('lower',lower)
    write('advanceLimit',(lower?'↓ ':'↑ ')+(change.estimated?'≈':'')+change.limit)
    write('advanceIn','in '+meters(Math.max(1,change.start-sim.s)))
  }
  write('viewName',modes[mode])
  $('walk').hidden=mode===6||!canWalk(sim)
  const junction=sim.free && sim.switchInfo
  $('junction').hidden=!junction
  if(junction) {
    turnout(junction)
    write('pointsDistance',meters(junction.distance))
    const platform=junction.kind==='platform'||junction.kind==='bay'
    $('pointsInfo').querySelector('small').textContent=platform?'Gleiswahl':'Weiche'
    write('pointsTarget',platform?junction.title.replace(' Bahnhof','')+', '+junction.target:junction.target)
    $('junction').classList.toggle('imminent',junction.distance<180)
    $('pointsInfo').title='Weiche '+junction.title+': '+junction.options.map(o=>o.name).join(' / ')
  }
  write('state',drivingState(sim,input,counterWait))
  $('status').style.setProperty('--lamp',sim.emergency||sim.missed?'#ff6948':sim.doors||counterWait?'#ffcc32':'#68e0ac')
  const doors=$('doors')
  const active=doorMode==='open'||sim.inZone||sim.missed
  doors.classList.toggle('primary',active)
  doors.querySelector('kbd').textContent=sim.missed?'R':'T'
  doors.lastElementChild.textContent=sim.missed?'Korrigieren':doorMode==='open'?(sim.dwell>0?'Einstieg '+Math.ceil(sim.dwell)+' s':'Türen schließen'):doorMode==='closing'?'Schließen …':doorMode==='opening'?'Öffnen …':'Türen öffnen'
  for(const [id,side] of [['blinkLeft',-1],['blinkRight',1]]){
    $(id).classList.toggle('lit',sim.turnLit===side||sim.turnLit===hazard)
    $(id).setAttribute('aria-pressed',String(sim.turnSignal===side||sim.turnSignal===hazard))
  }
  $('power').classList.toggle('pressed',!!input.power)
  $('brake').classList.toggle('pressed',!!(input.brake||input.emergency))
  write('stop',label(next||sim.here))
  const ref=sim.platformRef
  write('platform',ref?'Gl. '+ref:'')
  $('platform').hidden=!ref
  const title=sim.boardingLoop?'Wendeschleife':next?.virtual?'Fahrweg':next?.technical?'Betriebshalt':next?'Nächster Halt':'Endstation'
  const caption=$('next').querySelector('small')
  if(caption.textContent!==title)caption.textContent=title
  write('meters',next?meters(Math.abs(remaining)):'Ziel')
  const ratio=legProgress(sim,next,remaining)
  const name=d=>{const s=sim.call(d);return s?label(s):''}
  const bar=$('trackline')
  write('fromStop',next?name(0):name(-1))
  write('toStop',name(2))
  write('finalStop',name(3))
  bar.classList.toggle('last',!name(2))
  bar.classList.toggle('end',!name(3))
  const pct=(ratio*100).toFixed(2)+'%'
  if(bar.style.getPropertyValue('--done')!==pct)bar.style.setProperty('--done',pct)
}

export const meters=m=>m>=1000?(m/1000).toFixed(1).replace('.',',')+' km':Math.round(m)+' m'

