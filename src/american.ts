import { paintCanvas, textures } from './renderAssets'
import { exteriorDetails, driveway } from './exterior'
import { dressWindows } from './drapery'
import { homeDetails } from './homeDetails'
import { frontGarden, porchDetails } from './natchez'
import { finishes } from './houseFinishes'
import { planters } from './planters'
import * as T from 'three'
import { bedrooms } from './bedrooms'
import { batch, box, group, mesh, smooth, texture } from './parts'

const lampPositions = [
  [-3.61, 1.73, 4.68],
  [0.56, 2.84, -1.02],
  [-4.37, 2.68, 7.12],
  [-3.54, 1.72, -7.3],
  [-2.63, 2.88, 0.46],
  [2.51, 1.76, 3.16],
  [-1.94, 2.91, 4.01],
] as const

// Establish the final light counts before compiling any outdoor materials.
export function houseLights(root: T.Group, compact: boolean) {
  // Fade the two local ceiling lights between rooms outside the field of view.
  const localLights = [0, 1].map(() => {
    const light = new T.PointLight('#ffdeba', 0, 4.5, 2)
    root.add(light)
    return light
  })
  // Bring up the pendant lights on the approach to the main bedroom.
  const bedside = [-1, 1].map(() => {
    const light = new T.PointLight('#ffbc80', 0, 2.94, 2)
    root.add(light)
    return light
  })
  const lamps = lampPositions.slice(0, compact ? 5 : 7).map(([x, y, z]) => {
    const m = new T.PointLight('#ffbc7a', 0, 5.8, 2)
    m.position.set(x, y, z)
    root.add(m)
    return m
  })
  const pendant = new T.SpotLight('#ffdbac', 0, 5.8, 1.06, 0.63, 2)
  pendant.position.set(-2.54, 2.24, -0.38)
  pendant.target.position.set(-2.54, 0.64, -0.38)
  pendant.castShadow = true
  pendant.shadow.mapSize.setScalar(compact ? 512 : 1024)
  pendant.shadow.camera.near = 0.08
  pendant.shadow.bias = -0.00028
  pendant.shadow.normalBias = 0.004
  pendant.shadow.radius = 2.7
  root.add(pendant, pendant.target)
  return { localLights, bedside, lamps, pendant }
}

