import { fillCanopy } from './fill-canopy.mjs'
// Run from the project root. Preserve the full gallery export.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { draco, prune, simplifyPrimitive } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import draco3d from 'draco3dgltf'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
})
await MeshoptSimplifier.ready

const doc = await io.read('public/models/streetscape.glb')
const scene = doc.getRoot().getDefaultScene()
for (const node of scene.listChildren()) {
  if (!['Bush', 'Tree'].includes(node.getName())) {
    scene.removeChild(node)
    continue
  }
  const mesh = node.getMesh()
  for (const p of mesh.listPrimitives()) {
    if (p.getMaterial().getName() !== 'Tree leaf') mesh.removePrimitive(p)
  }
}
const simplifier = {
  ...MeshoptSimplifier,
  simplify: (indices, positions, stride, count, error) =>
    MeshoptSimplifier.simplify(indices, positions, stride, count, error, ['Permissive', 'Prune']),
}

for (const node of scene.listChildren()) {
  const p = node.getMesh().listPrimitives()[0]
  simplifyPrimitive(p, { simplifier, ratio: 0.36, error: 0.08 })
  fillCanopy(p, 1.33)
  console.log(node.getName(), p.getIndices().getCount() / 3)
}
await doc.transform(prune(), draco({ quantizePosition: 14 }))
await io.write('public/models/canopies.glb', doc)
