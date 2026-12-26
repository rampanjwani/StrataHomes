// Rebuild from the read-only gallery exports. Coordinates are in metres, Y up.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import {
  join,
  prune,
  dedup,
  draco,
  textureCompress,
  simplify,
  unpartition,
  copyToDocument,
} from '@gltf-transform/functions'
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
for (const house of process.argv.includes('--rooms') ? [false] : [true, false]) {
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
      // Replace fixed curtain panels and their rails, retaining moving door fabrics.
      // Leave the internal doorways open, replacing the integrated door frames at runtime.
      if (!n.getMesh() || [9, 10, 13, 14, 36, 37, 39, 40, 42, 43, 45, 46, 48, 49, 51, 52, 89, 91, 93].includes(i))
        return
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
    inside([4, 6, 15, 234, ...series(377, 389), 624], [-21.3, 0.09, 88], [-0.045, 0.64, 4.32], 0.94)
    inside([280, 281], [-22.3, 1.1, 88.8], [-5.14, 1.65, -0.24], 0.78, -Math.PI / 2)
    inside([8], [-25.9, 1.04, 88], [-5.15, 1.61, 3.97], 0.9)
    inside([515], [-32.1, 0.3, 88.9], [-2.54, 0.64, -0.38], 0.98)
    inside([218, 219, 220, 222, 223, 517], [-20.15, 1, 86.16], [1.48, 1.56, -3.02], 0.78)
    inside([226], [-19.15, 1.04, 86.1], [0.74, 1.65, -0.6], 0.71, Math.PI / 2)
    inside([246, 247, 248, 249, 250, 251, 252, 253, 254, 255], [-21.8, 2.9, 86.71], [-2.09, 3.385, 1.67], 0.93)
    // Keep the circulation space between the kitchen and the bedrooms clear.
    for (const [x, z, angle] of [
      [-9.34, 0.17, 0],
      [9.34, -1.56, Math.PI],
    ]) {
      inside([9, 10, 11, 12, 13, 267, 403], [-21.1, 0.1, 87.4], [x, 0.64, z], 0.9, angle)
    }
    inside([519, 520, 521], [-19.59, 0.1, 87.4], [-7.38, 0.64, 0.11], 0.93)
    inside([519, 520, 521], [-19.59, 0.1, 87.4], [7.61, 0.64, -1.72], 0.93, Math.PI)
    inside([390, 391, 392, 5, 7, 623], [-25.1, 1.26, 88.8], [9.32, 1.48, -0.32], 1, Math.PI / 2)
    inside([235], [-28.76, 0.8, 85.66], [2.51, 1.19, 3.16], 1.14)
    // Copy local Poly Haven meshes once per asset, preserving their PBR maps.
    async function furnish(id, poses) {
      const source = await io.read('public/library/furniture/' + id + '.glb')
      const meshes = copyToDocument(doc, source, source.getRoot().listMeshes())
      for (const n of source.getRoot().listNodes()) {
        if (!n.getMesh()) continue
        for (const [x, y, z, yaw = 0, scale = 1] of poses) {
          const transform = shift(x, y, z)
            .multiply(new Matrix4().makeRotationY(yaw))
            .multiply(new Matrix4().makeScale(scale, scale, scale))
            .multiply(new Matrix4().fromArray(n.getWorldMatrix()))
          groups
            .get('rooms')
            .addChild(doc.createNode(id).setMesh(meshes.get(n.getMesh())).setMatrix(transform.elements))
        }
      }
    }
    await furnish('sofa_03', [[-2.12, 0.66, 5.08, Math.PI]])
    await furnish('modern_coffee_table_01', [[-2.13, 0.66, 3.69]])
    await furnish('mid_century_lounge_chair', [[1.69, 0.64, 3.66, -2.63, 0.91]])
    await furnish('side_table_01', [
      [2.51, 0.64, 3.16],
      [-8.07, 0.64, -4.01, 0, 0.87],
      [-3.61, 0.66, 4.68, 0, 0.85],
    ])
    await furnish(
      'dining_chair_02',
      [-3.45, -2.54, -1.63].flatMap((x) => [
        [x, 0.64, -1.055, 0, 0.96],
        [x, 0.64, 0.305, Math.PI, 0.96],
      ]),
    )
    await furnish('ClassicNightstand_01', [
      [3.49, 0.64, -3.56, 0, 0.9],
      [6.13, 0.64, -3.56, 0, 0.9],
    ])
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
      [10.55, 10.34],
    ])
      garden([370], [-32.59, 0, 79.5], [x, -0.03, z], 0.72, x)
    for (let x of [-5.43, -3.32]) garden([239], [-13.3, 0.1, 81.2], [x, 0, 10.2], 0.82)
  }
  for (const n of nodes) n.dispose()
  for (const s of root.listScenes()) if (s !== scene) s.dispose()
  for (const a of root.listAnimations()) a.dispose()
  await doc.transform(prune(), dedup(), join(), prune(), unpartition())
  if (!house) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.002 }), prune())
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
