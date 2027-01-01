import assert from 'node:assert/strict'
import {copyFileSync, mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {changelogEntries, updateChangelog} from '../scripts/changelog.mjs'
import {openChangelog} from '../src/ui/changelog.js'

test('only marked first lines reach the game, once per entry and newest first', () => {
  const log = [
    '2027-01-03\tSpiel: Neue Züge\ninterne Notiz ohne Leerzeile',
    '2027-01-02\tMerge pull request #32\n\nSpiel: Nur im Text',
    '2027-01-02\tSpiel:   ',
    '2027-01-02\tSpiel:Neue Strecke',
    '2027-01-02\tSpiel: Neue Züge',
    '2027-01-01\tSpiel:  Neue Halte  \r\n\r\nDetails'
  ].join('\0')
  assert.deepEqual(changelogEntries(log), [
    {date: '2027-01-03', text: 'Neue Züge'},
    {date: '2027-01-01', text: 'Neue Halte'}
  ])
})

test('the list stops after twelve distinct changes', () => {
  const log = Array.from({length: 15}, (_, i) => `2027-01-01\tSpiel: Linie ${i}`)
  const entries = changelogEntries(log.join('\0'))
  assert.equal(entries.length, 12)
  assert.equal(entries.at(-1).text, 'Linie 11')
})

test('a complete history without marked commits gets a readable fallback', () => {
  const fallback = changelogEntries('2027-01-01\tBuild prüfen')
  assert.match(fallback[0].text, /Durlach/)
})

function temporaryFile(t) {
  const dir = mkdtempSync(join(tmpdir(), 'stadtbahn-changelog-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  return join(dir, 'changelog.json')
}

test('the check detects stale data without overwriting the generated file', t => {
  const file = temporaryFile(t)
  const log = '2027-01-02\tSpiel: Neue Fahrt\n\nDetails'
  assert.throws(() => updateChangelog(file, log, true), /npm run changelog/)
  updateChangelog(file, log, false)
  updateChangelog(file, log, true)
  assert.throws(() => updateChangelog(file, '2027-01-03\tSpiel: Neue Linie', true), /npm run changelog/)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), [{date: '2027-01-02', text: 'Neue Fahrt'}])
})

test('shallow checkouts and source exports keep their bundled changelog', t => {
  const file = temporaryFile(t)
  copyFileSync(new URL('../src/data/changelog.json', import.meta.url), file)
  const json = readFileSync(file, 'utf8')
  const entries = JSON.parse(json)
  assert(entries.length > 0 && entries.length <= 12)
  t.mock.method(console, 'log', () => {})
  updateChangelog(file, null, true)
  assert.throws(() => updateChangelog(file, null, false), /vollständige Git-Historie/)
  assert.equal(readFileSync(file, 'utf8'), json)
})

test('the dialog groups by date, displays literal text and returns to pause', t => {
  const element = tag => ({tag, children: [], append(...items) {this.children.push(...items)}})
  const nodes = {changelog: element('div'), back: element('button')}
  const text = '<img src=x> & </script>'
  globalThis.document = {getElementById: id => nodes[id], createElement: element}
  globalThis.__CHANGELOG__ = [{date: '2027-01-02', text}, {date: '2027-01-02', text: 'Neue Fahrt'}]
  t.after(() => {
    delete globalThis.document
    delete globalThis.__CHANGELOG__
  })
  const pause = t.mock.fn()
  openChangelog((title, html) => {
    assert.equal(title, 'Was ist neu?')
    assert(!html.includes(text))
  }, pause)
  const [day, list] = nodes.changelog.children
  assert.equal(day.textContent, '02.01.2027')
  assert.deepEqual(list.children.map(item => item.textContent), [text, 'Neue Fahrt'])
  nodes.back.onclick()
  assert.equal(pause.mock.callCount(), 1)
})
