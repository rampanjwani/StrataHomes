import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import sharp from 'sharp'
const server = await createServer({ server: { host: '127.0.0.1', port: 4479, hmr: false } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: false })
try {
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0] + 'notices.txt')
  await page.exposeFunction('saveProbe', async (name, size, bytes) => {
    const result = await sharp(Buffer.from(bytes, 'base64'), {
      raw: { width: size * 3, height: size * 4, channels: 3 },
    })
      .webp({ lossless: true })
      .toFile('public/' + name + '-pmrem.webp')
    console.log(name, size, result.size)
  })
  await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const r = new T.WebGLRenderer()
    const gl = r.getContext()
    const generator = new T.PMREMGenerator(r)
    for (const name of ['coast/sky', 'interior/room-reflection']) {
      const tex = await new T.TextureLoader().loadAsync('/' + name + '.webp')
      tex.colorSpace = T.SRGBColorSpace
      tex.mapping = T.EquirectangularReflectionMapping
      tex.wrapS = T.RepeatWrapping
      if (name === 'coast/sky') tex.wrapT = T.RepeatWrapping
      tex.anisotropy = 4
      const target = generator.fromEquirectangular(tex)
      const size = target.width
      const atlas = new Uint8ClampedArray(size * size * 36)
      // Pack the six faces in two rows per mip. Three flips the X axis
      // when sampling a cube loaded from disk. Undo that here.
      let top = 0
      for (let lod = 0; lod < target.texture.mipmaps.length; lod++) {
        const w = size >> lod
        const pixels = new Float32Array(w * w * 4)
        for (let face = 0; face < 6; face++) {
          r.setRenderTarget(target, face < 2 ? 1 - face : face, lod)
          gl.readPixels(0, 0, w, w, gl.RGBA, gl.FLOAT, pixels)
          if (gl.getError()) throw Error('Could not read reflection map')
          for (let y = 0; y < w; y++)
            for (let x = 0; x < w; x++) {
              const input = 4 * (y * w + w - 1 - x)
              const out = 3 * ((top + y + Math.floor(face / 3) * w) * size * 3 + (face % 3) * w + x)
              for (let k = 0; k < 3; k++)
                atlas[out + k] =
                  255 *
                  (pixels[input + k] <= 0.0031308
                    ? pixels[input + k] * 12.92
                    : 1.055 * Math.pow(pixels[input + k], 1 / 2.4) - 0.055)
            }
        }
        top += 2 * w
      }
      let binary = ''
      for (let i = 0; i < atlas.length; i += 16384)
        binary += String.fromCharCode(...atlas.subarray(i, i + 16384))
      await window.saveProbe(name, size, btoa(binary))
      r.setRenderTarget(null)
      target.dispose()
      tex.dispose()
    }
    generator.dispose()
    r.dispose()
  })
} finally {
  await browser.close()
  await server.close()
}
