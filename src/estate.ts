import * as T from 'three'
import { batch, box, group, mesh, seeded, smooth } from './parts'
import { wind } from './weather'

// Bake the neighbourhood into shared materials. Only the grove needs instancing.
export function estate(
  parent: T.Group,
  height: (x: number, z: number) => number,
  compact: boolean,
  map: (s: string) => T.Texture,
  time: T.IUniform<number>,
) {
  const rand = seeded(729),
    village = group(parent)
  const shingles = map('shingle')
  const roofs = ['#625e5b', '#48515a', '#9a735d'].map(
    (color) => new T.MeshStandardMaterial({ map: shingles, color, roughness: 0.89 }),
  )
  const trim = '#ebe5d8',
    glass = '#263743',
    drive = '#b6ada0',
    brick = '#82513a'
  const details = ['#a39a88', '#ecdfcb', '#d4d8d2', '#657575']
  const shade = document.createElement('canvas')
  shade.width = shade.height = 512
  const ctx = shade.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 512, 512)
  ctx.translate(256, 96)
  ctx.scale(3, 3)
  function footprint(x: number, z: number, w: number, d: number) {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(w, d)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, '#000b')
    g.addColorStop(1, '#0000')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 27 + i * 18 + rand() * 3,
        x = side * (13 + rand() * 3)
      const floors = rand() < 0.42 ? 2 : 1,
        h = floors * 2.68,
        w = 5 + rand() * 1.7,
        d = 7 + rand() * 2
      const siding = details[Math.floor(rand() * 4)],
        slate = roofs[Math.floor(rand() * 3)]
      footprint(x, z, w * 1.13, d * 0.96)
      box(village, drive, x * 0.5 + side * .58, 0.023, z + 2, Math.abs(x) - 1.16, 0.028, 2.55)
      function wing(bx: number, bz: number, width: number, depth: number, eaves: number, pitch: number) {
        box(village, siding, bx, eaves / 2, bz, width, eaves, depth)
        const rise = Math.tan(pitch) * width * 0.5
        const apex = new T.Shape()
        apex.moveTo(-width / 2, 0)
        apex.lineTo(0, rise)
        apex.lineTo(width / 2, 0)
        apex.closePath()
        mesh(
          village,
          new T.ExtrudeGeometry(apex, { depth, bevelEnabled: false }),
          siding,
          bx,
          eaves,
          bz - depth / 2,
        )
        for (const s of [-1, 1]) {
          box(
            village,
            slate,
            bx + s * width * 0.25,
            eaves + rise * 0.5,
            bz,
            (width * 0.5) / Math.cos(pitch) + 0.42,
            0.13,
            depth + 0.64,
          ).rotation.z = -pitch * s
          box(village, trim, bx + s * (width * 0.5 + 0.1), eaves - 0.14, bz, 0.11, 0.19, depth + 0.46)
        }
        box(village, slate, bx, eaves + rise + 0.07, bz, 0.19, 0.13, depth + 0.68)
      }
      wing(x, z, w, d, h, 0.35 + rand() * 0.27)
      const garage = x - side * (w * 0.5 + 1.5)
      wing(garage, z + 2, 3.35, 3.86, 2.23, 0.3)
      box(village, drive, garage - side * 1.69, 1, z + 2, 0.05, 2, 2.85)
      for (let j = 1; j <= 4; j++) box(village, trim, garage - side * 1.73, 0.4 * j, z + 2, 0.03, 0.028, 2.85)
      box(village, trim, x - side * (w * 0.5 + 0.92), 2.19, z - 1.6, 2, 0.16, 2.7)
      for (const s of [-1, 1])
        box(village, trim, x - side * (w * 0.5 + 1.8), 1.1, z - 1.6 + s * 1.24, 0.14, 2.2, 0.14)
      box(village, brick, x - side * w * 0.5, 1, z - 1.6, 0.1, 2, 1)
      if (rand() > 0.26) {
        box(village, brick, x + w * 0.27, h + 0.7, z + 1, 0.6, 2.6, 0.75)
        box(village, slate, x + w * 0.27, h + 2, z + 1, 0.74, 0.17, 0.86)
      }
      for (let j = 0; j < floors; j++)
        for (const s of [-1, 1]) {
          const y = 1.38 + 2.68 * j
          for (const end of [-1, 1]) {
            box(village, trim, x + s * w * 0.24, y, z - end * d * 0.5, 1.36, 1.57, 0.095)
            box(village, glass, x + s * w * 0.24, y, z - end * (d * 0.5 + 0.05), 1.17, 1.37, 0.04)
            box(village, trim, x + s * w * 0.24, y, z - end * (d * 0.5 + 0.08), 0.05, 1.37, 0.03)
          }
          if (j || s === side)
            for (let k = -1; k <= 1; k++) {
              box(village, trim, x + s * w * 0.5, y, z + k * 2.3, 0.11, 1.46, 1.24)
              box(village, glass, x + s * (w * 0.5 + 0.06), y, z + k * 2.3, 0.04, 1.28, 1.05)
            }
        }
      for (const s of [-1, 1]) box(village, drive, x, 0.4, z + s * 7.64, 14, 0.8, 0.11)
    }
  }
  batch(village)
  // Realistic botanical hedges and foundation shrubs using real leaf sprays (not dot blobs).
  const leaves = map('branches')
  const crown = new T.MeshStandardMaterial({
    map: leaves,
    side: T.DoubleSide,
    alphaTest: 0.44,
    roughness: 0.82,
    vertexColors: true,
  })
  crown.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb=diffuseColor.rgb*vec3(1.15,1.48,1.02)+vec3(.045,.085,.022);',
    )
  }
  wind(crown, time, 'leaf')
  // Build a dense 3-axis crossed leaf spray geometry for hedges and foundation shrubs
  const sPos: number[] = [],
    sUv: number[] = [],
    sCol: number[] = [],
    sIdx: number[] = []
  const sRng = seeded(485)
  for (let l = 0; l < 16; l++) {
    const a = (l * Math.PI * 2) / 16 + sRng() * 0.4
    const r = 0.22 + sRng() * 0.45
    const x = Math.cos(a) * r * 0.55
    const y = (sRng() - 0.15) * 0.55
    const z = Math.sin(a) * r * 0.55
    const sz = 0.34 + sRng() * 0.22
    const dx = Math.cos(a + 0.7),
      dz = Math.sin(a + 0.7)

    const i = sPos.length / 3
    const shadeVal = 0.76 + sRng() * 0.35
    for (const [pa, pb] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      sPos.push(
        x + sz * (pa * 0.32 * dx - pb * dz),
        y + sz * (pb * 0.85 + 0.12 * pa),
        z + sz * (pa * 0.32 * dz + pb * dx),
      )
      sUv.push((l%2)*.5+(pa+1)*.25,pb)
      sCol.push(shadeVal, shadeVal * 1.03, shadeVal * 0.88)
    }
    sIdx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  const shrubGeo = new T.BufferGeometry()
  shrubGeo.setAttribute('position', new T.Float32BufferAttribute(sPos, 3))
  shrubGeo.setAttribute('uv', new T.Float32BufferAttribute(sUv, 2))
  shrubGeo.setAttribute('color', new T.Float32BufferAttribute(sCol, 3))
  shrubGeo.setIndex(sIdx)
  shrubGeo.computeVertexNormals()

  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: leaves,
    alphaTest: 0.44,
  })
  wind(depth, time, 'leaf')
  const hedgeCapacity = 540
  const hedges = new T.InstancedMesh(shrubGeo, crown, hedgeCapacity)
  hedges.customDepthMaterial = depth
  const dummy = new T.Object3D()
  let count = 0
  const shape = seeded(485)
  // Low hedges and garden shrubs along the lot boundaries
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 14; j++) {
        const x = side * (5.7 + j * 0.93),
          z = 20.3 + i * 18
        footprint(x, z, 0.95, 0.72)
        if (count >= hedgeCapacity) continue
        const radius = 0.68 + shape() * 0.44
        dummy.position.set(x, radius * 0.42, z + shape() * 0.35)
        dummy.scale.set(radius, radius * 0.88, radius)
        dummy.rotation.set(0, shape() * Math.PI * 2, 0)
        dummy.updateMatrix()
        hedges.setMatrixAt(count, dummy.matrix)
        hedges.setColorAt(count++, new T.Color('#667e3e').multiplyScalar(0.74 + shape() * 0.36))
      }
    }
  }
  hedges.count = count
  hedges.castShadow = hedges.receiveShadow = true
  village.add(hedges)

  // Low foundation planting only appears once exterior work is complete.
  const border = new T.InstancedMesh(shrubGeo, crown, 240)
  const placement = new T.Object3D()
  let index = 0
  for (const [start, end] of [
    [-9.15, -5.8],
    [-2.9, 0.35],
    [0.44, 2.5],
  ]) {
    for (let x = start; x < end; x += 0.28) {
      if (index >= 240) break
      const size = 0.38 + shape() * 0.22
      placement.position.set(x, 0.14, 9.38 + shape() * 0.25)
      placement.rotation.set(0, shape() * Math.PI * 2, 0)
      placement.scale.set(size, size * 0.85, size)
      placement.updateMatrix()
      border.setMatrixAt(index, placement.matrix)
      border.setColorAt(index++, new T.Color('#809e4e').multiplyScalar(0.72 + shape() * 0.44))
    }
  }
  border.customDepthMaterial = depth
  border.count = index
  border.castShadow = border.receiveShadow = true
  village.add(border)
  const ao = new T.CanvasTexture(shade)
  return {
    footprint,
    ao,
    update(p: number) {
      const t = smooth(0.572, 0.618, p)
      border.visible = t > 0.01
      const s = 0.45 + 0.55 * t
      border.scale.set(1, s, 1)
      border.position.y = -0.32 * (1 - t)
      hedges.visible = p < 0.166 || p > 0.94
    },
  }
}

