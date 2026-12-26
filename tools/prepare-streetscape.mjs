import { fillCanopy } from './fill-canopy.mjs'
// Run from the project root. Preserve the full gallery export.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { draco, prune, simplifyPrimitive, textureCompress } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import draco3d from 'draco3dgltf'
import sharp from 'sharp'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
})
await MeshoptSimplifier.ready
const doc = await io.read('public/library/houses/modern-modular-house-15.glb')
const root = doc.getRoot()
const material = (name) => root.listMaterials().find((m) => m.getName() === name)
for (const [name, texture] of [
  ['lawn', material('Grass').getBaseColorTexture()],
  ['lawn_n', material('Grass').getNormalTexture()],
  ['asphalt', material('Asphalt').getBaseColorTexture()],
  ['asphalt_n', material('Asphalt').getNormalTexture()],
  ['glass_n', material('Glass').getNormalTexture()],
]) {
  await sharp(texture.getImage())
    .resize(name === 'glass_n' ? 512 : 1024)
    .webp({ quality: 88 })
    .toFile('public/coast/modular_' + name + '.webp')
}
const nodes = root.listNodes()
const scene = doc.createScene('Streetscape')
root.setDefaultScene(scene)
for (const [id, name] of [
  [534, 'Tree'],
  [16, 'Bush'],
  [156, 'Grass'],
  [475, 'StreetLamp'],
]) {
  const source = nodes[id]
  if (!source.getName().startsWith(name === 'StreetLamp' ? 'Street lamp' : name)) throw Error(name)
  const mesh = source.getMesh()
  if (name === 'Grass') mesh.removePrimitive(mesh.listPrimitives()[1])
  scene.addChild(doc.createNode(name).setMesh(mesh).setRotation(source.getRotation()))
}
for (const n of nodes) n.dispose()
for (const s of root.listScenes()) if (s !== scene) s.dispose()
await doc.transform(prune())
const simplifier = {
  ...MeshoptSimplifier,
  simplify: (indices, positions, stride, count, error) =>
    MeshoptSimplifier.simplify(indices, positions, stride, count, error, ['Permissive', 'Prune']),
}
for (const node of scene.listChildren()) {
  const ratio = { Tree: 0.065, Bush: 0.19, Grass: 0.56 }[node.getName()]
  if (!ratio) continue
  for (const p of node.getMesh().listPrimitives()) {
    p.setAttribute('TANGENT', null)
    if (p.getMaterial().getName() !== 'Tree bark') p.setAttribute('TEXCOORD_0', null)
    simplifyPrimitive(p, { simplifier, ratio, error: 0.035 })
    if (p.getMaterial().getName() === 'Tree leaf') fillCanopy(p, node.getName() === 'Tree' ? 2.15 : 1.48)
    console.log(node.getName(), p.getMaterial().getName(), p.getIndices().getCount() / 3)
  }
}
await doc.transform(
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512] }),
  draco({ quantizePosition: 14 }),
)
await io.write('public/models/streetscape.glb', doc)
