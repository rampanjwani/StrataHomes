import { scrollAt } from '../src/travel.ts'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const distDir = path.resolve('dist')
const reviewDir = path.resolve('review')
fs.mkdirSync(reviewDir, { recursive: true })

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0]
      const filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath)
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath)) {
        res.writeHead(404)
        res.end('Not found')
        return
      }
      const ext = path.extname(filePath)
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' })
      fs.createReadStream(filePath).pipe(res)
    })
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, url: `http://127.0.0.1:${addr.port}` })
    })
  })
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean)
  return candidates.find((p) => fs.existsSync(p))
}

const exe = findBrowser()
if (!exe) {
  console.log('No local Chrome/Edge executable found; skipping headless screenshot verification.')
  process.exit(0)
}

const { server, url } = await startServer()
const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
})

const errors = []
const requests = []
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`)
  })
  page.on('request', (req) => requests.push(req.url()))

  const t0 = Date.now()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => Boolean(window.__villa && window.__villa.getAudit().meshes > 0), {
    timeout: 60000,
  })
  const coldLoadMs = Date.now() - t0

  const perfStats = await page.evaluate(() => {
    const entries = performance.getEntriesByType('resource')
    let totalBytes = 0
    let glbBytes = 0
    for (const e of entries) {
      const sz = e.transferSize || e.encodedBodySize || 0
      totalBytes += sz
      if (e.name.includes('.glb')) glbBytes += sz
    }
    return {
      totalKB: Math.round(totalBytes / 1024),
      glbKB: Math.round(glbBytes / 1024),
      resourceCount: entries.length,
    }
  })

  const audit = await page.evaluate(() => window.__villa.getAudit())
  console.log('Cold load (SwiftShader):', coldLoadMs, 'ms | Transfer:', JSON.stringify(perfStats))
  console.log('Audit:', JSON.stringify(audit, null, 2))

  if (
    audit.sourceStatus !== 'american-glb' ||
    audit.triangles < 100000 ||
    audit.triangles > 450000 ||
    audit.materials < 40 ||
    !audit.separableGroups.includes('rooms') ||
    !audit.separableGroups.includes('stage_front_door_pivot') ||
    !requests.some((url) => url.includes('/models/american-')) ||
    !requests.some((url) => url.includes('/models/modular-')) ||
    requests.some((url) => url.includes('maple_') || url.includes('/library/houses/'))
  )
    throw Error('American House staging regression')
  // Capture desktop key stages
  const shots = [
    ['01-arrival.png', 0.0],
    ['02-excavation.png', 0.17],
    ['03-foundation.png', 0.29],
    ['03b-floor.png', 0.321],
    ['03c-frame.png', 0.393],
    ['04-structure.png', 0.46],
    ['04b-roof.png', 0.502],
    ['04c-paint.png', 0.554],
    ['04d-glass.png', 0.606],
    ['05-evening.png', 0.68],
    ['06-entrance.png', 0.72],
    ['06b-hall.png', 0.762],
    ['07-living.png', 0.796],
    ['07b-dining.png', 0.828],
    ['07c-kitchen.png', 0.86],
    ['08-nook.png', 0.892],
    ['08b-porch.png', 0.934],
    ['09-closing.png', 0.98],
  ]
  for (const [name, p] of shots) {
    await page.evaluate((val) => window.__villa.setProgress(val), p)
    await page.waitForTimeout(420)
    await page.screenshot({ path: path.join(reviewDir, name) })
  }

  const railCount = await page.locator('.rail-dot').count()
  const rooms = await page.locator('.rail-dot[aria-label*="Home tour"]').count()
  if (rooms !== 7 || railCount !== 19) throw Error('Incomplete tour')
  await page.click('.topbar .btn-solid')
  await page.waitForFunction(() => document.querySelector('#enquire').getBoundingClientRect().top < 5)
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await page.waitForFunction(() => window.__villa.getProgress() < 0.001)
  await page.evaluate(() => window.__villa.setProgress(0.812))
  if ((await page.locator('.canvas-host canvas').count()) !== 1) throw Error('Room change uses an overlay')
  // Test reversible front wall hide / restore
  await page.evaluate(() => {
    window.__villa.setProgress(0.66)
    window.__villa.setTestWallHidden(true)
  })
  const hiddenState = await page.evaluate(() => window.__villa.isTestWallHidden())
  await page.waitForTimeout(140)
  await page.screenshot({ path: path.join(reviewDir, 'test-wall-hidden.png') })

  await page.evaluate(() => window.__villa.setTestWallHidden(false))
  const restoredState = await page.evaluate(() => window.__villa.isTestWallHidden())
  await page.waitForTimeout(140)
  await page.screenshot({ path: path.join(reviewDir, 'test-wall-restored.png') })
  if (hiddenState !== true || restoredState !== false) {
    throw new Error(`Wall toggle check failed: hidden=${hiddenState}, restored=${restoredState}`)
  }

  // Verify forward/reverse scroll determinism via real page scroll (wait > 650ms GSAP scrub settle)
  const seqHeight = await page.evaluate(
    () => document.querySelector('.scroll-sequence').scrollHeight - window.innerHeight,
  )
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), seqHeight * scrollAt(0.55))
  await page.waitForFunction(() => Math.abs(window.__villa.getProgress() - 0.55) < 0.001, null, {
    timeout: 10000,
  })
  const pMid = await page.evaluate(() => window.__villa.getProgress())
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), seqHeight * scrollAt(0.15))
  await page.waitForFunction(() => Math.abs(window.__villa.getProgress() - 0.15) < 0.001, null, {
    timeout: 10000,
  })
  const pBack = await page.evaluate(() => window.__villa.getProgress())
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), seqHeight * scrollAt(0.55))
  await page.waitForFunction(() => Math.abs(window.__villa.getProgress() - 0.55) < 0.001, null, {
    timeout: 10000,
  })
  const pReturn = await page.evaluate(() => window.__villa.getProgress())
  if (!(Math.abs(pMid - 0.55) < 0.03 && Math.abs(pBack - 0.15) < 0.03 && Math.abs(pReturn - pMid) < 0.02)) {
    throw new Error(`Scroll determinism failed: mid=${pMid}, back=${pBack}, return=${pReturn}`)
  }

  // Test Audit panel + mobile portrait (390x844) + phone landscape (844x390) + resize mid-tour
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(700)
  await page.evaluate(() => window.__villa.setProgress(0.68))
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(reviewDir, 'mobile-portrait.png') })

  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(700)
  await page.evaluate(() => window.__villa.setProgress(0.8))
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(reviewDir, 'mobile-landscape.png') })

  // Restore desktop, test local-only demo enquiry validation & submission (0 network requests, 0 storage)
  await page.setViewportSize({ width: 1280, height: 720 })
  const reqCountBeforeForm = requests.length
  await page.locator('#enquire').scrollIntoViewIfNeeded()
  await page.click('button:has-text("Validate Demo Enquiry")')
  await page.waitForSelector('.form-error')
  await page.fill('input[placeholder="Alex Morgan"]', 'Jordan Vance')
  await page.fill('input[placeholder="alex@example.com"]', 'jordan@example.com')
  await page.fill('textarea', 'Fictional villa feasibility study')
  await page.click('button:has-text("Validate Demo Enquiry")')
  await page.waitForSelector('.form-success')

  const storageCheck = await page.evaluate(() => ({
    ls: localStorage.length,
    ss: sessionStorage.length,
    search: window.location.search,
  }))
  if (
    requests.length !== reqCountBeforeForm ||
    storageCheck.ls !== 0 ||
    storageCheck.ss !== 0 ||
    storageCheck.search !== ''
  ) {
    throw new Error(
      `Form leaked data: requests=${requests.length - reqCountBeforeForm}, storage=${JSON.stringify(storageCheck)}`,
    )
  }

  await page.getByRole('button', { name: 'Credits', exact: true }).click()
  const credits = page.getByRole('dialog')
  await credits.locator('a[href="https://creativecommons.org/licenses/by/4.0/"]').waitFor()
  const notices = await page.request.get(url + '/notices.txt')
  if (!notices.ok() || !(await notices.text()).includes('American House by AleixoAlonso'))
    throw Error('Missing attribution')
  if ((await credits.locator('a[href^="https://polyhaven.com/a/"]').count()) !== 11)
    throw Error('Missing texture sources')
  await page.keyboard.press('Escape')
  // Close first WebGL context before opening reduced-motion context on SwiftShader
  await context.close()

  // Reduced motion mode test
  const rmContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'reduce',
  })
  const rmPage = await rmContext.newPage()
  rmPage.on('pageerror', (e) => errors.push(`rm-pageerror: ${e.message}`))
  await rmPage.goto(url, { waitUntil: 'domcontentloaded' })
  await rmPage.waitForFunction(() => Boolean(window.__villa && window.__villa.getAudit().meshes > 0), {
    timeout: 60000,
  })
  await rmPage.click('button[aria-label*="Evening Reveal"]')
  await rmPage.waitForFunction(() => Math.abs(window.__villa.getProgress() - 0.68) < 0.005)
  const rmProg = await rmPage.evaluate(() => window.__villa.getProgress())
  await rmPage.setViewportSize({ width: 390, height: 844 })
  await rmPage.waitForTimeout(600)
  for (const title of ['The living room', 'The kitchen', 'A quiet corner']) {
    await rmPage.locator('button[title="' + title + '"]').click()
    await rmPage.getByRole('heading', { name: title, exact: true }).waitFor()
    await rmPage.waitForTimeout(380)
    await rmPage.screenshot({ path: path.join(reviewDir, 'portrait-' + title.split(' ')[1] + '.png') })
  }
  await rmContext.close()
  if (rmProg < 0.5) throw new Error(`Reduced motion jump failed: progress=${rmProg}`)

  if (errors.length) {
    console.error('Runtime errors detected:', errors)
    process.exitCode = 1
  } else {
    console.log(
      'Full standalone verification PASSED (desktop, mobile, landscape, reduced-motion, scroll reversal, local form).',
    )
  }
} finally {
  await browser.close()
  server.close()
}