export function residence(
  root: T.Group,
  compact: boolean,
  redraw: () => void,
  sky: T.Texture,
  profile: T.Texture,
  glassNormal: T.Texture,
  { localLights, bedside, lamps, pendant }: ReturnType<typeof houseLights>,
  roomLighting?: T.Texture,
) {
  const get = (id: string) => root.getObjectByName(id)!
  const siding = get('siding'),
    walls = get('walls'),
    roof = get('roof'),
    plinth = get('plinth')
  const entry = group(root, -3.94, 0, 6.01),
    rear = group(root, -2.34, 0, -2.79)
  entry.name = 'stage_front_door_pivot'
  entry.attach(get('entry'))
  rear.attach(get('rear'))
  const timber = texture('oak'),
    stone = texture('stone')
  const oak = new T.MeshStandardMaterial({
    color: '#966442',
    map: timber,
    roughness: 0.56,
  })
  const concrete = new T.MeshStandardMaterial({
    color: '#bcad9c',
    map: stone,
    roughness: 0.91,
  })
  plinth.traverse((o) => {
    if (o instanceof T.Mesh && o.material.name.includes('Concrete023')) {
      // Original maps are scaled to the GLB atlas. Paving UVs are already in metres.
      concrete.map = o.material.map.clone()
      concrete.normalMap = o.material.normalMap.clone()
      for (const t of [concrete.map!, concrete.normalMap!]) {
        t.repeat.setScalar(1.55)
        t.anisotropy = compact ? 4 : 8
      }
      concrete.normalScale.setScalar(0.62)
      concrete.color.set('#fff6e7')
      stone.dispose()
    }
  })
  const hardscape = group(root)
  concrete.name = 'Broom concrete'
  // Four risers meet the brick porch. The garage drive slopes down from slab height.
  for (let i = 0; i < 4; i++) {
    box(hardscape, concrete, -4.38, 0.08 * (4 - i), 9.18 + i * 0.335, 2.14, 0.16 * (4 - i), 0.345)
    box(
      hardscape,
      concrete,
      -1.6,
      0.075 + 0.061 * (4 - i),
      -5.74 - i * 0.31,
      2.06,
      0.15 + 0.122 * (4 - i),
      0.32,
    )
  }
  for (let i = 0; i < 4; i++)
    box(hardscape, concrete, -4.38, 0.016, 10.36 + (i + 0.5) * 1.275, 1.76, 0.032, 1.258)
  driveway(hardscape, concrete)
  // Stagger the butt joints and sample a different strip of timber per course.
  const grain = textures().load('./interior/oak_veneer_01.webp', redraw)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.colorSpace = T.SRGBColorSpace
  grain.anisotropy = compact ? 4 : 8
  const cedar = new T.MeshStandardMaterial({
    map: grain,
    bumpMap: grain,
    bumpScale: 0.002,
    roughness: 0.73,
    vertexColors: true,
  })
  box(hardscape, '#463126', -0.45, 0.055, -8.28, 9.8, 0.11, 5.42)
  for (let row = 0; row < 36; row++) {
    const link = row >= 31,
      step = link ? 0.177 : 5.42 / 31
    const z = link ? -11.08 - (row - 31) * step : -5.57 - (row + 0.5) * step
    const cuts = link
      ? [-2.375, -0.725]
      : [-5.35, -2.95 + ((row * 7) % 5) * 0.38, 0.78 + ((row * 3) % 5) * 0.38, 4.45]
    for (let i = 1; i < cuts.length; i++) {
      const w = cuts[i] - cuts[i - 1] - 0.006
      const g = new T.BoxGeometry(w, link ? 0.15 : 0.04, step - 0.005)
      const { uv } = g.attributes,
        colors = []
      const shade = new T.Color(
        ['#ebd4c4', '#f2ded0', '#d8c6b4', '#ffe6d2', '#e4c9af'][(row * 3 + i * 2) % 5],
      )
      for (let j = 0; j < uv.count; j++) {
        uv.setXY(j, uv.getY(j) * 0.09 + ((row * 0.317) % 1), uv.getX(j) * w * 0.275 + i * 0.21)
        colors.push(shade.r, shade.g, shade.b)
      }
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      mesh(hardscape, g, cedar, (cuts[i] + cuts[i - 1]) / 2, link ? 0.075 : 0.13, z)
    }
  }
  batch(hardscape)
  // Shared world-space paving scale across the ramp and landings.
  hardscape.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material !== concrete) return
    const { position, uv, normal } = o.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      uv.setXY(
        i,
        (Math.abs(normal.getX(i)) > 0.8 ? z : x) * 0.32,
        (Math.abs(normal.getY(i)) > 0.8 ? z : y) * 0.32,
      )
    }
  })
  const rooms = get('rooms'),
    garden = get('garden')
  const extras = group(rooms)
  planters(extras, compact)
  const finish = finishes(redraw, sky, profile, compact, glassNormal, roomLighting)
  const loader = textures()
  const map = loader.load('./interior/rough_linen.webp', redraw)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(2, 2)
  map.anisotropy = compact ? 2 : 6
  dressWindows(extras, map, compact)
  homeDetails(extras, map, redraw)
  function linen(color: string) {
    return new T.MeshStandardMaterial({ color, map, roughness: 0.94 })
  }
  bedrooms(extras, map, grain, compact)
  const rug = linen('#d5b586')
  rug.name = 'Flatweave'
  rug.bumpMap = map
  rug.bumpScale = 0.002
  box(extras, rug, -2.25, 0.652, 3.88, 3.46, 0.018, 2.68)
  for (const sign of [-1, 1]) {
    for (const offset of [0, 0.042]) {
      box(extras, '#847461', -2.25, 0.662, 3.88 + sign * (1.22 - offset), 3.25 - offset * 2, 0.002, 0.018)
      box(extras, '#847461', -2.25 + sign * (1.62 - offset), 0.662, 3.88, 0.018, 0.002, 2.44 - offset * 2)
    }
    for (let i = 0; i < 110; i++)
      box(extras, '#bfaa8d', -2.25 + sign * 1.766, 0.651, 2.56 + i * 0.024, 0.085, 0.006, 0.01)
  }
  const glow = new T.MeshStandardMaterial({
    color: '#fff1d4',
    emissive: '#ffb05d',
  })
  for (const x of [-5.09, -3.52, 0.23, 3.13, 9.06]) {
    const z = x < 0 ? 6.09 : x < 2 ? 4.65 : 9.045
    for (const sign of [-1, 1])
      box(extras, '#382e25', x, 2.575 + sign * 0.192, z + 0.068, 0.197, 0.046, 0.142)
    box(extras, '#382e25', x, 2.57, z, 0.17, 0.46, 0.15)
    box(extras, glow, x, 2.58, z + 0.075, 0.136, 0.32, 0.052)
  }
  for (const [x, z] of [
    [-2, 4.2],
    [0.88, -0.82],
    [-7.25, 3.92],
    [-7, -2],
    [5, -1.72],
    [7.8, -2.13],
  ]) {
    box(extras, glow, x, 3.36, z, 0.34, 0.055, 0.34)
  }
  // Fitted storage and appliances in the side rooms.
  const enamel = new T.MeshStandardMaterial({
    color: '#deded8',
    roughness: 0.32,
  })
  const pulls = new T.MeshStandardMaterial({
    color: '#9e9078',
    roughness: 0.34,
    metalness: 0.78,
  })
  function cabinets(x: number, z: number, count: number, base: number, h: number, direction: number) {
    for (let i = 0; i < count; i++) {
      const cx = x + i * 0.59
      box(extras, oak, cx, base + h / 2, z, 0.586, h, 0.48)
      box(
        extras,
        i % 2 ? '#b3a896' : '#b9af9f',
        cx,
        base + h / 2,
        z + 0.25 * direction,
        0.579,
        h - 0.014,
        0.024,
      )
      box(
        extras,
        pulls,
        cx + (i % 2 ? -0.234 : 0.234),
        base + h * 0.52,
        z + 0.28 * direction,
        0.016,
        0.2,
        0.03,
      )
    }
  }
  cabinets(7.15, 0.46, 4, 0.67, 2.32, -1)
  cabinets(5.92, 2.84, 5, 0.68, 2.28, 1)
  for (const [x, z] of [
    [-6.49, 1.04],
    [5.41, 1.79],
  ]) {
    for (const side of [-1, 1]) box(extras, enamel, x, 1.71, z + side * 0.421, 0.17, 2.14, 0.065)
    box(extras, enamel, x, 2.81, z, 0.17, 0.073, 0.907)
  }
  for (const [x, z] of [
    [-5.89, 2.44],
    [-5.89, -1.03],
    [3.56, 0.2],
    [3.57, 2.44],
  ]) {
    for (const side of [-1, 1]) box(extras, enamel, x + side * 0.421, 1.71, z, 0.065, 2.14, 0.17)
    box(extras, enamel, x, 2.81, z, 0.907, 0.073, 0.17)
  }
  for (const z of [1.26, 1.97]) {
    box(extras, enamel, 7.19, 1.1, z, 0.64, 0.92, 0.69)
    box(extras, '#ad9d87', 7.29, 2.55, z, 0.47, 0.8, 0.686)
    box(extras, pulls, 7.04, 2.25, z, 0.025, 0.024, 0.31)
    for (const [r, x, m] of [
      [0.255, 6.853, pulls],
      [0.219, 6.835, '#222528'],
      [0.157, 6.824, '#373c3e'],
      [0.04, 6.843, pulls],
    ] as const)
      mesh(extras, new T.CylinderGeometry(r, r, 0.028, 40), m, x, r < 0.05 ? 1.452 : 1.056, z).rotation.z =
        Math.PI / 2
    box(extras, '#353537', 6.864, 1.45, z + 0.18, 0.01, 0.072, 0.19)
  }
  box(extras, oak, 7.17, 1.6, 1.62, 0.73, 0.077, 1.5)
  batch(extras)
  const bedsidePositions: Record<number, [number, number, number][]> = {
    1: [
      [3.49, 2.123, -3.56],
      [6.13, 2.123, -3.56],
    ],
  }
  const pools = [
    [0.822, 0.829, 0.835, 5.78, 1.89],
    [0.831, 0.838, 0.856, 4.8, -1.67],
    [0.842, 0.848, 0.855, 7.7, -0.5],
    [0.857, 0.86, 0.868, 8.42, -3.2],
    [0.869, 0.88, 0.889, 5.6, 5.1],
  ]
  // A single contact mask on each floor anchors furniture without extra shadow cameras.
  const shadows = new T.Group()
  root.add(shadows)
  function contact(height: number, patches: number[][]) {
    const c = paintCanvas()
    c.width = c.height = 512
    const ctx = c.getContext('2d')!
    ctx.translate(256, 256)
    ctx.scale(24, 24)
    for (const [x, z, w, d, a] of patches) {
      ctx.save()
      ctx.translate(x, z)
      ctx.scale(w, d)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, 'rgba(23,12,7,' + a + ')')
      g.addColorStop(0.46, 'rgba(23,12,7,' + a * 0.66 + ')')
      g.addColorStop(1, 'rgba(23,12,7,0)')
      ctx.fillStyle = g
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    const map = new T.CanvasTexture(c)
    const mat = new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    const o = mesh(shadows, new T.PlaneGeometry(512 / 24, 512 / 24).rotateX(-Math.PI / 2), mat, 0, height, 0)
    o.castShadow = o.receiveShadow = false
  }
  contact(0.645, [
    [-2.54, -0.38, 2.42, 1.42, 0.69],
    [-1.91, 5, 2.31, 1.45, 0.73],
    [1.69, 3.66, 0.81, 0.8, 0.81],
    [-7.58, -2.93, 1.62, 1.27, 0.84],
    [-7.32, 3.86, 1.31, 1.62, 0.84],
    [4.81, -2.83, 1.5, 1.62, 0.84],
    [-0.31, 4.33, 0.79, 1.61, 0.67],
    [0.76, -0.51, 0.89, 1.96, 0.57],
    [-5.04, 7.91, 0.39, 0.4, 0.79],
    [-0.35, 7.91, 0.39, 0.4, 0.79],
    [-4.74, -2.2, 0.56, 0.54, 0.63],
    [-4.83, 4.61, 0.48, 0.48, 0.65],
    [1.95, 3.84, 1.05, 1.02, 0.62],
    [0.54, 3.86, 0.4, 0.4, 0.77],
    [2.41, 3.22, 0.6, 0.68, 0.6],
    [-2.6, -2.86, 4.7, 0.35, 0.42],
    [0.76, -0.5, 0.65, 1.55, 0.72],
    [2.54, -1.15, 0.78, 2.56, 0.68],
    [1.4, -3.12, 1.95, 0.74, 0.72],
    [-5.22, 4, 0.43, 2.9, 0.48],
    [-5.22, -1, 0.42, 3, 0.49],
  ])
  contact(0.665, [
    [-2.12, 5.05, 1.94, 0.82, 0.83],
    [-2.13, 3.69, 0.92, 0.52, 0.61],
    [-3.61, 4.68, 0.43, 0.41, 0.77],
  ])
  contact(0.156, [
    [-3.54, -7.3, 1.35, 1.32, 0.65],
    [2.48, -7.02, 1.08, 1.21, 0.68],
    [0.5, -8.86, 1.38, 0.6, 0.63],
    [-1.6, -6.49, 1.68, 0.72, 0.59],
  ])
  const lampIntensity = [1.75, 8, 8, 8, 4.7, 1.65, 6.8]
  const planes = new Map<string, T.Plane>()
  const panes = new Set<T.MeshStandardMaterial>()
  const paints = new Set<T.MeshStandardMaterial>(),
    warm = new Set<T.MeshStandardMaterial>()
  const materials = new Set<T.Material>()
  let meshes = 0,
    triangles = 0
  const front: T.Mesh[] = []
  const porch = porchDetails(root, redraw)
  exteriorDetails(roof, get('glazing'))
  const { fence, gates } = frontGarden(root, redraw)
  const phases: [T.Object3D, number, number, number, number][] = [
    [plinth, 0.299, 0.324, -0.01, 0.68],
    [walls, 0.412, 0.455, 0.61, 3.8],
    [siding, 0.412, 0.476, 0.6, 8.6],
    [roof, 0.473, 0.52, 3.22, 8.72],
    [get('kitchen'), 0.516, 0.562, 0.61, 3.5],
    [get('glazing'), 0.577, 0.614, 0.6, 3.56],
    [entry, 0.591, 0.621, 0.62, 3.36],
    [rear, 0.591, 0.621, 0.62, 3.36],
    [porch, 0.54, 0.593, 0.6, 5.55],
    [fence, 0.568, 0.602, 0, 1.29],
    [hardscape, 0.533, 0.584, 0, 0.75],
    [garden, 0.58, 0.622, -0.22, 2.76],
    [rooms, 0.536, 0.605, 0.62, 3.6],
  ]
  const cache = new Map<string, T.MeshStandardMaterial>()
  for (const [obj] of phases) {
    const plane = new T.Plane(new T.Vector3(0, -1, 0), 0)
    planes.set(obj.uuid, plane)
    obj.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      meshes++
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
      if (obj === siding) front.push(o)
      o.receiveShadow = true
      const original = o.material as T.MeshStandardMaterial
      const key = obj.uuid + original.uuid
      let m = cache.get(key)
      if (!m) {
        m = original.clone()
        cache.set(key, m)
        materials.add(m)
        m.clippingPlanes = [plane]
        m.clipShadows = true
        if (m.map) m.map.anisotropy = compact ? 2 : 6
        if (m.normalMap) m.normalScale.setScalar(0.7)
        if (/dining_chair/.test(m.name)) m.color.multiplyScalar(2.1)
        if (/Furniture wood/.test(m.name)) m.color.setRGB(0.77, 0.88, 0.97)
        if (/sofa_03|lounge_chair|dining_chair/.test(m.name)) m.roughness = 0.85
        if (/Marble/.test(m.name)) {
          m.roughness = 0.37
          m.normalScale.setScalar(0.15)
        }
        if (/Kitchen_Panels/.test(m.name)) {
          m.normalScale.setScalar(0.35)
          m.roughness = 0.73
        }
        if (/Kitchen_Appliances/.test(m.name)) m.roughness = 0.58
        if (obj === siding) paints.add(m)
        if (/Window_Glass|Mirror/.test(m.name)) {
          m.roughness = 0.09
          m.metalness = 0.32
          m.envMapIntensity = 2.2
          if (/Glass/.test(m.name)) {
            m.transparent = true
            panes.add(m)
            m.opacity = 0.35
            m.depthWrite = false
            m.side = T.DoubleSide
          }
        }
        finish.apply(m, obj === siding)
        if (/Fabric060/.test(m.name)) {
          m.depthWrite = false
          m.side = T.DoubleSide
        }
        if (/Walls|Ceiling/.test(m.name)) {
          m.color.set('#ede6dc')
          m.roughness = 0.91
        }
        if (/Window_Frame/.test(m.name)) {
          m.color.set('#363838')
          m.roughness = 0.41
          m.metalness = 0.33
        }
        if (/Plant leaf/.test(m.name)) {
          m.side = T.DoubleSide
          m.alphaTest = 0.42
          m.transparent = false
        }
        if (/Light bulb|Led strip|Window shade|Lampshade/.test(m.name) || original === glow) {
          m.emissive.set('#ffb468')
          warm.add(m)
        }
        if (/Walls|Ceiling|Wood042|Fabric060/.test(m.name)) warm.add(m)
      }
      o.castShadow = !m.transparent
      // Draw opaque architecture before the surrounding vegetation, water
      // and lots so depth testing rejects pixels behind the finished house.
      if (
        !m.transparent &&
        m.depthWrite &&
        (obj === walls || obj === roof || obj === siding || obj === plinth)
      )
        o.renderOrder = -1
      o.material = m
    })
  }
  const bare = new T.Color('#b1916e'),
    painted = new T.Color('#efdaae')
  return {
    stages: [...phases].sort((a, b) => a[1] - b[1]).map(([obj]) => obj),
    finishesReady: finish.ready,
    dispose: finish.dispose,
    pendantShadow: pendant.shadow,
    meshes,
    triangles,
    materials: materials.size,
    facade: front,
    update(p: number, dusk: number, indoors: number, hidden: boolean) {
      finish.update(p, indoors)
      for (const [obj, start, end, bottom, top] of phases) {
        obj.visible = p > start && !(obj === siding && hidden)
        planes.get(obj.uuid)!.constant = T.MathUtils.lerp(bottom, top, smooth(start, end, p))
      }
      for (const m of paints) m.color.copy(bare).lerp(painted, smooth(0.524, 0.578, p))
      porch.visible = porch.visible && !hidden
      const swing = smooth(0.662, 0.687, p) * 1.64
      gates[0].rotation.y = swing
      gates[1].rotation.y = -swing
      entry.rotation.y = smooth(0.699, 0.732, p) * -1.52
      rear.rotation.y = smooth(0.893, 0.914, p) * 1.59
      shadows.visible = p > 0.542
      for (const o of shadows.children)
        ((o as T.Mesh).material as T.MeshBasicMaterial).opacity = smooth(0.542, 0.598, p)
      const power = smooth(0.613, 0.653, p)
      // Reuse the porch and deck lights in the living room on compact devices.
      // Fade to zero before changing positions, including on reverse scroll.
      const transfer = smooth(0.727, 0.757, p) * (1 - smooth(0.892, 0.921, p))
      for (const light of localLights) light.intensity = 0
      for (const light of bedside) light.intensity = 0
      for (const [i, [start, peak, end, x, z]] of pools.entries()) {
        if (p <= start || p >= end) continue
        const light = localLights[i % 2]
        light.position.set(x, 3.06, z)
        const fade = smooth(start, peak - 0.002, p) * (1 - smooth(peak + 0.002, end, p))
        const bedroom = bedsidePositions[i]
        light.color.set(bedroom ? '#fff1dc' : '#ffdeba')
        light.intensity = (bedroom ? 6 : 10) * fade
        bedroom?.forEach((position, index) => {
          bedside[index].position.set(...position)
          bedside[index].intensity = 1.6 * fade
        })
      }
      pendant.intensity = power * 2.45
      for (const [i, l] of lamps.entries()) {
        const reuse = compact && (i === 2 || i === 3)
        const source = reuse && transfer > 0.5 ? 8 - i : i
        const [x, y, z] = lampPositions[source]
        l.position.set(x, y, z)
        const fade = reuse ? smooth(0, 0.44, Math.abs(transfer - 0.5)) : 1
        l.intensity = fade * power * lampIntensity[source] * (1 - indoors * 0.16)
      }
      for (const m of panes) {
        m.emissive.set('#ffb465')
        m.emissiveIntensity = power * 0.64 * (1 - indoors)
      }
      for (const m of warm) {
        if (/Walls|Ceiling|Wood042|Fabric060/.test(m.name)) {
          m.emissive.set('#ffb465')
          m.emissiveIntensity = dusk * (0.14 - 0.128 * indoors)
        } else m.emissiveIntensity = power * (/shade/i.test(m.name) ? 1.08 : 2.5)
      }
    },
  }
}
