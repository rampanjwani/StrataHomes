import assert from 'node:assert/strict'
import draco3d from 'draco3dgltf'
import { progressAt, scrollAt, travelLength } from '../src/travel.ts'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import * as T from 'three'
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })
const meshes = []
for (const id of ['american', 'modular']) {
  const d = await io.read('public/models/' + id + '-1024.glb')
  for (const n of d.getRoot().listNodes()) {
    const m = n.getMesh()
    if (!m) continue
    const matrix = new T.Matrix4().fromArray(n.getWorldMatrix())
    const kind = n.getParentNode()?.getName()
    // Both leaves finish swinging before the viewer crosses the frame.
    if (kind === 'entry' || kind === 'rear') {
      const [x, z, angle] = kind === 'entry' ? [-3.94, 6.01, -1.52] : [-2.34, -2.79, 1.59]
      matrix
        .premultiply(new T.Matrix4().makeTranslation(-x, 0, -z))
        .premultiply(new T.Matrix4().makeRotationY(angle))
        .premultiply(new T.Matrix4().makeTranslation(x, 0, z))
    }
    for (const p of m.listPrimitives()) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(p.getAttribute('POSITION').getArray().slice(), 3))
      g.setIndex(new T.BufferAttribute(p.getIndices().getArray(), 1))
      g.applyMatrix4(matrix)
      meshes.push({ geometry: g, name: kind + ' ' + p.getMaterial().getName() })
    }
  }
}
import { createServer } from 'vite'
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { walk } = await server.ssrLoadModule('/src/walk.ts')
await server.close()
const camera = new T.PerspectiveCamera(),
  point = new T.Vector3()
const grid = new Map()
const key = (x, y, z) => x * 1e6 + y * 1000 + z
for (const m of meshes) {
  const g = m.geometry,
    idx = g.index.array,
    v = g.attributes.position
  for (let i = 0; i < idx.length; i += 3) {
    const t = new T.Triangle(...[0, 1, 2].map((j) => new T.Vector3().fromBufferAttribute(v, idx[i + j])))
    const bounds = new T.Box3().setFromPoints([t.a, t.b, t.c]).expandByScalar(0.18)
    if (bounds.max.x < -4.62 || bounds.min.x > 1.55 || bounds.min.y > 2.72 || bounds.max.y < 0.18) continue
    const a = bounds.min.floor(),
      b = bounds.max.floor()
    for (let x = a.x; x <= b.x; x++)
      for (let y = a.y; y <= b.y; y++)
        for (let z = a.z; z <= b.z; z++) {
          const k = key(x, y, z)
          if (!grid.has(k)) grid.set(k, [])
          grid.get(k).push([m.name, t])
        }
  }
}
let closest = 10
const prev = new T.Vector3()
for (let j = 14200; j <= 18880; j++) {
  const p = j / 20000
  walk(p, camera, false)
  assert.ok(Math.abs(progressAt(scrollAt(p)) - p) < 1e-7)
  if (j > 14200) assert.ok(prev.distanceTo(camera.position) < 0.12, 'jump at ' + p)
  prev.copy(camera.position)
  for (const offset of [0, 0.85, 1.23]) {
    const v = camera.position.clone()
    v.y -= offset
    const { x, y, z } = v.clone().floor()
    for (const [name, t] of grid.get(key(x, y, z)) || []) {
      const d = t.closestPointToPoint(v, point).distanceTo(v)
      if (d < closest) closest = d
      assert.ok(d > (offset === 1.23 ? 0.07 : 0.14), name + ' clearance at ' + p + ' = ' + d)
    }
  }
}
console.log('clearance', closest)

// Compare equal increments of physical scrolling, including the corners.
// This also catches speed discontinuities at chapter boundaries.
const rotation = new T.Quaternion()
const increment = 0.005
for (const reduced of [false, true]) {
  let lastRate
  let i = 0
  for (let h = scrollAt(0.71) * travelLength; h <= scrollAt(0.943) * travelLength; h += increment) {
    const p = progressAt(h / travelLength)
    walk(p, camera, reduced)
    if (i++) {
      const speed = prev.distanceTo(camera.position) / increment
      const rate = T.MathUtils.radToDeg(rotation.angleTo(camera.quaternion)) / increment
      assert.ok(speed < 3.7, 'pace spike at ' + p)
      assert.ok(rate < 115, 'fast pivot at ' + p)
      if (lastRate !== undefined) assert.ok(Math.abs(rate - lastRate) < 2, 'abrupt turn at ' + p)
      lastRate = rate
    }
    rotation.copy(camera.quaternion)
    prev.copy(camera.position)
  }
}
console.log('Walking speed and turn continuity passed')
