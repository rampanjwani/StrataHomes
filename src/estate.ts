import { paintCanvas } from './renderAssets'
import { reflectHorizon } from './reflections'
import { shoreWalk, boats } from './waterfront'
import { parkedCars } from './vehicles'
import * as T from 'three'
import { batch, box, group, mesh, seeded, smooth } from './parts'
import { lots, landscape } from './lots'
import { wind } from './weather'

// Bake the neighbourhood into shared materials. Only the grove needs instancing.
export function estate(
  parent: T.Group,
  sky: T.Texture,
  profile: T.Texture,
  night: T.IUniform<number>,
  map: (s: string) => T.Texture,
  time: T.IUniform<number>,
  seaLevel: number,
) {
  const village = group(parent)
  const shingles = map('shingle')
  const roofs = ['#625e5b', '#48515a', '#9a735d'].map(
    (color) => new T.MeshStandardMaterial({ map: shingles, color, roughness: 0.89 }),
  )
  const trim = '#ebe5d8',
    glass = new T.MeshStandardMaterial({
      color: '#243b49',
      normalMap: map('modular_glass_n'),
      normalScale: new T.Vector2(0.3, 0.3),
      metalness: 0.36,
      roughness: 0.11,
      envMapIntensity: 1.4,
    }),
    drive = '#b6ada0',
    brick = '#82513a'
  const details = [
    '#a46b54',
    '#ecdfcb',
    '#a4bdc3',
    '#c3d1c4',
    '#d6c7af',
    '#8cabb7',
    '#d2af83',
    '#a9b298',
    '#6c8591',
    '#e8d5ba',
    '#d5dddc',
    '#9eaba2',
    '#dfd4c3',
    '#a65e4e',
    '#81949c',
  ]
  const shade = paintCanvas()
  shade.width = shade.height = 512
  const ctx = shade.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 512, 512)
  ctx.translate(256, 96)
  ctx.scale(3, 3)
  function footprint(x: number, z: number, w: number, d: number) {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(w, d)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, '#000b')
    g.addColorStop(1, '#0000')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  function wing(
    siding: string,
    slate: T.Material,
    bx: number,
    bz: number,
    width: number,
    depth: number,
    eaves: number,
    pitch: number,
  ) {
    box(village, siding, bx, eaves / 2, bz, width, eaves, depth)
    const rise = Math.tan(pitch) * width * 0.5
    const apex = new T.Shape()
    apex.moveTo(-width / 2, 0)
    apex.lineTo(0, rise)
    apex.lineTo(width / 2, 0)
    apex.closePath()
    mesh(village, new T.ExtrudeGeometry(apex, { depth, bevelEnabled: false }), siding, bx, eaves, bz - depth / 2)
    for (const s of [-1, 1]) {
      box(
        village,
        slate,
        bx + s * width * 0.25,
        eaves + rise * 0.5,
        bz,
        (width * 0.5) / Math.cos(pitch) + 0.42,
        0.13,
        depth + 0.64,
      ).rotation.z = -pitch * s
      box(village, trim, bx + s * (width * 0.5 + 0.1), eaves - 0.14, bz, 0.11, 0.19, depth + 0.46)
    }
    box(village, slate, bx, eaves + rise + 0.07, bz, 0.19, 0.13, depth + 0.68)
  }

  // Four sloped faces share a short ridge. UVs follow each eave.
  function hip(material: T.Material, half: number, depth: number, y: number, z: number) {
    const a = half + 0.34,
      b = depth / 2 + 0.34,
      rise = half * 0.53
    const r = Math.max(0.35, b - a)
    const corners = [
      [-a, 0, b],
      [a, 0, b],
      [a, 0, -b],
      [-a, 0, -b],
      [0, rise, r],
      [0, rise, -r],
    ]
    const indices = [0, 1, 4, 1, 2, 5, 1, 5, 4, 2, 3, 5, 3, 0, 4, 3, 4, 5]
    const roof = new T.BufferGeometry()
    roof.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        indices.flatMap((i) => corners[i]),
        3,
      ),
    )
    roof.setAttribute(
      'uv',
      new T.Float32BufferAttribute(
        indices.flatMap((i) => [corners[i][0] / 9 + 0.5, corners[i][2] / 12 + 0.5]),
        2,
      ),
    )
    roof.computeVertexNormals()
    mesh(village, roof, material, 0, y, z)
    box(village, trim, 0, y - 0.06, z, 2 * a, 0.14, 2 * b)
    box(village, material, 0, y + rise, z, 0.18, 0.12, 2 * r + 0.14)
  }

  // Street-facing homes flank the construction lot and remain occupied throughout the build.
  const lit = glass.clone()
  reflectHorizon(glass, sky, profile, night)
  reflectHorizon(lit, sky, profile, night)
  lit.emissive.set('#ffca87')
  // A local +Z front lets the same joinery face either sidewalk.
  const gardens: [number, number][] = []
  for (const [style, lot] of lots.entries()) {
    const [x, opposite, floors, front, width, depth, roof, porchWidth, parking] = lot
    const garageSide = parking === 'garage' ? Math.sign(x) : 0
    const start = village.children.length
    const h = floors * 2.88 + 0.4,
      w = width / 2
    const siding = details[style],
      slate = roofs[[0, 1, 0, 1, 0, 1, 2, 0, 1, 0, 1, 2, 1, 0, 0][style]]
    const direction = opposite ? -1 : 1,
      origin = opposite ? 41.8 : 0
    const worldZ = (z: number) => origin + direction * z
    const porch = porchWidth > 6 ? 2.26 : porchWidth < 4 ? 1.22 : 1.81
    const roofPitch = [0.48, 0.58, 0.41, 0.51][style % 4]
    const panel = ['#45615f', '#455361', '#824336', '#535049'][style % 4]
    const center = front - depth / 2
    const gable = roof === 'gable'
    if (roof === 'cape' || roof === 'cross') {
      const pitch = roof === 'cape' ? 0.57 : 0.41
      wing(siding, slate, 0, 0, depth, width, h, pitch)
      const turn = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 0, center)
      for (const part of village.children.slice(start)) part.applyMatrix4(turn)
      if (roof === 'cape') {
        for (const dx of [-w * 0.55, w * 0.55]) {
          const face = front - 1.03
          wing(trim, slate, dx, face - 1.55, 1.89, 3.1, h + 1.97, 0.53)
          box(village, glass, dx, h + 1.32, face + 0.05, 1.21, 1.1, 0.1)
          box(village, trim, dx, h + 1.32, face + 0.12, 0.07, 1.12, 0.06)
        }
      } else {
        const dx = (style === 6 ? -1 : 1) * w * 0.57
        wing(siding, slate, dx, front - 1.5, w * 0.83, 5.4, h + 0.05, 0.65)
        for (let i = 0; i < floors; i++) {
          box(village, trim, dx, 1.65 + 2.88 * i, front + 1.25, 2.56, 1.98, 0.15)
          for (const offset of [-0.78, 0, 0.78])
            box(village, glass, dx + offset, 1.65 + 2.88 * i, front + 1.35, 0.71, 1.76, 0.08)
        }
      }
    } else if (gable) wing(siding, slate, 0, center, width, depth, h, roofPitch)
    else {
      box(village, siding, 0, h / 2, center, width, h, depth)
      if (roof === 'terrace') {
        box(village, panel, 0, h, center, width + 1, 0.26, depth + 0.9)
        box(village, trim, 0, h + 0.17, center, width + 0.94, 0.16, depth + 0.85)
        const dx = style === 4 ? -1.95 : 1.95
        box(village, '#906848', dx, h + 0.92, center, 5.6, 1.43, depth * 0.59)
        box(village, panel, dx, h + 1.68, center, 6.34, 0.19, depth * 0.67)
        for (const sign of [-1, 1])
          for (let i = -2; i <= 2; i++)
            box(village, glass, dx + i, h + 1.05, center + sign * depth * 0.295, 0.94, 0.89, 0.12)
      } else hip(slate, w, depth, h, center)
    }
    if (roof === 'lantern') {
      const y = h + 1.72
      box(village, trim, 0, y, front - depth / 2, 2.4, 2.65, 2.4)
      for (const sign of [-1, 1])
        for (const j of [-0.72, 0, 0.72]) {
          box(village, glass, j, y + 0.74, front - depth / 2 + sign * 1.21, 0.59, 0.89, 0.035)
          box(village, glass, sign * 1.21, y + 0.74, front - depth / 2 + j, 0.035, 0.89, 0.59)
        }
      hip(slate, 1.2, 2.4, y + 1.33, front - depth / 2)
    }
    if (roof === 'cape' || style === 2 || style === 7) {
      box(village, brick, w * 0.62, h + 0.31, front - depth * 0.67, 0.76, 3.4, 0.82)
      box(village, slate, w * 0.62, h + 2.04, front - depth * 0.67, 0.92, 0.16, 0.99)
    }
    footprint(x, worldZ(front - depth / 2), width, depth * 0.88)
    box(village, brick, 0, 0.18, front - depth / 2, width + 0.14, 0.36, depth + 0.14)
    // Horizontal siding, corner boards and gable rake trim.
    for (let i = 1; i < h / 0.22; i++) box(village, siding, 0, i * 0.22, front + 0.012, width, 0.028, 0.038)
    for (const sign of [-1, 1]) {
      if (style % 3 === 0) {
        box(village, trim, sign * w, h * 0.5, front - 0.04, 0.17, h, 0.15)
        for (let j = 0; j < 3; j++)
          box(village, trim, sign * w, h - 0.19, front - 1.5 - j * 3.32, 0.47, 0.16, 0.13)
      }
      box(village, trim, sign * (w - 0.08), h / 2, front, 0.16, h, 0.15)
      if (gable)
        box(
          village,
          trim,
          (sign * w) / 2,
          h + (Math.tan(roofPitch) * w) / 2,
          front + 0.33,
          w / Math.cos(roofPitch) + 0.4,
          0.18,
          0.07,
        ).rotation.z = -sign * roofPitch
    }
    box(village, trim, 0, h, front + 0.07, width, 0.19, 0.18)
    if (gable) box(village, trim, 0, h + 0.76, front + 0.046, 0.84, 0.88, 0.16)
    if (gable)
      for (let i = 0; i < 6; i++) box(village, panel, 0, h + 0.49 + i * 0.11, front + 0.14, 0.66, 0.067, 0.08)
    const deck = porchWidth / 2
    box(village, drive, 0, 0.19, front + porch / 2, deck * 2, 0.38, porch)
    for (let step = 0; step < 2; step++)
      box(village, trim, 0, 0.065 * (2 - step), front + porch + 0.15 + step * 0.32, 1.72, 0.13 * (2 - step), 0.32)

    const levels = floors === 2 && (roof === 'lantern' || style === 8) ? 2 : 1
    for (let level = 0; level < levels; level++) {
      const y = level * 2.88
      if (level) box(village, trim, 0, y + 0.29, front + porch / 2, deck * 2, 0.2, porch)
      box(village, panel, 0, y + 1.53, front + 0.085, 1.1, 2.32, 0.12)
      box(village, glass, 0, y + 1.97, front + 0.16, 0.84, 1.06, 0.046)
      box(village, trim, 0, y + 2.73, front + 0.16, 1.36, 0.14, 0.18)
      for (const sign of [-1, 1]) {
        for (const post of deck < 3 ? [deck - 0.11] : [1, deck - 0.11]) {
          box(village, trim, sign * post, y + 1.69, front + porch - 0.1, 0.155, 2.69, 0.155)
          box(village, trim, sign * post, y + 0.59, front + porch - 0.1, 0.27, 0.47, 0.27)
        }
        if (deck < 3) continue
        const span = deck - 1.1
        for (const rail of [0.53, 1.28])
          box(village, trim, sign * (1 + span / 2), y + rail, front + porch - 0.1, span, 0.09, 0.1)
        for (let i = 1; i < span / 0.16; i++)
          box(village, trim, sign * (1 + i * 0.16), y + 0.91, front + porch - 0.1, 0.05, 0.74, 0.05)
      }
      if (level)
        for (const rail of [0.53, 1.28]) box(village, trim, 0, y + rail, front + porch - 0.1, 2, 0.09, 0.1)
    }
    const canopyY = levels * 2.88 + 0.13
    box(village, slate, 0, canopyY, front + porch / 2, 2 * deck + 0.48, 0.14, porch + 0.55).rotation.x = 0.145
    box(village, trim, 0, canopyY - 0.2, front + porch + 0.23, 2 * deck + 0.49, 0.2, 0.105)
    for (let level = 0; level < floors; level++) {
      const y = 1.63 + level * 2.88
      for (const sign of [-1, 1]) {
        // Sill and belt courses turn the corner onto the side elevations.
        box(village, trim, sign * w, y - 1.27, front - depth / 2, 0.106, 0.13, depth + 0.08)
        box(village, trim, sign * (w - 0.06), y, front - depth, 0.14, 2.88, 0.16)
        const wx = sign * w * 0.6
        for (const end of [-1, 1]) {
          const z = front - (end === 1 ? 0 : depth)
          if (roof === 'cross' && end === 1 && sign === (style === 6 ? -1 : 1)) continue
          if (roof === 'terrace' || style === 7 || style === 3) {
            box(village, panel, wx, y, z + end * 0.09, 2.64, 2.32, 0.16)
            for (const j of [-1, 0, 1])
              box(village, j === 0 ? lit : glass, wx + j * 0.84, y, z + end * 0.18, 0.78, 2.14, 0.07)
            continue
          }
          box(village, trim, wx, y, z + end * 0.046, 1.59, 1.87, 0.16)
          box(
            village,
            (style + level + (sign === 1 ? 1 : 0)) % 3 ? lit : glass,
            wx,
            y,
            z + end * 0.14,
            1.37,
            1.63,
            0.046,
          )
          box(village, trim, wx, y, z + end * 0.17, 0.056, 1.67, 0.035)
          box(village, trim, wx, y, z + end * 0.17, 1.42, 0.06, 0.035)
          if (end === 1 && style % 3 !== 1)
            for (const edge of [-1, 1]) box(village, panel, wx + 0.99 * edge, y, z + 0.07, 0.35, 1.82, 0.084)
        }
        for (const frac of [0.19, 0.52, 0.83]) {
          if (sign === garageSide && !level && frac < 0.6) continue
          const z = front - depth * frac
          box(village, trim, sign * w, y, z, 0.13, 1.73, 1.42)
          box(village, frac === 0.52 ? lit : glass, sign * (w + 0.082), y, z, 0.05, 1.53, 1.22)
          box(village, trim, sign * (w + 0.12), y, z, 0.06, 0.064, 1.26)
          box(village, trim, sign * (w + 0.12), y, z, 0.06, 1.57, 0.055)
          box(village, trim, sign * (w + 0.1), y - 0.88, z, 0.21, 0.09, 1.59)
        }
      }
    }
    if (garageSide) {
      const gx = garageSide * (w + 2)
      wing(siding, slate, gx, front - 3.9, 4, 7.5, 2.85, 0.49)

      box(village, trim, gx, 1.17, front - 0.09, 3.32, 2.34, 0.13)
      for (let i = 1; i <= 5; i++) box(village, drive, gx, 0.39 * i, front - 0.01, 3.28, 0.031, 0.044)
      footprint(x + direction * gx, worldZ(front - 3.9), 4.1, 6)
    }
    landscape(village, lot, style, porch, glass, (dx, z) => gardens.push([x + direction * dx, worldZ(z)]))
    const transform = new T.Matrix4().makeRotationY(opposite ? Math.PI : 0).setPosition(x, 0, origin)
    for (const part of village.children.slice(start)) part.applyMatrix4(transform)
  }
  // Scored concrete walks, contrasting curb edge and a pair of entrance piers.
  for (const side of [-1, 1]) {
    const z = 20.9 + side * 4.77
    for (let i = 0; i < 82; i++) {
      const x = -54.5 + (i + 0.5) * 1.5
      box(village, i % 4 === 0 ? '#c6bdaf' : '#d1caba', x, 0.027, z, 1.489, 0.054, 1.32)
    }
    box(village, trim, 7, 0.029, z - side * 0.72, 123, 0.058, 0.12)
    for (const x of [-53.5, 67.5]) {
      box(village, trim, x, 1.04, 20.9 + side * 3.64, 0.42, 2.08, 0.42)
      box(village, trim, x, 2.11, 20.9 + side * 3.64, 0.54, 0.14, 0.54)
    }
  }
  const lantern = shoreWalk(village, footprint)
  boats(village, seaLevel)
  // Plant the back boundaries in loose groups rather than a continuous screen.
  const beds = seeded(882)
  for (let x = -54; x < 66; x += 0.63) {
    if (
      (Math.abs(x) > 13 && Math.abs(x) < 22) ||
      Math.abs(x - 60.7) < 4.4 ||
      Math.abs(x) < 5.9 ||
      Math.sin(x * 0.42) + beds() < 0.15
    )
      continue
    gardens.push([x, -9.55 + beds() * 1.6])
    gardens.push([x + 0.18, -10.29 + beds() * 0.76])
  }
  parkedCars(village, footprint, sky, profile, night)
  batch(village)
  // Realistic botanical hedges and foundation shrubs using real leaf sprays (not dot blobs).
  const leaves = map('branches')
  const crown = new T.MeshStandardMaterial({
    map: leaves,
    side: T.DoubleSide,
    alphaTest: 0.44,
    roughness: 0.82,
    vertexColors: true,
  })
  crown.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb=diffuseColor.rgb*vec3(1.15,1.48,1.02)+vec3(.045,.085,.022);',
    )
  }
  wind(crown, time, 'leaf')
  // Build a dense 3-axis crossed leaf spray geometry for hedges and foundation shrubs
  const sPos: number[] = [],
    sUv: number[] = [],
    sCol: number[] = [],
    sIdx: number[] = []
  const sRng = seeded(485)
  for (let l = 0; l < 16; l++) {
    const a = (l * Math.PI * 2) / 16 + sRng() * 0.4
    const r = 0.22 + sRng() * 0.45
    const x = Math.cos(a) * r * 0.55
    const y = (sRng() - 0.15) * 0.55
    const z = Math.sin(a) * r * 0.55
    const sz = 0.34 + sRng() * 0.22
    const dx = Math.cos(a + 0.7),
      dz = Math.sin(a + 0.7)

    const i = sPos.length / 3
    const shadeVal = 0.76 + sRng() * 0.35
    for (const [pa, pb] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      sPos.push(
        x + sz * (pa * 0.32 * dx - pb * dz),
        y + sz * (pb * 0.85 + 0.12 * pa),
        z + sz * (pa * 0.32 * dz + pb * dx),
      )
      sUv.push((l % 2) * 0.5 + (pa + 1) * 0.25, pb)
      sCol.push(shadeVal, shadeVal * 1.03, shadeVal * 0.88)
    }
    sIdx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  const shrubGeo = new T.BufferGeometry()
  shrubGeo.setAttribute('position', new T.Float32BufferAttribute(sPos, 3))
  shrubGeo.setAttribute('uv', new T.Float32BufferAttribute(sUv, 2))
  shrubGeo.setAttribute('color', new T.Float32BufferAttribute(sCol, 3))
  shrubGeo.setIndex(sIdx)
  shrubGeo.computeVertexNormals()

  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: leaves,
    alphaTest: 0.44,
  })
  wind(depth, time, 'leaf')
  const hedgeCapacity = gardens.length + 52
  const hedges = new T.InstancedMesh(shrubGeo, crown, hedgeCapacity)
  hedges.customDepthMaterial = depth
  const dummy = new T.Object3D()
  let count = 0
  const shape = seeded(485)
  for (const [x, z] of gardens) {
    const radius = 0.55 + shape() * 0.58
    footprint(x, z, 0.87, 0.71)
    dummy.position.set(x, radius * 0.4, z + shape() * 0.18)
    dummy.scale.set(radius, radius * 0.89, radius)
    dummy.rotation.set(0, shape() * Math.PI * 2, 0)
    dummy.updateMatrix()
    hedges.setMatrixAt(count, dummy.matrix)
    hedges.setColorAt(
      count++,
      new T.Color(['#677d42', '#597349', '#879344', '#49674a'][Math.floor(shape() * 4)]).multiplyScalar(
        0.78 + shape() * 0.48,
      ),
    )
  }
  // Keep planting inside each side yard, clear of the temporary site fence.
  const garden = seeded(714)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const x = side * (12.1 + garden() * 0.25)
      const z = -4 + i * 0.73
      const size = 0.74 + garden() * 0.42
      footprint(x, z, size, size)
      dummy.position.set(x, size * 0.38, z)
      dummy.rotation.set(0, garden() * Math.PI * 2, 0)
      dummy.scale.set(size, size * 0.87, size)
      dummy.updateMatrix()
      hedges.setMatrixAt(count, dummy.matrix)
      hedges.setColorAt(count++, new T.Color('#60793e').multiplyScalar(0.8 + garden() * 0.35))
    }
  }
  hedges.count = count
  hedges.castShadow = hedges.receiveShadow = true
  village.add(hedges)

  // Low foundation planting only appears once exterior work is complete.
  const border = new T.InstancedMesh(shrubGeo, crown, 240)
  const placement = new T.Object3D()
  let index = 0
  for (const [start, end] of [
    [-9.15, -5.8],
    [-2.9, 0.35],
    [0.44, 2.5],
  ]) {
    for (let x = start; x < end; x += 0.28) {
      if (index >= 240) break
      const size = 0.38 + shape() * 0.22
      placement.position.set(x, 0.14, 9.38 + shape() * 0.25)
      placement.rotation.set(0, shape() * Math.PI * 2, 0)
      placement.scale.set(size, size * 0.85, size)
      placement.updateMatrix()
      border.setMatrixAt(index, placement.matrix)
      border.setColorAt(index++, new T.Color('#809e4e').multiplyScalar(0.72 + shape() * 0.44))
    }
  }
  border.customDepthMaterial = depth
  border.count = index
  border.castShadow = border.receiveShadow = true
  village.add(border)
  const ao = new T.CanvasTexture(shade)
  return {
    footprint,
    ao,
    update(p: number) {
      lit.emissiveIntensity = 0.52 * smooth(0.61, 0.67, p)
      lantern.emissiveIntensity = 2.2 * night.value
      const t = smooth(0.572, 0.618, p)
      border.visible = t > 0.01
      const s = 0.45 + 0.55 * t
      border.scale.set(1, s, 1)
      border.position.y = -0.32 * (1 - t)
      hedges.visible = p < 0.745 || p > 0.91
    },
  }
}

