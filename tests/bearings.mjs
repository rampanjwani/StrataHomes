// Run with Node 22.18+ from the standalone project.
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { framing } = await server.ssrLoadModule('/src/site.ts')
await server.close()

const scene = new T.Scene()
const update = framing(scene)
const frame = scene.children[0]
const matrix = new T.Matrix4()
const unit = new T.Box3(new T.Vector3(-0.5, -0.5, -0.5), new T.Vector3(0.5, 0.5, 0.5))
const slab = new T.Box3(new T.Vector3(-9.58, 0, -5.58), new T.Vector3(9.58, 0.64, 9.02))
let samples = 0
for (let step = 604; step <= 956; step++) {
  const p = step / 2000
  update(p)
  if (!frame.visible) continue
  // Each member is tested in world space. The advancing shell takes over
  // from the temporary frame during the enclosure pass.
  const reachable = [slab]
  frame.updateMatrixWorld(true)
  const remaining = []
  for (let i = 0; i < frame.count; i++) {
    frame.getMatrixAt(i, matrix)
    remaining.push(unit.clone().applyMatrix4(matrix.premultiply(frame.matrixWorld)).expandByScalar(0.00001))
  }
  // Follow touching members outward from the slab. This tests contact, not load capacity.
  for (const support of reachable) {
    for (let j = remaining.length - 1; j >= 0; j--) {
      if (support.intersectsBox(remaining[j])) reachable.push(...remaining.splice(j, 1))
    }
  }
  assert.equal(remaining.length, 0, 'Unsupported member at ' + p + ' ' + JSON.stringify(remaining[0]))
  samples++
}
console.log(samples, 'timber frame poses connected to slab')
