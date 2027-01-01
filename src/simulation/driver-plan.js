import { label } from '../network/network.js'
import { Track } from '../track/track.js'
import { dwell, pastPlatform, stopTarget, stopTolerance } from './boarding.js'
import { countdown, preciseClock, punctuality } from './timetable.js'

const passengerStopSeconds = 10
export const graceSeconds = 4

function runningBudget(track, from, stop, speedCap, start = stopTarget(track, from)) {
  const tunnel = track.route.curves.some(curve => curve.leg === from.index && curve.underground)
  const end = stopTarget(track, stop)
  const scheduled = (end - start) / 14 + (tunnel ? 25 : 17)
  const minimum = track.speeds.runningTime(start, end, speedCap) + 2
  return Math.ceil(Math.max(scheduled, minimum))
}

// Capture the original position and time even if the table is opened later.
// Changing daylight shifts the displayed clock, never these deadlines.
export function planStart(sim) {
  if (sim.free) return null
  if (sim.boardingLoop) {
    const arrival = Math.ceil(sim.time) + runningBudget(sim.track, sim.here, sim.here, sim.maxSpeed, sim.s)
    return {stop: sim.here, pos: sim.s, midway: false, arrival, time: arrival + passengerStopSeconds}
  }
  const midway = sim.v > 0 || pastPlatform(sim.track, sim.here, sim.s)
  const wait = midway || sim.here.technical ? 0 : passengerStopSeconds
  return {stop: sim.here, pos: sim.s, midway, time: Math.ceil(sim.time) + wait}
}

function scheduledWait(stop) {
  if (!stop.technical) return passengerStopSeconds
  return stop.id === 'special:leichtsand-siding' ? Math.ceil(dwell) : 0
}

// Index by service stop so skipped express calls and repeated visits to
// the same platform keep distinct identities.
export function makePlan(sim, start) {
  const {service, maxSpeed} = sim
  const rows = []
  let track = sim.track
  let from = start.stop
  let departure = start.time
  if (!start.midway) rows[from.index] = {stop: from, departure, arrival: start.arrival}

  for (const stop of service.stops.slice(from.index + 1)) {
    if (stop.nonstop) continue
    if (stop.index > track.high) track = new Track(service, null, undefined, from.index)
    const midway = start.midway && from === start.stop
    const arrival = departure + runningBudget(track, from, stop, maxSpeed, midway ? start.pos : undefined)
    departure = arrival + scheduledWait(stop)
    rows[stop.index] = {stop, arrival, departure: stop === service.stops.at(-1) ? null : departure}
    from = stop
  }
  return rows
}

// Shared wording for the timetable button and the cab display.
export function eventStatus(sim, wait = sim.counterWait) {
  const row = sim.scheduledEvent
  if (!row) return null
  const departing = !sim.boardingLoop && row.stop === sim.here && row.departure != null
  const target = departing ? row.departure : row.arrival
  if (departing && wait > 0) {
    // The plan advances only as the train actually waits. Show the earliest
    // possible departure without moving any deadlines ahead of time.
    const release = Math.floor(sim.timetableTime) + wait
    return {
      stop: row.stop, departing, late: false,
      clock: preciseClock(Math.max(target + sim.timetableOffset, release)),
      text: 'Warten ' + countdown(wait)
    }
  }
  const actual = departing ? null : row.actual
  const delay = (actual ?? Math.floor(sim.time)) - target
  return {
    stop: row.stop, departing, late: delay > graceSeconds,
    clock: preciseClock(target + sim.timetableOffset),
    text: actual != null || delay > 0 ? punctuality(delay) : delay === 0 ? 'jetzt' : 'noch ' + countdown(-delay)
  }
}

export function arrivalResult(sim, error) {
  const row = sim.schedule?.[sim.next.index]
  if (row) row.actual = Math.floor(sim.time)
  // Free driving retains the individual leg score without a timetable.
  const delay = row
    ? row.actual - row.arrival
    : Math.round(sim.legTime - runningBudget(sim.track, sim.here, sim.next, sim.maxSpeed))
  const latePenalty = Math.max(0, delay - graceSeconds) * .8
  // Keep the first metre perfect and the original 36-point deduction at the edge.
  const positionPenalty = error <= 1 ? 0
    : 36 * (error - 1) / (stopTolerance(sim.track, sim.next, sim.s, sim.free) - 1)
  const score = Math.max(0, Math.round(100 - positionPenalty - latePenalty - sim.penalty))
  return {name: label(sim.next), error, score, delay, planned: row?.arrival}
}
