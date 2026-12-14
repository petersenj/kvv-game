import assert from 'node:assert/strict'
import {test} from 'node:test'
import {verifyFiles} from '../scripts/verify-files.mjs'

test('a rollout rechecks only stale pages and preserves the original file list', async () => {
  const files = ['index.html', 'sprint.html', 'icon.svg', 'hbf.html', 'asset.js']
  const calls = new Map(), retries = []
  const errors = await verifyFiles(files, async file => {
    const attempt = (calls.get(file) || 0) + 1
    calls.set(file, attempt)
    if (file === 'index.html' && attempt <= 2) throw Error('old version')
    if (file === 'sprint.html' && attempt === 1) throw Error('not yet available')
  }, (delay, count) => retries.push([delay, count]))
  assert.deepEqual(errors, [])
  assert.deepEqual(retries, [[5, 2], [15, 1]])
  assert.deepEqual(files.map(file => calls.get(file)), [3, 2, 1, 1, 1])
})

test('a persistent mismatch still fails after the final check', async () => {
  const waits = []
  let attempts = 0
  const errors = await verifyFiles(['hbf.html'], () => {
    throw Error('hash mismatch ' + ++attempts)
  }, seconds => waits.push(seconds))
  assert.deepEqual(waits, [5, 15, 30, 60])
  assert.deepEqual(errors, [['hbf.html', 'hash mismatch 5']])
})

test('a manual comparison reports the first mismatch without waiting', async () => {
  let attempts = 0
  const errors = await verifyFiles(['icon.svg'], () => {
    attempts++
    throw Error('unexpected content')
  })
  assert.equal(attempts, 1)
  assert.deepEqual(errors, [['icon.svg', 'unexpected content']])
})
