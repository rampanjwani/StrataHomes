import { shadeTrees } from './landscapeLot'
import { lots } from './lots'
import * as T from 'three'
import { seeded, smooth } from './parts'
import { wind } from './weather'

// Each template keeps the source rotation. Bake it before applying wind in Y-up space.
export function streetscape(
  parent: T.Group,
  source: T.Group,
  compact: boolean,
  time: T.IUniform<number>,
  canopies?: T.Group,
) {
  type Planting = [x: number, z: number, scale: number]
  const trees: Planting[] = [
    [-11.8, 11.8, 0.92],
    [12.4, 10.9, 0.8],
    [-19.6, 13.4, 0.87],
    [21, 13, 1.04],
  ]
  trees.push([-6.95, -7.9, 0.71], [7.88, -8.42, 0.9])
  const shrubs: Planting[] = [
    [-5.99, -9.9, 0.32],
    [5.64, -10, 0.34],
    [-8.23, -8.42, 0.4],
    [6.25, -7.5, 0.46],
  ]
  const lawn: Planting[] = []
  const lamps: Planting[] = []
  const random = seeded(938)
  for (const side of [-1, 1]) {
    lamps.push([side * 14.7, 15.4, 1], [side * 30, 15.4, 1])
    if (!compact) trees.push([side * 28.6, 12, 0.84])
    for (const z of [1, 6.5, 10.2, 13.7]) shrubs.push([side * 11.45, z, 0.32 + random() * 0.15])
    for (const x of [15.3, 20.1]) shrubs.push([side * x, 10.7, 0.34])
    for (let i = 0; i < (compact ? 7 : 14); i++)
      lawn.push([side * (10.7 + random() * 1.5), 1 + i * (compact ? 2 : 1), 0.9])
  }
  for (const x of [-8.6, -6.8, -2.2, -0.5, 1.35]) {
    lawn.push([x, 10.8, 0.88])
    if (!compact) lawn.push([x, 12.35, 0.84])
  }
  for (const x of [-9, -6.4, -3.9, 1.5, 4.5, 7, 9.5]) lawn.push([x, -14.75, 0.94])
  // Accent plants sit on the lawn opposite each driveway, with a second group beside the patio.
  const beds = seeded(901)
  for (const [x, opposite, , front, , depth] of lots) {
    const dir = opposite ? -1 : 1
    const gardenSide = opposite || x < 0 ? 1 : -1
    const origin = opposite ? 41.8 : 0
    const rear = origin + dir * (front - depth - 2)
    shrubs.push([x + gardenSide * 4.7, rear, 0.43 + beds() * 0.23])
    shrubs.push([x + gardenSide * 3.8, origin + dir * (11.8 + beds() * 1.9), 0.32 + beds() * 0.28])
    if (!compact) {
      for (const offset of [1.9, 3.4, 4.6]) {
        lawn.push([x + gardenSide * offset, origin + dir * (12 + beds() * 2.4), 0.55 + beds() * 0.44])
      }
      lawn.push([x + gardenSide * 4.6, rear - dir * 1.3, 0.87])
    }
  }
  if (!compact)
    trees.push([-37.9, 46.6, 0.8], [31.5, 47.5, 0.92], [-53, 31, 0.83], [39, -8, 0.68], [-23.1, 48.4, 0.75])
  const extra = shadeTrees.length
  trees.push(...shadeTrees)
  shrubs.push(
    [-8.47, 10.36, 0.245],
    [-6.98, 10.69, 0.167],
    [-0.77, 10.68, 0.203],
    [2.52, 11.06, 0.17],
    [9.91, 13.34, 0.22],
    [-6.29, -7.61, 0.226],
    [5.77, -7.14, 0.29],
    [8.7, -7.56, 0.27],
  )
  const staged: {
    instances: T.InstancedMesh
    poses: T.Matrix4[]
    first: number
  }[] = []
  const bulbs = new Set<T.MeshStandardMaterial>()
  for (const [name, placements] of Object.entries({
    Tree: trees,
    Bush: shrubs,
    Grass: lawn,
    StreetLamp: lamps,
  })) {
    const template = source.getObjectByName(name)!
    template.updateMatrix()
    const poses = placements.map(([x, z, s]) => {
      const pose = new T.Object3D()
      pose.rotation.y = random() * Math.PI * 2
      pose.position.set(x, name === 'Tree' ? -0.12 : name === 'Grass' ? -0.035 : 0, z)
      pose.scale.set(s, name === 'Grass' ? 0.36 : s, s)
      pose.updateMatrix()
      return pose.matrix
    })
    const simplified = canopies?.getObjectByName(name)
    if (simplified instanceof T.Mesh) {
      // Only its local geometry is needed. Use the original material, wind,
      // colors and transforms for both instance streams.
      simplified.material.dispose()
      template.traverse((part) => {
        if (part instanceof T.Mesh && part.material.name === 'Tree leaf') simplified.material = part.material
      })
      simplified.matrixAutoUpdate = false
      simplified.matrix.identity()
      template.add(simplified)
    }
    template.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      const geo = part.geometry as T.BufferGeometry
      geo.applyMatrix4(template.matrix)
      const mat = part.material as T.MeshStandardMaterial
      const grass = mat.name === 'Grass particles'
      const leaf = mat.name === 'Tree leaf'
      if (leaf || grass) {
        // The exported foliage uses Blender procedural colors, absent in glTF.
        const pos = geo.getAttribute('position')
        geo.computeBoundingBox()
        const { min, max } = geo.boundingBox!
        const colors = new Float32Array(pos.count * 3)
        const base = new T.Color(grass ? '#455628' : '#273c1d')
        const tip = new T.Color(grass ? '#93a758' : '#799647')
        const color = new T.Color()
        for (let i = 0; i < pos.count; i++) {
          const h = (pos.getY(i) - min.y) / (max.y - min.y)
          const patch = Math.sin(pos.getX(i) * 4 + pos.getZ(i) * 3)
          color
            .copy(base)
            .lerp(tip, h * 0.76 + 0.12 + 0.11 * patch)
            .toArray(colors, 3 * i)
        }
        geo.setAttribute('color', new T.BufferAttribute(colors, 3))
        mat.vertexColors = true
        mat.metalness = 0
        mat.roughness = 0.88
      }
      if (mat.name === 'Tree bark') mat.normalScale.setScalar(0.75)
      if (mat.name === 'Street light') bulbs.add(mat)
      const instances = new T.InstancedMesh(geo, mat, poses.length)
      instances.name = name + ' ' + mat.name
      if (leaf && simplified instanceof T.Mesh)
        instances.userData.canopy = part === simplified ? 'far' : 'near'
      if (grass) instances.userData.lawn = true
      instances.castShadow = !grass && part !== simplified
      instances.receiveShadow = true
      poses.forEach((pose, i) => instances.setMatrixAt(i, pose))
      const count = name === 'Tree' ? extra : name === 'Bush' ? 8 : 0
      if (count) staged.push({ instances, poses, first: poses.length - count })
      parent.add(instances)
    })
  }
  // Bark and foliage are shared by both woody species. Patch each shader once.
  const animated = new Set<T.Material>()
  source.traverse((part) => {
    if (!(part instanceof T.Mesh) || animated.has(part.material)) return
    const mat = part.material
    animated.add(mat)
    if (mat.name === 'Tree bark') wind(mat, time, 'wood')
    if (mat.name === 'Tree leaf') wind(mat, time, 'leaf')
    if (mat.name === 'Grass particles') wind(mat, time, 'grass')
  })
  let previous = -1
  const grow = new T.Matrix4()
  return (dusk: number, p: number) => {
    const t = smooth(0.564, 0.612, p)
    if (t !== previous) {
      previous = t
      const size = Math.max(0.001, t)
      const scale = new T.Matrix4().makeScale(size, size, size)
      for (const { instances, poses, first } of staged) {
        instances.count = t > 0 ? poses.length : first
        for (let i = first; i < poses.length; i++)
          instances.setMatrixAt(i, grow.multiplyMatrices(poses[i], scale))
        instances.instanceMatrix.needsUpdate = true
        instances.computeBoundingSphere()
      }
    }
    for (const bulb of bulbs) bulb.emissiveIntensity = 3 * dusk
  }
}
