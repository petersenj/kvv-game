import {pathToFileURL} from 'node:url'
import {chromium, webkit} from 'playwright'
import {presets} from '../src/rendering/graphics.js'
import {inspectFile} from './build-output.mjs'

export const inspectUrl = pathToFileURL(inspectFile).href
export const engine = process.env.WEBKIT ? webkit : chromium

export function launchBrowser() {
  if (engine === webkit) return webkit.launch()
  // Hosted Linux runners have no dedicated GPU. CI=1 also reproduces this locally.
  const angle = process.platform === 'darwin' && !process.env.CI ? 'metal' : 'swiftshader'
  return chromium.launch({args: ['--use-angle=' + angle, '--enable-unsafe-swiftshader']})
}

export async function testPage(browser, options, economy = false) {
  // SwiftShader can spend seconds on a single desktop frame. The simulator
  // caps elapsed time per frame, so expensive frames also slow down braking.
  // Preserve CSS viewports, touch tests and full-resolution captures.
  const lowDensity = process.env.CI && !process.env.CAPTURES && !options.hasTouch && engine === chromium
  const page = await browser.newPage(lowDensity ? {deviceScaleFactor: 0.5, ...options} : options)
  // Use the game's own low-cost preset for interaction tests on SwiftShader.
  // Leave first-run, graphics settings, touch and capture tests untouched.
  if (lowDensity && economy) {
    await page.addInitScript(preset => {
      if (location.protocol === 'about:') return
      if (!localStorage.getItem('kvv.graphics.v1')) localStorage.setItem('kvv.graphics.v1', JSON.stringify(preset))
    }, presets[0])
  }
  // Rendering a new station in software can take longer than Playwright's
  // default timeout on a two-core runner. Keep the same viewports and checks.
  if (process.env.CI) page.setDefaultTimeout(90_000)
  return page
}
