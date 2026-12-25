import * as T from 'three'
import { smooth } from './parts'

// Temporary cutaway construction study, replaced by the furnished shell at enclosure.
export function framing(scene: T.Scene) {
  const frame = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 300)
  const dummy = new T.Object3D()
  frame.castShadow = frame.receiveShadow = true
  frame.frustumCulled = false
  frame.position.y = 0.64
  scene.add(frame)
  const members: {
    x: number
    y: number
    z: number
    w: number
    h: number
    d: number
    start: number
    axis: number
  }[] = []
  function add(x: number, y: number, z: number, w: number, h: number, d: number, start: number, axis = 0) {
    frame.setColorAt(
      members.length,
      new T.Color(axis === 2 ? '#c69a68' : axis === 1 ? '#aa7144' : '#76492d').multiplyScalar(
        1 + (members.length % 4) * 0.055,
      ),
    )
    members.push({ x, y, z, w, h, d, start, axis })
  }
  // Each phase ends before the next load is added. Axes grow from the bearing end.
  // Wall runs follow the actual single-storey footprint, including the recessed porch.
  const paths = [
    [-8.92, -4.6, -5.3, -4.6],
    [-5.3, -4.6, -5.3, -2.78],
    [-5.3, -2.78, -0.24, -2.78],
    [-0.24, -2.78, -0.24, -3.42],
    [-0.24, -3.42, 2.9, -3.42],
    [2.9, -3.42, 2.9, -4.6],
    [2.9, -4.6, 9.43, -4.6],
    [9.43, -4.6, 9.43, 8.9],
    [9.43, 8.9, 2.9, 8.9],
    [2.9, 8.9, 2.9, 4.58],
    [2.9, 4.58, 0.05, 4.58],
    [0.05, 4.58, 0.05, 6],
    [0.05, 6, -8.92, 6],
    [-8.92, 6, -8.92, -4.6],
    [-5.3, -2.78, -5.3, 6],
    [2.9, -3.42, 2.9, 4.58],
  ]
  for (const [i, [a, b, c, d]] of paths.entries()) {
    const w = Math.abs(c - a),
      l = Math.abs(d - b),
      len = w + l,
      start = 0.326 + i * 0.0014
    add((a + c) / 2, 0.055, (b + d) / 2, w || 0.12, 0.11, l || 0.12, start, w ? 0 : 2)
    const count = Math.ceil(len / 0.61)
    for (let j = 0; j < count; j++)
      add(
        a + ((c - a) * j) / count,
        1.52,
        b + ((d - b) * j) / count,
        0.106,
        2.84,
        0.106,
        start + 0.009 + (0.009 * j) / count,
        1,
      )
    add((a + c) / 2, 2.99, (b + d) / 2, w || 0.14, 0.14, l || 0.14, start + 0.027, w ? 0 : 2)
  }
  for (let j = 0; j < 30; j++) {
    const x = -8.84 + j * 0.625,
      z1 = x < -5.3 || x > 2.9 ? -4.6 : x < -0.24 ? -2.78 : -3.42,
      z2 = x < 0 ? 6 : x < 2.9 ? 4.58 : 8.9
    add(x, 3.1, (z1 + z2) / 2, 0.092, 0.14, z2 - z1, 0.384 + j * 0.00061, 2)
  }
  return (p: number) => {
    frame.visible = p > 0.326 && p < 0.456
    if (!frame.visible) return
    frame.count = 0
    for (const m of members) {
      const t = smooth(m.start, m.start + 0.008, p)
      if (t < 0.001) continue
      dummy.position.set(m.x, m.y, m.z)
      dummy.scale.set(m.w, m.h, m.d)
      const size = dummy.scale.getComponent(m.axis)
      dummy.position.setComponent(m.axis, dummy.position.getComponent(m.axis) - (size * (1 - t)) / 2)
      dummy.scale.setComponent(m.axis, Math.max(0.00001, size * t))
      dummy.updateMatrix()
      frame.setMatrixAt(frame.count++, dummy.matrix)
    }
    frame.instanceMatrix.needsUpdate = true
  }
}
