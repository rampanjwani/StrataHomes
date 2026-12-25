// Rebuild from the read-only gallery exports. Coordinates are in metres, Y up.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { join, prune, dedup, draco, textureCompress, simplify } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import draco3d from 'draco3dgltf'
import sharp from 'sharp'
import { Matrix4 } from 'three'
import fs from 'node:fs'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
})
await MeshoptSimplifier.ready
const shift = (...p) => new Matrix4().makeTranslation(...p)
const series = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
for (const house of [true, false]) {
  const id = house ? 'american-house' : 'modern-modular-house-15'
  const doc = await io.read('public/library/houses/' + id + '.glb')
  const root = doc.getRoot(),
    nodes = root.listNodes(),
    scene = doc.createScene('Coastal')
  root.setDefaultScene(scene)
  const groups = new Map(),
    selected = new Set()
  function place(kind, ids, origin, dest, scale = 1, angle = 0) {
    if (!groups.has(kind)) {
      let g = doc.createNode(kind)
      scene.addChild(g)
      groups.set(kind, g)
    }
    let base = shift(...dest)
      .multiply(new Matrix4().makeRotationY(angle))
      .multiply(new Matrix4().makeScale(scale, scale, scale))
      .multiply(shift(...origin.map((x) => -x)))
    for (let i of ids) {
      const n = nodes[i]
      if (!n?.getMesh()) throw Error('missing ' + i)
      selected.add(n.getName())
      const o = doc
        .createNode(n.getName())
        .setMesh(n.getMesh())
        .setMatrix(base.clone().multiply(new Matrix4().fromArray(n.getWorldMatrix())).elements)
      groups.get(kind).addChild(o)
    }
  }
  if (house) {
    nodes.forEach((n, i) => {
      if (!n.getMesh()) return
      const kind =
        i <= 2
          ? 'plinth'
          : [76, 77, 78, 101, 102, 148, 149, 150].includes(i)
            ? 'roof'
            : [3, 83, 152].includes(i)
              ? 'siding'
              : [4, 5, 7, 84].includes(i)
                ? 'walls'
                : i >= 25 && i <= 29
                  ? 'entry'
                  : i >= 18 && i <= 21
                    ? 'rear'
                    : i === 6 || (i >= 58 && i <= 74) || i === 81
                      ? 'kitchen'
                      : 'glazing'
      place(kind, [i], [0, 0, -13], [0, 0, 0])
    })
  } else {
    const inside = (ids, a, b, s, r) => place('rooms', ids, a, b, s, r)
    const garden = (ids, a, b, s, r) => place('garden', ids, a, b, s, r)
    inside([...series(36, 42), 282, 283, 256], [-23.9, 0.1, 88.8], [-2.18, 0.64, 5.77], 0.84)
    inside([4, 6, 15, 234, ...series(377, 389), 624], [-21.3, 0.09, 88], [-0.045, 0.64, 4.32], 0.94)
    inside([280, 281], [-22.3, 1.1, 88.8], [-1.5, 1.85, 5.85], 0.68)
    inside([8], [-25.9, 1.04, 88], [-5.15, 1.61, 3.97], 0.9)
    inside([284], [-21.74, 0.1, 86.12], [-4.83, 0.64, 4.61], 0.75)
    inside([284], [-21.74, 0.1, 86.12], [-4.74, 0.64, -2.18], 0.84)
    inside([...series(25, 32), 515, 236], [-32.1, 0.3, 88.9], [-2.54, 0.64, -0.38], 0.88)
    inside([516, 235], [-28.76, 0.1, 85.66], [-2.52, 0.64, 2.78], 0.92)
    inside([218, 219, 220, 222, 223, 517], [-20.15, 1, 86.16], [1.48, 1.56, -3.02], 0.78)
    inside([226], [-19.15, 1.04, 86.1], [0.74, 1.65, -0.6], 0.71, Math.PI / 2)
    inside(
      [246, 247, 248, 249, 250, 251, 252, 253, 254, 255],
      [-21.8, 2.9, 86.71],
      [-2.09, 3.385, 1.67],
      0.93,
    )
    inside([390, 391, 392, 5, 7, 623], [-25.1, 1.26, 88.8], [-7.1, 1.7, 5.86])
    inside([9, 10, 11, 12, 13, 267, 403], [-21.1, 0.1, 87.4], [3.04, 0.64, 0.35], 0.92)
    inside([519, 520, 521], [-19.59, 0.1, 87.4], [4.78, 0.64, 0.34])
    inside([33, 34, 35, 516], [-28.76, 0.1, 85.66], [7.57, 0.64, -3.45])
    inside([284], [-21.74, 0.1, 86.12], [5.15, 0.64, -3.94])
    inside([284], [-21.74, 0.1, 86.12], [0.54, 0.64, 3.86], 0.81)
    inside([40], [-24.91, 0.1, 88.76], [1.98, 0.64, 4.42], 0.84)
    inside([516, 235], [-28.76, 0.1, 85.66], [2.45, 0.64, 3.22], 0.85)
    inside([0], [-19.95, 2.99, 86.4], [-2.52, 3.39, -1.87])
    inside([264], [-19.8, 1.34, 87.18], [-3.68, 1.82, 5.875], 1, Math.PI)
    garden([14], [-26.64, 0.1, 88.87], [2.48, 0.15, -7.02])
    garden([33, 34, 35, 516, 235], [-28.76, 0.1, 85.66], [-3.54, 0.15, -7.3])
    garden([269], [-35.5, 0.1, 70.93], [0.5, 0.15, -8.86])
    garden([263], [-11.9, 0.1, 85.37], [-3.1, 0, 16.3], 0.84)
    for (let x of [-7.6, -1.13]) garden([286], [-14.77, 0, 80.53], [x, -0.04, 9.8], 0.73)
    for (let [x, z] of [
      [-10.56, 6],
      [10.41, -2],
      [-10.48, -4],
      [9.4, 10.34],
    ])
      garden([370], [-32.59, 0, 79.5], [x, -0.03, z], 0.72, x)
    for (let x of [-5.43, -3.32]) garden([239], [-13.3, 0.1, 81.2], [x, 0, 10.2], 0.82)
    for (let x of [-5.04, -0.35]) garden([284], [-21.74, 0.1, 86.12], [x, 0.64, 7.91], 0.65)
  }
  for (const n of nodes) n.dispose()
  for (const s of root.listScenes()) if (s !== scene) s.dispose()
  for (const a of root.listAnimations()) a.dispose()
  await doc.transform(prune(), dedup(), join(), prune())
  if (!house)
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.002 }), prune())
  console.log(id, selected.size, root.listMeshes().length, root.listMaterials().length)
  fs.writeFileSync('review/' + id + '-selection.json', JSON.stringify([...selected], null, 2))
  for (let res of [1024, 512]) {
    const out = 'public/models/' + (house ? 'american' : 'modular') + '-' + res + '.glb'
    const d = doc
    if (!house && res === 512) {
      // Permit collapses on split UV seams while retaining a small geometric error budget.
      const mobile = {
        ...MeshoptSimplifier,
        simplify: (indices, positions, stride, count, error) =>
          MeshoptSimplifier.simplify(indices, positions, stride, count, error, ['Permissive']),
      }
      await d.transform(simplify({ simplifier: mobile, ratio: 0.52, error: 0.003 }), prune())
    }
    await d.transform(
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: !house && res === 1024 ? [768, 768] : [res, res],
        quality: res === 1024 ? 88 : 80,
      }),
      draco({ quantizePosition: 15, quantizeTexcoord: 14 }),
    )
    await io.write(out, d)
    console.log(out, fs.statSync(out).size)
  }
}
