import { lots, waterfrontHouse } from './bankHomes'
import * as T from 'three'
import { batch, group, seeded, smooth } from './parts'

// Polar coordinates match the reflection lookup in weather.ts.
const tau = Math.PI * 2
export function bankDistance(a: number) {
  return 164 + 13 * Math.sin(5 * a + 0.3) + 6.5 * Math.cos(11 * a) + 2.8 * Math.sin(19 * a)
}
function slope(a: number, d: number) {
  const hills = 16 + 7 * Math.sin(a * 5 + d * 0.047) + 4 * Math.sin(a * 11 - d * 0.07) + 2 * Math.cos(a * 22)
  return (
    -2 +
    4.45 * smooth(-5, 6, d) +
    smooth(12, 69, d) * hills +
    smooth(11, 27, d) * (0.8 * Math.sin(a * 59) + 0.45 * Math.cos(0.31 * d + a * 33))
  )
}

export function farBank(parent: T.Group, woodland: T.Texture, sea: number, compact: boolean) {
  const land = group(parent)
  land.name = 'Opposite shore'
  const rand = seeded(7326)
  const ground: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const rings = [
    -6, -2, 0, 1.3, 3, 5, 7, 9, 11, 14, 17, 20, 23, 26, 30, 35, 40, 46, 53, 60, 68, 77, 87, 98, 110, 124,
  ]
  const material = (color: string) => new T.MeshLambertMaterial({ color, fog: false })
  const paint = ['#cabfa5', '#c7c5b7', '#795942', '#899695', '#b8ab9c', '#72867d'].map(material)
  const roofs = ['#495255', '#945740', '#373b40', '#696760'].map(material)
  const timber = material('#705949'),
    trim = material('#f1ecdd'),
    pane = material('#283841')
  const lights = material('#445965')
  const turf = material('#ffffff')
  turf.vertexColors = true
  const homes = lots.map((lot) => {
    const [degrees, d, angle, , width, depth] = lot
    const a = (degrees * Math.PI) / 180,
      r = bankDistance(a) + d
    return {
      lot,
      a,
      r,
      x: Math.sin(a) * r,
      z: Math.cos(a) * r,
      y: slope(a, d),
      width,
      depth,
      yaw: a + Math.PI + (angle * Math.PI) / 180,
    }
  })
  // Grade the footprint into the hillside and blend back to the existing slope.
  function terrainAt(a: number, d: number) {
    let h = slope(a, d)
    if (d > 39 || d < 2) return h
    const r = bankDistance(a) + d,
      x = r * Math.sin(a),
      z = r * Math.cos(a)
    for (const home of homes) {
      const dx = x - home.x,
        dz = z - home.z
      if (Math.abs(dx) > 15 || Math.abs(dz) > 15) continue
      const c = Math.cos(home.yaw),
        s = Math.sin(home.yaw)
      const gap = Math.max(
        Math.abs(dx * c - dz * s) - home.width * 0.5,
        Math.abs(dx * s + dz * c) - home.depth * 0.5,
      )
      h = T.MathUtils.lerp(h, home.y, (1 - smooth(0, 4.5, gap)) * smooth(2, 6, d))
    }
    return h
  }
  const steps = 768
  for (let i = 0; i <= steps; i++) {
    const a = (i * tau) / steps
    for (const [j, d] of rings.entries()) {
      const r = bankDistance(a) + d
      const h = terrainAt(a, d)
      ground.push(Math.sin(a) * r, sea + h, Math.cos(a) * r)
      const tint = new T.Color('#b39d7d')
        .lerp(new T.Color('#536b38'), smooth(0.6, 2.2, h))
        .lerp(new T.Color('#394f49'), smooth(4, 18, h))
        .multiplyScalar((0.66 + 0.26 * rand()) * (1 - 0.36 * smooth(2, 7, d)))
      colors.push(tint.r, tint.g, tint.b)
      const n = i * rings.length + j
      if (i && j) indices.push(n - rings.length - 1, n - rings.length, n, n - rings.length - 1, n, n - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(ground, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // Bake contact shadows onto the radial terrain grid. The main camera's
  // shadow map covers only the construction lot.
  function shade(a: number, d: number, w: number, depth: number, strength: number) {
    const mid = Math.round((a * steps) / tau),
      span = Math.ceil((w * steps) / ((bankDistance(a) + d) * tau))
    for (let j = 0; j < rings.length; j++) {
      const dz = (rings[j] - d) / depth
      if (Math.abs(dz) >= 1) continue
      for (let k = -span; k <= span; k++) {
        const weight = 1 - dz * dz - (k / span) ** 2
        if (weight <= 0) continue
        const idx = (((mid + k + steps) % steps) * rings.length + j) * 3
        for (let channel = 0; channel < 3; channel++) colors[idx + channel] *= 1 - strength * weight * weight
      }
    }
  }
  for (const home of homes) shade(home.a, home.lot[1], home.width * 0.87, home.depth * 0.91, 0.86)
  const terrain = new T.Mesh(geo, turf)
  land.add(terrain)

  // Retain gaps for wooded points between the small waterfront settlements.
  const samples = 2048
  const strip = new Uint8Array(samples * 4)
  const village = group(land)
  for (const { lot, a, r, x, z, y, width, yaw } of homes) {
    const start = village.children.length
    const { height, lit } = waterfrontHouse(village, lot, sea + y + 0.12, sea, {
      paint,
      roofs,
      trim,
      timber,
      pane,
      lights,
    })
    const pose = new T.Matrix4().makeRotationY(yaw).setPosition(x, 0, z)
    for (const part of village.children.slice(start)) part.applyMatrix4(pose)
    const mid = Math.round((samples * a) / tau)
    const half = Math.round((samples * width) / (2 * tau * r))
    for (let i = -half; i <= half; i++) {
      const k = 4 * (mid + i)
      strip[k] = 255
      strip[k + 1] = Math.min(255, Math.round((255 * (y + height * (1 - 0.23 * Math.abs(i / half)))) / 20))
      strip[k + 2] = lit.some((wx) => Math.abs(wx + (i * tau * r) / samples) < 0.74) ? 235 : 18
      strip[k + 3] = 255
    }
  }
  batch(village)
  for (const part of village.children) part.castShadow = part.receiveShadow = false
  const reflection = new T.DataTexture(strip, samples, 1)
  reflection.minFilter = reflection.magFilter = T.LinearFilter
  reflection.wrapS = T.RepeatWrapping
  reflection.needsUpdate = true

  // Separate tree species share one atlas and one draw call.
  const forest = new T.MeshBasicMaterial({ map: woodland, alphaTest: 0.27, side: T.DoubleSide, fog: false })
  // Fade successive ridges into the air instead of the scene's near-field fog.
  const mist = { value: new T.Color() }
  for (const m of [forest, turf, ...paint, ...roofs, trim, timber, pane, lights]) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.bankMist = mist
      shader.vertexShader =
        'varying float shoreDepth;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n shoreDepth=length(mvPosition.xyz);',
        )
      shader.fragmentShader =
        'uniform vec3 bankMist; varying float shoreDepth;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          'outgoingLight=mix(outgoingLight,bankMist,.06+.56*smoothstep(128.,284.,shoreDepth));\n#include <opaque_fragment>',
        )
    }
  }
  const dummy = new T.Object3D()
  const card = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const count = compact ? 5300 : 8100
  const filler = compact ? 2800 : 4700
  const cells = new Float32Array((count + filler) * 2)
  const trees = new T.InstancedMesh(card, forest, count + filler)
  let n = 0
  // Stands follow the hillside rather than spacing individual crowns uniformly.
  // Each patch mixes a dominant species with younger trees and understory.
  const random = seeded(30171)
  for (let i = 0; i < count;) {
    const center = random() * tau
    const shore = i < count * 0.22
    const distance = shore ? 2 + random() * 12 : 15 + random() ** 1.35 * 86
    const pine = !shore && random() < 0.38 + 0.26 * Math.sin(9 * center)
    const species = pine ? [1, 3, 6] : [0, 2, 4, 5, 7]
    const dominant = species[Math.floor(random() * species.length)]
    const mature = (pine ? 9 : 6) + random() * (pine ? 10 : 7)
    const spread = shore ? 8 : 10 + random() * 11
    const patchSize = 5 + Math.floor(random() * 13)
    const tone = random() * 0.19
    for (let j = 0; j < patchSize && i < count; j++, i++) {
      const a = center + ((random() - 0.5) * spread * 2) / 165
      const d = Math.max(1.3, distance + (random() - 0.5) * spread)
      const scrub = d < 3.6 || random() < (shore ? 0.34 : 0.09)
      const r = bankDistance(a) + d,
        x = r * Math.sin(a),
        z = r * Math.cos(a)
      const size = scrub ? 1.2 + random() * 2.8 : mature * (0.5 + random() * 0.63)
      if (
        d < 40 &&
        homes.some((home) => {
          const dx = x - home.x,
            dz = z - home.z
          if (Math.abs(dx) > 15 || Math.abs(dz) > 15) return false
          const c = Math.cos(home.yaw),
            s = Math.sin(home.yaw)
          const localX = Math.abs(dx * c - dz * s),
            localZ = dx * s + dz * c
          return (
            (localX < home.width / 2 + size * 0.19 && Math.abs(localZ) < home.depth / 2 + size * 0.17 + 1.6) ||
            (localZ > 0 && !scrub && localX < home.width * 0.31) ||
            (home.lot[8] > 0 && Math.abs(dx * c - dz * s - home.width * 0.23) < 1.6 && localZ > 0)
          )
        })
      )
        continue
      const kind = scrub ? 4 : random() < 0.68 ? dominant : species[Math.floor(random() * species.length)]
      cells[n * 2] = kind % 4
      cells[n * 2 + 1] = 1 - Math.floor(kind / 4)
      shade(a, d, size * 0.55, size * 0.5, 0.36)
      dummy.position.set(x, sea + terrainAt(a, d) - size * (scrub ? 0.45 : 0.15), z)
      dummy.rotation.set(0, a + (random() - 0.5) * 0.72, (random() - 0.5) * 0.21)
      dummy.scale.set(size * (scrub ? 1.35 : (pine ? 0.78 : 0.87) + random() * 0.37), size, 1)
      dummy.updateMatrix()
      trees.setMatrixAt(n, dummy.matrix)
      const tint = new T.Color().setHSL(
        (pine ? 0.33 : 0.19) + random() * 0.07,
        0.18,
        0.49 + tone + random() * 0.16,
      )
      trees.setColorAt(n++, tint)
    }
  }
  // Lower layers fill the spaces between stands without forming another
  // regular row along the water. Leave sightlines open to the docks.
  for (let i = 0; i < filler; i++) {
    const a = random() * tau
    const scrub = i < filler * 0.23
    const d = scrub ? 1 + random() * 5 : 17 + random() ** 1.3 * 58
    const r = bankDistance(a) + d
    if (
      homes.some(
        (h) => Math.abs(h.a - a) * r < (scrub ? 2 : h.width * 0.6 + 2) && (scrub || Math.abs(h.lot[1] - d) < 8),
      )
    )
      continue
    const kind = scrub ? 4 : [0, 2, 3, 4, 5, 7][Math.floor(random() * 6)]
    const size = scrub ? 1.5 + random() * 2.2 : 5 + random() * 7
    cells[2 * n] = kind % 4
    cells[2 * n + 1] = 1 - Math.floor(kind / 4)
    dummy.position.set(Math.sin(a) * r, sea + terrainAt(a, d) - size * (scrub ? 0.46 : 0.28), Math.cos(a) * r)
    dummy.rotation.set(0, a, (random() - 0.5) * 0.32)
    dummy.scale.set(size * (0.96 + random() * 0.52), size, 1)
    dummy.updateMatrix()
    trees.setMatrixAt(n, dummy.matrix)
    trees.setColorAt(n++, new T.Color().setHSL(0.21 + random() * 0.09, 0.19, 0.47 + random() * 0.26))
    shade(a, d, size * 0.6, size * 0.44, 0.25)
  }
  geo.getAttribute('color').array.set(colors)
  card.setAttribute('atlasCell', new T.InstancedBufferAttribute(cells, 2))
  const hazeShader = forest.onBeforeCompile
  forest.onBeforeCompile = function (shader, renderer) {
    hazeShader.call(this, shader, renderer)
    shader.vertexShader =
      'attribute vec2 atlasCell;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n vMapUv=(atlasCell+mix(vec2(.008),vec2(.992),uv))*vec2(.25,.5);',
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb*=.38+.86*fract(vMapUv.y*2.);',
    )
  }
  trees.count = n
  land.add(trees)
  const air = new T.Color('#99afb7'),
    blueHour = new T.Color('#334463')
  const day = new T.Color('#c7d1dd'),
    dusk = new T.Color('#4e5974')
  const haze = new T.Color('#3b474a'),
    evening = new T.Color('#141e34')
  return {
    reflection,
    update(night: number) {
      mist.value.copy(air).lerp(blueHour, night)
      forest.color.copy(day).lerp(dusk, night)
      for (const m of [...paint, ...roofs, trim, timber, pane, turf])
        m.emissive.copy(haze).lerp(evening, night).multiplyScalar(0.42)
      lights.emissive.set('#ffb96a').multiplyScalar(night * 1.25)
    },
  }
}
