import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'

const fallback = [{date: '2027-01-01', text: 'In Durlach, am Tivoli und an der Europahalle wenden'}]

export function changelogEntries(log) {
  const entries = []
  for (const commit of log.split('\0')) {
    // %s joins the first paragraph. Read only the first line of %B instead.
    const match = /^(\d{4}-\d\d-\d\d)\tSpiel: ([^\r\n]+)/.exec(commit)
    if (!match) continue
    const text = match[2].trim()
    if (!text || entries.some(entry => entry.text === text)) continue
    entries.push({date: match[1], text})
    if (entries.length === 12) break
  }
  return entries.length ? entries : fallback
}

function history() {
  const cwd = new URL('../', import.meta.url)
  // An exported copy may itself live inside an unrelated Git repository.
  if (!existsSync(new URL('.git', cwd))) return null
  const git = (...args) => execFileSync('git', args, {cwd, encoding: 'utf8'})
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') return null
  return git('log', '-z', '--format=%cs%x09%B', '--grep=^Spiel: ', '--no-notes', '--encoding=UTF-8')
}

export function updateChangelog(file, log, check) {
  if (log === null) {
    if (!check) throw Error('Zum Aktualisieren ist die vollständige Git-Historie nötig.')
    console.log('Changelog-Prüfung übersprungen. Die vollständige Git-Historie fehlt.')
    return
  }
  const json = JSON.stringify(changelogEntries(log), null, 2) + '\n'
  if (!check) return writeFileSync(file, json)
  if (!existsSync(file) || readFileSync(file, 'utf8') !== json) {
    throw Error('Bitte npm run changelog ausführen und src/data/changelog.json committen.')
  }
}

if (import.meta.main) {
  updateChangelog(new URL('../src/data/changelog.json', import.meta.url), history(), process.argv.includes('--check'))
}
