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
  if(start===goal){path=returnPath(sim.service.ids,current);goal=path.at(-1);reverse=!reverse}
  let picking='goal'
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
      <div class="endpoint"><label for="from"><small>Start</small></label>${stationField('from','fromList','Start','Start wählen')}</div>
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
  const tripKey=()=>[planning?'custom':current,reverse,...path].join('/')
  function selectedService(){
    const key=tripKey()
    if(key===preparedKey)return prepared
    let ids=path,first=0
    if(preset>=0){
      const full=linePath(lines[preset],reverse)
      const i=full.indexOf(start)
      if(i>=0 && path.every((id,j)=>full[i+j]===id) && full.at(-1)===goal){ids=full;first=i}
    }
    prepared=planning?plannedService(ids):makeService(ids,current,first,reverse)
    preparedKey=key
    return prepared
  }
  function selection(){
    const key=tripKey()+'/'+selectedFree
    const skip=selectedFree?[]:passages(path,planning?null:current)
    return {start,goal,path,skip,profile:path.length>1&&start!==goal?{key,service:selectedService,free:selectedFree}:undefined}
  }
  const picker=mountLines(i=>{
    preset=i
    if(i<0){
      compute();sync()
      $('from').focus()
      return
    }
    const l=lines[i]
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
    }
    picker.update(planning?-1:preset,goal&&name(goal))
    const valid=path.length>1&&start!==goal
    $('depart').disabled=!valid
    const service=valid&&selectedService()
    const length=valid&&service.end-service.stops[service.first].pos
    const selected=selection()
    const line=(text,tag='span')=>Object.assign(document.createElement(tag),{textContent:text})
    $('tripSummary').replaceChildren(...valid?[
      line(path.length-selected.skip.length+' Haltestellen','b'),line(meters(length),'b'),
      line((picking==='goal'?'Ziel':'Start')+' auf der Karte wählen.'+(service.stops.at(-1).loop?' Am Ziel liegt eine Wendeschleife.':''))
    ]:[line('Bitte zwei verschiedene Haltestellen wählen.')])
    $('from').parentElement.classList.toggle('picking',picking==='start')
    $('to').parentElement.classList.toggle('picking',picking==='goal')
    map?.update(selected)
  }
  function compute(){
    planning=true
    if(preset>=0 && start && goal && start!==goal){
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
    path=shortestPath(start,goal)
    preset=-1
    if(path.length>1) current=viaLine(start,path[1]).key
    reverse=false
  }
  function onPick(id){
    if(visit.active){visit.select(id);return}
    if(picking==='start'){start=id;picking='goal'}
    else {goal=id;picking='start'}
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
  $('swap').onclick=()=>{
    ;[start,goal]=[goal,start]
    if(planning)compute()
    else {
      path=returnPath(path,current);reverse=!reverse
      if(path[0]!==start||path.at(-1)!==goal)compute()
    }
    sync()
  }
  $('depart').onclick=()=>{
    if(visit.active){visit.launch();return}
    if(path.length<2)return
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
