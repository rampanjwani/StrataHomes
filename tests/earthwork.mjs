import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { createExcavation } = await server.ssrLoadModule('/src/excavation.ts')
await server.close()
for (const isConstrained of [true, false]) {
  const plot = new T.Group()
  const model = createExcavation({
    plot,
    scene: new T.Scene(),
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
  model.update(0.09)
  const midway = patch.children[1].count
  model.update(0.95)
  model.update(0.09)
  assert.equal(patch.children[1].count, midway)
  model.update(0)
  assert.deepEqual(turf.array, home)
  model.dispose()
}
console.log('Turf anchoring, cut depth and reverse scrubbing passed on both tiers.')
