// Produce only deployable static assets. Keep the offline build, diagnostic
// tools and provider configuration outside the public directory.
import {build} from 'esbuild'
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {basename, join} from 'node:path'
import {buildGame, bundleOptions, read, styles, template} from './build-common.mjs'
import {writeWebBuild} from './build-output.mjs'
import {districtKey, layers} from '../web/regions.js'
import {starts} from '../web/starts.js'
import {infoPage} from '../web/info.js'

async function buildSurvey(asset) {
  const groups = new Map(), core = {}, districts = {}
  for (const [i, name] of layers.entries()) {
    const data = JSON.parse(await read('src/data/' + name + '.json'))
    for (const [key, value] of Object.entries(data.tiles)) {
      const area = districtKey(...key.split(',').map(Number))
      if (!groups.has(area)) groups.set(area, layers.map(() => ({})))
      groups.get(area)[i][key] = value
    }
    data.tiles = {}
    core[name] = await asset(name, 'json', JSON.stringify(data))
  }
  for (const [id, parts] of groups) {
    districts[id] = await asset('bezirk', 'json', JSON.stringify(parts))
  }
  for (const name of ['roads-data', 'surface-data', 'terrain-data', 'far-ground-data', 'sidetracks-data', 'traffic-data']) {
    core[name] = await asset(name, 'json', await readFile('src/data/' + name + '.json'))
  }
  return {core, districts}
}

// The loader populates the same objects the offline game gets from local JSON.
function webSurvey(core,asset) {
  return {
    name: 'web-survey',
    setup(b) {
      b.onLoad({filter: /\.jpg$/}, async ({path}) => {
        const name = 'boden-' + basename(path, '.jpg').replaceAll('_', '-')
        const {url} = await asset(name, 'jpg', await readFile(path))
        return {loader: 'js', contents: 'export default ' + JSON.stringify(url)}
      })
      b.onLoad({filter: /announcements\.json$/}, async ({path}) => {
        const {url} = await asset('ansagen', 'json', await readFile(path))
        return {loader: 'js', contents: 'export default ' + JSON.stringify(url)}
      })
      b.onLoad({filter: /\.json$/}, ({path}) => {
        const name = basename(path, '.json')
        if (Object.hasOwn(core, name)) {
          return {loader: 'js', contents: 'export default globalThis.__railWeb.data[' + JSON.stringify(name) + ']'}
        }
      })
    }
  }
}

async function generate(out) {
  await mkdir(join(out, 'assets'))
  const write = (name, body) => writeFile(join(out, name), body)
  async function asset(name, ext, body) {
    const hash = createHash('sha256').update(body).digest('hex').slice(0, 20)
    const file = 'assets/' + name + '-' + hash + '.' + ext
    const bytes = Buffer.byteLength(body)
    if (bytes > 25 * 1024 * 1024) throw Error('Zu große Datei ' + file)
    await write(file, body)
    return {url: '/' + file, bytes}
  }

  const {core, districts} = await buildSurvey(asset)
  const js = await buildGame({web: true, plugins: [webSurvey(core,asset)]})
  const game = await asset('spiel', 'js', js)
  const analyticsSite = process.env.KVV_WEB_ANALYTICS_SITE || ''
  if (analyticsSite && !/^[a-f0-9]{32}$/.test(analyticsSite)) {
    throw Error('Ungültige Kennung in KVV_WEB_ANALYTICS_SITE')
  }
  const define = {
    __MANIFEST__: JSON.stringify({core, districts, game}),
    __ANALYTICS_SITE__: JSON.stringify(analyticsSite),
  }
  const loader = await build({...bundleOptions, entryPoints: ['web/boot.js'], define})
  const boot = await asset('einstieg', 'js', loader.outputFiles[0].contents)

  const fonts = {}
  const css = await styles(async (name, bytes) => {
    fonts[name] = await asset(name, 'woff2', bytes)
    return fonts[name].url
  })
  const style = await asset('bahnhof', 'css', css + '\n' + await read('web/start.css'))
  const meta = await read('web/metadata.inc'), loading = await read('web/loading.inc')
  const source = await template()
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
  async function screenshot(key, name) {
    if (!/^\d\d-[a-z0-9-]+$/.test(key)) throw Error('Ungültige Spielaufnahme ' + key)
    return (await asset(name, 'jpg', await readFile('web/captures/' + key + '.jpg'))).url
  }
  for (const start of starts) {
    const cover = await screenshot(start.wide, start.image)
    if (start.path === 'hbf') {
      const css = (await read('web/info.css')).replace('inter.woff2', fonts.inter.url).replace('barlow.woff2', fonts.barlow.url)
      const style = await asset('info', 'css', css)
      await write('info.html', infoPage({cover, alt: start.alt, style: style.url}))
    }
    const portrait = await screenshot(start.tall, start.image + '-hoch')
    const values = {...start, cover, portrait, width: 1600, height: 900, font: fonts.barlow.url, game: game.url, style: style.url}
    const fill = markup => markup.replace(/\{(\w+)\}/g, (_, name) => {
      if (values[name] == null) throw Error('Kein Wert für ' + name)
      return escape(values[name])
    })
    const html = source
      .replace(/<title>.*?<\/title>/, () => fill('<title>{title}</title>'))
      .replace('<style>/*styles*/</style>', () => fill(meta))
      .replace(/<div id="loader">.*?<\/div>/, () => fill(loading))
      .replace('<script>/*bundle*/</script>', '<script src="' + boot.url + '"></script>')
    if (!html.includes('id="rail-reading"') || html.includes('/*bundle*/') || html.includes('/*styles*/')) {
      throw Error('HTML-Vorlage prüfen')
    }
    await write((start.path || 'index') + '.html', html)
  }
  await copyFile('web/icon.svg', join(out, 'icon.svg'))
  await copyFile('web/_headers', join(out, '_headers'))
  const sum = items => Object.values(items).reduce((n, a) => n + a.bytes, 0)
  console.log(Object.keys(districts).length + ' Bezirke · ' + sum(districts) + ' Byte regional · ' + (sum(core) + game.bytes) + ' Byte Grunddaten und Spiel')
}

const dir = await writeWebBuild(generate, process.argv[2])
console.log('Webfassung in ' + dir)
