import * as T from 'three'
import samples from './roomVisibility.json'

// The camera sees layer 0. The two shadow cameras also see layers 2 and 3.
// Never drop a shadow caster merely because a wall hides it from the eye.
export function roomVisibility(anchor: T.Group, compact: boolean) {
  const rooms = anchor.getObjectByName('rooms')
  const meshes: T.Mesh[] = []
  rooms?.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o)
  })
  const table = samples[compact ? 0 : 1]
  if (table.length !== meshes.length || meshes.some((m) => m.layers.mask !== 1)) return () => {}
  let last = -1
  return (progress: number, enabled: boolean) => {
    const bucket = enabled && progress > 0.536 ? Math.floor(progress * 200) : -1
    if (bucket === last) return
    last = bucket
    for (let i = 0; i < meshes.length; i++) {
      const seen = table[i]
      const show = bucket < 0 || !seen || seen.some((k) => Math.abs(k - bucket) <= 1)
      meshes[i].layers.mask = show ? 1 : (1 << 2) | (1 << 3)
    }
  }
}

// All rigid furnishings share the same construction clipping plane. Their
// depth pass needs positions and winding only, independent of the finishes.
export function batchRoomShadows(anchor: T.Group) {
  const root = anchor.getObjectByName('rooms')
  if (!root) return
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const groups = new Map<T.Side, T.Mesh[]>()
  root.traverse((m) => {
    if (
      !(m instanceof T.Mesh) ||
      !m.castShadow ||
      m instanceof T.InstancedMesh ||
      m instanceof T.SkinnedMesh ||
      m.customDepthMaterial ||
      m.morphTargetInfluences ||
      !m.visible ||
      m.matrixWorld.determinant() < 0
    )
      return
    const mat = m.material
    if (
      !(mat instanceof T.MeshStandardMaterial) ||
      mat.transparent ||
      mat.alphaTest ||
      mat.displacementMap ||
      mat.shadowSide !== null ||
      !mat.visible
    )
      return
    const group = groups.get(mat.side) ?? []
    group.push(m)
    groups.set(mat.side, group)
  })
  const v = new T.Vector3(),
    transform = new T.Matrix4()
  for (const [side, group] of groups) {
    if (group.length < 5) continue
    let points = 0,
      count = 0
    for (const m of group) {
      points += m.geometry.attributes.position.count
      count += (m.geometry.index ?? m.geometry.attributes.position).count
    }
    const xyz = new Float32Array(points * 3)
    const indices = points > 65535 ? new Uint32Array(count) : new Uint16Array(count)
    let offset = 0,
      cursor = 0
    for (const m of group) {
      const pos = m.geometry.attributes.position
      transform.multiplyMatrices(inverse, m.matrixWorld)
      for (let i = 0; i < pos.count; i++)
        v.fromBufferAttribute(pos, i)
          .applyMatrix4(transform)
          .toArray(xyz, 3 * (offset + i))
      const index = m.geometry.index
      for (let i = 0; i < (index ?? pos).count; i++) indices[cursor++] = offset + (index ? index.getX(i) : i)
      offset += pos.count
      m.castShadow = false
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(xyz, 3))
    geo.setIndex(new T.BufferAttribute(indices, 1))
    const mat = new T.MeshBasicMaterial({
      side,
      clippingPlanes: (group[0].material as T.Material).clippingPlanes,
      clipShadows: true,
    })
    const batch = new T.Mesh(geo, mat)
    batch.name = 'Furniture depth pass'
    batch.castShadow = true
    batch.layers.set(2)
    batch.layers.enable(3)
    root.add(batch)
  }
}
