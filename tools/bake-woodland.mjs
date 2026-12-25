// Offline crown projections from the local landscaping source. No source geometry is sent to the viewer.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import sharp from 'sharp'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco.createDecoderModule(),
})
const root = (await io.read('public/library/houses/modern-modular-house-15.glb')).getRoot()
const parts = root
  .listNodes()
  .find((n) => n.getName() === 'Tree.165')
  .getMesh()
  .listPrimitives()
const size = 1024,
  pixels = size * size
const views = []
for (const angle of [0, Math.PI / 2]) {
  const depth = new Float32Array(pixels).fill(-Infinity)
  const rgba = Buffer.alloc(pixels * 4)
  for (const part of parts) {
    const bark = part.getMaterial().getName() === 'Tree bark'
    const p = part.getAttribute('POSITION').getArray(),
      tri = part.getIndices().getArray()
    const v = new Float32Array(p.length)
    for (let i = 0; i < p.length; i += 3) {
      v[i] = size * (0.5 + (p[i] * Math.cos(angle) + p[i + 1] * Math.sin(angle)) / 6.18)
      v[i + 1] = size * (0.976 + p[i + 2] / 9.12)
      v[i + 2] = p[i] * Math.sin(angle) - p[i + 1] * Math.cos(angle)
    }
    for (let i = 0; i < tri.length; i += 3) {
      const a = 3 * tri[i],
        b = 3 * tri[i + 1],
        c = 3 * tri[i + 2],
        x = v[a],
        y = v[a + 1],
        z = v[a + 2]
      const u = v[b] - x,
        w = v[c] - x,
        h = v[b + 1] - y,
        k = v[c + 1] - y,
        det = u * k - w * h
      if (Math.abs(det) < 0.001) continue
      const l = Math.max(0, Math.floor(x + Math.min(0, u, w))),
        r = Math.min(size, x + Math.max(0, u, w) + 1)
      const top = Math.max(0, Math.floor(y + Math.min(0, h, k))),
        bottom = Math.min(size, y + Math.max(0, h, k) + 1)
      const tone = Math.abs(Math.sin(i * 31.7))
      for (let j = top; j < bottom; j++)
        for (let m = l; m < r; m++) {
          const s = ((m - x) * k - (j - y) * w) / det,
            t = ((j - y) * u - (m - x) * h) / det
          if (s < 0 || t < 0 || s + t > 1) continue
          const d = z + s * (v[b + 2] - z) + t * (v[c + 2] - z),
            idx = j * size + m
          if (d <= depth[idx]) continue
          depth[idx] = d
          const light = Math.min(245, Math.max(42, 116 + tone * 67 + d * 23 - (96 * j) / size))
          rgba[idx * 4] = bark ? 106 : light * 0.82
          rgba[idx * 4 + 1] = bark ? 84 : light
          rgba[idx * 4 + 2] = bark ? 64 : light * 0.53
          rgba[idx * 4 + 3] = 255
        }
    }
  }
  // Local occlusion between branches, independent of the live sun direction.
  for (let i = 0; i < pixels; i++) {
    if (!rgba[i * 4 + 3]) continue
    let shade = 1
    for (const off of [-11, -33, 15, 41, -size * 13, -size * 32, size * 17, size * 29]) {
      if (depth[i + off] > depth[i] + 0.1) shade -= 0.081
    }
    for (let j = 0; j < 3; j++) rgba[4 * i + j] *= shade
  }
  views.push({
    input: await sharp(rgba, { raw: { width: size, height: size, channels: 4 } })
      .resize(320, 480, { fit: 'fill' })
      .png()
      .toBuffer(),
    left: views.length * 320,
    top: 0,
  })
}
await sharp({ create: { width: 640, height: 480, channels: 4, background: '#0000' } })
  .composite(views)
  .webp({ quality: 85 })
  .toFile('public/coast/woodland.webp')

// Precompose distant ridges and wooded banks once instead of painting thousands
// of canvas paths on every page load. Coordinate zero faces inland.
const width = 4096,
  height = 128
const bank = Buffer.alloc(width * height * 4)
let state = 918
const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
const foliage = await sharp('public/coast/woodland.webp').resize(96, 72).ensureAlpha().raw().toBuffer()
for (let layer = 0; layer < 4; layer++) {
  const base = [155, 116, 77, 41][layer]
  for (let i = 0; i < 1750; i++) {
    const x = Math.floor(random() * width),
      a = (x * 2 * Math.PI) / width
    const hills =
      0.53 +
      0.24 * Math.sin(4 * a + layer) +
      0.13 * Math.cos(11 * a - layer) +
      0.07 * Math.sin(27 * a) +
      0.03 * Math.cos(53 * a)
    const rise = [88, 57, 29, 5][layer] * hills
    const y = 124 - Math.floor(rise),
      h = Math.round((6 + layer * 4) * (0.45 + random() * 0.95)),
      w = Math.round(h * (0.42 + random() * 0.54))
    const side = (i % 2) * 48
    const lum = random() * 17 + 10 * Math.sin(x * 0.024)
    for (let k = -w; k <= w; k++) {
      const u = (x + k + width) % width
      for (let j = y - h; j < height; j++) {
        const idx = (j * width + u) * 4
        const src = (Math.floor(((j - y + h) * 72) / h) * 96 + side + Math.floor((47 * (k + w)) / (2 * w))) * 4
        const ground = j > y - 4
        if (!ground && foliage[src + 3] < 68) continue
        const v = base + (ground ? 4 * Math.cos(0.25 * u + j) - 12 : lum + (foliage[src + 1] - 90) * 0.33)
        bank[idx] = v
        bank[idx + 1] = v + 14
        bank[idx + 2] = v + layer * -9 + 18
        bank[idx + 3] = 255
      }
    }
  }
}
await sharp(bank, { raw: { width, height, channels: 4 } })
  .webp({ quality: 84 })
  .toFile('public/coast/ridgeline.webp')
