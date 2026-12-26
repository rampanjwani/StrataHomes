import assert from 'node:assert/strict'
import { createServer } from 'vite'
import * as T from 'three'
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { lots } = await server.ssrLoadModule('/src/bankHomes.ts')
const { bankDistance, farBank } = await server.ssrLoadModule('/src/farBank.ts')
await server.close()
const pads = lots.map(([bearing, d, , , w, depth]) => {
  const a = (bearing * Math.PI) / 180,
    r = bankDistance(a) + d
  return { position: new T.Vector2(r * Math.sin(a), r * Math.cos(a)), radius: Math.hypot(w, depth) / 2 }
})
let gap = Infinity
for (const [i, lot] of pads.entries())
  for (const other of pads.slice(i + 1))
    gap = Math.min(gap, lot.position.distanceTo(other.position) - lot.radius - other.radius)
assert.ok(gap > 0)
console.log('Minimum separation of bounding circles', gap)
for (const compact of [true, false]) {
  const parent = new T.Group()
  const bank = farBank(parent, new T.Texture(), -1.72, compact)
  bank.update(0)
  bank.update(1)
  let instances = 0
  parent.traverse((mesh) => {
    if (!mesh.isMesh) return
    assert.ok(mesh.geometry.getAttribute('position').array.every(Number.isFinite))
    if (mesh.isInstancedMesh) {
      instances += mesh.count
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
      assert.ok(mesh.geometry.getAttribute('atlasCell').count >= mesh.count)
    }
  })
  assert.ok(instances > 0)
  console.log(compact ? 'Compact' : 'Full', instances, 'trees and shrubs')
}
