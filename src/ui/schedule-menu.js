import {graceSeconds} from '../simulation/driver-plan.js'
import {preciseClock,punctuality} from '../simulation/timetable.js'
import {label} from '../network/network.js'
import {paintStyle} from '../network/line-colors.js'
import {$,icon} from './ui.js'

export function openSchedule(api, show, close) {
  const menu=$('menu')
  const {sim}=api,active=sim.scheduledEvent
  if(!active)return
  const clock=time=>time==null?'–':preciseClock(time+sim.timetableOffset)
  const rows=sim.schedule.filter(Boolean).map(row=>{
    const {stop,arrival,departure,actual}=row
    const delay=actual-arrival
    const result=actual==null?'–':clock(actual)+'<strong class="'+(delay > graceSeconds?'late':'early')+'">'+punctuality(delay)+'</strong>'
    return `<tr ${row===active?'aria-current="step"':''}>
      <th scope="row">${label(stop)}${stop.technical?'<small>Betriebshalt</small>':''}</th>
      <td>${clock(arrival)}</td><td>${clock(departure)}</td><td>${result}</td></tr>`
  }).join('')
  show('Fahrplan',`<div class="pauseSummary">
    <strong class="badge" style="${paintStyle(sim.service.id)}">${sim.service.id}</strong>
    <div><b>${sim.service.destination}</b><span>Spielzeit ${clock(sim.time)} · pausiert</span></div></div>
    <div class="planScroll" tabindex="0">
      <table aria-label="Fahrplan der Linienfahrt"><thead><tr><th>Halt</th><th>Ankunft</th><th>Abfahrt</th><th>Ist-Ankunft</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>
    <p>Die Zeiten gelten im Spiel. Für die Ankunft zählt die Türfreigabe. Früh ankommen ist okay. Ab ${graceSeconds + 1} Sekunden Verspätung verlierst du Punkte.</p>
    <button class="confirm" id="planResume">${icon('play')} Weiterfahren</button>`)
  menu.classList.add('schedule')
  const scroll=menu.querySelector('.planScroll'),current=scroll.querySelector('[aria-current]')
  scroll.scrollTop=current.offsetTop-(scroll.clientHeight-current.offsetHeight)/2
  $('planResume').onclick=close
  menu.onkeydown=e=>{
    if(e.code==='KeyI'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      e.stopPropagation()
      close()
    }
  }
}
