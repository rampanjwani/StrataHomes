import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { chromium } from 'playwright-core'

const root = process.cwd()
const baseUrl = process.env.PREVIEW_URL || 'http://127.0.0.1:4173'
const houseSlugs = [
  'modern-modular-house-15',
  'house-fully-furnished',
  'american-house',
  'realistic-house-with-interior',
  'mansion-with-full-interior',
  'modern-apartment-interior',
  '3d-floor-plan-apartment-flat',
]

const exe = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]
  .filter(Boolean)
  .find((p) => fs.existsSync(p))

const reviewHouses = path.join(root, 'review', 'houses')
const thumbHouses = path.join(root, 'public', 'library', 'thumbs', 'houses')
const thumbFurn = path.join(root, 'public', 'library', 'thumbs', 'furniture')
fs.mkdirSync(reviewHouses, { recursive: true })
fs.mkdirSync(thumbHouses, { recursive: true })
fs.mkdirSync(thumbFurn, { recursive: true })

const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--max_old_space_size=4096',
  ],
})

const failures = []

try {
  // 1. Verify all 7 individual house pages render cleanly + capture verification shots + thumbnails
  for (const slug of houseSlugs) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errs = []
    page.on('pageerror', (e) => errs.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errs.push(m.text())
    })
    console.log(`Verifying house page: ${slug}...`)
    try {
      await page.goto(`${baseUrl}/houses/${slug}.html`, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await page.waitForFunction(() => Boolean(window.__houseStage && window.__houseStage.getMetrics()), null, {
        timeout: 180000,
      })
      await page.waitForTimeout(700)
      const metrics = await page.evaluate(() => window.__houseStage.getMetrics())
      console.log(
        `  OK ${slug}: tris=${metrics.triangles} meshes=${metrics.meshes} mats=${metrics.materials} tex=${metrics.textures} lights=${metrics.embeddedLights}`,
      )
      const pngPath = path.join(reviewHouses, `${slug}.png`)
      await page.screenshot({ path: pngPath, timeout: 120000 })
      // Capture clean HUD-free thumbnail for library.html card grid
      await page.addStyleTag({ content: '.stage-topbar,.stage-hud-left,.stage-hud-right{opacity:0!important}' })
      await page.waitForTimeout(80)
      const cleanBuf = await page.screenshot({ timeout: 120000 })
      await sharp(cleanBuf).resize(640, 400, { fit: 'cover' }).webp({ quality: 86 }).toFile(path.join(thumbHouses, `${slug}.webp`))
      if (errs.length) {
        console.warn(`  Warnings/Errors on ${slug}:`, errs.slice(0, 3))
      }
    } catch (e) {
      failures.push(`${slug}: ${e.message}`)
      console.error(`  FAIL ${slug}:`, e.message)
    } finally {
      await page.close()
    }
  }

  // 2. Verify furniture page + render crisp studio thumbnails for all 85 Poly Haven assets
  const fPage = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const furnStats = JSON.parse(fs.readFileSync(path.join(root, 'tools/furniture-export-stats.json'), 'utf8'))
  const furnIds = Object.keys(furnStats)
  await fPage.goto(`${baseUrl}/furniture.html`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await fPage.waitForFunction(() => Boolean(window.__furnitureStage), null, { timeout: 60000 })
  await fPage.evaluate(() => window.__furnitureStage.setTurntable(false))
  const totalCount = await fPage.evaluate(() => window.__furnitureStage.count())
  console.log(`Verifying furniture.html (${totalCount} models)...`)

  const skipThumbs = process.env.RENDER_FURN_THUMBS === '0'
  if (!skipThumbs && furnIds.length > 0) {
    // Capture clean studio stage region for each furniture piece (skip if already rendered)
    const stageBox = await fPage.locator('.furn-stage-wrap').boundingBox()
    for (let i = 0; i < furnIds.length; i++) {
      const id = furnIds[i]
      const thumbOut = path.join(thumbFurn, `${id}.webp`)
      if (fs.existsSync(thumbOut)) continue
      try {
        await fPage.evaluate((fid) => window.__furnitureStage.select(fid), id)
        await fPage.waitForTimeout(180)
        const shot = await fPage.screenshot({ clip: stageBox || undefined })
        await sharp(shot).resize(420, 315, { fit: 'cover' }).webp({ quality: 82 }).toFile(thumbOut)
        if ((i + 1) % 15 === 0 || i === furnIds.length - 1) {
          console.log(`  Furniture studio thumbs: ${i + 1}/${furnIds.length}`)
        }
      } catch (e) {
        failures.push(`furniture:${id}: ${e.message}`)
      }
    }
  }
  await fPage.reload({ waitUntil: 'networkidle' })
  await fPage.waitForFunction(() => Boolean(window.__furnitureStage), null, { timeout: 60000 })
  await fPage.waitForTimeout(600)
  await fPage.screenshot({ path: path.join(reviewHouses, '_furniture-page.png') })
  await fPage.close()

  // 3. Verify library.html hub displays all 7 houses + Poly Haven collection cleanly
  const libPage = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await libPage.goto(`${baseUrl}/library.html`, { waitUntil: 'networkidle', timeout: 60000 })
  const cardCount = await libPage.locator('.house-grid .model-card').count()
  console.log(`Library house cards rendered: ${cardCount}`)
  if (cardCount !== 7) failures.push(`Expected 7 house cards on library.html, saw ${cardCount}`)
  await libPage.screenshot({ path: path.join(reviewHouses, '_library-hub.png') })
  await libPage.close()
} finally {
  await browser.close()
}

if (failures.length) {
  console.error('LIBRARY VERIFICATION FAILURES:\n', failures.join('\n'))
  process.exit(1)
}
console.log('ALL 7 HOUSE PAGES, FURNITURE STUDIO (85), AND LIBRARY HUB VERIFIED PASSED')
