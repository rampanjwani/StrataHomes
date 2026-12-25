import * as T from 'three'
import { mesh, seeded } from './parts'

// Static pottery and leaves are merged into the existing room batches.
export function planters(root: T.Object3D, extras: T.Group, compact: boolean) {
  root.traverse((node) => {
    if (node.userData.name === 'Plant C.154' || /^Plant_C154/.test(node.name)) node.visible = false
  })
  const clay = new T.MeshStandardMaterial({ color: '#b38a69', roughness: 0.63 })
  const soil = new T.MeshStandardMaterial({ color: '#281d14', roughness: 1 })
  const foliage = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.53 })
  const profile = [
    [0, 0],
    [0.134, 0],
    [0.14, 0.012],
    [0.14, 0.027],
    [0.156, 0.033],
    [0.181, 0.122],
    [0.188, 0.251],
    [0.178, 0.314],
    [0.179, 0.331],
    [0.176, 0.34],
    [0.16, 0.341],
    [0.155, 0.337],
    [0.154, 0.3],
    [0.136, 0.23],
    [0, 0.23],
  ].map(([x, y]) => new T.Vector2(x, y))
  const random = seeded(4742)
  for (const [x, z, size] of [
    [-4.83, 4.61, 0.95],
    [-4.74, -2.18, 1.12],
    [5.15, -3.94, 1],
    [0.54, 3.86, 0.97],
    [-5.04, 7.91, 0.88],
    [-0.35, 7.91, 1.03],
  ]) {
    mesh(extras, new T.LatheGeometry(profile, compact ? 24 : 40), clay, x, 0.64, z).scale.setScalar(size)
    mesh(
      extras,
      new T.CylinderGeometry(0.154, 0.146, 0.04, 24),
      soil,
      x,
      0.64 + 0.28 * size,
      z,
    ).scale.setScalar(size)
    const xyz: number[] = [],
      rgb: number[] = [],
      uv: number[] = [],
      ix: number[] = []
    const rows = compact ? 7 : 11
    for (let leaf = 0; leaf < 18; leaf++) {
      const angle = leaf * 2.4 + random() * 0.5,
        dx = Math.sin(angle),
        dz = Math.cos(angle)
      const outer = leaf / 18,
        h = (1.26 - 0.65 * outer) * (0.73 + random() * 0.41),
        reach = 0.08 + 0.28 * outer + random() * 0.075
      const width = 0.028 + 0.034 * random(),
        col = new T.Color().setHSL(0.224 + 0.066 * random(), 0.33 + 0.19 * random(), 0.18 + 0.16 * random())
      for (let j = 0; j <= rows; j++) {
        const t = j / rows
        for (const side of [-1, 0, 1]) {
          const w = width * side * Math.pow(Math.sin(Math.PI * t), 0.58)
          const r = reach * (0.22 + 0.78 * t * t) + 0.027 * Math.sin(t * 7 + angle) * t + Math.abs(w) * 0.32
          const y = 0.276 + h * t - 0.31 * outer * t ** 4 + w * 0.65 * Math.sin(t * 5 + angle)
          const k = xyz.length / 3
          xyz.push(dx * r + dz * w, y, dz * r - dx * w)
          const l = (0.43 + 0.64 * t) * (side === 0 ? 1.36 : 0.86)
          rgb.push(col.r * l, col.g * l, col.b * l)
          uv.push((side + 1) / 2, t)
          if (j && side < 1) ix.push(k - 3, k, k + 1, k - 3, k + 1, k - 2)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(ix)
    g.computeVertexNormals()
    mesh(extras, g, foliage, x, 0.64, z).scale.setScalar(size)
  }
}
