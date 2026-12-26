import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tripReport} from '../src/ui/feedback.js'
import {departureRows} from '../src/simulation/timetable.js'
import {Simulation, lines, route} from '../src/simulation/simulation.js'

test('S4 report follows the nearest stop and keeps its track after departure', () => {
  const i = lines.findIndex(line => line.id === 'S4')
  const sim = new Simulation(route(i, false, lines[i].stops.indexOf('08215:1551')))
  const report = () => tripReport(sim, 'Führerstand', 'ET 2010')
  sim.s += 15
  assert.match(report(), /Bretten Bahnhof · Gleis 2\nZug 15 m nach Haltepunkt/)
  sim.s = sim.next.pos - 83
  assert.match(report(), /Bretten Stadtmitte.*\nZug 83 m vor Haltepunkt/)
  sim.s += 90
  assert.match(report(), /Bretten Stadtmitte.*\nZug 7 m nach Haltepunkt/)
})

test('Free driving runs as E and returns to the line of the selected route', () => {
  const i = lines.findIndex(line => line.id === 'S4')
  const sim = new Simulation(route(i, false, lines[i].stops.indexOf('08215:1551')))
  const {service} = sim, {destination} = service, stop = sim.here
  const report = () => tripReport(sim, 'Führerstand', 'ET 2010')
  const own = () => departureRows(sim.service, false, stop, '', sim).find(row => row.own)
  assert.equal(sim.lineId, 'S4')
  sim.setFree(true)
  assert.equal(sim.lineId, 'E')
  assert.equal(sim.service, service)
  assert.ok(report().startsWith(`E Richtung ${destination} · Freie Fahrt`))
  assert.equal(own().line, 'E')
  assert.equal(own().target, destination)
  sim.switch(1)
  assert.equal(sim.lineId, 'E')
  sim.setFree(false)
  assert.equal(sim.lineId, sim.service.id)
  assert.notEqual(sim.lineId, 'E')
  assert.equal(own().line, sim.service.id)
})
