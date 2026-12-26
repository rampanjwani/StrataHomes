import { textures } from './renderAssets'
import * as T from 'three'
import { batch, box, group, mesh, seeded } from './parts'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const trim = '#eee9dd',
  seal = '#322e29'
const paint = (color: string, metalness = 0.25, roughness = 0.49) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })

export function carriageDoor(g: T.Group, redraw: () => void) {
  const oak = textures().load('./interior/oak_veneer_01.webp', redraw)
  oak.wrapS = oak.wrapT = T.RepeatWrapping
  oak.anisotropy = 6
  oak.colorSpace = T.SRGBColorSpace
  const hardware = paint('#292824', 0.74, 0.32)
  const wood = new T.MeshStandardMaterial({
    map: oak,
    color: '#d7c5b2',
    roughness: 0.54,
    bumpMap: oak,
    bumpScale: 0.001,
  })
  wood.name = 'Garage oak'
  const rand = seeded(81)
  // Map grain along each piece of joinery, offsetting adjacent cuts.
  function board(x: number, y: number, z: number, w: number, h: number, d: number, vertical = false) {
    const geo = w > 0.25 && h > 0.07 ? new RoundedBoxGeometry(w, h, d, 1, 0.006) : new T.BoxGeometry(w, h, d)
    const { uv, position } = geo.attributes
    const a = rand(),
      b = rand()
    for (let i = 0; i < uv.count; i++) {
      const u = position.getX(i),
        v = position.getY(i)
      uv.setXY(i, a + (vertical ? u : v) * 1.14, b + (vertical ? v : u) * 0.57)
    }
    mesh(g, geo, wood, x, y, z)
  }
  box(g, seal, 6.18, 1.56, 8.96, 5.29, 1.86, 0.022)
  for (const side of [-1, 1]) {
    const x = 6.18 + side * 1.319
    for (const edge of [-1, 1]) board(x + edge * 1.25, 1.566, 9.012, 0.123, 1.81, 0.082, true)
    for (const y of [0.733, 1.564, 2.393]) board(x, y, 9.011, 2.377, 0.143, 0.08)
    for (const y of [1.149, 1.98]) {
      for (const offset of [-0.397, 0.397]) board(x + offset, y, 9.01, 0.091, 0.685, 0.078, true)
      for (const offset of [-0.794, 0, 0.794]) {
        const px = x + offset
        for (let j = -2; j <= 2; j++) board(px + j * 0.137, y, 8.996, 0.134, 0.656, 0.043, true)
        for (const sign of [-1, 1]) {
          board(px + sign * 0.35, y, 9.026, 0.032, 0.694, 0.043, true)
          board(px, y + sign * 0.33, 9.026, 0.673, 0.034, 0.043)
        }
      }
    }
    const pull = 6.18 + side * 0.129
    box(g, hardware, pull, 1.553, 9.07, 0.068, 0.324, 0.02)
    for (const sign of [-1, 1]) box(g, hardware, pull, 1.553 + sign * 0.106, 9.096, 0.026, 0.025, 0.059)
    box(g, hardware, pull, 1.553, 9.125, 0.026, 0.229, 0.029)
    for (const y of [0.77, 2.371]) {
      const end = 6.18 + side * 2.55
      box(g, hardware, end - side * 0.206, y, 9.069, 0.488, 0.052, 0.023)
      box(g, hardware, end, y, 9.085, 0.044, 0.139, 0.045)
      for (const offset of [0.09, 0.33, 0.422])
        mesh(
          g,
          new T.CylinderGeometry(0.013, 0.013, 0.011, 8),
          hardware,
          end - side * offset,
          y,
          9.085,
        ).rotation.x = Math.PI / 2
    }
    box(g, trim, 6.18 + side * 2.713, 1.88, 9.029, 0.146, 2.52, 0.123)
  }
  for (let i = 0; i < 7; i++) board(3.54 + i * 0.88, 2.74, 8.931, 0.115, 0.534, 0.053, true)
  board(6.18, 3.006, 8.936, 5.38, 0.099, 0.06)
  board(6.18, 2.489, 8.961, 5.38, 0.087, 0.088)
  box(g, trim, 6.18, 3.121, 9.03, 5.58, 0.138, 0.132)
  box(g, trim, 6.18, 3.206, 9.049, 5.72, 0.044, 0.19)
  box(g, seal, 6.18, 0.65, 9.016, 5.29, 0.031, 0.063)
}

