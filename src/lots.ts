import * as T from 'three'
import { box, cyl, mesh, seeded } from './parts'
import { fenceRun } from './natchez'

type Lot = [
  x: number,
  opposite: boolean,
  floors: number,
  front: number,
  width: number,
  depth: number,
  roof: 'cape' | 'gable' | 'hip' | 'lantern' | 'terrace' | 'cross',
  porchWidth: number,
  parking: 'pad' | 'side' | 'garage',
  garden: 'arbor' | 'pool' | 'kitchen' | 'dining',
]
// Fronts face local +Z. Leave the center parcel and the shoreline promenade clear.
export const lots: Lot[] = [
  [-45.9, false, 2, 7.3, 10.2, 10.2, 'cross', 3, 'pad', 'kitchen'],
  [-32, false, 1, 8, 8.6, 12, 'cape', 6.4, 'side', 'dining'],
  [-17.7, false, 1, 7.35, 8, 11, 'gable', 7.6, 'garage', 'arbor'],
  [17.7, false, 2, 8.65, 8, 11.8, 'hip', 4.8, 'garage', 'pool'],
  [32, false, 1, 6.65, 10.6, 9.6, 'terrace', 3.4, 'pad', 'dining'],
  [47, false, 2, 8.2, 8.6, 12, 'lantern', 8.2, 'side', 'arbor'],
  [60.7, false, 1, 7.6, 10, 11, 'cross', 3.2, 'pad', 'pool'],
  [-46.25, true, 1, 7.2, 10.6, 10, 'hip', 5.4, 'pad', 'dining'],
  [-33, true, 2, 8.8, 8.4, 12, 'gable', 8, 'side', 'kitchen'],
  [-18, true, 1, 6.8, 10.9, 10, 'cape', 3, 'pad', 'pool'],
  [-3, true, 2, 7.6, 9, 11, 'lantern', 8.6, 'side', 'arbor'],
  [12, true, 1, 8.5, 8.2, 12.2, 'cross', 3, 'side', 'dining'],
  [27, true, 2, 6.3, 10.5, 9.4, 'terrace', 5, 'pad', 'arbor'],
  [42, true, 1, 8.1, 9, 11.4, 'gable', 4.5, 'side', 'kitchen'],
  [57, true, 2, 7, 10, 10, 'cape', 5.1, 'pad', 'dining'],
]
const blossom = new T.SphereGeometry(1, 6, 4)
const shade = new T.ConeGeometry(1.42, 0.52, 10)
const timber = '#906848',
  stone = '#d7ccba',
  leaf = '#536934'
const pool = new T.MeshStandardMaterial({ color: '#40969b', roughness: 0.14, metalness: 0.18 })

