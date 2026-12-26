import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = await preview({ preview: { host: '127.0.0.1', port: 4478 } })
const browser = await chromium.launch({ channel: 'chrome', headless: false })
try {
  for (const fallback of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 250))
    })
    page.setDefaultTimeout(120000)
    if (fallback)
      await page.addInitScript(() =>
        Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', { value: undefined }),
      )
    // Keep the preview active across the wheel and evaluation round trips.
    // Otherwise a fast local load can start the first move before the assertion.
    let release
    const gate = new Promise((resolve) => { release = resolve })
    await page.route('**/models/american-*.glb', async (route) => {
      await gate
      await route.continue()
    })
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.__villa && !window.__villa.getAudit().meshes)
    const previewImage = await page.locator('.canvas-host').evaluate((e) => getComputedStyle(e).backgroundImage)
    assert.match(previewImage, /opening-tall/)
    await page.mouse.wheel(0, 120)
    assert.equal(await page.evaluate(() => window.__villa.getProgress()), 0)
    release()
    await page.waitForFunction(() => performance.getEntriesByName('villa-live').length > 0)
    await page.waitForFunction(() => Math.abs(window.__villa.getProgress() - 0.167) < 1e-9)
    await page.setViewportSize({ width: 844, height: 390 })
    await page.keyboard.press('Home')
    await page.waitForFunction(() => window.__villa.getProgress() === 0)
    await page.locator('.canvas-host canvas').waitFor({ state: 'visible' })
    assert.equal(await page.locator('.canvas-host canvas').count(), 1)
    assert.deepEqual(errors, [])
    console.log('Preview, early wheel, resize, Home passed', fallback ? 'local' : 'worker')
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
