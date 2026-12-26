import { chromium } from 'playwright-core'
import { preview } from 'vite'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import fs from 'node:fs'
fs.mkdirSync('review', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: false })
const errors = []
const images = new Map()
try {
  for (const outDir of process.argv.length > 2 ? process.argv.slice(2) : ['dist']) {
    const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 4469 } })
    try {
      const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
      p.setDefaultTimeout(150000)
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 300))
      })
      await p.goto(server.resolvedUrls.local[0])
      await p.waitForFunction(() => window.__villa?.getAudit().meshes > 0)
      await p.waitForLoadState('networkidle')
      console.log(outDir, 'ready', await p.evaluate(() => performance.now()))
      for (const pose of [0, 0.085, 0.459, 0.554, 0.583, 0.598, 0.606, 0.68, 0.81, 0.8378, 0.934, 0.995]) {
        await p.evaluate((x) => window.__villa.setProgress(x), pose)
        await p.waitForTimeout(700)
        const path = 'review/' + outDir.split('/').at(-1) + '-pose-' + pose + '.png'
        const pixels = await sharp(await p.screenshot({ path, animations: 'disabled' }))
          .removeAlpha()
          .raw()
          .toBuffer()
        if (images.has(pose)) {
          const orig = images.get(pose)
          let diff = 0,
            large = 0
          for (let i = 0; i < pixels.length; i++) {
            const d = Math.abs(orig[i] - pixels[i])
            diff += d
            if (d > 12) large++
          }
          console.log(pose, 'mean abs', diff / pixels.length, '>12 %', (100 * large) / pixels.length)
        } else images.set(pose, pixels)
      }
      await p.keyboard.press('Home')
      await p.emulateMedia({ reducedMotion: 'no-preference' })
      await p.mouse.wheel(0, 120)
      await p.waitForFunction(() => window.__villa.getProgress() > 0.01)
      await p.mouse.wheel(0, -120)
      await p.waitForFunction(() => window.__villa.getProgress() === 0)
      await p.waitForTimeout(300)
      for (let i = 0; i < 5; i++) await p.mouse.wheel(0, 100)
      await p.waitForFunction(() => Math.abs(window.__villa.getProgress() - 0.167) < 1e-9)
      await p.waitForTimeout(350)
      assert.ok(Math.abs((await p.evaluate(() => window.__villa.getProgress())) - 0.167) < 1e-9)
      await p.keyboard.press('End')
      await p.waitForSelector('.app[data-ending=true]')
      await p.keyboard.press('Home')
      await p.waitForFunction(() => window.__villa.getProgress() === 0)
      console.log('Reversal, burst, End and Home passed', errors)
      await p.close()
    } finally {
      await server.close()
    }
  }
} finally {
  await browser.close()
}
assert.deepEqual(errors, [])
