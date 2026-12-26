import { textures } from './renderAssets'
import * as T from 'three'
import { box, cyl, mesh, seeded } from './parts'

export function homeDetails(group: T.Group, linen: T.Texture, redraw: () => void) {
  const brass = new T.MeshStandardMaterial({ color: '#ba935a', metalness: 0.89, roughness: 0.31 })
  const porcelain = new T.MeshStandardMaterial({ color: '#e2dfd2', roughness: 0.22 })
  const green = new T.MeshStandardMaterial({ color: '#596f66', roughness: 0.29 })
  const flax = new T.MeshStandardMaterial({
    map: linen,
    color: '#ffdfad',
    roughness: 0.89,
    side: T.DoubleSide,
    emissive: '#ffb870',
  })
  flax.name = 'Lampshade'
  const print = textures().load('./interior/shore-print.webp', redraw)
  print.colorSpace = T.SRGBColorSpace
  print.anisotropy = 4
  box(group, '#4b3324', 2.821, 2.28, 3.27, 0.05, 0.89, 1.12)
  box(group, porcelain, 2.793, 2.28, 3.27, 0.012, 0.837, 1.065)
  mesh(
    group,
    new T.PlaneGeometry(0.903, 0.684),
    new T.MeshStandardMaterial({ map: print, roughness: 0.74 }),
    2.785,
    2.28,
    3.27,
  ).rotation.y = -Math.PI / 2
  const rng = seeded(404)
  function lathe(material: T.Material, x: number, y: number, z: number, profile: number[][]) {
    return mesh(
      group,
      new T.LatheGeometry(
        profile.map(([r, h]) => new T.Vector2(r, h)),
        32,
      ),
      material,
      x,
      y,
      z,
    )
  }
  // Pendant with a spun rim and a frosted underside.
  cyl(group, brass, -2.54, 3.31, -0.38, 0.112, 0.064)
  cyl(group, '#47372c', -2.54, 2.965, -0.38, 0.009, 0.65)
  lathe(flax, -2.54, 2.29, -0.38, [
    [0.39, 0],
    [0.39, 0.06],
    [0.26, 0.32],
    [0.12, 0.36],
    [0, 0.36],
  ])
  cyl(group, brass, -2.54, 2.29, -0.38, 0.395, 0.021)
  cyl(group, flax, -2.54, 2.278, -0.38, 0.363, 0.01)
  lathe(green, -3.61, 1.126, 4.68, [
    [0.093, 0],
    [0.14, 0.12],
    [0.138, 0.2],
    [0.062, 0.31],
    [0.056, 0.35],
    [0, 0.35],
  ])
  cyl(group, brass, -3.61, 1.52, 4.68, 0.025, 0.15)
  lathe(flax, -3.61, 1.55, 4.68, [
    [0.207, 0],
    [0.131, 0.274],
    [0.127, 0.274],
    [0.202, 0],
  ])
  for (const sign of [-1, 1])
    for (const dx of [-0.91, 0, 0.91]) {
      const x = -2.54 + dx,
        z = -0.38 + sign * 0.278
      cyl(group, '#988065', x, 1.333, z, 0.173, 0.009)
      lathe(porcelain, x, 1.338, z, [
        [0, 0],
        [0.105, 0],
        [0.147, 0.024],
        [0.15, 0.031],
        [0.145, 0.032],
        [0.095, 0.009],
        [0, 0.009],
      ])
      box(group, '#687467', x, 1.358, z, 0.096, 0.014, 0.185).rotation.y = 0.09
      for (const side of [-1, 1]) box(group, brass, x + side * 0.198, 1.336, z, 0.013, 0.008, 0.21)
    }
  function vase(x: number, y: number, z: number, s: number) {
    lathe(green, x, y, z, [
      [0.09, 0],
      [0.12, 0.06],
      [0.116, 0.16],
      [0.065, 0.236],
      [0.049, 0.25],
      [0.049, 0.301],
      [0.038, 0.3],
      [0.037, 0.2],
    ]).scale.setScalar(s)
    const leaf = new T.SphereGeometry(1, 8, 5)
    for (let i = 0; i < 9; i++) {
      const angle = rng() * 6.28
      const a = new T.Vector3(x, y + 0.235 * s, z)
      const b = new T.Vector3(
        x + 0.21 * s * Math.sin(angle),
        y + (0.52 + rng() * 0.24) * s,
        z + 0.21 * s * Math.cos(angle),
      )
      const line = b.clone().sub(a)
      const branch = cyl(group, '#626236', 0, 0, 0, 0.003 * s, line.length())
      branch.position.lerpVectors(a, b, 0.5)
      branch.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), line.normalize())
      for (let j = 0; j < 7; j++) {
        const sprig = mesh(group, leaf, j % 2 ? '#647962' : '#819174')
        sprig.position.lerpVectors(a, b, 0.34 + j * 0.105)
        sprig.scale.set(0.028 * s, 0.004 * s, 0.069 * s)
        sprig.rotation.set(0.43 + (0.5 - rng()) * 0.6, angle + j * 0.86, 0.37)
      }
    }
  }
  vase(-2.54, 1.326, -0.38, 0.68)
  vase(-1.86, 1.05, 3.68, 0.6)
  for (let i = 0; i < 3; i++) {
    const y = 1.05 + i * 0.037
    box(group, ['#70786d', '#955b3f', '#383632'][i], -2.36, y + 0.018, 3.69, 0.32, 0.036, 0.242).rotation.y =
      i * 0.053
    box(group, porcelain, -2.36, y + 0.018, 3.69, 0.316, 0.028, 0.245).rotation.y = i * 0.053
  }
  // A stack of bowls at the short end of the island.
  for (let i = 0; i < 3; i++)
    lathe(porcelain, 0.77, 1.65 + i * 0.027, 0.22, [
      [0.06, 0],
      [0.098, 0.023],
      [0.126, 0.075],
      [0.119, 0.077],
      [0.092, 0.033],
      [0.055, 0.009],
      [0, 0.009],
    ])
}
