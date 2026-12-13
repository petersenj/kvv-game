import assert from 'node:assert/strict'
import {mkdtemp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {writePage, writeWebBuild} from '../scripts/build-output.mjs'

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'stadtbahn build '))
  t.after(() => rm(dir, {recursive: true, force: true}))
  return dir
}

const example = version => async dir => {
  await mkdir(join(dir, 'assets'))
  await writeFile(join(dir, 'index.html'), version)
  await writeFile(join(dir, 'assets', 'spiel-' + version.repeat(20) + '.js'), version)
}

test('rebuilding replaces stale web assets and keeps the separate diagnostic page', async t => {
  const base = await workspace(t)
  const inspect = join(base, 'inspect', 'index.html')
  await writePage(inspect, 'first')
  await writePage(inspect, 'second')
  await writeWebBuild(example('1'), undefined, base)
  const dir = await writeWebBuild(example('2'), undefined, base)
  assert.deepEqual(await readdir(join(dir, 'assets')), ['spiel-' + '2'.repeat(20) + '.js'])
  assert.equal(await readFile(join(dir, 'index.html'), 'utf8'), '2')
  assert.equal(await readFile(inspect, 'utf8'), 'second')
  assert.deepEqual((await readdir(base)).sort(), ['inspect', 'web'])
})

test('a failed build leaves the last working version intact', async t => {
  const base = await workspace(t)
  const dir = await writeWebBuild(example('1'), undefined, base)
  await assert.rejects(writeWebBuild(async stage => {
    await example('2')(stage)
    throw Error('missing image')
  }, undefined, base), /missing image/)
  assert.equal(await readFile(join(dir, 'index.html'), 'utf8'), '1')
  assert.deepEqual(await readdir(base), ['web'])
})

test('explicit release directories must be empty, including after a successful build', async t => {
  const base = await workspace(t)
  const target = join(base, 'public')
  assert.equal(await writeWebBuild(example('1'), target), target)
  await assert.rejects(writeWebBuild(example('2'), target), /leer sein/)
  assert.equal(await readFile(join(target, 'index.html'), 'utf8'), '1')
})

test('a rebuild refuses to remove unrelated files from the default output', async t => {
  const base = await workspace(t)
  const dir = await writeWebBuild(example('1'), undefined, base)
  const file = join(dir, 'assets', 'notes.txt')
  await writeFile(file, 'local')
  await assert.rejects(writeWebBuild(example('2'), undefined, base), /Fremde Datei/)
  assert.equal(await readFile(file, 'utf8'), 'local')
  assert.equal(await readFile(join(dir, 'index.html'), 'utf8'), '1')
})

test('a directory with only a hand-written index is not a managed game build', async t => {
  const base = await workspace(t)
  const file = join(base, 'web', 'index.html')
  await writePage(file, 'local')
  await assert.rejects(writeWebBuild(example('2'), undefined, base), /Kein Simulator-Build/)
  assert.equal(await readFile(file, 'utf8'), 'local')
})
