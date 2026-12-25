// Bake static contact shading at 12.5 cm spacing. The camera and moving
// doors aren't baked. This volume is shared by both house resolutions.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import { Vector3, Matrix4 } from 'three'
import sharp from 'sharp'
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
const W = 168,
  D = 136,
  H = 72,
  plane = W * D,
  total = plane * H
const solid = new Uint8Array(total)
const a = new Vector3(),
  b = new Vector3(),
  c = new Vector3(),
  v = new Vector3()
for (const asset of ['american', 'modular']) {
  const root = (await io.read('public/models/' + asset + '-1024.glb')).getRoot()
  for (const node of root.listNodes()) {
    if (
      !node.getMesh() ||
      /Plant C/.test(node.getName()) ||
      /^(entry|rear|garden)$/.test(node.getParentNode()?.getName() ?? '')
    )
      continue
    const matrix = new Matrix4().fromArray(node.getWorldMatrix())
    for (const p of node.getMesh().listPrimitives()) {
      if (/Glass|Fabric060|Plant|leaf/.test(p.getMaterial().getName())) continue
      const pos = p.getAttribute('POSITION'),
        index = p.getIndices().getArray()
      const read = (q, i) =>
        q.fromArray(pos.getElement(index[i], [])).applyMatrix4(matrix).multiplyScalar(8).add(offset)
      const offset = new Vector3(84, 1, 54)
      for (let i = 0; i < index.length; i += 3) {
        read(a, i)
        read(b, i + 1)
        read(c, i + 2)
        const steps = Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) * 1.7) || 1
        b.sub(a).divideScalar(steps)
        c.sub(a).divideScalar(steps)
        for (let j = 0; j <= steps; j++) {
          v.copy(a).addScaledVector(b, j)
          for (let k = j; k <= steps; k++, v.add(c)) {
            const x = Math.floor(v.x),
              y = Math.floor(v.y),
              z = Math.floor(v.z)
            if (x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D) solid[x + W * z + plane * y] = 1
          }
        }
      }
    }
  }
}
// Sample visibility in a sphere. Use distance falloff and a small blur to
// suppress grid noise, retaining the under-eave and inside-corner shadows.
const field = new Float32Array(total)
for (let s = 0; s < 48; s++) {
  const y = 1 - (2 * (s + 0.5)) / 48,
    r = Math.sqrt(1 - y * y)
  const dx = Math.cos(2.39996 * s) * r,
    dz = Math.sin(2.39996 * s) * r
  const offsets = [1, 2, 3, 4, 6, 8, 11].map(
    (d) => Math.round(dx * d) + Math.round(y * d) * plane + Math.round(dz * d) * W,
  )
  for (let i = 0; i < total; i++) {
    if (solid[i]) continue
    for (let j = 0; j < offsets.length; j++)
      if (solid[i + offsets[j]]) {
        field[i] += (1 - j * 0.137) / 48
        break
      }
  }
}
for (let i = 0; i < total; i++) if (solid[i]) field[i] = 0.56
const atlas = Buffer.alloc(total)
for (let i = 0; i < total; i++) {
  const x = i % W,
    z = Math.floor(i / W) % D,
    y = Math.floor(i / plane)
  let value = field[i] * 0.4
  for (const k of [1, -1, W, -W, plane, -plane]) value += (field[i + k] ?? 0) * 0.1
  atlas[x + (y % 9) * W + (z + Math.floor(y / 9) * D) * 9 * W] = Math.min(255, Math.round(value * 350))
}
await sharp(atlas, { raw: { width: W * 9, height: D * 8, channels: 1 } })
  .webp({ quality: 91 })
  .toFile('public/models/house-contact.webp')
