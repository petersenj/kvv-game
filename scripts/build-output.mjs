import {lstat, mkdir, mkdtemp, readdir, rename, rm, writeFile} from 'node:fs/promises'
import {basename, dirname, join, resolve} from 'node:path'
import {starts} from '../web/starts.js'

export const inspectFile = 'dist/inspect/index.html'

// A reload while the watcher builds must see a complete HTML file.
export async function writePage(file, html) {
  const parent = dirname(file)
  await mkdir(parent, {recursive: true})
  const temp = await mkdtemp(join(parent, '.' + basename(file) + '-'))
  try {
    await writeFile(join(temp, 'page'), html)
    await rename(join(temp, 'page'), file)
  } finally {
    await rm(temp, {recursive: true, force: true})
  }
}

const pages = new Set(['_headers', 'icon.svg', 'info.html', ...starts.map(s => (s.path || 'index') + '.html')])
const asset = /^[a-z0-9-]+-[a-f0-9]{20}\.(js|css|json|jpg|woff2)$/

// Never recursively replace arbitrary directories or follow a linked output.
async function previousBuild(dir) {
  const stat = await lstat(dir).catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!stat) return false
  if (!stat.isDirectory()) throw Error('Kein Ausgabeordner · ' + dir)
  const entries = await readdir(dir, {withFileTypes: true})
  let hasGame = false
  for (const entry of entries) {
    if (entry.isFile() && pages.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.name !== 'assets' || !entry.isDirectory()) throw Error('Fremde Datei · ' + path)
    for (const item of await readdir(path, {withFileTypes: true})) {
      if (!item.isFile() || !asset.test(item.name)) throw Error('Fremde Datei · ' + join(path, item.name))
      if (/^spiel-[a-f0-9]{20}\.js$/.test(item.name)) hasGame = true
    }
  }
  if (entries.length && !hasGame) throw Error('Kein Simulator-Build · ' + dir)
  return true
}

export async function writeWebBuild(generate, target, base = 'dist') {
  // Explicit release directories remain single-use, even if they look like a build.
  if (target !== undefined) {
    const out = resolve(target)
    await mkdir(out, {recursive: true})
    if ((await readdir(out)).length) throw Error('Das Ausgabeverzeichnis muss leer sein.')
    await generate(out)
    return out
  }

  await mkdir(base, {recursive: true})
  const out = join(base, 'web')
  const temp = await mkdtemp(join(base, '.web-'))
  const next = join(temp, 'site')
  const backup = temp + '-previous'
  try {
    // Keep the staging area private, but give the published directory the
    // same default permissions as a build into an explicit empty folder.
    await mkdir(next)
    await generate(next)
    const replace = await previousBuild(out)
    if (replace) await rename(out, backup)
    try {
      await rename(next, out)
    } catch (error) {
      if (replace) await rename(backup, out)
      throw error
    }
    if (replace) await rm(backup, {recursive: true})
    return out
  } finally {
    await rm(temp, {recursive: true, force: true})
  }
}
