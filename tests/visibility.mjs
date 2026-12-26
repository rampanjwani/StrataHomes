import assert from 'node:assert/strict'
import * as T from 'three'
import { boundHouse, partitionLandscape } from '../src/visibility.ts'

// Deliberately put a caster behind the eye, but inside a light's view.
const plot = new T.Group()
const camera = new T.PerspectiveCamera(60, 1, 0.1, 50)
const sun = new T.DirectionalLight()
const pendant = new T.SpotLight()
const batch = new T.InstancedMesh(new T.SphereGeometry(1, 52, 32), new T.MeshStandardMaterial(), 3)
batch.castShadow = true
const matrix = new T.Matrix4()
function place(i, x, z) {
  batch.setMatrixAt(i, matrix.makeTranslation(x, 0, z))
  batch.setColorAt(i, new T.Color(i / 2, 0, 1))
  batch.instanceMatrix.needsUpdate = true
  batch.computeBoundingSphere()
}
place(0, 0, -10)
place(1, 0, 10)
place(2, 30, -10)
plot.add(batch)
partitionLandscape(plot, camera, [sun.shadow, pendant.shadow])
plot.updateMatrixWorld()
assert.equal(batch.children.length, 3)
const [eye, daylight, lamp] = batch.children
assert(eye.layers.test(camera.layers) && !eye.layers.test(sun.shadow.camera.layers))
assert(daylight.layers.test(sun.shadow.camera.layers) && !daylight.layers.test(camera.layers))
assert(lamp.layers.test(pendant.shadow.camera.layers) && !lamp.layers.test(sun.shadow.camera.layers))
function frustum(yaw) {
  camera.rotation.y = yaw
  camera.updateMatrixWorld()
  return new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}
const front = frustum(0)
const rear = frustum(Math.PI)
assert(eye.intersectsFrustum(front))
assert.equal(eye.count, 1)
assert(daylight.intersectsFrustum(rear))
assert.equal(daylight.count, 1)
assert.equal(daylight.instanceColor.getX(0), 0.5)
assert.equal(eye.instanceColor.getX(0), 0)
const stable = eye.instanceMatrix.version
assert(eye.intersectsFrustum(front))
assert.equal(eye.instanceMatrix.version, stable)
place(2, 1, -8)
assert(eye.intersectsFrustum(front))
assert.equal(eye.count, 2)
assert.equal(eye.instanceColor.getX(1), 1)
batch.count = 1
assert(!daylight.intersectsFrustum(rear))
batch.count = 3
assert(daylight.intersectsFrustum(rear))
plot.position.x = 100
plot.updateMatrixWorld()
assert(!eye.intersectsFrustum(front))

const pivot = new T.Group()
const material = new T.MeshStandardMaterial()
material.clipShadows = true
material.clippingPlanes = [new T.Plane(new T.Vector3(0, -1, 0), 1)]
const trim = new T.Mesh(new T.BoxGeometry(8, 0.1, 0.1), material)
trim.position.set(0, 2, -10)
pivot.add(trim)
boundHouse(pivot)
pivot.updateMatrixWorld()
assert(!trim.intersectsFrustum(front))
material.clippingPlanes[0].constant = 4
assert(trim.intersectsFrustum(front))
pivot.rotation.y = Math.PI
pivot.updateMatrixWorld()
assert(!trim.intersectsFrustum(front))
assert(trim.intersectsFrustum(rear))
console.log('Independent camera and light visibility, cache invalidation, clipping and pivots passed')

// Two contiguous grass tiles on opposite sides of the camera. A reversal
// must replace the visible prefix even when the number of tufts is unchanged.
const lawn = new T.Group()
const patches = new T.InstancedMesh(new T.SphereGeometry(0.15, 40, 30), new T.MeshStandardMaterial(), 4)
patches.userData.grassTiles = [2, 2]
for (let i = 0; i < 4; i++) patches.setMatrixAt(i, matrix.makeTranslation(i % 2, 0, i < 2 ? -7 : 7))
lawn.add(patches)
lawn.updateMatrixWorld()
partitionLandscape(lawn, camera, [])
const stream = patches.children[0]
for (const [view, z] of [[front, -7], [rear, 7], [front, -7]]) {
  assert(stream.intersectsFrustum(view))
  assert.equal(stream.count, 2)
  for (let i = 0; i < 2; i++) {
    stream.getMatrixAt(i, matrix)
    assert.equal(matrix.elements[14], z)
  }
  const version = stream.instanceMatrix.version
  assert(stream.intersectsFrustum(view))
  assert.equal(stream.instanceMatrix.version, version)
}
console.log('Grass tile visibility, upload reuse and reversal passed')

// Near and far meshes have deliberately different bounds around identical roots.
// No plant should disappear or get drawn twice at the distance threshold.
const trees = new T.Group()
for (const level of ['near', 'far']) {
  const source = new T.InstancedMesh(
    new T.SphereGeometry(level === 'near' ? 2 : 1, 56, 48),
    new T.MeshStandardMaterial(),
    2,
  )
  source.userData.canopy = level
  source.castShadow = level === 'near'
  source.setMatrixAt(0, matrix.makeTranslation(0, 0, -21.9))
  source.setMatrixAt(1, matrix.makeTranslation(0, 0, -22))
  trees.add(source)
}
partitionLandscape(trees, camera, [sun.shadow])
trees.updateMatrixWorld()
const [nearTree, farTree] = trees.children.map((node) => node.children[0])
const treeView = frustum(0)
for (const moving of [false, true, false, true]) {
  camera.userData.travelling = moving
  assert(nearTree.intersectsFrustum(treeView))
  assert.equal(nearTree.count, moving ? 1 : 2)
  assert.equal(farTree.intersectsFrustum(treeView), moving)
  if (moving) {
    assert.equal(farTree.count, 1)
    farTree.getMatrixAt(0, matrix)
    assert.equal(matrix.elements[14], -22)
  }
  const caster = trees.children[0].children[1]
  assert(caster.intersectsFrustum(treeView))
  assert.equal(caster.count, 2)
}
console.log('Canopy detail, stationary restoration and full shadow coverage passed')
