import { textures } from './renderAssets'
import { carriageDoor } from './exterior'
import * as T from 'three'
import { batch, box, group, mesh } from './parts'

// Natchez Street, Seaside. Dimensions follow the staged shell and its front walk.
const white = '#fffaf0'
const peach = '#dda17a'
function cross(g: T.Group, x: number, y: number, z: number, w: number, h: number) {
  for (const sign of [-1, 1])
    box(g, white, x, y, z + sign * 0.016, Math.hypot(w, h), 0.056, 0.033).rotation.z = sign * Math.atan2(h, w)
}

export function porchDetails(root: T.Group, redraw: () => void) {
  const porch = group(root)
  const center = -4.38
  for (const x of [-7.225, -5.365, -3.405, -1.54]) {
    box(porch, white, x, 1.95, 7.75, 0.254, 2.62, 0.254)
    for (const y of [0.77, 3.1]) box(porch, white, x, y, 7.75, 0.32, 0.19, 0.32)
  }
  for (const x of [-6.295, -2.47]) {
    for (const y of [0.78, 1.54]) box(porch, white, x, y, 7.75, 1.66, 0.085, 0.12)
    cross(porch, x, 1.16, 7.75, 1.6, 0.7)
  }
  box(porch, white, center, 3.21, 7.91, 6.09, 0.19, 0.19)
  box(porch, peach, center, 3.12, 8.02, 6.02, 0.08, 0.1)
  // Shallow segmental canopy and fanlight over the central bay.
  const arch = new T.Shape()
  arch.moveTo(-1.04, 0)
  arch.quadraticCurveTo(0, 0.86, 1.04, 0)
  arch.lineTo(0.92, 0)
  arch.quadraticCurveTo(0, 0.64, -0.92, 0)
  arch.closePath()
  const hood = new T.Mesh(
    new T.ExtrudeGeometry(arch, { depth: 0.55, bevelEnabled: false }),
    new T.MeshStandardMaterial({ color: peach }),
  )
  hood.position.set(center, 2.89, 7.94)
  porch.add(hood)
  box(porch, peach, center, 2.86, 8.22, 2.12, 0.085, 0.62)
  box(porch, white, center, 3.055, 8.44, 0.05, 0.34, 0.05)
  for (const side of [-1, 1]) {
    box(porch, white, center + side * 0.35, 3, 8.44, 0.74, 0.045, 0.045).rotation.z = side * 0.29
    box(porch, white, center + side * 0.72, 2, 6.13, 0.14, 2.72, 0.15)
    box(porch, white, center + side * 0.62, 4.75, 7.96, 0.095, 1.39, 0.08)
  }
  for (const y of [4.07, 5.41]) box(porch, white, center, y, 7.96, 1.35, 0.1, 0.09)
  carriageDoor(porch, redraw)
  batch(porch)
  return porch
}

export function fenceRun(g: T.Group, a: number, b: number, z: number) {
  const bays = Math.ceil((b - a) / 2.45)
  for (let i = 0; i <= bays; i++) {
    const x = a + ((b - a) * i) / bays
    box(g, white, x, 0.51, z, 0.155, 1.02, 0.155)
    box(g, white, x, 1.035, z, 0.205, 0.055, 0.205)
    box(g, white, x, 1.076, z, 0.16, 0.035, 0.16)
  }
  for (const y of [0.2, 0.79]) box(g, white, (a + b) / 2, y, z - 0.047, b - a, 0.076, 0.066)
  const count = Math.ceil((b - a) / 0.155)
  for (let i = 1; i < count; i++) {
    const x = a + ((b - a) * i) / count
    if ((Math.abs((i * bays) / count - Math.round((i * bays) / count)) * (b - a)) / bays < 0.105) continue
    box(g, white, x, 0.49, z, 0.083, 0.82, 0.046)
    box(g, white, x, 0.9, z, 0.059, 0.059, 0.045).rotation.z = Math.PI / 4
  }
}

