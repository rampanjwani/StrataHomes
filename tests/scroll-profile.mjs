import { chromium } from 'playwright-core'
import { preview } from 'vite'
import fs from 'node:fs'
const [label = 'current', dir = 'dist', runs = '4', which = 'both'] = process.argv.slice(2)
const cpuRate = Number(process.env.CPU_RATE || 1)
const server = await preview({ build: { outDir: dir }, preview: { host: '127.0.0.1', port: 4467 } })
fs.mkdirSync('review', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--start-maximized', '--disable-backgrounding-occluded-windows'],
})
try {
  for (const compact of [false, true]) {
    if (which !== 'both' && which !== (compact ? 'phone' : 'pc')) continue
    const file = 'review/' + label + (compact ? '-phone' : '-pc')
    const p = await browser.newPage(
      compact ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: null },
    )
    const d = await p.context().newCDPSession(p)
    if (cpuRate > 1) await d.send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
    p.on('console', (m) => {
      if (m.text().startsWith('stage')) console.log(m.text())
    })
    // A missing shader can make an incomplete scene look deceptively fast.
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/assets/{main,scene}-*.js', async (route) => {
      const resp = await route.fetch(),
        code = await resp.text(),
        re = /(\w+)\.render\((\w+),(\w+)\)/g
      if (!code.match(re) && route.request().url().includes('/assets/main-'))
        return route.fulfill({ response: resp })
      if (code.match(re)?.length !== 1) throw Error('Check renderer instrumentation')
      await route.fulfill({ response: resp, body: code.replace(re, 'window.captureFrame($1,$2,$3)') })
    })
    await p.addInitScript(() => {
      for (const type of ['wheel', 'keydown', 'touchend', 'click'])
        window.addEventListener(
          type,
          (e) => {
            if (e.isTrusted) e.stopImmediatePropagation()
          },
          true,
        )
      const pending = []
      let ext, gl
      window.addEventListener('villa-frame', ({ detail }) => {
        if (detail.gpu) window.workerGPU = detail.gpu
        if (detail.frame) {
          window.draws.push(detail.frame)
          window.gpuMemory = detail.memory
        }
      })
      window.draws = []
      window.captureFrame = (r, s, c) => {
        if (!gl) {
          gl = r.getContext()
          ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
        }
        const row = [performance.now(), window.__villa?.getProgress(), r.getPixelRatio(), +r.shadowMap.needsUpdate]
        const q = ext && gl.createQuery()
        if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
        const start = performance.now()
        r.render(s, c)
        row.push(performance.now() - start, r.info.render.triangles, r.info.render.calls, null)
        if (q) {
          gl.endQuery(ext.TIME_ELAPSED_EXT)
          pending.push([q, row])
          if (pending.length > 6 && gl.getQueryParameter(pending[0][0], gl.QUERY_RESULT_AVAILABLE)) {
            const [key, old] = pending.shift()
            if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) old[7] = gl.getQueryParameter(key, gl.QUERY_RESULT) / 1e6
            gl.deleteQuery(key)
          }
        }
        window.draws.push(row)
        window.gpuMemory = { ...r.info.memory }
      }
    })
    p.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 500))
    })
    p.setDefaultTimeout(150000)
    await p.goto(
      server.resolvedUrls.local[0] + '?traceFrames' + (process.env.LOCAL_RENDERER ? '&localRenderer' : ''),
    )
    await p.waitForFunction(() => window.__villa?.getAudit().meshes > 0 && window.draws.length > 0)
    await p.waitForLoadState('networkidle')
    if (errors.length) throw Error(errors.join('\n'))
    const meta = await p.evaluate(() => {
      if (window.workerGPU)
        return [innerWidth, innerHeight, devicePixelRatio, window.workerGPU, navigator.userAgent, 'worker']
      const g = document.querySelector('canvas').getContext('webgl2')
      return [
        innerWidth,
        innerHeight,
        devicePixelRatio,
        g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        navigator.userAgent,
      ]
    })
    console.log(file, meta, 'ready ms', await p.evaluate(() => performance.now()))
    const startup = await p.evaluate(() =>
      Object.fromEntries(
        performance
          .getEntries()
          .filter((e) => e.entryType === 'paint' || e.name.startsWith('villa-'))
          .map((e) => [e.name, Math.round(e.startTime)]),
      ),
    )
    console.log('startup', startup)
    const max = await p.evaluate(() => window.draws.at(-1)[2])
    let events = []
    d.on('Tracing.dataCollected', ({ value }) => {
      for (const e of value)
        if (e.name === 'Display::FrameDisplayed' || e.name.startsWith('tour-')) events.push([e.name, e.ts / 1000])
    })
    for (let run = 0; run < Number(runs); run++) {
      events = []
      await d.send('Tracing.start', {
        categories: 'disabled-by-default-display.framedisplayed,blink.user_timing',
        transferMode: 'ReportEvents',
      })
      const data = await p.evaluate(async () => {
        const stops = [
          0, 0.167, 0.238, 0.28, 0.321, 0.393, 0.459, 0.502, 0.554, 0.606, 0.68, 0.726, 0.748, 0.81, 0.83, 0.8378,
          0.934, 0.995,
        ]
        const tick = () => new Promise(requestAnimationFrame),
          delay = (ms) => new Promise((r) => setTimeout(r, ms))
        const times = [],
          marks = []
        const mark = (n) => {
          performance.mark(n)
          marks.push([n, performance.now()])
        }
        const wheel = (dir) => window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 * dir, bubbles: true }))
        window.draws = []
        for (const dir of [1, -1]) {
          for (let n = 1; n < stops.length; n++) {
            const i = dir === 1 ? n : stops.length - 1 - n,
              id = (dir === 1 ? 'f' : 'r') + i
            mark('tour-' + id)
            const start = performance.now()
            wheel(dir)
            do {
              await tick()
              if (performance.now() - start > 28000)
                throw Error('Stuck ' + id + ' ' + window.__villa.getProgress() + ' ' + document.visibilityState)
            } while (Math.abs((draws.at(-1)?.[1] ?? -1) - stops[i]) > 1e-9)
            times.push([id, start, performance.now()])
            const a = draws.filter((x) => x[0] >= start),
              avg = (i) => Math.round((a.reduce((v, x) => v + x[i], 0) / a.length) * 10) / 10
            console.log(
              'stage ' +
                [id, Math.round((1000 * a.length) / (performance.now() - start)), avg(4), avg(7), avg(2)].join(
                  ' ',
                ),
            )
            mark('tour-end-' + id)
            await delay(235)
          }
          if (dir === 1) {
            wheel(1)
            await delay(1050)
            if (!document.querySelector('.app[data-ending=true]')) throw Error('missing overlay')
            wheel(-1)
            await delay(450)
          }
        }
        await delay(300)
        return {
          times,
          marks,
          draws: window.draws,
          memory: window.gpuMemory,
          heap: performance.memory?.usedJSHeapSize,
        }
      })
      const done = new Promise((r) => d.once('Tracing.tracingComplete', r))
      await d.send('Tracing.end')
      await done
      data.events = events
      data.meta = meta
      data.startup = startup
      data.cpuRate = cpuRate
      const restores = data.times.map(
        ([id, t, end]) => data.draws.filter((x) => x[0] >= t && x[0] <= end).at(-1)?.[2],
      )
      console.log(
        'full quality stops',
        restores.filter((x) => Math.abs(x - max) < 0.001).length,
        'of',
        restores.length,
      )
      if (errors.length) throw Error(errors.join('\n'))
      fs.writeFileSync(file + run + '.json', JSON.stringify(data))
      console.log(file, run, data.draws.length, events.length, data.memory, data.heap)
    }
    await p.close()
  }
} finally {
  await browser.close()
  await server.close()
}
