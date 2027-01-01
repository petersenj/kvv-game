import {lineCatalogue,mountLines} from './line-picker.js'
import {paintStyle} from '../network/line-colors.js'
import { $,icon,meters } from './ui.js'
import { network, lines, linePath, makeService, plannedService, shortestPath, viaLine, route } from '../network/network.js'
import { returnPath } from '../network/terminal-rails.js'
import {passages} from '../network/calls.js'
import { mountMap } from './map/map.js'
import {stationName as name,departures} from './visits.js'
import {stationField,mountStationField} from './station-search.js'
import {visitMenu,visitFields,visitOptions} from './visit-menu.js'

const quickStarts=[
  ['Bahnhofsvorplatz','2','k89',false,5],
  ['Einfahrt Bretten','S4','de:08215:1550:1:1',false,1],
  ['Bretten Bf','S4','08215:1551',false,5],
  ['Mühlburger Tor','1','k7003',true,2],
  ['Gottesauer Platz','2','go',false,1],
  ['Stadtbahntunnel','1','du',false,0]
]

export function openRouteMenu(api, show, {custom, browse, normal}) {
  const menu=$('menu')
  let map=null
  const sim=api.sim
  let current=sim.service.key,reverse=sim.service.reverse
  let start=sim.here.id, goal=sim.service.ids.at(-1), path=sim.service.ids.slice(sim.current)
  if(sim.service.rail){
    const base=departures(start,current)[0]
    current=base.key;reverse=base.reverse;path=base.ids.slice(base.first);goal=path.at(-1)
  }
  if(start===goal&&path.length===1){path=returnPath(sim.service.ids,current);goal=path.at(-1);reverse=!reverse}
  let picking='goal'
  const vias=[]
  const viaIds=()=>vias.map(row=>row.id)
  const validTrip=()=>path.length>1&&(start!==goal||vias.length>0)&&vias.every(row=>row.id)
  const initial=lines.findIndex(l=>l.id===current)
  const free=normal?false:sim.free
  show('Netzplan',`${visitFields}<div class="planTop">
    <label for="lineSelect"><small>Linie und Richtung</small></label>
    <button id="lineSelect" aria-expanded="false" aria-controls="catalogue"></button>
    <button id="swap" title="Fahrtrichtung tauschen" aria-label="Fahrtrichtung tauschen">${icon('swap')}</button>
    </div>
    <div class="quick"><small>Direkt starten</small><div>${quickStarts.map(([label,code],i)=>`<button data-quick="${i}"><strong style="${paintStyle(code)}">${code}</strong><span>${label}</span></button>`).join('')}</div></div>
    <div id="mapPane"></div>${lineCatalogue}
    <div class="pair">
      <div class="endpoint"><label for="from"><small>Start</small></label>${stationField('from','fromList','Start','Start wählen')}
        <button id="addVia" aria-label="Zwischenhalt hinzufügen">+ Über</button></div>
      <div class="endpoint"><label for="to"><small>Ziel</small></label>${stationField('to','toList','Ziel','Ziel wählen')}</div>
    </div>
    ${visitOptions}<div id="tripSummary" role="status"></div>
    <div class="planFoot"><div class="segments" id="modeSelect"><button data-free="0">Linienfahrt</button><button data-free="1">Freie Fahrt</button><button data-free="2" id="railMode" hidden>Gleisfahrt</button></div>
    <button class="confirm" id="depart">Fahrt starten</button></div>`,true)
  let selectedFree=free,visit
  function chooseMode(f){
    selectedFree=!!f
    document.querySelectorAll('#modeSelect button').forEach(el=>{
      el.setAttribute('aria-pressed',String(+el.dataset.free===+f))
      el.onclick=()=>chooseMode(+el.dataset.free)
    })
    visit?.setRail(f===2)
    if(map&&!visit?.active)sync(false)
  }
  chooseMode(free)
  $('dismiss').insertAdjacentHTML('beforebegin',`<button id="visits">Station ansehen</button>`)
  visit=visitMenu(api,()=>map,sync,()=>selectedFree,chooseMode)
  $('visits').onclick=()=>{
    picker.close()
    if(visit.active)visit.close()
    else visit.show(start||sim.here.id)
  }
  menu.querySelectorAll('[data-quick]').forEach(button=>button.onclick=()=>{
    const [,line,id,back,mode]=quickStarts[+button.dataset.quick]
    const i=lines.findIndex(l=>l.id===line)
    const stops=linePath(lines[i],back)
    api.start(route(i,back,stops.indexOf(id)),selectedFree,mode)
  })
  let planning=custom||!!sim.service.custom
  let preset=planning?-1:initial
  // Both the profile and the start button must use the exact same
  // approach, especially when starting part-way along a scheduled trip.
  let prepared,preparedKey
  const tripKey=()=>[planning?'custom':current,reverse,...viaIds(),'path',...path].join('/')
  function selectedService(){
    const key=tripKey()
    if(key===preparedKey)return prepared
    let ids=path,first=0
    if(preset>=0){
      const full=linePath(lines[preset],reverse)
      const i=full.indexOf(start)
      if(i>=0 && path.every((id,j)=>full[i+j]===id) && full.at(-1)===goal){ids=full;first=i}
    }
    prepared=planning?plannedService(ids,viaIds()):makeService(ids,current,first,reverse)
    preparedKey=key
    return prepared
  }
  function selection(){
    const key=tripKey()+'/'+selectedFree
    const skip=selectedFree?[]:passages(path,planning?null:current).filter(id=>!viaIds().includes(id))
    return {start,goal,path,skip,profile:validTrip()?{key,service:selectedService,free:selectedFree}:undefined}
  }
  const picker=mountLines(i=>{
    preset=i
    if(i<0){
      compute();sync()
      $('from').focus()
      return
    }
    const l=lines[i]
    for(const row of vias.splice(0))row.el.remove()
    picking='goal'
    planning=false
    current=l.id;path=l.stops.slice();start=path[0];goal=path.at(-1);reverse=false
    sync()
  },row=>{
    const trail=row?.stops
    map?.update(trail?{start:trail[0],goal:trail.at(-1),path:trail,skip:selectedFree?[]:passages(trail,row.id),
      profile:{key:row.id+'/false/'+trail.join('/')+'/'+selectedFree,service:()=>route(row.i),free:selectedFree,preview:true}}:selection())
  })
  function sync(refreshInputs=true){
    if(refreshInputs){
      $('from').value=start?name(start):''
      $('to').value=goal?name(goal):''
      for(const row of vias)row.field.value=row.id?name(row.id):''
    }
    picker.update(planning?-1:preset,goal&&name(goal))
    const valid=validTrip()
    $('addVia').disabled=vias.length>=4||vias.some(row=>!row.id)
    $('depart').disabled=!valid
    const service=valid&&selectedService()
    const length=valid&&service.end-service.stops[service.first].pos
    const selected=selection()
    const prompt=(picking==='goal'?'Ziel':picking==='start'?'Start':'Zwischenhalt')+' auf der Karte wählen.'
    const line=(text,tag='span')=>Object.assign(document.createElement(tag),{textContent:text})
    $('tripSummary').replaceChildren(...valid?[
      line(path.length-selected.skip.length+' Haltestellen','b'),line(meters(length),'b'),
      line(prompt+(service.stops.at(-1).loop?' Am Ziel liegt eine Wendeschleife.':''))
    ]:[line(!vias.length?'Bitte zwei verschiedene Haltestellen wählen.':
      !start||!goal||vias.some(row=>!row.id)?prompt:'Kein durchgehender Fahrweg. Bitte Reihenfolge oder Halte ändern.')])
    for(const row of vias)row.el.classList.toggle('picking',picking===row)
    $('from').parentElement.classList.toggle('picking',picking==='start')
    $('to').parentElement.classList.toggle('picking',picking==='goal')
    map?.update(selected)
  }
  function compute(){
    if(vias.some(row=>!row.id))return
    planning=true
    if(!vias.length && preset>=0 && start && goal && start!==goal){
      for(const back of [false,true]){
        const ids=linePath(lines[preset],back)
        const i=ids.indexOf(start),j=ids.indexOf(goal)
        if(i>=0&&j>i){
          reverse=back
          path=ids.slice(i,j+1)
          planning=false
          return
        }
      }
    }
    if(!start||!goal){path=[];return}
    path=shortestPath(start,goal,null,viaIds())
    preset=-1
    if(path.length>1) current=viaLine(start,path[1]).key
    reverse=false
  }
  function onPick(id){
    if(visit.active){visit.select(id);return}
    if(picking==='start'){start=id;picking='goal'}
    else if(picking==='goal'){goal=id;picking='start'}
    else {picking.id=id;picking='goal'}
    compute();sync()
  }
  map=mountMap($('mapPane'),network,{...selection(),onPick})
  for(const field of ['from','to']){
    const el=$(field)
    // Preserve the selected service while a station name is incomplete.
    // Cancelling an edit must restore the same variant and direction.
    let before
    function set(id){
      if(field==='from')start=id
      else goal=id
      if(id&&start&&goal)compute()
      else path=[]
      sync(false)
    }
    mountStationField(el,{
      focus(){
        before={current,reverse,start,goal,path,planning,preset}
        picking=field==='from'?'start':'goal'
        sync(false)
      },
      preview:set,
      pick(id){
        set(id)
        picking=field==='from'?'goal':'start'
        sync(false)
      },
      cancel(){
        ;({current,reverse,start,goal,path,planning,preset}=before)
        sync(false)
      }
    })
  }
  let viaNumber=0
  function addVia(id){
    const key='via'+(++viaNumber),el=document.createElement('div')
    el.className='endpoint viaStop'
    el.innerHTML=`<label for="${key}"><small>Über</small></label>
      ${stationField(key,key+'List','Zwischenhalt','Station wählen')}
      <button class="removeVia" aria-label="Zwischenhalt entfernen">${icon('close')}</button>`
    $('to').parentElement.before(el)
    // An empty field is just an edit. Keep the exact variant, including
    // service-specific detours, until the driver picks a real stop.
    const original=!id&&{current,reverse,start,goal,path,planning,preset,via:viaIds().join('/')}
    const row={el,id,field:$(key)}
    vias.push(row)
    const remove=()=>{
      vias.splice(vias.indexOf(row),1)
      el.remove()
      picking='goal'
      if(original&&start===original.start&&goal===original.goal&&viaIds().join('/')===original.via){
        ;({current,reverse,path,planning,preset}=original)
      }else compute()
      sync()
    }
    el.querySelector('button').onclick=remove
    let before
    const set=value=>{row.id=value;compute();sync(false)}
    mountStationField(row.field,{
      focus(){before=row.id;picking=row;sync(false)},
      preview:set,
      pick(value){picking='goal';set(value)},
      cancel(){if(before)set(before);else remove()}
    })
    if(!id)row.field.focus()
  }
  let at=0
  for(const id of sim.service.via||[]){
    at=sim.service.ids.indexOf(id,at+1)
    if(at>sim.current)addVia(id)
  }
  $('addVia').onclick=()=>addVia()
  $('swap').onclick=()=>{
    ;[start,goal]=[goal,start]
    const reversed=viaIds().reverse()
    vias.forEach((row,i)=>row.id=reversed[i])
    if(planning)compute()
    else {
      path=returnPath(path,current);reverse=!reverse
      if(path[0]!==start||path.at(-1)!==goal)compute()
    }
    sync()
  }
  $('depart').onclick=()=>{
    if(visit.active){visit.launch();return}
    if(!validTrip())return
    api.start(selectedService(),selectedFree)
  }
  sync()
  if(browse){
    visit.show(sim.here.id)
    if(sim.service.rail&&!normal&&!$('railMode').hidden)chooseMode(2)
  }
  return () => {
    map?.destroy()
    map=null
  }
}
