import { canvas } from '../rendering/geometry.js'
import { label } from '../network/network.js'
import { linePaint } from '../network/line-colors.js'

// The interior display follows stop changes even if the driver skips a station.
export function passengerDisplayText(service,stop){
  const terminal=service?.stops&&stop&&!stop.technical&&stop.index===service.stops.length-1
  return terminal?'Endstation. Bitte aussteigen':stop?label(stop):'Endstation'
}

export function passengerDisplay(service,regional=false) {
  const panel=canvas(1280,regional?360:224,()=>{})
  const g=panel.image.getContext('2d')
  let previous,previousCode,doorState,lastDestination,lastSide
  function update(stop,code,doors,destination=service.destination,platformSide=1){
    if(previous===stop && previousCode===code && doors===doorState && destination===lastDestination && platformSide===lastSide)return
    previous=stop;previousCode=code;doorState=doors
    lastDestination=destination;lastSide=platformSide
    const lineCode=String(code).split(' ')[0]
    const paint=linePaint(lineCode)
    const heading=doors?(platformSide===-1?'Ausstieg links':'Ausstieg rechts'):'Nächster Halt'
    if(regional){
      g.fillStyle='#061728';g.fillRect(0,0,1280,360)
      g.textBaseline='middle'
      g.fillStyle=paint.fill;g.fillRect(12,9,175,89)
      g.fillStyle=paint.ink;g.textAlign='center';g.font='800 79px Inter'
      g.fillText(lineCode,99,51,162)
      g.textAlign='left';g.fillStyle='#efefe7';g.font='600 74px Inter'
      g.fillText(destination||'Stadtbahn',211,52,1034)
      g.fillStyle='#f0ecdd';g.fillRect(12,108,1256,240)
      g.fillStyle='#405568';g.font='650 54px Inter'
      g.fillText(heading,45,156)
      g.fillStyle='#101e2c';g.font='600 147px Barlow'
      g.fillText(passengerDisplayText(service,stop),42,257,1194)
      panel.needsUpdate=true
      return
    }
    g.fillStyle='#061318';g.fillRect(0,0,1280,224)
    g.textBaseline='middle'
    g.fillStyle=paint.fill;g.fillRect(16,14,174,196)
    g.fillStyle=paint.ink;g.textAlign='center';g.font='800 115px Inter'
    g.fillText(lineCode,103,103,151)
    g.textAlign='left';g.fillStyle=doors?'#8fdfbd':'#d9e3ed'
    g.font='640 53px Inter'
    g.fillText(heading,225,44)
    g.fillStyle='#fff3c9';g.font='600 135px Barlow'
    g.fillText(passengerDisplayText(service,stop),221,135,1028)
    panel.needsUpdate=true
  }
  update(service.stops?.[service.first??0],service.id,true)
  return {panel,update}
}
