import { reflectHorizon } from './reflections'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { box, cyl, mesh } from './parts'

// Cross sections run from the rear bumper to the hood. Width is half track.
type Section = [x: number, bottom: number, top: number, width: number]
function shell(rows: Section[]) {
  const points: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  const ring = [
    [-0.91, 0],
    [-1, 0.14],
    [-1, 0.7],
    [-0.91, 0.94],
    [-0.64, 1],
    [0.64, 1],
    [0.91, 0.94],
    [1, 0.7],
    [1, 0.14],
    [0.91, 0],
  ]
  for (const [i, [x, b, t, w]] of rows.entries()) {
    for (const [j, [side, h]] of ring.entries()) {
      points.push(x, b + (t - b) * h, w * side)
      uv.push(x, h)
      const k = i * 10 + j,
        l = i * 10 + ((j + 1) % 10)
      if (i) faces.push(k - 10, l, k, l, k - 10, l - 10)
    }
  }
  const end = (rows.length - 1) * 10
  for (let j = 1; j < 9; j++) faces.push(0, j + 1, j, end, end + j, end + j + 1)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

export function parkedCars(
  block: T.Group,
  footprint: (x: number, z: number, w: number, d: number) => void,
  sky: T.Texture,
  trees: T.Texture,
  night: T.IUniform<number>,
) {
  const dark = '#171b20',
    chrome = '#b2b8b8'
  const glass = new T.MeshStandardMaterial({
    color: '#1d303b',
    roughness: 0.13,
    metalness: 0.52,
    envMapIntensity: 1.4,
  })
  reflectHorizon(glass, sky, trees, night)
  const paint = ['#e6e3da', '#476271', '#983e32', '#a1a7a6', '#283444'].map(
    (color) => new T.MeshStandardMaterial({ color, metalness: 0.36, roughness: 0.24 }),
  )
  const round = new RoundedBoxGeometry(1, 1, 1, 2, 0.12)
  const arch = new T.TorusGeometry(0.36, 0.033, 5, 20, Math.PI)
  const tire = new T.TorusGeometry(0.263, 0.082, 8, 24)
  const layout: [number, number, number, boolean, number][] = [
    [-38, 10.7, 3, true, Math.PI / 2],
    [-29, 18.06, 0, false, 0],
    [-10, 18.08, 2, true, 0],
    [13.1, 18.04, 0, false, 0],
    [27, 18.1, 1, true, 0],
    [53.02, 11, 4, false, -Math.PI / 2],
    [-38.92, 30.4, 1, false, Math.PI / 2],
    [-22.85, 30.8, 3, true, -Math.PI / 2],
    [-15.1, 23.76, 0, true, Math.PI],
    [10.8, 23.78, 4, false, Math.PI],
    [16.9, 23.82, 3, false, Math.PI],
    [35.78, 31, 0, true, Math.PI / 2],
    [-23.7, 11.7, 4, true, Math.PI / 2],
    [23.7, 12.3, 3, false, -Math.PI / 2],
  ]
  for (const [x, z, index, suv, yaw] of layout) {
    const c = new T.Group()
    const body = paint[index]
    const shoulder = suv ? 1.08 : 0.95,
      roof = suv ? 1.72 : 1.47
    mesh(
      c,
      shell([
        [-2.32, 0.36, shoulder - 0.14, 0.8],
        [-2.22, 0.25, shoulder, 0.9],
        [-1.76, 0.23, shoulder + 0.02, 0.93],
        [0.85, 0.23, shoulder, 0.93],
        [1.88, 0.25, 0.89, 0.91],
        [2.25, 0.31, 0.77, 0.84],
        [2.31, 0.4, 0.66, 0.76],
      ]),
      body,
    )
    const back = suv ? -1.94 : -1.22
    mesh(
      c,
      shell([
        [suv ? -2.16 : -1.78, shoulder - 0.06, shoulder + 0.02, 0.84],
        [back, shoulder - 0.07, roof - 0.04, 0.817],
        [back + 0.25, shoulder - 0.07, roof, 0.832],
        [0.29, shoulder - 0.07, roof, 0.831],
        [0.51, shoulder - 0.07, roof - 0.055, 0.827],
        [1.24, shoulder - 0.07, shoulder + 0.01, 0.85],
      ]),
      glass,
    )
    mesh(c, round, body, (back + 0.43) / 2, roof - 0.017, 0).scale.set(0.43 - back, 0.099, 1.45)
    box(c, dark, -2.312, 0.65, 0, 0.035, 0.058, 1.46)
    box(c, chrome, -2.337, 0.67, 0, 0.013, 0.022, 0.84)
    box(c, dark, -2.337, 0.54, 0, 0.015, 0.18, 0.46)
    if (suv) {
      box(c, body, -1.98, roof - 0.02, 0, 0.26, 0.075, 1.51)
      box(c, '#ba2b20', -2.12, roof - 0.043, 0, 0.02, 0.035, 0.47)
    }
    for (const s of [-1, 1]) {
      box(c, dark, 0, 0.273, s * 0.922, 2.42, 0.09, 0.053)
      box(c, chrome, 0, 0.328, s * 0.93, 2.17, 0.018, 0.032)
      box(c, '#d88c46', 2.28, 0.73, s * 0.789, 0.068, 0.076, 0.063)
      box(c, '#e4c7a4', -2.34, shoulder - 0.19, s * 0.62, 0.012, 0.035, 0.26)
      box(c, dark, 0.836, shoulder + 0.01, s * 0.88, 0.15, 0.067, 0.17)
      if (suv) box(c, dark, -0.72, roof + 0.074, s * 0.59, 2.04, 0.055, 0.05)
      box(c, body, back + 0.035, (roof + shoulder) / 2, s * 0.81, 0.15, roof - shoulder, 0.088).rotation.x =
        -s * 0.11
      box(c, dark, -0.34, (roof + shoulder) / 2, s * 0.816, 0.105, roof - shoulder, 0.087).rotation.x = -s * 0.11
      box(
        c,
        body,
        0.852,
        (roof + shoulder) / 2 - 0.04,
        s * 0.81,
        0.094,
        Math.hypot(0.78, roof - shoulder),
        0.085,
      ).rotation.z = Math.atan2(0.75, roof - shoulder)
      box(c, chrome, -0.37, shoulder - 0.018, s * 0.858, 3.02, 0.035, 0.034)
      box(c, dark, -0.34, (shoulder + 0.25) / 2, s * 0.932, 0.014, shoulder - 0.26, 0.019)
      for (const u of [-1.1, -0.12]) box(c, chrome, u, shoulder - 0.16, s * 0.938, 0.19, 0.036, 0.033)
      mesh(c, round, body, 0.898, shoulder + 0.056, s * 0.965).scale.set(0.21, 0.131, 0.24)
      mesh(c, round, '#9d201b', -2.27, shoulder - 0.16, s * 0.635).scale.set(0.13, 0.172, 0.38)
      mesh(c, round, '#e3e9de', 2.238, 0.732, s * 0.612).scale.set(0.146, 0.13, 0.37)
      for (const u of [-1.45, 1.46]) {
        const axle = s * 0.906
        mesh(c, arch, dark, u, 0.345, s * 0.926)
        mesh(c, tire, dark, u, 0.345, axle)
        cyl(c, dark, u, 0.345, axle, 0.246, 0.14).rotation.x = Math.PI / 2
        cyl(c, chrome, u, 0.345, s * 0.982, 0.195, 0.015).rotation.x = Math.PI / 2
        cyl(c, '#373e43', u, 0.345, s * 0.992, 0.164, 0.008).rotation.x = Math.PI / 2
        for (let i = 0; i < 4; i++)
          box(c, chrome, u, 0.345, s * 1.001, 0.35, 0.038, 0.014).rotation.z = (i * Math.PI) / 4
      }
    }
    box(c, dark, 2.31, 0.542, 0, 0.03, 0.253, 1.02)
    for (let i = 0; i < 3; i++) box(c, chrome, 2.33, 0.48 + i * 0.07, 0, 0.014, 0.014, 0.98)
    for (const s of [-1, 1]) {
      box(c, dark, 2.24 * s, 0.34, 0, 0.115, 0.115, 1.62)
      box(c, '#ede6d1', s * 2.353, 0.545, 0, 0.017, 0.14, 0.34)
    }
    c.rotation.y = yaw + (z > 17 ? Math.PI : 0)
    c.scale.set(suv ? 1.04 : 0.96, 1, 1)
    c.position.set(x, z > 17 && z < 25 ? 0 : 0.04, z)
    c.updateMatrix()
    for (const part of [...c.children]) {
      part.applyMatrix4(c.matrix)
      block.add(part)
    }
    for (const u of [-1.3, 0, 1.3])
      footprint(
        x + u * Math.cos(yaw),
        z - u * Math.sin(yaw),
        yaw % Math.PI ? 1.46 : 2.02,
        yaw % Math.PI ? 2.02 : 1.46,
      )
  }
  arch.dispose()
  round.dispose()
  tire.dispose()
}
