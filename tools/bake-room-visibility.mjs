import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import fs from 'node:fs'
// Bake potential visibility of opaque furnishings along the fixed camera track.
// Only solid architecture can occlude a sample. Windows, curtains and foliage
// are deliberately excluded. Retain a band of adjacent poses at runtime.
const server = await createServer({
  server: { host: '127.0.0.1', port: 4476, hmr: false },
  plugins: [
    {
      name: 'visibility-bake',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/scene.ts'))
          return code.replace(
            'onLoaded?.(auditData)',
            'Object.assign(window,{bake:{T,anchor,camera,renderer,applyProgress}});onLoaded?.(auditData)',
          )
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: false })
const data = []
try {
  for (const compact of [true, false]) {
    const p = await browser.newPage({ viewport: { width: compact ? 390 : 1280, height: 820 } })
    await p.goto(server.resolvedUrls.local[0] + '?localRenderer')
    await p.waitForFunction(() => window.bake, null, { timeout: 120000 })
    const result = await p.evaluate(() => {
      const { T, anchor, camera, renderer: r, applyProgress } = window.bake
      const scene = new T.Scene()
      scene.add(anchor)
      scene.background = new T.Color(0)
      r.shadowMap.enabled = false
      const rooms = anchor.getObjectByName('rooms')
      const list = []
      rooms.traverse((o) => {
        if (o.isMesh && o.layers.isEnabled(0)) list.push(o)
      })
      const visible = list.map(() => new Set())
      const target = new T.WebGLRenderTarget(512, 384)
      const bytes = new Uint8Array(512 * 384 * 4)
      anchor.traverse((o) => {
        if (!o.isMesh) return
        const m = o.material
        const i = list.indexOf(o)
        if (m.alphaTest || m.transparent || !m.depthWrite || m.opacity < 1) {
          o.layers.disableAll()
          if (i >= 0) visible[i] = null
          return
        }
        const code = i + 1
        o.material = new T.MeshBasicMaterial({
          color: new T.Color((code & 255) / 255, (code >> 8) / 255, 0),
          side: m.side,
          clippingPlanes: m.clippingPlanes,
        })
      })
      r.setRenderTarget(target)
      for (const aspect of [0.84, 1.18, 2.45]) {
        camera.aspect = aspect
        for (let n = 536; n <= 996; n++) {
          if (n >= 710 && aspect === 1.18) continue
          applyProgress(n / 1000)
          camera.fov = Math.min(123, camera.fov + 6)
          camera.updateProjectionMatrix()
          r.render(scene, camera)
          r.readRenderTargetPixels(target, 0, 0, 512, 384, bytes)
          for (let j = 0; j < bytes.length; j += 4) {
            const index = bytes[j] + 256 * bytes[j + 1] - 1
            if (index >= 0) visible[index]?.add(Math.floor(n / 5))
          }
        }
      }
      return visible.map((s) => s && Array.from(s).sort((a, b) => a - b))
    })
    console.log(compact, result.length, result.filter((x) => x?.length === 0).length)
    data.push(result)
    await p.close()
  }
  fs.writeFileSync('src/roomVisibility.json', JSON.stringify(data))
} finally {
  await browser.close()
  await server.close()
}
