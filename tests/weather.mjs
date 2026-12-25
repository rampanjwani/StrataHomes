import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const executablePath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((x) => x && fs.existsSync(x))
const browser = await chromium.launch({
  executablePath,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-600))
  })
  await page.goto(process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__villa?.getAudit().meshes > 0)
  await page.waitForTimeout(1200)
  const frames = []
  for (const name of ['a', 'b']) {
    await page.waitForTimeout(1800)
    const png = await page.screenshot({ path: 'review/surf-' + name + '.png' })
    frames.push(await sharp(png).removeAlpha().raw().toBuffer())
  }
  assert.equal(await page.evaluate(() => window.__villa.getProgress()), 0)
  assert.deepEqual(errors, [])
  for (const [part, x, y, w, h] of [
    ['ocean', 305, 60, 270, 46],
    ['trees', 535, 206, 69, 57],
    ['dunes', 285, 158, 60, 28],
  ]) {
    let changed = 0
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const k = (j * 800 + i) * 3 + 1
        if (Math.abs(frames[0][k] - frames[1][k]) > 3) changed++
      }
    console.log(part, changed, 'changed pixels')
    assert.ok(changed > 5, part + ' should move without scrolling')
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(1500)
  const frozen = await page.screenshot()
  await page.waitForTimeout(1400)
  assert.ok(frozen.equals(await page.screenshot()), 'reduced motion should pause the weather')
  console.log('Idle weather and reduced motion checks passed')
} finally {
  await browser.close()
}
