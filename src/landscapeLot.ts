import * as T from 'three'
import { group, seeded, smooth } from './parts'
import { wind } from './weather'

// Perennials are planted in drifts around the existing stone planters, leaving
// the walk, gate swing, garage ramp and boardwalk connector unobstructed.
type Bed = [x: number, z: number, rx: number, rz: number]
const beds: Bed[] = [
  [-8.98, 10.94, 1.81, 1.07],
  [-6.69, 10.49, 1.02, 0.47],
  [-5.87, 12.72, 0.43, 2.01],
  [-7.69, 14.55, 2.17, 0.43],
  [-2.81, 12.62, 0.48, 1.92],
  [-1.17, 10.62, 1.51, 0.63],
  [1.69, 10.19, 1.27, 0.7],
  [2.67, 12.13, 0.51, 2.23],
  [1.1, 14.55, 2, 0.43],
  [10.32, 12.66, 1.03, 1.9],
  [-7.78, -6.43, 2.25, 0.58],
  [-9.29, -8.17, 1.16, 1.94],
  [-5.97, -8.33, 0.54, 2.28],
  [-4.27, -11.36, 1.7, 0.34],
  [2.24, -11.38, 2.78, 0.34],
  [5.09, -8.4, 0.56, 2.36],
  [7.29, -6.52, 2.36, 0.63],
  [9.38, -8.43, 1.46, 2.17],
]
export const shadeTrees: [number, number, number][] = [
  [-9.04, 11.14, 0.66],
  [1.75, 12.57, 0.43],
  [-9.37, -8.84, 0.86],
  [9.62, -6.94, 0.64],
]
const tau = 2 * Math.PI
type Kind = 'sedge' | 'sage' | 'hydrangea'
function specimen(kind: Kind, compact: boolean, distant = false) {
  const rng = seeded(kind === 'sage' ? 89 : kind === 'sedge' ? 29 : 142)
  const pts: number[] = [],
    rgb: number[] = [],
    ix: number[] = []
  function vertex(x: number, y: number, z: number, c: T.Color, f: number) {
    pts.push(x, y, z)
    rgb.push(c.r * f, c.g * f, c.b * f)
  }
  function blade(x: number, z: number, y: number, a: number, h: number, r: number, w: number, red: boolean) {
    const start = pts.length / 3,
      dx = Math.cos(a),
      dz = Math.sin(a)
    const tone = new T.Color(
      red ? '#a29c50' : kind === 'sedge' ? '#8c9f51' : kind === 'sage' ? '#71875a' : '#496432',
    )
    const steps = distant ? 2 : compact ? 4 : 6
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const span = w * (kind === 'sedge' ? 1 - t : Math.pow(Math.sin(Math.PI * t), 0.7))
      const length = t * r,
        up = y + h * t * (1.74 - t)
      for (const side of [-1, 0, 1]) {
        const k = pts.length / 3
        vertex(
          x + dx * length + dz * side * span,
          up + Math.abs(side) * span * 0.26,
          z + dz * length - dx * side * span,
          tone,
          (0.38 + 0.81 * t) * (side === 0 ? 0.74 : 1),
        )
        if (i && side < 1) ix.push(k - 3, k, k + 1, k - 3, k + 1, k - 2)
      }
    }
  }
  function flower(x: number, y: number, z: number, size: number, color: T.Color) {
    const a0 = rng() * tau
    for (let i = 0; i < 4; i++) {
      const a = a0 + (i * Math.PI) / 2,
        c = Math.cos(a) * size,
        s = Math.sin(a) * size
      const k = pts.length / 3
      vertex(x, y, z, color, 0.63)
      vertex(x + 0.61 * c - 0.46 * s, y + 0.19 * size, z + 0.61 * s + 0.46 * c, color, 0.93)
      vertex(x + c, y + size * (rng() - 0.23), z + s, color, 1.15)
      vertex(x + 0.61 * c + 0.46 * s, y + 0.16 * size, z + 0.61 * s - 0.46 * c, color, 1)
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
  }
  const grassy = kind === 'sedge'
  for (let i = 0; i < (grassy ? 49 : 36); i++) {
    const a = i * 2.4,
      s = i / (grassy ? 49 : 36),
      r = 0.07 + 0.29 * Math.sqrt(s)
    blade(
      0.034 * Math.cos(a),
      0.034 * Math.sin(a),
      grassy ? 0 : 0.24 * (1 - s),
      a,
      (grassy ? 0.66 : 0.41) * (1 - 0.61 * s) * (0.83 + 0.33 * rng()),
      r,
      grassy ? 0.009 : 0.067,
      grassy && i % 4 === 0,
    )
  }
  if (!grassy) {
    const heads = kind === 'sage' ? 8 : 4
    for (let j = 0; j < heads; j++) {
      const a = j * 2.4,
        x = 0.19 * Math.cos(a),
        z = 0.19 * Math.sin(a),
        y = 0.36 + 0.21 * rng()
      const k = pts.length / 3,
        stem = new T.Color('#68713d')
      for (const t of [0, 1])
        for (const offset of [-0.005, 0.005]) vertex(x * t + offset, y * t, z * t + offset, stem, 0.8)
      ix.push(k, k + 1, k + 2, k + 1, k + 2, k + 3)
      const n = distant ? (kind === 'sage' ? 6 : 12) : kind === 'sage' ? 14 : compact ? 24 : 45
      for (let i = 0; i < n; i++) {
        const t = i / n,
          angle = i * 2.4 + j
        const r = kind === 'sage' ? 0.021 * (1 - t) : 0.118 * Math.sqrt(1 - t * t)
        const c = new T.Color(kind === 'sage' ? (i % 2 ? '#ad98c9' : '#8470ae') : i % 3 ? '#ebe7c9' : '#c3d398')
        flower(
          x + r * Math.cos(angle),
          y + t * (kind === 'sage' ? 0.19 : 0.117),
          z + r * Math.sin(angle),
          (kind === 'sage' ? 0.025 - 0.011 * t : 0.042) * (distant ? 1.65 : 1),
          c,
        )
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  return geo
}

export function landscapeLot(
  parent: T.Group,
  compact: boolean,
  time: T.IUniform<number>,
  mulch: T.Texture,
  footprint: (x: number, z: number, w: number, d: number) => void,
) {
  const root = group(parent),
    random = seeded(431)
  const soil = new T.MeshStandardMaterial({ map: mulch, color: '#76513a', roughness: 1 })
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: T.DoubleSide })
  wind(mat, time, 'leaf')
  const colors = ['#ebf4de', '#f5e6cf', '#d1e3de', '#fff7ee']
  const clumps: Record<Kind, number[][]> = { sage: [], sedge: [], hydrangea: [] }
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (const [i, [x, z, rx, rz]] of beds.entries()) {
    const start = positions.length / 3
    positions.push(x, 0.062, z)
    uv.push(x * 0.22, z * 0.22)
    for (let j = 0; j < 36; j++) {
      const a = (tau * j) / 36,
        r = 0.96 + 0.04 * Math.sin(a * 5 + i) + 0.03 * random()
      const px = x + rx * r * Math.cos(a),
        pz = z + rz * r * Math.sin(a)
      positions.push(px, 0.012, pz)
      uv.push(px * 0.22, pz * 0.22)
      indices.push(start, start + ((j + 1) % 36) + 1, start + j + 1)
    }
    footprint(x, z, rx * 1.35, rz * 1.35)
    const count = Math.ceil(rx * rz * (compact ? 9 : 13))
    for (let j = 0; j < count; j++) {
      const a = j * 2.4 + i,
        r = Math.sqrt(j / count) * 0.96
      const px = x + rx * r * Math.cos(a),
        pz = z + rz * r * Math.sin(a)
      const kind: Kind = j % 4 === 0 ? 'sedge' : i % 3 === 0 || i === 5 || i === 14 ? 'hydrangea' : 'sage'
      clumps[kind].push([px, pz, (0.74 + random() * 0.55) * (1 - r * 0.31)])
    }
  }
  const bedGeo = new T.BufferGeometry()
  bedGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  bedGeo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  bedGeo.setIndex(indices)
  bedGeo.computeVertexNormals()
  const bedMesh = new T.Mesh(bedGeo, soil)
  bedMesh.receiveShadow = true
  root.add(bedMesh)
  const pose = new T.Object3D()
  for (const kind of ['sedge', 'sage', 'hydrangea'] as const) {
    const plants = clumps[kind]
    const batch = new T.InstancedMesh(specimen(kind, compact), mat, plants.length)
    batch.castShadow = batch.receiveShadow = true
    for (const [i, [x, z, s]] of plants.entries()) {
      pose.position.set(x, 0.026, z)
      pose.rotation.y = random() * tau
      pose.scale.set(s, s * (0.86 + 0.25 * random()), s)
      pose.updateMatrix()
      batch.setMatrixAt(i, pose.matrix)
      batch.setColorAt(i, new T.Color(colors[i % 4]).multiplyScalar(0.76 + 0.38 * random()))
    }
    root.add(batch)
    // Share plant positions and colours with the lighter moving view.
    // Only the detailed geometry casts shadows, including during travel.
    if (!compact) {
      const far = new T.InstancedMesh(specimen(kind, compact, true), mat, plants.length)
      far.instanceMatrix = batch.instanceMatrix
      far.instanceColor = batch.instanceColor
      far.receiveShadow = true
      batch.userData.canopy = 'near'
      far.userData.canopy = 'far'
      root.add(far)
    }
  }
  for (const [x, z, s] of shadeTrees) footprint(x, z, s * 2.3, s * 2.3)
  return (p: number) => {
    const t = smooth(0.568, 0.613, p)
    root.visible = t > 0.001
    root.scale.y = Math.max(0.001, t)
  }
}