export function landscape(
  group: T.Group,
  lot: Lot,
  id: number,
  porch: number,
  glass: T.Material,
  plant: (x: number, z: number) => void,
) {
  const [x, opposite, , front, width, depth, , , parking, garden] = lot
  const side = opposite || x > 0 ? 1 : -1
  const rear = front - depth,
    rand = seeded(2001 + id)
  const pad = parking === 'pad'
  const driveX = side * (width / 2 + (pad ? -0.6 : parking === 'garage' ? 2 : 1.72))
  const start = front + (pad ? 0.5 : parking === 'garage' ? -0.16 : -5.6)
  const paving = [stone, '#999590', '#b18a72', '#b6ada0'][id % 4]
  // Expansion joints and grass between wheel tracks on older drives.
  const strips = id === 1 || id === 11 || id === 13
  const sections = Math.ceil((15.45 - start) / 2.2)
  const length = (15.45 - start) / sections
  for (let i = 0; i < sections; i++) {
    const z = start + (i + 0.5) * length
    if (strips)
      for (const offset of [-0.87, 0.87]) box(group, paving, driveX + offset, 0.019, z, 0.77, 0.04, length - 0.023)
    else box(group, paving, driveX, 0.019, z, 3.16, 0.04, length - 0.023)
  }
  box(group, paving, driveX, 0.032, 16.23, 3.36, 0.064, 1.56)
  const pathStart = front + porch + 0.63
  const steps = Math.ceil((15.47 - pathStart) / 0.88)
  for (let j = 0; j < steps; j++) {
    const step = (15.47 - pathStart) / steps
    box(
      group,
      id % 2 ? stone : '#b6ada0',
      0,
      0.022,
      pathStart + step * (j + 0.5),
      1.32,
      0.044,
      step - (id % 3 === 0 ? 0.13 : 0.014),
    )
  }
  if (id % 3 !== 0) box(group, paving, driveX / 2, 0.017, pathStart + 0.59, Math.abs(driveX) - 1.2, 0.034, 0.88)
  if (id === 1 || id === 11) {
    for (const edge of [-1, 1])
      for (const z of [start + 0.3, front - 0.3])
        box(group, timber, driveX + edge * 1.42, 1.34, z, 0.14, 2.68, 0.14)
    box(group, '#455361', driveX, 2.72, front - 2.8, 3.32, 0.17, 6.1)
  }
  const petals = ['#daa7a2', '#eee0bd', '#aa8bab', '#c58356'][id % 4]
  function border(cx: number, z: number, count: number) {
    for (let k = 0; k < count; k++) {
      const a = rand() * 6.28,
        r = rand() * 0.83
      const px = cx + Math.cos(a) * r,
        pz = z + Math.sin(a) * r * 0.71
      plant(px, pz)
      for (let j = 0; j < 5; j++) {
        const size = 0.055 + rand() * 0.07
        mesh(
          group,
          blossom,
          petals,
          px + rand() * 0.59 - 0.3,
          0.48 + rand() * 0.25,
          pz + rand() * 0.52 - 0.26,
        ).scale.set(size, size * 0.84, size)
      }
    }
  }
  for (const sign of [-1, 1]) {
    const end = sign === side ? Math.abs(driveX) - 1.82 : 6.32
    if ([2, 5, 8, 10, 14].includes(id))
      fenceRun(group, Math.min(sign * 0.95, sign * end), Math.max(sign * 0.95, sign * end), 15.04)
    if (id % 3 === 1 || id === 2)
      for (let k = 1.45; k < end - 0.25; k += 0.63) plant(k * sign, 14.38 + rand() * 0.26)
    if (sign !== side || id % 3 === 0)
      for (let k = 1.46; k < end - 0.28; k += 0.59) plant(sign * k, pathStart + 0.08 + rand() * 0.31)
  }
  border(-side * (2.6 + rand() * 2.1), id % 2 ? 13.9 : pathStart + 0.27, 7)
  if (!pad) border(side * 2.37, 13.7, 5)
  // Glazed garden doors and a shallow terrace, scaled to the available rear lawn.
  const span = garden === 'pool' ? 8 : 4.2 + rand() * 2.5
  box(group, stone, 0, 0.16, rear - 1.48, span, 0.32, 2.96)
  for (const sign of [-1, 1]) {
    box(group, stone, sign * 0.59, 1.53, rear - 0.05, 1.18, 2.42, 0.13)
    box(group, glass, sign * 0.59, 1.53, rear - 0.13, 1.04, 2.23, 0.06)
  }
  box(group, stone, 0, 0.08, rear - 3.12, 2, 0.16, 0.32)
  if (garden === 'pool') {
    const z = rear - 4.04
    box(group, stone, 0, 0.14, z, 8, 0.28, 2.92)
    box(group, pool, 0, 0.286, z, 7.4, 0.024, 2.4)
    for (const dx of [1.85, 2.93]) {
      box(group, timber, dx, 0.44, rear - 1.5, 0.79, 0.24, 2.03)
      box(group, '#eee0bd', dx, 0.58, rear - 1.5, 0.72, 0.1, 1.98)
      box(group, '#eee0bd', dx, 0.78, rear - 0.84, 0.72, 0.1, 0.81).rotation.x = -0.52
    }
  } else if (garden === 'kitchen') {
    for (let i = 0; i < 3; i++) {
      const px = -3 + i * 2.16
      box(group, timber, px, 0.2, rear - 4.78, 1.32, 0.4, 2.16)
      box(group, '#503829', px, 0.4, rear - 4.78, 1.18, 0.05, 2)
      for (let j = 0; j < 8; j++)
        mesh(
          group,
          blossom,
          leaf,
          px + ((j % 2) - 0.5) * 0.51,
          0.54,
          rear - 5.54 + Math.floor(j / 2) * 0.49,
        ).scale.set(0.26, 0.24 + rand() * 0.23, 0.26)
    }
  } else {
    if (garden === 'arbor') {
      for (const sign of [-1, 1]) {
        for (const z of [rear - 0.22, rear - 2.76])
          box(group, timber, sign * (span / 2 - 0.19), 1.66, z, 0.16, 2.7, 0.16)
        box(group, timber, 0, 3, rear - 1.5 + sign * 1.29, span + 0.27, 0.24, 0.14)
      }
      for (let dx = -span / 2; dx <= span / 2; dx += 0.42)
        box(group, timber, dx, 3.17, rear - 1.5, 0.105, 0.19, 3.54)
    } else {
      mesh(group, shade, id % 2 ? '#b5684b' : stone, -0.88, 2.69, rear - 1.53)
    }
    cyl(
      group,
      timber,
      -0.88,
      garden === 'arbor' ? 0.71 : 1.45,
      rear - 1.53,
      0.055,
      garden === 'arbor' ? 0.78 : 2.25,
    )
    cyl(group, timber, -0.88, 1.1, rear - 1.53, 0.79, 0.1)
    for (const dx of [-1.98, 0.22])
      for (const dz of [-0.43, 0.43]) {
        box(group, timber, dx, 0.54, rear - 1.53 + dz, 0.53, 0.44, 0.56)
        box(group, stone, dx, 0.8, rear - 1.53 + dz, 0.53, 0.09, 0.56)
      }
  }
  border(-side * 4.93, rear - 2.4, 6)
  for (let j = 0; j < 12; j++) plant(side * (6.63 + rand() * 0.29), -8.76 + j * 0.62)
  if (opposite) for (let j = 0; j < 14; j++) plant(-5.1 + j * 0.76, -9 + rand() * 0.4)
}