export function jobSite(scene: T.Scene) {
  const stakes = group(scene),
    fenceMesh = group(stakes),
    fenceRails = group(stakes),
    lights = group(scene)
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 12; i++) {
      const x = side * 13.8,
        z = -7 + i * 1.5
      box(stakes, '#99643d', x, 0.39, z, 0.055, 0.78, 0.055)
      if (i < 12) box(fenceMesh, '#3a3426', x, 0.291, z + 0.75, 0.018, 0.53, 1.5)
    }
    for (let j = 0; j <= 8; j++) {
      const x = side * j * 1.725
      box(stakes, '#99643d', x, 0.44, -7, 0.052, 0.88, 0.052)
      if (j < 8)
        for (let k = 0; k < 5; k++)
          box(fenceRails, '#e06d24', x + side * 0.8625, 0.16 + k * 0.127, -7, 1.725, 0.08, 0.025)
    }
    for (const z of [-6.05, 9.6]) {
      box(stakes, '#d4ac76', side * 10.05, 0.4, z, 0.057, 0.8, 0.057)
      box(stakes, '#ff6424', side * 10.05, 0.73, z, 0.06, 0.13, 0.06)
      if (side === 1) box(fenceRails, '#e3d5ac', 0, 0.45, z, 20.1, 0.012, 0.012)
    }
  }
  const bulbs = new T.MeshBasicMaterial({
    color: '#ffd892',
    toneMapped: false,
  })
  // Eight pools share a single draw call. Approximate a downward-facing
  // diffuse lamp at bollard height without eight more real-time lights.
  const spill = new T.InstancedMesh(
    new T.PlaneGeometry(2.45, 2.45).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        varying vec2 offset;
        void main(){
          offset=(uv-.5)*2.45;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 offset;
        void main(){
          float r2=dot(offset,offset);
          float glow=pow(.12/(.12+r2),1.5)*(1.-smoothstep(.54,1.5,r2));
          gl_FragColor=vec4(1.,.68,.32,glow*.71);
        }`,
    }),
    8,
  )
  spill.frustumCulled = false
  lights.add(spill)
  const pool = new T.Matrix4()
  const bollardPairs: T.Group[] = []
  for (let i = 0; i < 4; i++) {
    const pair = group(lights)
    for (const sign of [-1, 1]) {
      const x = -4.38 + sign * 1.04,
        z = 11.55 + i * 1.47
      box(pair, '#302921', x, 0.165, z, 0.065, 0.33, 0.065)
      box(pair, bulbs, x, 0.345, z, 0.076, 0.062, 0.076)
    }
    batch(pair)
    bollardPairs.push(pair)
  }
  batch(stakes)
  batch(fenceMesh)
  batch(fenceRails)
  return (p: number) => {
    const showStakes = p > 0.044 && p < 0.36
    stakes.visible = showStakes
    if (showStakes) {
      const inPosts = smooth(0.044, 0.058, p)
      const inMesh = smooth(0.053, 0.066, p)
      const inRails = smooth(0.06, 0.072, p)
      const pullOut = smooth(0.29, 0.36, p)
      stakes.position.y = 0.65 * (1 - inPosts) * (1 - inPosts) + 0.9 * pullOut * pullOut
      fenceMesh.visible = inMesh > 0.01
      fenceMesh.position.y = 0.32 * (1 - inMesh) * (1 - inMesh)
      fenceRails.visible = inRails > 0.01
      fenceRails.position.y = 0.25 * (1 - inRails) * (1 - inRails)
    }
    lights.visible = p > 0.622
    if (lights.visible) {
      spill.count = 0
      for (let i = 0; i < bollardPairs.length; i++) {
        const st = 0.622 + i * 0.0055
        const t = smooth(st, st + 0.014, p)
        if (t > 0.01) {
          for (const sign of [-1, 1]) {
            pool.makeScale(t, 1, t).setPosition(-4.38 + sign * 1.04, 0.032, 11.55 + i * 1.47)
            spill.setMatrixAt(spill.count++, pool)
          }
          spill.instanceMatrix.needsUpdate = true
        }
        bollardPairs[i].visible = t > 0.01
        bollardPairs[i].position.y = 0.32 * (1 - t) * (1 - t)
      }
    }
  }
}
