import * as T from 'three'
import { box, cyl, mesh, seeded } from './parts'

// The shore walk sits on the level strip immediately above the dunes.
export function shoreWalk(parent: T.Group, footprint: (x: number, z: number, w: number, d: number) => void) {
  const rand = seeded(876)
  const boards = ['#bc9f7a', '#b19472', '#bfa788', '#ac9276']
  const post = '#82694e',
    steel = '#394344'
  const lantern = new T.MeshStandardMaterial({ color: '#e2d2b9', emissive: '#ffbb6a', emissiveIntensity: 0 })
  const z = -12.72
  for (let i = 0; i < 600; i++) {
    const x = -54.9 + i * 0.2
    box(parent, boards[Math.floor(rand() * 4)], x, 0.103, z, 0.194, 0.096, 1.7)
  }
  for (const sign of [-1, 1]) box(parent, post, 5, 0.047, z + sign * 0.76, 120, 0.104, 0.115)
  for (let i = 0; i <= 60; i++) {
    const x = -55 + i * 2
    cyl(parent, post, x, 0.43, z - 0.84, 0.071, 0.96)
    if (i % 3 === 0) {
      cyl(parent, lantern, x, 0.95, z - 0.84, 0.073, 0.11)
      cyl(parent, steel, x, 1.026, z - 0.84, 0.092, 0.044)
    } else cyl(parent, steel, x, 0.91, z - 0.84, 0.075, 0.04)
    if (i === 60) continue
    for (const s of [-1, 1])
      box(parent, '#b7a887', x + 1 + s * 0.5, 0.657, z - 0.84, 1.02, 0.037, 0.037).rotation.z = s * 0.14
  }
  // Slatted benches face the water. Leave the deck and the closing camera clear.
  for (const x of [-42, -23, -7, 12, 28, 43, 58]) {
    const bz = -11.48
    footprint(x, bz, 1.74, 0.79)
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) box(parent, steel, x + s * 0.77, 0.22, bz + t * 0.19, 0.07, 0.44, 0.065)
      box(parent, steel, x + s * 0.77, 0.68, bz + 0.26, 0.061, 0.63, 0.061).rotation.x = 0.15
    }
    for (let i = 0; i < 4; i++) box(parent, post, x, 0.463, bz - 0.2 + i * 0.13, 2, 0.065, 0.118)
    for (let i = 0; i < 3; i++)
      box(parent, boards[1], x, 0.647 + i * 0.138, bz + 0.19 + 0.02 * i, 2, 0.116, 0.055).rotation.x = 0.15
  }
  return lantern
}

// Small anchored sailboats give the far bank a sense of scale.
export function boats(parent: T.Group, seaLevel: number) {
  const linen = '#f2eee2'
  for (const [x, z, heading, scale] of [
    [-41, -71, 0.56, 0.87],
    [26, -96, -0.38, 1],
    [67, -62, 0.92, 0.73],
  ]) {
    const boat = new T.Group()
    const hull = new T.Shape()
    hull.moveTo(-3.4, 0.56)
    hull.lineTo(-2.8, -0.21)
    hull.lineTo(2.44, -0.21)
    hull.lineTo(3.65, 0.69)
    hull.quadraticCurveTo(0.2, 0.24, -3.4, 0.56)
    mesh(
      boat,
      new T.ExtrudeGeometry(hull, { depth: 1.54, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.06 }),
      linen,
      0,
      0,
      -0.77,
    )
    box(boat, '#435e70', -0.25, 0.29, 0, 5.76, 0.105, 1.71)
    box(boat, linen, -0.34, 0.65, 0, 2.94, 0.57, 1.36)
    box(boat, '#334953', -0.34, 0.74, 0, 2.63, 0.23, 1.395)
    cyl(boat, '#d3d0c6', 0.32, 4, 0, 0.05, 8)
    for (const [reach, top, foot] of [
      [-3, 7.85, 1.58],
      [3.34, 7.14, 1.13],
    ]) {
      const sail = new T.Shape()
      sail.moveTo(0.33, top)
      sail.lineTo(reach, foot + 0.28)
      sail.lineTo(0.33, foot)
      sail.closePath()
      mesh(boat, new T.ExtrudeGeometry(sail, { depth: 0.026, bevelEnabled: false }), linen)
    }
    boat.position.set(x, seaLevel, z)
    boat.rotation.y = heading
    boat.scale.setScalar(scale)
    boat.updateMatrix()
    for (const part of [...boat.children]) {
      part.applyMatrix4(boat.matrix)
      part.castShadow = false
      parent.add(part)
    }
  }
}
