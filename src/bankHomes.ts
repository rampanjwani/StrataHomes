import * as T from 'three'
import { box, mesh, seeded } from './parts'

type Style = 'bungalow' | 'chalet' | 'villa' | 'boathouse' | 'modern' | 'farmhouse'
type Lot = [
  bearing: number,
  setback: number,
  angle: number,
  style: Style,
  width: number,
  depth: number,
  wall: number,
  roof: number,
  jetty: number,
]
// Bearings follow the coves. A few houses sit uphill, behind the shore trees.
export const lots: Lot[] = [
  [48, 15, -20, 'chalet', 8, 10, 2, 0, 0],
  [55, 9, 8, 'bungalow', 12, 8, 0, 1, 9],
  [65, 24, -9, 'farmhouse', 13, 9, 3, 2, 0],
  [84, 11, 13, 'villa', 15, 10, 1, 3, 13],
  [90, 8, -4, 'boathouse', 6, 7, 4, 0, 7],
  [105, 21, 20, 'modern', 14, 8, 3, 2, 0],
  [114, 10, -13, 'chalet', 7, 9, 2, 2, 12],
  [119, 13, 4, 'bungalow', 10, 7, 1, 0, 0],
  [136, 12, -20, 'farmhouse', 13.5, 10, 0, 0, 11],
  [142, 9, 7, 'boathouse', 5.8, 7, 5, 1, 7],
  [153, 25, -12, 'villa', 16, 11, 1, 2, 0],
  [163, 11, 6, 'modern', 13.2, 8.5, 3, 2, 10],
  [168.6, 8, -17, 'chalet', 6.9, 7.4, 2, 0, 0],
  [181, 18, 16, 'farmhouse', 14.4, 10, 4, 2, 0],
  [187.4, 10, -14, 'bungalow', 10.8, 7, 5, 0, 12],
  [199, 22, 12, 'villa', 15.6, 10, 1, 1, 0],
  [205.3, 8, 4, 'boathouse', 6.4, 6.4, 3, 2, 6],
  [216, 12, -22, 'chalet', 8.2, 10, 2, 2, 15],
  [228, 16, 5, 'modern', 16, 8, 0, 2, 0],
  [239, 10, -12, 'farmhouse', 12, 8, 1, 0, 8],
  [245, 19, 19, 'bungalow', 10, 9, 5, 3, 0],
  [258, 10, -3, 'villa', 13.4, 10, 0, 1, 10],
  [264, 8, -8, 'boathouse', 6, 6, 4, 2, 0],
  [282, 22, 9, 'chalet', 9, 10, 3, 0, 0],
  [299, 14, -12, 'modern', 15, 10, 1, 2, 0],
]
type Finish = T.MeshLambertMaterial
export function waterfrontHouse(
  g: T.Group,
  lot: Lot,
  y: number,
  sea: number,
  finishes: {
    paint: Finish[]
    roofs: Finish[]
    trim: Finish
    timber: Finish
    pane: Finish
    lights: Finish
  },
) {
  const [bearing, setback, , style, w, d, paintId, roofId, jetty] = lot
  const { paint, roofs, trim, timber, pane, lights } = finishes
  const wall = paint[paintId],
    roof = roofs[roofId]
  const rng = seeded(Math.round(bearing * 447))
  const f = d / 2
  const lit: number[] = []
  function windowBay(x: number, dy: number, z: number, width: number, height: number, framed = true) {
    const glow = rng() < 0.42
    if (glow) lit.push(x)
    if (framed) box(g, trim, x, y + dy, z, width + 0.19, height + 0.2, 0.15)
    box(g, glow ? lights : pane, x, y + dy, z + 0.096, width, height, 0.11)
    if (framed) {
      box(g, trim, x, y + dy - height * 0.5 - 0.08, z + 0.12, width + 0.36, 0.105, 0.25)
      if (style === 'farmhouse' || style === 'bungalow')
        for (const side of [-1, 1])
          box(g, roofs[0], x + side * (width * 0.5 + 0.27), y + dy, z + 0.1, 0.31, height + 0.18, 0.13)
    }
    if (width > 1.7) box(g, framed ? trim : roof, x, y + dy, z + 0.17, 0.095, height, 0.06)
  }
  function volume(x: number, z: number, width: number, depth: number, h: number, finish = wall) {
    box(g, timber, x, y - 1.28, z, width - 0.06, 2.6, depth - 0.07)
    box(g, finish, x, y + h / 2, z, width, h, depth)
    if (style !== 'modern') {
      for (const side of [-1, 1])
        box(g, trim, x + side * (width / 2 - 0.07), y + h * 0.5, z + depth / 2, 0.14, h, 0.15)
      box(g, trim, x, y + h - 0.13, z + depth / 2, width, 0.15, 0.2)
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 2; i++)
        box(g, pane, x + s * width * 0.5, y + 1.59, z + (i - 0.5) * depth * 0.47, 0.09, 1.49, 1.3)
  }
  function gable(x: number, z: number, width: number, depth: number, h: number, rise: number) {
    const pitch = Math.atan2(2 * rise, width)
    const triangle = new T.Shape()
    triangle.moveTo(-width / 2, 0)
    triangle.lineTo(0, rise)
    triangle.lineTo(width / 2, 0)
    triangle.closePath()
    mesh(g, new T.ExtrudeGeometry(triangle, { depth, bevelEnabled: false }), wall, x, y + h, z - depth / 2)
    for (const s of [-1, 1]) {
      const length = Math.hypot(width / 2, rise) + 0.65
      box(g, roof, x + (s * width) / 4, y + h + rise / 2, z, length, 0.23, depth + 1.2).rotation.z = -s * pitch
      box(
        g,
        trim,
        x + (s * width) / 4,
        y + h + rise / 2 - 0.08,
        z + depth / 2 + 0.61,
        length,
        0.11,
        0.075,
      ).rotation.z = -s * pitch
    }
  }
  function hip(x: number, z: number, width: number, depth: number, h: number, rise: number) {
    const a = width / 2 + 0.5,
      b = depth / 2 + 0.5,
      r = Math.max(0.1, a - b * 0.86)
    const corners = [
      [-a, 0, b],
      [a, 0, b],
      [a, 0, -b],
      [-a, 0, -b],
      [-r, rise, 0],
      [r, rise, 0],
    ]
    const ids = [0, 1, 4, 4, 1, 5, 1, 2, 5, 2, 3, 5, 5, 3, 4, 3, 0, 4]
    const geo = new T.BufferGeometry()
    geo.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        ids.flatMap((i) => corners[i]),
        3,
      ),
    )
    geo.setAttribute(
      'uv',
      new T.Float32BufferAttribute(
        ids.flatMap((i) => [corners[i][0], corners[i][2]]),
        2,
      ),
    )
    geo.computeVertexNormals()
    mesh(g, geo, roof, x, y + h, z)
    box(g, roof, x, y + h - 0.1, z, 2 * a, 0.21, 2 * b)
  }
  function terrace(x: number, z: number, width: number, elevation: number, covered: boolean) {
    box(g, timber, x, y + elevation, z + 1, width, 0.24, 2.2)
    for (const s of [-0.46, 0, 0.46])
      box(
        g,
        trim,
        x + s * width,
        y + elevation + (covered ? 1.28 : 0.54),
        z + 1.91,
        0.16,
        covered ? 2.6 : 1.1,
        0.16,
      )
    box(g, trim, x, y + elevation + 1, z + 1.91, width, 0.1, 0.12)
    for (let i = 1; i < 12; i++)
      box(g, trim, x + width * (i / 12 - 0.5), y + elevation + 0.54, z + 1.91, 0.074, 0.98, 0.074)
    if (!elevation)
      for (const s of [-0.46, 0, 0.46]) box(g, timber, x + s * width, y - 0.78, z + 1.91, 0.22, 1.6, 0.22)
    if (covered) box(g, roof, x, y + elevation + 2.64, z + 1, width + 0.52, 0.18, 2.62).rotation.x = 0.14
  }
  let height = 0
  switch (style) {
    case 'villa':
      volume(0, 0, w, d, 3.26)
      hip(0, 0, w, d, 3.26, 2.12)
      volume(w * 0.1, -0.6, w * 0.68, d * 0.78, 6.43)
      hip(w * 0.1, -0.6, w * 0.68, d * 0.78, 6.43, 2.45)
      for (const s of [-1, 0, 1]) windowBay(w * (0.1 + s * 0.22), 4.94, d * 0.39 - 0.6, 1.58, 2.03)
      for (const s of [-0.36, -0.12, 0.12, 0.36]) windowBay(w * s, 1.55, f, 2.08, 2.45)
      terrace(0, f, w * 0.9, 0, true)
      height = 8.88
      break
    case 'bungalow':
      volume(0, 0, w, d, 3.23)
      hip(0, 0, w, d, 3.23, 1.98)
      for (const s of [-0.32, 0, 0.32]) windowBay(w * s, 1.62, f, 2.22, 1.83)
      terrace(w * 0.12, f, w * 0.74, 0, true)
      box(g, timber, -w * 0.34, y + 3.63, -1, 0.92, 3.41, 0.84)
      height = 5.21
      break
    case 'modern':
      for (const [x, z, width, depth, h] of [
        [0, 0, w, d, 3.1],
        [-w * 0.13, -0.45, w * 0.64, d * 0.82, 6.03],
      ]) {
        volume(x, z, width, depth, h, h > 4 ? wall : timber)
        box(g, roof, x, y + h, z, width + 1.34, 0.35, depth + 1.3)
        for (let j = 0; j < 4; j++)
          windowBay(x + (j - 1.5) * width * 0.23, h - 1.55, z + depth / 2, width * 0.217, 2.33, false)
      }
      terrace(-w * 0.12, d * 0.41 - 0.45, w * 0.71, 3.12, false)
      height = 6.23
      break
    case 'farmhouse':
      volume(0, 0, w, d, 3.47)
      hip(0, 0, w, d, 3.47, 2.82)
      volume(-w * 0.23, 1, w * 0.44, d, 5.73)
      gable(-w * 0.23, 1, w * 0.44, d, 5.73, 2.63)
      for (const x of [-0.33, -0.13]) for (const h of [1.54, 4.42]) windowBay(x * w, h, f + 1, 1.24, 1.8)
      for (const x of [0.12, 0.34]) windowBay(w * x, 1.6, f, 1.65, 2.1)
      terrace(w * 0.23, f, w * 0.51, 0, true)
      box(g, timber, w * 0.33, y + 4.87, -0.6, 0.91, 3.82, 1.07)
      height = 8.36
      break
    case 'chalet':
      volume(0, 0, w, d, 3.36)
      gable(0, 0, w, d, 3.36, 4.43)
      for (const s of [-1, 1]) windowBay(w * 0.208 * s, 1.62, f, w * 0.36, 2.59, false)
      windowBay(0, 4.48, f, w * 0.36, 1.98, false)
      terrace(0, f, w + 0.17, 0, false)
      box(g, roof, w * 0.39, y + 4.34, -1, 0.71, 5.56, 0.73)
      height = 7.8
      break
    case 'boathouse':
      volume(0, 0, w, d, 2.94)
      gable(0, 0, w, d, 2.94, 1.69)
      box(g, timber, 0, y + 1.33, f, w * 0.69, 2.66, 0.16)
      windowBay(0, 2.02, f + 0.08, w * 0.55, 0.53)
      height = 4.63
  }
  if (jetty) {
    const length = setback - f + jetty
    const x = style === 'boathouse' ? 0 : w * 0.23
    box(g, timber, x, sea + 0.69, f + length / 2, 1.35, 0.24, length)
    box(g, timber, x, sea + 0.69, f + length, jetty > 9 ? 5.1 : 2.4, 0.24, 1.85)
    for (let j = 3; j <= length; j += 3)
      for (const s of [-1, 1]) box(g, timber, x + s * 0.64, sea + 0.23, f + j, 0.14, 1.86, 0.14)
    for (let j = 0; j < 7; j++) box(g, timber, x, y - 0.26 * j, f + 2.3 + j * 0.39, 1.45, 0.27, 0.42)
  }
  return { height, lit }
}
