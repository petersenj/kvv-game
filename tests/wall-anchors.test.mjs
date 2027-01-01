import {test} from 'node:test'
import {execFileSync} from 'node:child_process'

// Run scripts/build-wall-anchors.mjs after a change to tracks, roads or houses.
test('the stored wall anchors and masts match tracks, roads and houses',()=>{
  execFileSync(process.execPath,['scripts/build-wall-anchors.mjs','--check'],{stdio:'pipe'})
})