export function jobSite(scene: T.Scene) {
  const stakes = group(scene),
    fenceMesh = group(stakes),
    fenceRails = group(stakes),
    lights = group(scene)
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 12; i++) {
      const x = side * 13.8,
        z = -7 + i * 1.5
      box(stakes, '#99643d', x, 0.39, z, 0.055, 0.78, 0.055)
      if (i < 12) box(fenceMesh, '#3a3426', x, 0.291, z + 0.75, 0.018, 0.53, 1.5)
    }
    for (let j = 0; j <= 8; j++) {
      const x = side * j * 1.725
      box(stakes, '#99643d', x, 0.44, -7, 0.052, 0.88, 0.052)
      if (j < 8)
        for (let k = 0; k < 5; k++)
          box(fenceRails, '#e06d24', x + side * 0.8625, 0.16 + k * 0.127, -7, 1.725, 0.08, 0.025)
    }
    for (const z of [-6.05, 9.6]) {
      box(stakes, '#d4ac76', side * 10.05, 0.4, z, 0.057, 0.8, 0.057)
      box(stakes, '#ff6424', side * 10.05, 0.73, z, 0.06, 0.13, 0.06)
      if (side === 1) box(fenceRails, '#e3d5ac', 0, 0.45, z, 20.1, 0.012, 0.012)
    }
  }
  const bulbs = new T.MeshBasicMaterial({
    color: '#ffd892',
    toneMapped: false,
  })
  // Eight pools share a single draw call. Approximate a downward-facing
  // diffuse lamp at bollard height without eight more real-time lights.
  const spill = new T.InstancedMesh(
    new T.PlaneGeometry(2.45, 2.45).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        varying vec2 offset;
        void main(){
          offset=(uv-.5)*2.45;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 offset;
        void main(){
          float r2=dot(offset,offset);
          float glow=pow(.12/(.12+r2),1.5)*(1.-smoothstep(.54,1.5,r2));
          gl_FragColor=vec4(1.,.68,.32,glow*.71);
        }`,
    }),
    8,
  )
  spill.frustumCulled = false
  lights.add(spill)
  const pool = new T.Matrix4()
  const bollardPairs: T.Group[] = []
  for (let i = 0; i < 4; i++) {
    const pair = group(lights)
    for (const sign of [-1, 1]) {
      const x = -4.38 + sign * 1.04,
        z = 11.15 + i * 0.72
      box(pair, '#302921', x, 0.165, z, 0.065, 0.33, 0.065)
      box(pair, bulbs, x, 0.345, z, 0.076, 0.062, 0.076)
    }
    batch(pair)
    bollardPairs.push(pair)
  }
  batch(stakes)
  batch(fenceMesh)
  batch(fenceRails)
  return (p: number) => {
    const showStakes = p > 0.044 && p < 0.36
    stakes.visible = showStakes
    if (showStakes) {
      const inPosts = smooth(0.044, 0.058, p)
      const inMesh = smooth(0.053, 0.066, p)
      const inRails = smooth(0.06, 0.072, p)
      const pullOut = smooth(0.29, 0.36, p)
      stakes.position.y = 0.65 * (1 - inPosts) * (1 - inPosts) + 0.9 * pullOut * pullOut
      fenceMesh.visible = inMesh > 0.01
      fenceMesh.position.y = 0.32 * (1 - inMesh) * (1 - inMesh)
      fenceRails.visible = inRails > 0.01
      fenceRails.position.y = 0.25 * (1 - inRails) * (1 - inRails)
    }
    lights.visible = p > 0.622
    if (lights.visible) {
      spill.count = 0
      for (let i = 0; i < bollardPairs.length; i++) {
        const st = 0.622 + i * 0.0055
        const t = smooth(st, st + 0.014, p)
        if (t > 0.01) {
          for (const sign of [-1, 1]) {
            pool.makeScale(t, 1, t).setPosition(-4.38 + sign * 1.04, 0.032, 11.15 + i * 0.72)
            spill.setMatrixAt(spill.count++, pool)
          }
          spill.instanceMatrix.needsUpdate = true
        }
        bollardPairs[i].visible = t > 0.01
        bollardPairs[i].position.y = 0.32 * (1 - t) * (1 - t)
      }
    }
  }
}
