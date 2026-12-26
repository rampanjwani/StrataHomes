import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'

// Continuous forward input bypasses the time normally spent at each chapter.
// Exercise the cold path with no artificial dwell between wheel events.
const server = await preview({
  build: { outDir: process.argv[2] || 'dist' },
  preview: { host: '127.0.0.1', port: 4478 },
})
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--start-maximized', '--disable-backgrounding-occluded-windows'],
})
try {
  const page = await browser.newPage({ viewport: null })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250))
  })
  page.setDefaultTimeout(90000)
  await page.addInitScript(() => {
    window.frames3d = []
    window.addEventListener('villa-frame', ({ detail }) => {
      if (detail.frame) window.frames3d.push(detail.frame)
    })
  })
  await page.goto(server.resolvedUrls.local[0] + '?traceFrames')
  await page.waitForFunction(() => performance.getEntriesByName('villa-live').length)
  console.log('live', await page.evaluate(() => performance.getEntriesByName('villa-live')[0].startTime))
  await page.evaluate(() => {
    let last = -1
    function advance() {
      const p = window.__villa.getProgress()
      if (p > 0.68) return
      if (performance.now() - last > 260) {
        window.firstInput ??= performance.now()
        window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }))
        last = performance.now()
      }
      requestAnimationFrame(advance)
    }
    advance()
  })
  await page.waitForFunction(() => window.frames3d.some(([, p]) => Math.abs(p - 0.726) < 1e-8))
  const frames = await page.evaluate(() => [
    [window.firstInput, 0],
    ...window.frames3d.filter(
      ([t, p], i, all) => t >= window.firstInput && p > 0 && p <= 0.726 + 1e-8 && p !== all[i - 1]?.[1],
    ),
  ])
  assert(frames.length > 1)
  const times = frames.slice(1).map(([t, p], i) => [t - frames[i][0], p])
  const elapsed = frames.at(-1)[0] - frames[0][0]
  console.log(
    'Continuous wheel to Interiors at 4×',
    Math.round((1000 * times.length) / elapsed),
    'FPS',
    times.filter(([t]) => t > 1000 / 60).length,
    'late of',
    times.length,
    'worst gaps [ms, progress]',
    times.sort((a, b) => b[0] - a[0]).slice(0, 6),
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
