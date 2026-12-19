// Check exactly the two artifacts that GitHub Actions will retain.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile, readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {starts} from '../web/starts.js'

const root = process.argv[2] || 'dist/web'
const noticeFiles = ['LICENSE', ...['three', 'fflate', '@fontsource-variable/inter', '@fontsource/barlow-condensed']
  .map(name => 'node_modules/' + name + '/LICENSE')]
const notices = await Promise.all(noticeFiles.map(path => readFile(path, 'utf8')))

function checkPage(name, html) {
  for (const token of ['/*styles*/', '/*bundle*/', '<!--licenses-->', 'inspectSimulation']) {
    assert(!html.includes(token), name + ' · ' + token)
  }
  const licenses = html.match(/<script type="text\/plain" id="licenses">([\s\S]*?)<\/script>/)?.[1]
  notices.forEach((notice, i) => assert(licenses?.includes(notice), name + ' · Lizenztext fehlt · ' + noticeFiles[i]))
}

const offline = await readFile('index.html', 'utf8')
checkPage('index.html', offline)
assert(offline.includes('data:font/woff2;base64,'), 'Offline-Schrift fehlt')
assert(!offline.includes('<script src='), 'Externes Skript in der Offlinefassung')

const pages = starts.map(s => (s.path || 'index') + '.html')
const staticFiles = ['icon.svg', '_headers']
const entries = await readdir(root, {withFileTypes: true})
assert.deepEqual(entries.map(e => e.name).sort(), [...pages, ...staticFiles, 'assets', 'info.html'].sort())
for (const e of entries) assert(e.name === 'assets' ? e.isDirectory() : e.isFile(), e.name)
for (const file of staticFiles) {
  assert((await readFile(join(root, file))).equals(await readFile(join('web', file))), file)
}

// Walk the actual references, including the CSS font URLs and the boot manifest.
// This catches missing district files even when no browser test visits the area.
const referenced = new Set()
function references(text) {
  for (const match of text.matchAll(/\/assets\/([a-z0-9.-]+)/g)) referenced.add(match[1])
}
for (const name of pages) {
  const page = await readFile(join(root, name), 'utf8')
  checkPage(name, page)
  assert(page.includes('href="/info"'), name + ' · Link zur Infoseite fehlt')
  references(page)
}
const info = await readFile(join(root, 'info.html'), 'utf8')
assert(info.includes('href="mailto:tin@tin.codes"') && !info.includes('<script'))
references(info)
const dir = join(root, 'assets')
for (const name of referenced) {
  const match = name.match(/-([a-f0-9]{20})\.(js|css|json|jpg|woff2)$/)
  assert(match, 'Unbekannte Datei · ' + name)
  const data = await readFile(join(dir, name))
  assert(data.length > 0 && data.length <= 25 * 1024 * 1024, name)
  assert.equal(createHash('sha256').update(data).digest('hex').slice(0, 20), match[1], name)
  if (match[2] === 'js' || match[2] === 'css') references(data.toString('utf8'))
}
const assets = await readdir(dir, {withFileTypes: true})
assert(assets.every(entry => entry.isFile()), 'Link oder Unterordner in assets/')
assert.deepEqual(assets.map(e => e.name).sort(), [...referenced].sort())
console.log('Offline-HTML ·', pages.length, 'Einstiege ·', assets.length, 'Webdateien mit geprüfter SHA-256-Kennung')
