import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('Game modules have no circular static imports', async () => {
  // Use the same resolver as both production builds. Assets cannot import
  // code, so leave large surveys and textures out of this check.
  const entry = 'src/main.js'
  const {metafile} = await build({
    entryPoints: [entry],
    bundle: true,
    packages: 'external',
    external: ['*.json', '*.jpg'],
    metafile: true,
    write: false
  })

  const visited = new Set()
  const stack = []
  function visit(path) {
    const start = stack.indexOf(path)
    if (start >= 0) assert.fail('Import cycle: ' + [...stack.slice(start), path].join(' → '))
    if (visited.has(path)) return
    stack.push(path)
    for (const dependency of metafile.inputs[path].imports) {
      if (!dependency.external && dependency.kind === 'import-statement') visit(dependency.path)
    }
    stack.pop()
    visited.add(path)
  }
  visit(entry)
})
