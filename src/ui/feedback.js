import {contact} from './project-info.js'
import {stopTarget} from '../simulation/boarding.js'

export function tripReport(sim, camera, model) {
  const {service, here, next, s} = sim
  const stop = next && Math.abs(sim.remaining) < Math.abs(stopTarget(sim.track, here) - s) ? next : here
  const offset = Math.round(s - stopTarget(sim.track, stop))
  const ref = sim.platformRefAt(stop)
  const location = stop.name + (ref ? ' · Gleis ' + ref : '')
  const distance = offset ? Math.abs(offset) + ' m ' + (offset < 0 ? 'vor' : 'nach') : 'am'
  const mode = service.rail ? 'Gleisfahrt' : sim.free ? 'Freie Fahrt' : 'Linienfahrt'
  return [
    `${service.id} Richtung ${service.destination} · ${mode}`,
    location,
    `Zug ${distance} ${stop.virtual ? 'Wegpunkt' : 'Haltepunkt'}`,
    `${model} · ${camera} · ${Math.round(sim.speed)} km/h`,
    sim.night ? 'Nacht' : 'Tag'
  ].join('\n') + (sim.rain ? ' · Regen' : '')
}

export function mailDraft(text) {
  const body = encodeURIComponent(text.replace(/\r?\n/g, '\r\n'))
  const subject = encodeURIComponent('Stadtbahn Karlsruhe – Fehlermeldung')
  return `mailto:${contact}?subject=${subject}&body=${body}`
}
