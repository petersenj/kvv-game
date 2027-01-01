// Production HTML and the diagnostic build share their game, CSS and notices.
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import changelog from '../src/data/changelog.json' with {type: 'json'}
import {lines, route} from '../src/network/network.js'

export const read = path => readFile(path, 'utf8')
export const bundleOptions = {
  bundle: true, format: 'iife', target: 'es2021', minify: true,
  write: false, legalComments: 'none'
}

export async function buildGame({web = false, inspect = false, plugins = []} = {}) {
  if (web && inspect) throw Error('Diagnosezugang in der Webfassung')
  // Include platform approaches in the line lengths, once per build.
  const define = {
    __WEB__: String(web),
    __INSPECT__: String(inspect),
    __CHANGELOG__: JSON.stringify(changelog),
    __LINE_METRES__: JSON.stringify(lines.map((_, i) => {
      const trip = route(i)
      return trip.end - trip.stops[0].pos
    }))
  }
  const result = await build({...bundleOptions, loader: {'.jpg':'dataurl'}, define, plugins, entryPoints: ['src/main.js']})
  const js = result.outputFiles[0].text
  if (!inspect && /inspectSimulation|\/Users\/|\/var\/tmp\//.test(js)) {
    throw Error('Entwicklungsdaten in der Spielfassung')
  }
  return js
}

export async function styles(fontUrl) {
  const fonts = {
    inter: '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
    barlow: '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2'
  }
  // Keep the cascade explicit. Both distributions inline the same CSS.
  const sections = [
    'base', 'hud', 'dialogs', 'compact', 'planner',
    'stations', 'switches', 'graphics', 'cab', 'schedule'
  ]
  const files = await Promise.all(sections.map(name => read(`src/styles/${name}.css`)))
  let css = files.join('\n')
  for (const [name, path] of Object.entries(fonts)) {
    const url = await fontUrl(name, await readFile('node_modules/' + path))
    css = css.replace(name + '.woff2', () => url)
  }
  return css
}

export async function template() {
  const modules = ['three', 'fflate', '@fontsource-variable/inter', '@fontsource/barlow-condensed']
  const notices = await Promise.all([read('LICENSE'), ...modules.map(async name =>
    name + '\n\n' + await read('node_modules/' + name + '/LICENSE')
  )])
  const licenses = notices.join('\n\n')
  if (/<\/script/i.test(licenses)) throw Error('Ungültiger Lizenztext für HTML')
  const html = await read('src/template.html')
  for (const token of ['/*styles*/', '/*bundle*/', '<!--licenses-->']) {
    if (html.split(token).length !== 2) throw Error('HTML-Vorlage prüfen · ' + token)
  }
  return html.replace('<!--licenses-->', () => licenses)
}
