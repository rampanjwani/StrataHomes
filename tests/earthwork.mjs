import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { createExcavation } = await server.ssrLoadModule('/src/excavation.ts')
await server.close()
for (const isConstrained of [true, false]) {
  const plot = new T.Group()
  const scene = new T.Scene()
  const model = createExcavation({
    plot,
    scene,
    grassMat: new T.MeshStandardMaterial(),
    bladeMat: new T.MeshStandardMaterial(),
    grassGeo: new T.BufferGeometry(),
    soilMat: new T.MeshStandardMaterial(),
    cutFloorMat: new T.MeshStandardMaterial(),
    concreteMat: new T.MeshStandardMaterial(),
    wetConcreteMat: new T.MeshStandardMaterial(),
    isConstrained,
    cutMinX: -9.85,
    cutMaxX: 9.85,
    cutMinZ: -5.85,
    cutMaxZ: 9.3,
  })
  const patch = plot.getObjectByName('cut turf')
  const surface = plot.getObjectByName('dig surface')
  const turf = patch.children[0].geometry.attributes.position
  const soil = surface.geometry.attributes.position
  model.update(0)
  const home = turf.array.slice()
  const grass = patch.children[1]
  const original = grass.instanceMatrix.array.slice(0, grass.count * 16)
  const samples = new Map()
  for (const p of [0.073, 0.087, 0.099, 0.111]) {
    model.update(p)
    samples.set(p, grass.instanceMatrix.array.slice(0, grass.count * 16))
  }
  for (const p of [0.087, 0.111, 0.073, 0.099, 0.087]) {
    model.update(p)
    assert.deepEqual(grass.instanceMatrix.array.slice(0, grass.count * 16), samples.get(p))
  }
  model.update(0)
  assert.deepEqual(grass.instanceMatrix.array.slice(0, grass.count * 16), original)
  let remaining = Infinity
  for (let i = 68; i <= 118; i++) {
    model.update(i / 1000)
    for (let j = 0; j < turf.count; j++) {
      assert.equal(turf.getX(j), home[3 * j])
      assert.equal(turf.getY(j), home[3 * j + 1])
      assert.equal(turf.getZ(j), home[3 * j + 2])
    }
    assert.ok(patch.children[1].count <= remaining)
    remaining = patch.children[1].count
  }
  assert.equal(patch.visible, false)
  assert.equal(remaining, 0)
  let bed = soil.array.slice()
  for (let i = 119; i <= 202; i++) {
    model.update(i / 1000)
    for (let j = 0; j < soil.count; j++) assert.ok(soil.getY(j) <= bed[3 * j + 1])
    bed.set(soil.array)
  }
  for (let j = 0; j < soil.count; j++) assert.ok(Math.abs(soil.getY(j) + 0.61) < 0.002)
  const strips = scene.getObjectByName('strip footings')
  const fill = scene.getObjectByName('compacted bed')
  const gravel = fill.geometry.attributes.position
  model.update(0.244)
  const partial = gravel.array.slice()
  assert.ok(strips.visible && fill.visible)
  assert.ok(gravel.getY(0) > gravel.getY(gravel.count - 1))
  const stripTop = Math.max(...strips.children.map(m => m.position.y + m.scale.y / 2))
  for (const p of [0.25, 0.263, 0.274, 0.31, 0.263, 0.25]) {
    model.update(p)
    assert.ok(fill.visible && !strips.visible)
    for (let j = 0; j < gravel.count; j++) {
      assert.ok(gravel.getY(j) > stripTop + 0.02)
      assert.ok(Math.abs(gravel.getY(j) + 0.28) < 1e-6)
    }
  }
  model.update(0.244)
  assert.deepEqual(gravel.array, partial)
  model.update(0.237)
  assert.ok(strips.visible && !fill.visible)
  model.update(0.09)
  const midway = patch.children[1].count
  model.update(0.95)
  model.update(0.09)
  assert.equal(patch.children[1].count, midway)
  model.update(0)
  assert.deepEqual(turf.array, home)
  model.dispose()
}
console.log('Turf, excavation, gravel cover and reverse scrubbing passed on both tiers.')
