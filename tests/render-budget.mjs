import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

// Count submitted triangles, including instances. This samples a fixed route,
// not wall-clock FPS. Offscreen passes include the sun and pendant shadows.
const shots = [0, 0.68, 0.81, 0.8378, 0.995]
mkdirSync('review', { recursive: true })
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
let server
try {
  server = await preview({ preview: { host: '127.0.0.1', port: 4471 } })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  page.setDefaultTimeout(150000)
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype
    for (const key of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = proto[key]
      proto[key] = function (...args) {
        if (window.stats && args[0] === this.TRIANGLES) {
          const pass = this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) ? 2 : 0
          const vertices = args[key.includes('Elements') ? 1 : 2]
          const instances = key.endsWith('Instanced') ? args.at(-1) : 1
          window.stats[pass]++
          window.stats[pass + 1] += (vertices / 3) * instances
        }
        return draw.apply(this, args)
      }
    }
  })
  // This test instruments the page WebGL prototype, so exercise the local renderer here.
  await page.goto(server.resolvedUrls.local[0] + '?localRenderer')
  await page.waitForFunction(() => window.__villa?.getAudit().meshes > 0)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000)
  const rows = []
  for (const progress of shots) {
    await page.evaluate((p) => {
      window.stats = [0, 0, 0, 0]
      window.__villa.setProgress(p)
    }, progress)
    await page.waitForFunction(() => window.stats[0] > 0)
    await page.waitForTimeout(350)
    await page.screenshot({ animations: 'disabled', path: 'review/render-' + progress + '.png' })
    const [draws, triangles, offscreenDraws, offscreenTriangles] = await page.evaluate(() => window.stats)
    rows.push({ progress, draws, triangles, offscreenDraws, offscreenTriangles })
  }
  console.table(rows)
  assert.deepEqual(errors, [])
  assert(rows.every((row) => row.triangles > 0))
} finally {
  await browser.close()
  server?.httpServer.close()
}
