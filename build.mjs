import {buildGame, styles, template} from './scripts/build-common.mjs'
import {writePage, inspectFile} from './scripts/build-output.mjs'

const inspect = process.argv.includes('--inspect')
const file = inspect ? inspectFile : 'index.html'
const js = await buildGame({inspect})
const css = await styles((_, bytes) => 'data:font/woff2;base64,' + bytes.toString('base64'))
const html = (await template())
  .replace('/*styles*/', () => css)
  .replace('/*bundle*/', () => js.replaceAll('</script', '<\\/script'))

await writePage(file, html)
console.log(file + ' · ' + (Buffer.byteLength(html) / 1024).toFixed(0) + ' KiB')
