// Bake distance foliage at high resolution. Branches fork in 3D, and
// projected leaf clusters keep the region around the crown transparent.
import sharp from 'sharp'
const size = 512
const atlas = []
for (let species = 0; species < 8; species++) {
  let seed = 96431 + species * 107
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const pixels = Buffer.alloc(size * size * 4)
  const depth = new Float32Array(size * size).fill(-Infinity)
  const boughs = []
  const palette = [
    [75, 103, 58],
    [62, 90, 67],
    [107, 121, 65],
    [54, 83, 64],
    [86, 105, 57],
    [92, 117, 71],
    [58, 86, 60],
    [112, 121, 72],
  ]
  function dab(x, y, z, rx, ry, rgb, light) {
    for (let j = Math.max(0, Math.floor(y - ry)); j <= Math.min(size - 1, y + ry); j++)
      for (let i = Math.max(0, Math.floor(x - rx)); i <= Math.min(size - 1, x + rx); i++) {
        const u = (i - x) / rx,
          v = (j - y) / ry
        if (u * u + v * v > 1) continue
        const k = j * size + i
        if (z < depth[k]) continue
        depth[k] = z
        for (let c = 0; c < 3; c++) pixels[k * 4 + c] = Math.min(255, rgb[c] * light)
        pixels[k * 4 + 3] = 255
      }
  }
  function branch(x, y, z, X, Y, Z, r) {
    const len = Math.max(1, Math.hypot(X - x, Y - y))
    for (let i = 0; i <= len; i++) {
      const t = i / len,
        w = r * (1 - t * 0.59)
      dab(x + (X - x) * t, y + (Y - y) * t, z + (Z - z) * t, w, w, [75, 65, 50], 0.75 + rand() * 0.24)
    }
  }
  function tip(x, y, z, r) {
    boughs.push({ x, y, z, r, tint: 0.7 + rand() * 0.48 })
  }
  const pine = [1, 3, 6].includes(species)
  const slender = species === 2 || species === 5
  const sway = (rand() - 0.5) * 46
  const trunk = (t) => 256 + sway * t + Math.sin(7 * t) * 6
  for (let i = 0; i < 32; i++) {
    const t = i / 32,
      n = (i + 1) / 32
    branch(trunk(t), 498 - t * 443, 0, trunk(n), 498 - n * 443, 0, 1 + 9 * (1 - t))
  }
  const count = pine ? 84 : 42
  for (let i = 0; i < count; i++) {
    const u = i / count
    const t = (pine ? 0.12 : species === 4 ? 0.44 : 0.24) + (pine ? 0.85 : species === 4 ? 0.5 : 0.7) * u
    const y = 498 - t * 443,
      x = trunk(t)
    const a = i * 2.399 + rand() * 0.7
    const reach = pine
      ? (species === 3 ? 176 : 132) * Math.pow(1 - u, 0.69) + 7
      : (slender ? 87 : 155) * Math.sqrt(1 - u) + 12
    const len = reach * (0.36 + rand() * 0.78)
    const dy = pine ? len * (species === 6 ? 0.34 : 0.1) * (rand() + 0.3) : -(38 + rand() * 110) * (1 - u)
    const mx = x + Math.cos(a) * len * 0.51,
      my = y + dy * 0.41,
      mz = Math.sin(a) * len * 0.51
    branch(x, y, 0, mx, my, mz, pine ? 2.3 : 4.9)
    for (let k = -2; k <= 2; k++) {
      const angle = a + k * 0.34 + rand() * 0.24
      const X = mx + len * 0.52 * Math.cos(angle),
        Y = my + dy * 0.57 + (rand() - 0.56) * (pine ? 37 : 68),
        Z = mz + len * 0.52 * Math.sin(angle)
      branch(mx, my, mz, X, Y, Z, pine ? 1.35 : 2.3)
      const r = (pine ? 13 : 24) * (0.56 + rand() * 0.79) * (1 - 0.32 * u)
      tip(X, Y, Z, r)
      tip((X + mx) / 2, (Y + my) / 2, (Z + mz) / 2, r * 0.88)
    }
  }
  tip(trunk(1), 54, 0, pine ? 14 : 25)
  for (const { x, y, z, r, tint } of boughs) {
    const base = (0.63 + (1 - y / 512) * 0.52 + z * 0.0015) * tint
    for (let i = 0; i < 93; i++) {
      const a = rand() * 6.283,
        rad = Math.sqrt(rand()),
        u = Math.cos(a) * rad,
        v = Math.sin(a) * rad
      const sx = x + r * u,
        sy = y + r * v * (pine ? 0.62 : species === 7 ? 1.2 : 0.83)
      const light = base * (0.88 - 0.35 * v - 0.23 * u + rand() * 0.36)
      const d = z + r * Math.sqrt(1 - rad * rad)
      const w = (1.4 + rand() * 4) * (pine ? 0.84 : 1)
      dab(sx, sy, d, w, w * (0.55 + rand() * 0.67), palette[species], light)
    }
  }
  atlas.push({
    input: await sharp(pixels, { raw: { width: size, height: size, channels: 4 } })
      .resize(256)
      .png()
      .toBuffer(),
    left: (species % 4) * 256,
    top: Math.floor(species / 4) * 256,
  })
}
await sharp({ create: { width: 1024, height: 512, channels: 4, background: '#0000' } })
  .composite(atlas)
  .webp({ quality: 92, alphaQuality: 95 })
  .toFile('public/coast/bank_trees.webp')