export function exteriorDetails(roof: T.Object3D, glazing: T.Object3D) {
  const eaves = group(roof),
    frames = group(glazing)
  const zinc = paint('#5a5a56', 0.52, 0.51),
    cap = paint('#464849', 0.12, 0.82)
  // Slopes, valleys and ridge limits follow the staged roof mesh.
  function ridge(x: number, y: number, z: number, length: number, pitch: number, yaw = 0) {
    const count = Math.ceil(length / 0.31)
    const transform = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
    for (let i = 0; i < count; i++)
      for (const sign of [-1, 1]) {
        const segment = box(
          eaves,
          cap,
          sign * 0.067,
          -0.067 * pitch + 0.032,
          ((i + 0.5) * length) / count,
          0.146 * Math.hypot(1, pitch),
          0.031,
          length / count + 0.009,
        )
        segment.rotation.z = -sign * Math.atan(pitch)
        segment.rotation.x = 0.036
        segment.applyMatrix4(transform)
      }
  }
  ridge(-4.39, 7.22, 2.32, 6.28, 1.084)
  ridge(6.18, 6.76, 1.23, 8.27, 0.895)
  ridge(-9.64, 8.63, 0.71, 10.24, 0.874, Math.PI / 2)
  for (const [cx, bottom, peak, half, z] of [
    [-4.39, 3.53, 7.22, 3.405, 8.6],
    [6.18, 3.53, 6.76, 3.61, 9.5],
  ]) {
    for (const sign of [-1, 1]) {
      const angle = -sign * Math.atan2(peak - bottom, half)
      const span = Math.hypot(half, peak - bottom)
      box(
        eaves,
        zinc,
        cx + (sign * half) / 2,
        (bottom + peak) / 2 - 0.01,
        z + 0.032,
        span + 0.04,
        0.047,
        0.073,
      ).rotation.z = angle
      box(
        eaves,
        trim,
        cx + (sign * half) / 2,
        (bottom + peak) / 2 - 0.164,
        z + 0.004,
        span,
        0.064,
        0.085,
      ).rotation.z = angle
    }
  }
  // Rainwater channels, rolled lips and drop pipes along the outer eaves.
  for (const [x, start, end, wall] of [
    [-9.64, -5.14, 6.55, -9.51],
    [9.79, -5.14, 9.5, 9.59],
    [-7.79, 6.55, 8.6, -7.57],
    [-0.98, 6.55, 8.6, -1.16],
    [2.57, 4.93, 9.5, 2.79],
  ]) {
    const sign = Math.sign(x - wall)
    const center = x + sign * 0.091
    box(eaves, trim, center, 3.422, (start + end) / 2, 0.147, 0.123, end - start)
    box(eaves, zinc, center, 3.487, (start + end) / 2, 0.123, 0.01, end - start - 0.03)
    box(eaves, trim, center + sign * 0.069, 3.48, (start + end) / 2, 0.036, 0.037, end - start)
    if (end - start < 3) continue
    const z = end - 0.76
    box(frames, trim, wall, 1.591, z, 0.083, 3.02, 0.094)
    box(frames, trim, (center + wall) / 2, 3.25, z, 0.086, Math.hypot(0.33, center - wall), 0.096).rotation.z =
      -Math.atan2(center - wall, 0.33)
    for (const y of [0.58, 2.76]) box(frames, zinc, wall, y, z, 0.093, 0.029, 0.103)
  }
  // Layered casings and pitched sills sit outside the existing operable frames.
  function surround(g: T.Group, x: number, y: number, z: number, w: number, h: number) {
    for (const sign of [-1, 1]) {
      box(g, trim, x + sign * (w / 2 + 0.061), y, z, 0.102, h + 0.09, 0.09)
      box(g, seal, x + sign * (w / 2 + 0.004), y, z - 0.025, 0.022, h, 0.063)
    }
    box(g, trim, x, y + h / 2 + 0.063, z, w + 0.243, 0.116, 0.113)
    box(g, zinc, x, y + h / 2 + 0.13, z + 0.015, w + 0.3, 0.019, 0.154)
    box(g, trim, x, y - h / 2 - 0.034, z + 0.032, w + 0.316, 0.066, 0.188).rotation.x = 0.1
    box(g, trim, x, y - h / 2 - 0.102, z, w + 0.182, 0.073, 0.07)
  }
  for (const x of [-8.16, -6.305, -2.475, -0.64]) surround(frames, x, 2.1, 6.114, 0.766, 2.094)
  surround(frames, 1.51, 2.1, 4.64, 1.215, 1.198)
  surround(eaves, 6.18, 4.635, 9.015, 0.586, 0.89)
  surround(eaves, -4.38, 4.74, 7.982, 1.21, 1.23)
  batch(eaves)
  batch(frames)
}

// Separate slabs with shallow rounded edges expose a narrow joint below.
// A flush apron meets the existing street walk before the curb.
export function driveway(g: T.Group, concrete: T.Material) {
  // Continue the porch into the return between the two gables, supporting the corner planter.
  const landing = (x: number, z: number, nx: number, nz: number, w: number, d: number) => {
    const dx = w / nx,
      dz = d / nz
    box(g, '#796454', x + w / 2, 0.29, z + d / 2, w, 0.58, d)
    for (let col = 0; col < nx; col++)
      for (let row = 0; row < nz; row++)
        box(g, concrete, x + (col + 0.5) * dx, 0.605, z + (row + 0.5) * dz, dx - 0.009, 0.07, dz - 0.009)
  }
  landing(-1.18, 6.12, 6, 3, 4.02, 1.96)
  landing(0.16, 4.67, 4, 2, 2.68, 1.45)
  for (let i = 0; i < 4; i++) box(g, concrete, 0.83, 0.08 * (4 - i), 8.24 + i * 0.31, 4.02, 0.16 * (4 - i), 0.305)
  const z0 = 9.015,
    z1 = 15.47,
    run = z1 - z0,
    fall = 0.573
  const slope = Math.atan2(fall, run),
    length = Math.hypot(run, fall)
  const paver = new RoundedBoxGeometry(2.655, 0.127, length / 3 - 0.018, 1, 0.013)
  const base = box(g, '#605950', 6.18, -0.017, (z0 + z1) / 2, 5.68, 0.695, length)
  base.rotation.x = slope
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const t = (i + 0.5) / 3
      mesh(g, paver, concrete, 6.18 + side * 1.337, 0.628 - t * fall - 0.063, (1 - t) * z0 + t * z1).rotation.x =
        slope
    }
    for (let i = 0; i < 28; i++) {
      const t = (i + 0.5) / 28
      box(
        g,
        ['#8e7765', '#806a5a', '#927665', '#76655a'][(i * 7 + Math.floor(i / 5)) % 4],
        6.18 + side * 2.758,
        0.628 - t * fall - 0.062,
        z0 + t * run,
        0.158,
        0.125,
        length / 28 - 0.009,
      ).rotation.x = slope
    }
  }
  box(g, concrete, 6.18, 0.022, 16.228, 5.68, 0.084, 1.533)
}
