import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tripReport} from '../src/ui/feedback.js'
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