export function frontGarden(root: T.Group, redraw: () => void) {
  const fence = group(root)
  const oak = textures().load('./interior/oak_veneer_01.webp', redraw)
  oak.wrapS = oak.wrapT = T.RepeatWrapping
  oak.anisotropy = 4
  const painted = new T.MeshStandardMaterial({
    color: '#ede9dd',
    roughness: 0.79,
    bumpMap: oak,
    bumpScale: 0.0017,
  })
  const hardware = new T.MeshStandardMaterial({ color: '#34322e', metalness: 0.69, roughness: 0.39 })
  const cedar = new T.MeshStandardMaterial({ color: '#aa805c', map: oak, roughness: 0.72 })
  const z = 15.12
  // Cut the tips into the outline so there are no overlapping faces at the shoulders.
  const shape = new T.Shape()
  shape.moveTo(-0.045, 0)
  shape.lineTo(0.045, 0)
  shape.lineTo(0.045, 0.755)
  shape.lineTo(0.03, 0.79)
  shape.lineTo(0, 0.824)
  shape.lineTo(-0.03, 0.79)
  shape.lineTo(-0.045, 0.755)
  shape.closePath()
  const picket = new T.ExtrudeGeometry(shape, {
    depth: 0.024,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  })
  function run(g: T.Group, a: number, b: number, depth: number, gate = false) {
    const count = Math.round((b - a) / 0.151)
    for (const y of [0.235, 0.689]) box(g, painted, (a + b) / 2, y, depth - 0.04, b - a, 0.089, 0.057)
    for (let i = 0; i < count; i++) {
      const x = a + ((i + 0.5) * (b - a)) / count
      const drop = gate ? 0.108 * Math.sin(((i + 0.5) * Math.PI) / count) : 0
      mesh(g, picket, painted, x, 0.064, depth - 0.008).scale.y = 1 + drop
      if (gate) for (const y of [0.235, 0.689]) box(g, hardware, x, y, depth + 0.02, 0.009, 0.009, 0.005)
    }
  }
  for (const [a, b] of [
    [-11.82, -5.55],
    [-3.21, 3.07],
    [9.28, 11.88],
  ]) {
    const bays = Math.ceil((b - a) / 2.38)
    for (let i = 0; i <= bays; i++) {
      const x = a + (i * (b - a)) / bays
      box(fence, painted, x, 0.52, z, 0.151, 1.04, 0.151)
      box(fence, painted, x, 0.153, z, 0.184, 0.28, 0.184)
      box(fence, painted, x, 0.298, z, 0.202, 0.036, 0.202)
      box(fence, painted, x, 1.004, z, 0.173, 0.037, 0.173)
      box(fence, painted, x, 1.048, z, 0.217, 0.047, 0.217)
      mesh(fence, new T.CylinderGeometry(0.046, 0.144, 0.077, 4), painted, x, 1.105, z).rotation.y = Math.PI / 4
      if (i < bays) run(fence, x + 0.076, x + (b - a) / bays - 0.076, z)
    }
  }
  // Cedar screens at the boundaries and a lower open rail toward the water.
  for (const side of [-1, 1]) {
    const x = side * 11.78
    for (let i = 0; i < 12; i++) {
      const pz = -10.9 + i * 2.35
      box(fence, cedar, x, 0.619, pz, 0.136, 1.238, 0.136)
      box(fence, hardware, x, 1.248, pz, 0.158, 0.032, 0.158)
      if (i < 11)
        for (let j = 0; j < 7; j++) box(fence, cedar, x, 0.15 + j * 0.157, pz + 1.175, 0.062, 0.133, 2.228)
    }
    const a = side < 0 ? -11.78 : 4.92,
      b = side < 0 ? -5.75 : 11.78
    for (let i = 0; i <= 4; i++) {
      const px = a + ((b - a) * i) / 4
      box(fence, cedar, px, 0.44, -10.93, 0.115, 0.88, 0.115)
      box(fence, hardware, px, 0.895, -10.93, 0.132, 0.03, 0.132)
    }
    for (const y of [0.36, 0.765]) box(fence, cedar, (a + b) / 2, y, -10.93, b - a, 0.106, 0.061)
  }
  batch(fence)
  const gates = [-1, 1].map((side) => {
    const gate = group(fence, -4.38 + side * 1.07, 0, z),
      x = -side * 0.527
    run(gate, x - 0.524, x + 0.524, 0, true)
    box(gate, painted, x, 0.462, -0.082, 1.09, 0.055, 0.038).rotation.z = -side * 0.427
    for (const y of [0.235, 0.689]) {
      box(gate, hardware, -side * 0.138, y, 0.03, 0.277, 0.043, 0.02)
      box(gate, hardware, 0, y, 0.039, 0.037, 0.124, 0.038)
    }
    if (side === 1) box(gate, hardware, -1.055, 0.72, 0.054, 0.25, 0.045, 0.045)
    batch(gate)
    return gate
  })
  return { fence, gates }
}
