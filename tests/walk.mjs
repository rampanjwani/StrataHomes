import assert from 'node:assert/strict'
import draco3d from 'draco3dgltf'
import { walkingScroll, progressAt, scrollAt, travelLength } from '../src/travel.ts'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import * as T from 'three'
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })
const meshes = []
const root = new T.Group()
const texture = new T.Texture()
const compact = process.argv.includes('--compact')
for (const id of ['american', 'modular']) {
  const d = await io.read('public/models/' + id + '-' + (compact ? 512 : 1024) + '.glb')
  function add(n, parent) {
    const node = new T.Group()
    node.name = n.getName()
    node.userData.name = node.name
    node.applyMatrix4(new T.Matrix4().fromArray(n.getMatrix()))
    parent.add(node)
    for (const primitive of n.getMesh()?.listPrimitives() ?? []) {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute(
        'position',
        new T.BufferAttribute(primitive.getAttribute('POSITION').getArray().slice(), 3),
      )
      geometry.setIndex(new T.BufferAttribute(primitive.getIndices().getArray(), 1))
      const material = new T.MeshStandardMaterial({ map: texture, normalMap: texture })
      material.name = primitive.getMaterial().getName()
      node.add(new T.Mesh(geometry, material))
    }
    for (const child of n.listChildren()) add(child, node)
  }
  for (const n of d.getRoot().listScenes()[0].listChildren()) add(n, root)
}
import { createServer } from 'vite'
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { walk } = await server.ssrLoadModule('/src/walk.ts')
const { rooms, tour } = await server.ssrLoadModule('/src/tour.ts')
const { residence, houseLights } = await server.ssrLoadModule('/src/american.ts')
await server.close()
// Assemble the same staged shell and procedural furniture without a GPU.
const noop = () => {}
const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  },
  { get: (obj, key) => obj[key] ?? noop },
)
globalThis.location = { search: '' }
globalThis.document = {
  createElement: () => ({ getContext: () => ctx }),
  createElementNS: () => ({ addEventListener: noop, removeEventListener: noop }),
}
const home = residence(root, compact, noop, texture, texture, texture, houseLights(root, compact))
home.update(0.928, 1, 0, false)
root.updateMatrixWorld(true)
root.traverseVisible((o) => {
  if (!o.isMesh || o.material.isMeshBasicMaterial) return
  const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld)
  meshes.push({ geometry, name: o.parent.name + ' ' + o.material.name })
})
delete globalThis.document
delete globalThis.location

const camera = new T.PerspectiveCamera(),
  point = new T.Vector3()
const grid = new Map()
const key = (x, y, z) => x * 1e6 + y * 1000 + z
for (const m of meshes) {
  const g = m.geometry,
    idx = g.index?.array,
    v = g.attributes.position
  for (let i = 0; i < (idx?.length ?? v.count); i += 3) {
    const t = new T.Triangle(
      ...[0, 1, 2].map((j) => new T.Vector3().fromBufferAttribute(v, idx ? idx[i + j] : i + j)),
    )
    const bounds = new T.Box3().setFromPoints([t.a, t.b, t.c]).expandByScalar(0.32)
    if (bounds.min.y > 2.72 || bounds.max.y < 0.18) continue
    const a = bounds.min.floor(),
      b = bounds.max.floor()
    for (let x = a.x; x <= b.x; x++)
      for (let y = a.y; y <= b.y; y++)
        for (let z = a.z; z <= b.z; z++) {
          const k = key(x, y, z)
          if (!grid.has(k)) grid.set(k, [])
          grid.get(k).push([m.name, t])
        }
  }
}

const prev = new T.Vector3()
const cameraRay = new T.Ray(),
  hit = new T.Vector3()
globalThis.matchMedia = () => ({ matches: false })
const move = tour(camera)
camera.aspect = 32 / 9
let closest = Infinity,
  view = Infinity
