import {scheduledDepartures,timetableClock,timetableDate} from '../simulation/timetable.js'
import {linePlate} from '../ui/station-search.js'

// Real scheduled departures at this station, independent of the chosen run.
// Do not imply that changing a switch also changes the published timetable.
export function stationBoard(board,id,time){
  const departures=scheduledDepartures(id,{time,limit:4,horizon:180})
  board.replaceChildren()
  board.hidden=!departures.length
  if(!departures.length)return
  const head=document.createElement('p')
  const date=document.createElement('time')
  date.textContent=timetableDate(time).split('-').reverse().join('.')
  head.append('Abfahrten laut Fahrplan',date)
  board.append(head)
  for(const entry of departures){
    const row=document.createElement('div')
    const stamp=document.createElement('time')
    stamp.textContent=timetableClock(time+entry.wait*60)
    const name=document.createElement('span')
    name.textContent=entry.target
    name.title=entry.target
    row.append(stamp,linePlate(entry.line),name)
    if(entry.ref){
      const ref=document.createElement('b')
      ref.textContent='Gl. '+entry.ref
      row.append(ref)
    }
    board.append(row)
  }
}
