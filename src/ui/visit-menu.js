import { $,icon } from './ui.js'
import { stations } from '../network/network.js'
import { railDirections,railChoice } from '../network/rail-drive.js'
import {stationName,departures,boardingChoice} from './visits.js'
import {linePlate,mountStationField,stationField} from './station-search.js'
import {stationBoard} from '../stations/station-board.js'
import {timetableTime} from '../simulation/timetable.js'

export const visitFields=`<div class="visitSearch">
  <label for="visitQuery">Station suchen</label>
  ${stationField('visitQuery','matches','Station suchen')}</div>`

export const visitOptions=`<div class="visitOptions">
  <label><small>Fahrtrichtung</small>
    <span class="directionField"><select id="visitDirection"></select>
      <span id="directionSign" aria-hidden="true"></span>
    </span>
  </label>
  <div id="trackSelect"><small id="trackHeading">Startgleis</small>
    <select id="visitTrack" aria-labelledby="trackHeading"></select>
    <div id="trackPlates" role="group" aria-labelledby="trackHeading"></div>
  </div></div>
  <div id="visitStatus" role="status"></div>
  <div id="boardSpace"><aside id="stationBoard" aria-label="Abfahrten laut KVV-Fahrplan" hidden></aside></div>`

// Selecting a station does not affect the current journey until "In 3D öffnen".
export function visitMenu(api,getMap,restore,free,chooseMode){
  const menu=$('menu'),query=$('visitQuery'),direction=$('visitDirection'),track=$('visitTrack')
  let id,trips,trip,choice,active=false,rail=false,directions=[]
  const onTrack=ref=>{
    track.value=String(ref)
    if(track.value)track.onchange()
  }
  const updateMap=()=>getMap().update({start:id,goal:null,path:[id],
    station:{service:choice.service,selected:choice.selected,refs:choice.refs,onTrack}})
  function signs(refs,selected){
    const sign=$('directionSign')
    const destination=document.createElement('span')
    destination.textContent=rail?'Richtung '+trip.name:direction.selectedOptions[0].textContent.split(' · ').slice(1).join(' · ')
    sign.replaceChildren()
    if(rail)sign.innerHTML=icon('switch')
    else sign.append(linePlate(trip.code))
    sign.append(destination)
    sign.insertAdjacentHTML('beforeend',icon('chevron'))
    direction.title=direction.selectedOptions[0].textContent
    const buttons=$('trackPlates')
    const compact=refs.length>6||refs.some(ref=>String(ref).length>3)
    $('trackSelect').classList.toggle('manyTracks',compact)
    buttons.replaceChildren(...refs.map(ref=>{
      const button=document.createElement('button')
      button.type='button'
      button.textContent=ref
      button.dataset.track=ref
      button.setAttribute('aria-label',ref==='–'?'Ohne Gleisnummer':'Gleis '+ref)
      button.setAttribute('aria-pressed',String(ref===selected))
      if(refs.length===1)button.disabled=true
      button.onclick=()=>{
        if(ref===selected)return
        onTrack(ref)
        Array.from(buttons.children).find(b=>b.dataset.track===ref)?.focus({preventScroll:true})
      }
      return button
    }))
  }
  function refresh(ref){
    trip=trips[+direction.value]
    choice=rail?railChoice(trip,ref,departures(id,api.sim.service.key)[0].key):boardingChoice(trip,ref)
    const {refs,selected}=choice
    track.replaceChildren(...refs.map(r=>new Option(r,r)))
    track.value=selected||''
    track.disabled=refs.length<2
    $('trackSelect').hidden=!refs.length
    signs(refs,selected)
    const station=stations[id]
    const next=!rail&&(free()?trip.ids[trip.first+1]:trip.next)
    const status=$('visitStatus'),hint=document.createElement('span')
    hint.textContent=rail?'Q / E für die nächste Weiche · X zum Wenden im Stand':
      (station.technical?'Betriebshalt · ':id==='k309'?'Sonderhalt · ':'')+'Nächster Halt '+stationName(next)
    status.replaceChildren(hint)
    const data=updateMap()
    if(Number.isFinite(data?.height)){
      const plate=document.createElement('span'),db=data.operator==='DB'
      const length=data.length?' · '+(db?'Nutzlänge ':'Länge ')+data.length.toLocaleString('de-DE')+' m':''
      const label=data.profile?'Höhe am Zug ':'Bahnsteighöhe '
      plate.textContent=label+(data.heights??[data.height]).join(' / ')+' cm'+length
      plate.title=data.source?data.operator+' · '+data.source:data.profile?
        'Höhe an der Einstiegskante · Laserscan des Landes und Stationsdaten':
        db?'DB InfraGO · Stationsausstattung und Infrastrukturregister':'AVG · Ausstattungsmerkmale der Stationen'
      status.append(plate)
      if(data.operator?.startsWith('NVP ')){
        const published=document.createElement('span')
        published.textContent='Stand laut '+data.operator
        status.append(published)
      }
    }
  }
  function select(next){
    hide()
    id=next
    query.value=stationName(id)
    stationBoard($('stationBoard'),id,timetableTime(api.sim))
    directions=railDirections(id)
    $('railMode').hidden=!directions.length
    if(rail&&!directions.length){
      rail=false
      chooseMode(1)
    }
    trips=rail?directions:departures(id,api.sim.service.key)
    direction.replaceChildren(...trips.map(({code,end,next,name},i)=>{
      if(rail)return new Option('Richtung '+name,String(i))
      const duplicate=trips.some((d,j)=>j!==i&&d.code===code&&d.end===end)
      return new Option(code+' · '+stationName(end)+(duplicate?' über '+stationName(next):''),String(i))
    }))
    refresh()
    $('depart').disabled=false
  }
  const hide=mountStationField(query,{
    preview(exact){
      $('depart').disabled=!exact
      if(exact&&exact!==id){
        const value=query.value
        select(exact)
        query.value=value
      }
    },
    pick:select,
    cancel(previous){
      if(previous&&previous!==id)select(previous)
      $('depart').disabled=false
    },
    blur(next){
      if(!active)return
      if(next&&next!==id)select(next)
      query.value=stationName(id)
      $('depart').disabled=false
    }
  })
  direction.onchange=()=>refresh(rail?track.value:undefined)
  track.onchange=()=>refresh(track.value)
  function setRail(value){
    if(!active)return
    if(rail===value){
      if(!rail&&trip?.ids?.[trip.first]===id)refresh(track.value)
      return
    }
    const ref=track.value
    rail=value
    select(id)
    if(rail&&ref)refresh(ref)
  }
  function show(k){
    active=true
    menu.classList.add('visiting')
    $('modalHeading').textContent='Station ansehen'
    $('visits').innerHTML=icon('map')+'Netzplan'
    $('depart').innerHTML='In 3D öffnen '+icon('arrow')
    select(k)
    if(window.matchMedia('(pointer: fine)').matches)query.focus()
  }
  function close(){
    active=false
    if(rail){rail=false;chooseMode(1)}
    $('railMode').hidden=true
    hide()
    menu.classList.remove('visiting')
    $('modalHeading').textContent='Netzplan'
    $('visits').innerHTML=icon('camera')+'Station ansehen'
    $('depart').innerHTML='Fahrt starten '+icon('arrow')
    restore()
  }
  return {get active(){return active},show,close,select,setRail,launch:()=>api.start(choice.service,free(),choice.mode)}
}