// The open door meshes are in the grid. Also check the actual moving
// leaves before the camera crosses their thresholds in either direction.
const leaves = [root.getObjectByName('entry'), root.getObjectByName('rear')]
const doorBounds = new T.Box3()
for (let j = 13000; j <= 18900; j++) {
  const p = j / 20000
  move(p)
  const eye = camera.position
  const step = j > 13000 ? prev.distanceTo(eye) : 0
  assert.ok(step < 0.12, 'jump at ' + p)
  assert.ok(Math.abs(progressAt(scrollAt(p)) - p) < 1e-7)
  const corner =
    camera.near * Math.hypot(1, Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * Math.hypot(camera.aspect, 1))
  if ((p >= 0.699 && p <= 0.732) || (p >= 0.893 && p <= 0.914)) {
    home.update(p, 1, 0, false)
    const door = leaves[p < 0.8 ? 0 : 1]
    door.updateWorldMatrix(true, true)
    assert.ok(doorBounds.setFromObject(door).distanceToPoint(eye) > corner + step, 'Moving door at ' + p)
  }
  for (const offset of [0, 0.85, 1.23]) {
    const v = eye.clone()
    v.y -= offset
    const { x, y, z } = v.clone().floor()
    for (const [name, t] of grid.get(key(x, y, z)) ?? []) {
      const d = t.closestPointToPoint(v, point).distanceTo(v)
      if (!offset) closest = Math.min(closest, d)
      // Allow a full step between samples plus a margin for walking sway.
      assert.ok(
        d > (offset === 0 ? Math.max(0.21, corner + step + 0.015) : offset === 0.85 ? 0.14 : 0.07),
        name + ' clearance at ' + p + ' = ' + d,
      )
    }
  }
  prev.copy(eye)
  if (j % 3 === 0) {
    cameraRay.origin.copy(eye)
    camera.getWorldDirection(cameraRay.direction)
    for (const distance of [0, 0.3]) {
      const { x, y, z } = cameraRay.at(distance, point).floor()
      for (const [name, t] of grid.get(key(x, y, z)) ?? []) {
        if (!cameraRay.intersectTriangle(t.a, t.b, t.c, false, hit)) continue
        view = Math.min(view, eye.distanceTo(hit))
        assert.ok(view > 0.54, 'Blocked sightline at ' + p + ' ' + name + ' ' + view)
      }
    }
  }
}
console.log('Minimum eye clearance', closest, 'forward sightline', view)
// Compare equal increments of physical scrolling, including the corners.
// This also catches speed discontinuities at chapter boundaries.
const rotation = new T.Quaternion()
const increment = 0.005
for (const reduced of [false, true]) {
  let lastRate
  let i = 0
  for (let h = scrollAt(0.71) * travelLength; h <= scrollAt(0.943) * travelLength; h += increment) {
    const p = progressAt(h / travelLength)
    walk(p, camera, reduced)
    if (i++) {
      const speed = prev.distanceTo(camera.position) / increment
      const rate = T.MathUtils.radToDeg(rotation.angleTo(camera.quaternion)) / increment
      assert.ok(speed < 3.05, 'pace spike at ' + p)
      assert.ok(rate < 67, 'fast pivot at ' + p)
      if (lastRate !== undefined) assert.ok(Math.abs(rate - lastRate) < 1.25, 'abrupt turn at ' + p)
      lastRate = rate
    }
    rotation.copy(camera.quaternion)
    prev.copy(camera.position)
  }
}
console.log('Walking speed and turn continuity passed')

// Wheel bursts and a mid-turn reversal at desktop and mobile frame rates.
for (const hz of [30, 60, 120]) {
  const motion = walkingScroll()
  const start = scrollAt(0.7958)
  let x = start
  for (let i = 0; i < hz * 4; i++) {
    const target = start + (i < hz * 0.25 ? 0.72 : i < hz * 0.5 ? -0.46 : i < hz ? 1.36 : 0) / travelLength
    const next = motion.advance(x, target, 1000 / hz)
    assert.ok(Math.abs(next - x) * travelLength * hz < 2.6, 'wheel speed spike')
    walk(progressAt(x), camera, false)
    rotation.copy(camera.quaternion)
    walk(progressAt(next), camera, false)
    assert.ok(T.MathUtils.radToDeg(rotation.angleTo(camera.quaternion)) * hz < 145, 'wheel turn spike')
    x = next
  }
  assert.equal(x, start)
}
console.log('Wheel bursts and reverse motion passed')

// A clear eye position alone does not guarantee an open view. Catch a
// closed door or wall directly in front of any chapter's camera.
const ray = new T.Raycaster()
const doubleSided = new T.MeshBasicMaterial({ side: T.DoubleSide })
const shell = meshes.map((m) => new T.Mesh(m.geometry, doubleSided))
for (const [, , peak, title] of rooms) {
  walk(peak, camera, true)
  ray.set(camera.position, camera.getWorldDirection(new T.Vector3()))
  ray.far = 0.8
  assert.equal(ray.intersectObjects(shell, false).length, 0, 'Blocked room view: ' + title)
}
console.log(rooms.length, 'unobstructed chapter views')
