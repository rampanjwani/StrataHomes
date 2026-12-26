import assert from 'node:assert/strict'
import { createServer } from 'vite'
import * as T from 'three'

// Exercise the real static street meshes without a WebGL context.
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { progressAt } = await server.ssrLoadModule('/src/travel.ts')
const { tour } = await server.ssrLoadModule('/src/tour.ts')
const { estate } = await server.ssrLoadModule('/src/estate.ts')
const { elevation, seaLevel } = await server.ssrLoadModule('/src/coast.ts')
await server.close()
// Keep the shore walk dry, without extending the level lots over the bay.
for (let x = -55; x <= 65; x += 0.5) {
  for (const z of [-13.57, -11.87, -5, 20.9, 46]) assert.ok(Math.abs(elevation(x, z)) < 0.001)
  for (const z of [-34, -65, -100]) assert.ok(elevation(x, z) < seaLevel)
}
globalThis.matchMedia = () => ({ matches: true })
const noop = () => {}
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      fillRect: noop,
      save: noop,
      restore: noop,
      scale: noop,
      translate: noop,
      createRadialGradient: () => ({ addColorStop: noop }),
    }),
  }),
}
const block = new T.Group()
const tex = new T.Texture()
estate(block, tex, tex, { value: 0 }, () => tex, { value: 0 }, seaLevel)
block.updateMatrixWorld(true)
const camera = new T.PerspectiveCamera()
const move = tour(camera)
const samples = []
for (const aspect of [390 / 844, 768 / 1024, 1.25, 16 / 9]) {
  camera.aspect = aspect
  for (let i = 0; i <= 4000; i++) {
    const previous = camera.quaternion.clone()
    const eye = camera.position.clone()
    const p = progressAt(i * 0.00025)
    move(p)
    if (i) {
      assert.ok(eye.distanceTo(camera.position) < 0.45, 'Camera cut at ' + p)
      assert.ok(previous.angleTo(camera.quaternion) < 0.055, 'Unexpected turn at ' + p)
    }
    if (p > 0.75 && p < 0.91) assert.ok(Math.abs(camera.position.z) < 6, 'Skipped the interior at ' + p)
    samples.push({ aspect, p, eye: camera.position.clone() })
  }
}
// Spatial grid keeps each proximity query local.
const cells = new Map()
const key = (x, y, z) => x * 100000 + y * 1000 + z
for (const s of samples) {
  const { x, y, z } = s.eye
  const k = key(Math.floor(x), Math.floor(y), Math.floor(z))
  if (!cells.has(k)) cells.set(k, [])
  cells.get(k).push(s)
}
const triangle = new T.Triangle(),
  point = new T.Vector3(),
  bounds = new T.Box3()
let count = 0
block.traverse((m) => {
  if (!m.isMesh || m.isInstancedMesh) return
  const pos = m.geometry.getAttribute('position')
  const index = m.geometry.index?.array
  for (let i = 0; i < (index?.length ?? pos.count); i += 3) {
    count++
    triangle.a.fromBufferAttribute(pos, index ? index[i] : i)
    triangle.b.fromBufferAttribute(pos, index ? index[i + 1] : i + 1)
    triangle.c.fromBufferAttribute(pos, index ? index[i + 2] : i + 2)
    bounds.setFromPoints([triangle.a, triangle.b, triangle.c]).expandByScalar(0.25)
    const { min, max } = bounds
    for (let x = Math.floor(min.x); x <= max.x; x++)
      for (let y = Math.floor(min.y); y <= max.y; y++)
        for (let z = Math.floor(min.z); z <= max.z; z++)
          for (const { aspect, p, eye } of cells.get(key(x, y, z)) ?? []) {
            assert.ok(
              triangle.closestPointToPoint(eye, point).distanceTo(eye) > 0.25,
              'Camera too near street geometry at ' + p + ' aspect ' + aspect,
            )
          }
  }
})
assert.ok(count > 10000)
console.log(samples.length, 'walkthrough poses cleared', count, 'static street triangles')
