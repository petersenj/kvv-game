import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import {clamp, clampToStart, clamp01, smooth} from '../src/shared/math.js'
import {decodeBase64, inflateBytes} from '../src/shared/packed-data.js'

test('Placement preserves the chosen edge when margins leave no room', () => {
  for (const bound of [clamp, clampToStart]) {
    assert.equal(bound(4, 1, 3), 3)
    assert.equal(bound(2, 1, 3), 2)
    assert.equal(bound(0, 1, 3), 1)
  }
  assert.equal(clamp(2, 3, 1), 1)
  assert.equal(clampToStart(2, 3, 1), 3)
  assert.deepEqual([-1, .25, 2].map(clamp01), [0, .25, 1])
  assert.deepEqual([-1, .25, 2].map(smooth), [0, .15625, 1])
})

test('Survey decoding preserves all byte values, compressed or plain', () => {
  const bytes = Uint8Array.from({length: 256}, (_, index) => index)
  assert.deepEqual(decodeBase64(Buffer.from(bytes).toString('base64')), bytes)
  assert.deepEqual(inflateBytes(deflateSync(bytes).toString('base64')), bytes)
})
