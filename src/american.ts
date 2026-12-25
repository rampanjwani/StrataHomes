import { finishes } from './houseFinishes'
import { planters } from './planters'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { batch, box, group, mesh, smooth, texture } from './parts'

export function residence(root: T.Group, compact: boolean, redraw: () => void,sky:T.Texture,profile:T.Texture) {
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
  const oak = new T.MeshStandardMaterial({ color: '#966442', map: timber, roughness: 0.56 })
  const concrete = new T.MeshStandardMaterial({ color: '#bcad9c', map: stone, roughness: 0.91 })
  plinth.traverse((o) => {
    if (o instanceof T.Mesh && o.material.name.includes('Concrete023')) {
      concrete.map = o.material.map
      concrete.normalMap = o.material.normalMap
      concrete.normalScale.setScalar(0.62)
      concrete.color.set('#efded0')
      stone.dispose()
    }
  })
  const hardscape = group(root)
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
  box(hardscape, concrete, -4.38, 0.012, 14.27, 1.76, 0.024, 7.84)
  box(hardscape, concrete, -2.62, 0.014, 17.42, 3.58, 0.028, 1.36)
  const drive = box(hardscape, concrete, 6.18, 0.16, 13.67, 5.68, 0.315, 9.31)
  drive.rotation.x = Math.atan(0.63 / 9.31)
  box(hardscape, concrete, 4.61, 0.016, 18.98, 8.85, 0.032, 1.94)
  box(hardscape, oak, -0.45, 0.075, -8.28, 9.8, 0.15, 5.42)
  for (let i = 0; i < 24; i++) box(hardscape, '#624530', -0.45, 0.151, -5.73 - i * 0.219, 9.8, 0.004, 0.009)
  batch(hardscape)
  // Shared world-space paving scale across the ramp and landings.
  hardscape.traverse(o=>{
    if(!(o instanceof T.Mesh)||o.material!==concrete)return
    const {position,uv,normal}=o.geometry.attributes
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      uv.setXY(i,(Math.abs(normal.getX(i))>.8?z:x)*.32,(Math.abs(normal.getY(i))>.8?z:y)*.32)
    }
  })
  const rooms = get('rooms'),
    garden = get('garden')
  const extras = group(rooms)
  planters(root, extras, compact)
  const finish = finishes(redraw,sky,profile,compact)
  const loader = new T.TextureLoader()
  function linen(color: string) {
    const map = loader.load('./interior/rough_linen.webp', redraw)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(3, 3)
    return new T.MeshStandardMaterial({ color, map, roughness: 0.94 })
  }
  const cotton = linen('#fff6de'),
    felt = linen('#7e8779'),
    rug = linen('#ceb796')
  function cushion(x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material) {
    return mesh(extras, new RoundedBoxGeometry(w, h, d, 3, Math.min(0.1, h * 0.43)), mat, x, y, z)
  }
  for (const [x, z] of [
    [-7.15, -3.93],
    [-7.16, 2.07],
    [4.65, -3.96],
  ]) {
    box(extras, oak, x, 0.83, z + 1.13, 1.89, 0.38, 2.15)
    cushion(x, 1.29, z, 2.08, 1.3, 0.18, felt)
    cushion(x, 1.14, z + 1.15, 1.9, 0.31, 2.18, cotton)
    cushion(x, 1.33, z + 1.52, 2.01, 0.17, 1.55, cotton)
    cushion(x, 1.419, z + 1.86, 2.02, 0.06, 0.64, felt)
    for (const side of [-1, 1]) {
      cushion(x + side * 0.456, 1.44, z + 0.48, 0.83, 0.24, 0.56, cotton).rotation.x = 0.38
      box(extras, oak, x + side * 1.22, 0.89, z + 0.39, 0.46, 0.5, 0.52)
    }
    box(extras, rug, x, 0.649, z + 1.65, 2.61, 0.016, 2.29)
  }
  box(extras, rug, -2.25, 0.652, 3.88, 3.46, 0.018, 2.68)
  const glow = new T.MeshStandardMaterial({ color: '#fff1d4', emissive: '#ffb05d' })
  for (const x of [-5.09, -3.52, 0.23, 3.13, 9.06]) {
    const z = x < 0 ? 6.01 : x < 2 ? 4.65 : 8.97
    box(extras, '#382e25', x, 2.57, z, 0.17, 0.46, 0.15)
    box(extras, glow, x, 2.58, z + 0.075, 0.136, 0.32, 0.052)
  }
  for (const [x, z] of [
    [-2.4, -0.38],
    [-2, 4.2],
    [0.88, -0.82],
    [-7.25, 3.92],
    [-7, -2],
    [5, -1.72],
    [7.8, -2.13],
  ]) {
    box(extras, glow, x, 3.36, z, 0.34, 0.055, 0.34)
  }
  batch(extras)
  // A single contact mask on each floor anchors furniture without extra shadow cameras.
  const shadows = new T.Group()
  root.add(shadows)
  function contact(height: number, patches: number[][]) {
    const c = document.createElement('canvas')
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
    [0.76, -.5, .65, 1.55, .72],
    [2.54, -1.15, .78, 2.56, .68],
    [1.4, -3.12, 1.95, .74, .72],
    [-5.22, 4, 0.43, 2.9, 0.48],
    [-5.22, -1, 0.42, 3, 0.49],
  ])
  contact(0.665, [
    [-2.47, 4.64, 1.68, 1.33, 0.68],
    [-2.52, 2.87, 0.61, 0.59, 0.56],
  ])
  contact(0.156, [
    [-3.54, -7.3, 1.35, 1.32, 0.65],
    [2.48, -7.02, 1.08, 1.21, 0.68],
    [0.5, -8.86, 1.38, 0.6, 0.63],
    [-1.6, -6.49, 1.68, 0.72, 0.59],
  ])
  const lampPositions = [
    [-2.32, 2.73, 3.95],
    [-1.29, 2.68, -0.56],
    [-4.37, 2.68, 7.12],
    [-3.54, 1.72, -7.3],
    [1.35, 2.55, -1.47],
    [1.88, 2.7, 3.8],
  ] as const
  const lamps = lampPositions.slice(0, compact ? 4 : 6).map(([x, y, z]) => {
    const m = new T.PointLight('#ffbc7a', 0, 5.8, 2)
    m.position.set(x, y, z)
    root.add(m)
    return m
  })
  const planes = new Map<string, T.Plane>()
  const panes = new Set<T.MeshStandardMaterial>()
  const paints = new Set<T.MeshStandardMaterial>(),
    warm = new Set<T.MeshStandardMaterial>()
  const materials = new Set<T.Material>()
  let meshes = 0,
    triangles = 0
  const front: T.Mesh[] = []
  const phases: [T.Object3D, number, number, number, number][] = [
    [plinth, 0.299, 0.324, -0.01, 0.68],
    [walls, 0.412, 0.455, 0.61, 3.8],
    [siding, 0.412, 0.476, 0.6, 8.6],
    [roof, 0.473, 0.52, 3.22, 8.72],
    [get('kitchen'), 0.516, 0.562, 0.61, 3.5],
    [get('glazing'), 0.577, 0.614, 0.6, 3.56],
    [entry, 0.591, 0.621, 0.62, 3.36],
    [rear, 0.591, 0.621, 0.62, 3.36],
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
      if(o.parent?.visible===false && o.parent.userData.name==='Plant C.154')return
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
        if (/Window_Frame/.test(m.name)) m.color.set('#342f2b')
        if (/Plant leaf/.test(m.name)) {
          m.side = T.DoubleSide
          m.alphaTest = 0.42
          m.transparent = false
        }
        if (/Light bulb|Led strip|Window shade/.test(m.name) || original === glow) {
          m.emissive.set('#ffb468')
          warm.add(m)
        }
        if (/Walls|Ceiling|Wood042|Fabric060/.test(m.name)) warm.add(m)
      }
      o.castShadow = !m.transparent
      o.material = m
    })
  }
  const bare = new T.Color('#b1916e'),
    painted = new T.Color('#fff8eb')
  return {
    dispose: finish.dispose,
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
      entry.rotation.y = smooth(0.699, 0.732, p) * -1.52
      rear.rotation.y = smooth(0.893, 0.914, p) * 1.59
      shadows.visible = p > 0.542
      for (const o of shadows.children)
        ((o as T.Mesh).material as T.MeshBasicMaterial).opacity = smooth(0.542, 0.598, p)
      const power = smooth(0.613, 0.653, p)
      // Reuse porch/deck light slots while indoors on compact devices.
      // Fade to zero before changing positions, including on reverse scroll.
      const transfer = smooth(0.737, 0.788, p) * (1 - smooth(0.892, 0.921, p))
      for (const [i, l] of lamps.entries()) {
        const reuse = compact && i >= 2
        const source = reuse && transfer > 0.5 ? i + 2 : i
        const [x, y, z] = lampPositions[source]
        l.position.set(x, y, z)
        const fade = reuse ? smooth(0, 0.44, Math.abs(transfer - 0.5)) : 1
        l.intensity = fade * power * (source === 2 ? 19 : source === 3 ? 10 : 14) * (1 - indoors * 0.31)
      }
      for (const m of panes) {
        m.emissive.set('#ffb465')
        m.emissiveIntensity = power * 2.62 * (1 - indoors)
      }
      for (const m of warm) {
        if (/Walls|Ceiling|Wood042|Fabric060/.test(m.name)) {
          m.emissive.set('#ffb465')
          m.emissiveIntensity = dusk * (0.39 - 0.355 * indoors)
        } else m.emissiveIntensity = power * 3
      }
    },
  }
}
