import {pathToFileURL} from 'node:url'
import {chromium, webkit} from 'playwright'
import {inspectFile} from './build-output.mjs'

export const inspectUrl = pathToFileURL(inspectFile).href
export const engine = process.env.WEBKIT ? webkit : chromium

export function launchBrowser() {
  if (engine === webkit) return webkit.launch()
  // Hosted Linux runners have no dedicated GPU. CI=1 also reproduces this locally.
  const angle = process.platform === 'darwin' && !process.env.CI ? 'metal' : 'swiftshader'
  return chromium.launch({args: ['--use-angle=' + angle, '--enable-unsafe-swiftshader']})
}

export async function testPage(browser, options) {
  const page = await browser.newPage(options)
  // Rendering a new station in software can take longer than Playwright's
  // default timeout on a two-core runner. Keep the same viewports and checks.
  if (process.env.CI) page.setDefaultTimeout(90_000)
  return page
}
