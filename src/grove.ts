import { wind } from './weather'
import * as T from 'three'
import { seeded, smooth } from './parts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function plant(
  parent: T.Group,
  compact: boolean,
  height: (x: number, z: number) => number,
  map: (s: string) => T.Texture,
  time: T.IUniform<number>,
  footprint: (x: number, z: number, w: number, d: number) => void,
) {
  const rng = seeded(419)
  const tau = Math.PI * 2
  const bark = new T.MeshStandardMaterial({
    map: map('pine_bark'),
    normalMap: map('pine_bark_n'),
    roughness: 0.92,
  })
  const crown = new T.MeshStandardMaterial({
    map: map('branches'),
    alphaTest: 0.44,
    side: T.DoubleSide,
    roughness: 0.78,
    vertexColors: true,
  })
  // Blend the outer canopy normals with the smaller clusters. This prevents
  // neighboring leaf cards from alternating between bright and black faces.
  function wrapFoliage(geometry: T.BufferGeometry, center: number, width: number) {
    const p = geometry.attributes.position,
      normals = geometry.attributes.normal
    const n = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      n.set(
        x + width * 0.17 * Math.sin(3 * y + z),
        (y - center) * 0.87 + width * 0.48,
        z + width * 0.18 * Math.cos(3 * x - y),
      ).normalize()
      normals.setXYZ(i, n.x, n.y, n.z)
    }
  }
  crown.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;',
      )
      .replace(
        '#include <map_fragment>',
        `
    #include <map_fragment>
    diffuseColor.rgb=diffuseColor.rgb*vec3(1.28,1.12,.87)+vec3(.009,.018,.006);
  `,
      )
  }
  wind(bark, time, 'wood')
  wind(crown, time, 'leaf')
  const meadow = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.96,
  })
  meadow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `
      #include <color_vertex>
      vec2 origin=instanceMatrix[3].xz;
      float seed=sin(origin.x*2.8+origin.y*.7)*sin(origin.y*1.4-origin.x*.48);
      float dune=smoothstep(10.,17.,max(abs(origin.x),-origin.y));
      vColor.rgb*=mix(vec3(.77,.88,.81),vec3(1.56,1.14,.77),dune*(.55+.45*seed))*(1.+.19*seed);
    `,
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.72));
    `,
    )
  }
  wind(meadow, time, 'grass')
  const dummy = new T.Object3D()
  const up = new T.Vector3(0, 1, 0)

  const neighborhoodBatches: T.InstancedMesh[] = []

  // Project one rounded crown per tree. Shadow passes face the light.
  const forest = new T.MeshStandardMaterial({
    map: map('bank_trees'),
    alphaTest: 0.36,
    side: T.DoubleSide,
    roughness: 1,
  })
  const orientCrown: T.Material['onBeforeCompile'] = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      float variant=floor(fract(sin(dot(instanceMatrix[3].xz,vec2(12.13,78.7)))*4375.)*8.);
      vMapUv=(vec2(mod(variant,4.),floor(variant/4.))+mix(vec2(.008),vec2(.992),uv))*vec2(.25,.5);
    `,
      )
      .replace(
        '#include <project_vertex>',
        `
      vec3 forward=normalize(vec3(cameraPosition.x-root.x,0.,cameraPosition.z-root.z));
      vec3 right=vec3(forward.z,0.,-forward.x);
      vec3 rotated=right*position.x+forward*position.z;
      vec2 local=vec2(dot(rotated,normalize(instanceMatrix[0].xyz)),dot(rotated,normalize(instanceMatrix[2].xyz)));
      transformed.xz+=local-position.xz;
      #include <project_vertex>
    `,
      )
  }
  forest.onBeforeCompile = function (shader, renderer) {
    orientCrown.call(this, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      vec2 disc=vec2(fract(vMapUv.x*4.)-.5,fract(vMapUv.y*2.)-.44)*1.88;
      normal=normalize(vec3(disc.x,disc.y+.23,sqrt(max(.06,1.-dot(disc,disc)))));
    `,
    )
  }
  wind(forest, time, 'leaf')

  function grove(
    geometry: T.BufferGeometry,
    material: T.Material,
    poses: T.Matrix4[],
    shadows: boolean,
    colors?: T.Color[],
    neighborhood = false,
  ) {
    if (!poses.length) return
    const batch = new T.InstancedMesh(geometry, material, poses.length)
    poses.forEach((m, i) => {
      batch.setMatrixAt(i, m)
      if (colors?.[i]) batch.setColorAt(i, colors[i])
    })
    if (colors?.length && batch.instanceColor) batch.instanceColor.needsUpdate = true
    if (shadows) {
      const depth = new T.MeshDepthMaterial({
        depthPacking: T.RGBADepthPacking,
        ...(material instanceof T.MeshStandardMaterial && material.alphaTest
          ? {
              map: material.map,
              alphaTest: material.alphaTest,
              side: T.DoubleSide,
            }
          : {}),
      })
      if (material === forest) depth.onBeforeCompile = orientCrown
      wind(depth, time, material === bark ? 'wood' : 'leaf')
      batch.customDepthMaterial = depth
    }
    batch.castShadow = shadows
    batch.receiveShadow = true
    parent.add(batch)
    if (neighborhood) neighborhoodBatches.push(batch)
    return batch
  }

  const leafPalette = ['#7fa355', '#618447', '#8fa852', '#6a8d42', '#979f50', '#58783e']

  // Four distinct realistic coastal tree habits (root flare, curved trunk, forked boughs, dense leaf sprays).
  for (let variety = 0; variety < 4; variety++) {
    const branches: T.BufferGeometry[] = []
    const xyz: number[] = [],
      uv: number[] = [],
      tone: number[] = [],
      ix: number[] = []

    function limb(from: T.Vector3, to: T.Vector3, w: number, r: number) {
      const dir = to.clone().sub(from)
      const len = dir.length()
      if (len < 0.02) return
      const geo = new T.CylinderGeometry(r, w, len, compact ? 5 : 7)
      geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()))
      const mid = from.clone().lerp(to, 0.5)
      geo.translate(mid.x, mid.y, mid.z)
      branches.push(geo)
    }

    function spray(tip: T.Vector3, spread = 0.64, density = compact ? 36 : 58) {
      for (let l = 0; l < density * (compact ? 0.53 : 0.73); l++) {
        const az = rng() * tau
        const radius = spread * Math.sqrt(rng())
        const x = tip.x + Math.sin(az) * radius
        const y = tip.y + (rng() - 0.38) * 0.85
        const z = tip.z + Math.cos(az) * radius
        const angle = az + rng() * 2.9
        const dx = Math.cos(angle)
        const dz = Math.sin(angle)
        const size = (0.29 + rng() * 0.29) * (compact ? 1.5 : 1.29)
        const i = xyz.length / 3
        const lift = rng() * 1.22 - 0.54
        const tint = 0.33 + Math.min(0.75, Math.max(0, (y - 1.5) * 0.18)) + rng() * 0.35
        for (const [a, b] of [
          [-1, 0],
          [1, 0],
          [-1, 1],
          [1, 1],
        ]) {
          xyz.push(
            x + size * (a * 0.46 * dx - b * dz),
            y + size * (b * lift + 0.12 * a),
            z + size * (a * 0.46 * dz + b * dx),
          )
          uv.push((l%2)*.5+(a+1)*.25,b)
          tone.push(tint, tint * 1.02, tint * 0.88)
        }
        ix.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
      }
    }

    // Subtle root flare at base
    let root = new T.Vector3(0, -0.24, 0)
    const leanX = (variety - 1.5) * 0.09
    const leanZ = ((variety % 2) * 2 - 1) * 0.07
    for (let j = 0; j < 5; j++) {
      const joint = new T.Vector3(
        leanX * j + Math.sin(j * 1.3 + variety) * 0.16,
        0.74 * (j + 1),
        leanZ * j + Math.cos(j * 0.9 + variety) * 0.16,
      )
      const baseR = j === 0 ? 0.24 : 0.2 - 0.036 * j
      const topR = 0.2 - 0.035 * j
      limb(root, joint, baseR, topR)
      root = joint

      // Main structural boughs starting from joint 1 upward
      if (j >= 1) {
        const boughs = j >= 3 ? 4 : 3
        for (let b = 0; b < boughs; b++) {
          const a = (b * tau) / boughs + j * 2.25 + variety * 1.3
          const len = (1.15 + rng() * 0.65) * (1 - j * 0.11)
          const fork = joint
            .clone()
            .add(new T.Vector3(Math.cos(a) * len, 0.58 + rng() * 0.85, Math.sin(a) * len))
          limb(joint, fork, 0.092 - 0.011 * j, 0.036)
          // Inner mid-bough foliage cluster for natural full crown
          if (j >= 2) spray(joint.clone().lerp(fork, 0.65), 0.52, compact ? 18 : 28)

          for (let k = 0; k < 5; k++) {
            const dir = a + (k - 2) * 0.78 + (rng() - 0.5) * 0.25
            const tipLen = 0.82 + rng() * 0.35
            const tip = fork
              .clone()
              .add(new T.Vector3(Math.cos(dir) * tipLen, 0.28 + rng() * 0.92, Math.sin(dir) * tipLen))
            limb(fork, tip, 0.044, 0.012)
            spray(tip, 0.64, compact ? 34 : 54)
          }
        }
      }
    }
    // Crown apex spray
    spray(root.clone().add(new T.Vector3(0, 0.55, 0)), 0.75, compact ? 40 : 64)

    const leaves = new T.BufferGeometry()
    leaves.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    leaves.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    leaves.setAttribute('color', new T.Float32BufferAttribute(tone, 3))
    leaves.setIndex(ix)
    leaves.computeVertexNormals()
    wrapFoliage(leaves, 3.85, 2.1)

    const headPoses: T.Matrix4[] = []
    const headColors: T.Color[] = []
    const hoodPoses: T.Matrix4[] = []
    const hoodColors: T.Color[] = []

    const pushTree = (x: number, z: number, sx: number, sy: number, rotY: number, isHood: boolean, street = false) => {
      const y = height(x, z)
      if ((!street && onStreetBlock(x, z)) || y < -0.58 || (Math.abs(x) < 12.75 && z > -9.35 && z < 20)) return
      footprint(x, z, sx * 2.8, sx * 2.8)
      dummy.position.set(x, y, z)
      dummy.rotation.set((rng() - 0.5) * 0.05, rotY, (rng() - 0.5) * 0.05)
      dummy.scale.set(sx, sy, sx)
      dummy.updateMatrix()
      const c = new T.Color(leafPalette[Math.floor(rng() * leafPalette.length)]).multiplyScalar(
        0.61 + rng() * 0.52,
      )
      if (isHood) {
        hoodPoses.push(dummy.matrix.clone())
        hoodColors.push(c)
      } else {
        headPoses.push(dummy.matrix.clone())
        headColors.push(c)
      }
    }

    // Coastal headland & shore trees (always visible)
    for (let i = 0; i < (compact ? 8 : 13); i++) {
      const side = i % 2 ? 1 : -1
      const x = side * (13 + rng() * Math.min(28, 5 + i * 2))
      const z = i < 4 ? (i < 2 ? -5 : 12) + rng() * 3 : 16 + rng() * 42
      const y = height(x, z)
      if (y < -0.32 || (x < 0 && z > 3 && z < 23) || (x < 0 && z < 0 && variety !== 1)) continue
      if (z > 15 && Math.abs(x) < 29) continue
      const s = 0.78 + rng() * 0.72
      pushTree(x, z, s, s * (0.85 + rng() * 0.36), rng() * tau, false)
    }

    // Mature waterline trees behind & beside Lot 07 (kept clear of the closing aerial camera sightline)
    const anchors: [number, number, number][] = [
      [-14, -8, 0.92],
      [-11.5, -9.7, 1.18],
      [-8.5, -10, 0.73],
      [14, -9.5, 1.21],
      [10.5, -15.75, 0.91],
      [26, -6, 0.96],
      [-26, 0, 0.85],
      [26, 8, 0.88],
    ]
    for (const [x, z, s] of anchors.slice(variety * 2, variety * 2 + 2)) {
      pushTree(x, z, s, s * 1.2, x * 1.7, false)
    }

    // Plant in the spaces between cottages and along both garden verges.
    const avenue = seeded(507 + variety)
    const plantings = [
      [-41.3,12],[-26.7,7],[26.1,3],[42.6,13],[53,9],[58,13],
      [-42.5,28],[-41.7,34],[-28,29],[-15,27.8],[-12.4,32],[1,31],[16.8,28],[31,30],[34,27.6],[46,31],[61,28],
      [-40,3],[-26,1],[40,1],[54,3],
      [-40,42],[-25,39],[-10,40],[5,44],[20,38],[35,40],[50,40],[65,41],
      [-53,-6],[-42,-9],[-37,-5],[-27,-8.3],[-22.7,-5],[-13.3,-8.8],
      [12.9,-4.8],[23.6,-7.2],[27,-5],[36,-9],[41,-6.6],[52,-5],[55.5,-8],[66,-6],
      [-52,47],[-37,49],[-28,46],[-12,48],[3,46],[8,48],[22,49],[32,46],[47,48],[52,46],[63,49],
    ]
    for(let i=variety;i<plantings.length;i+=4){
      const [x,z]=plantings[i]
      const size=.64+avenue()*.73
      pushTree(x,z,size,size*(.88+avenue()*.28),avenue()*tau,true,true)
    }

    const mergedBark = mergeGeometries(branches)
    branches.forEach((g) => g.dispose())

    grove(mergedBark, bark, headPoses, true, undefined, false)
    grove(leaves, crown, headPoses, true, headColors, false)

    grove(mergedBark, bark, hoodPoses, true, undefined, true)
    grove(leaves, crown, hoodPoses, true, hoodColors, true)
  }

  const stand = new T.PlaneGeometry(5.85, 7, 5, 5).translate(0, 3.5, 0)
  const pts = stand.attributes.position
  for (let i = 0; i < pts.count; i++) {
    const r = pts.getX(i) ** 2 / 9 + (pts.getY(i) - 4.3) ** 2 / 12
    pts.setZ(i, 1.27 * Math.max(0, 1 - r))
  }
  const trees: T.Matrix4[] = [],
    tones: T.Color[] = []
  for (let i = 0; i < (compact ? 900 : 1450); i++) {
    const z = 13 + rng() * 125,
      x = (rng() - 0.5) * 140
    if (z < 52 && Math.abs(x-7)<77) continue
    const y = height(x, z)
    if (y < -0.42) continue
    const scale = 0.63 + 1.21 * rng() + 0.21 * Math.sin(z * 0.27 + x * 0.18)
    dummy.position.set(x, y - 0.49, z)
    dummy.rotation.set(0, tau * rng(), 0)
    dummy.scale.setScalar(scale)
    dummy.scale.y *= 0.71 + rng() * 0.57
    dummy.updateMatrix()
    trees.push(dummy.matrix.clone())
    tones.push(new T.Color().setHSL(0.196 + rng() * 0.07, 0.13 + rng() * 0.2, 0.45 + rng() * 0.31))
    footprint(x, z, scale * 3.5, scale * 3.5)
  }
  // A wooded margin beyond the end roads and the rear garden fences.
  for (let i=0;i<65;i++){
    const x=(i%2 ? -64 : 79) + (rng()-.5)*3
    const z=rng()*51-4
    if(Math.abs(x)<16)continue
    const y=height(x,z)
    if(y<-.55)continue
    dummy.position.set(x,y-.35,z)
    dummy.rotation.set(0,rng()*tau,0)
    dummy.scale.setScalar(.69+rng()*.76)
    dummy.updateMatrix()
    trees.push(dummy.matrix.clone())
    tones.push(new T.Color().setHSL(.19+rng()*.055,.25,.49+rng()*.18))
  }
  grove(stand, forest, trees, true, tones, true)
  // Irregular low thickets between the high tide line and the lawn.
  const scrub: T.Matrix4[] = [],
    scrubTones: T.Color[] = []
  const patch = seeded(761)
  for (let i = 0; i < 95; i++) {
    const u = patch() * 54 - 27,
      v = patch() * 36 - 18
    if (onStreetBlock(u, v) || v > 11 || Math.abs(v+12.72)<2.6) continue
    if (Math.abs(u) < 14 && v > -13) continue
    for (let j = 0; j < 6; j++) {
      const x = u + patch() * 2 - 1,
        z = v + patch() * 2 - 1,
        y = height(x, z)
      if (y < -0.94 || y > 0.14 || (Math.abs(x) < 12 && z > -12)) continue
      const r = 0.14 + patch() * 0.27
      dummy.rotation.set(0, patch() * tau, 0)
      dummy.position.set(x, y - r * 1.8, z)
      dummy.scale.set(r, r * (0.42 + patch() * 0.32), r)
      dummy.updateMatrix()
      scrub.push(dummy.matrix.clone())
      scrubTones.push(new T.Color().setHSL(0.18 + patch() * 0.06, 0.28, 0.52 + patch() * 0.21))
      footprint(x, z, r * 3.3, r * 3.3)
    }
  }
  grove(stand, forest, scrub, true, scrubTones)

  // Use fewer blades per clump on constrained devices
  const blade: number[] = [],
    colors: number[] = []
  for (let k = 0; k < (compact ? 9 : 15); k++) {
    const a = rng() * tau
    const rad = 0.04 + rng() * 0.13
    const c = Math.cos(a),
      s = Math.sin(a),
      h = 0.09 + rng() * 0.24
    const x = rad * c,
      z = rad * s
    const col = new T.Color(k % 4 === 0 ? '#9ab054' : k % 3 === 0 ? '#678735' : '#7b993e').multiplyScalar(
      0.72 + rng() * 0.62,
    )
    for (const [w, t] of [
      [-1, 0],
      [1, 0],
      [0, 1],
    ]) {
      blade.push(x + c * t * h * 0.48 - s * w * 0.022, t * h, z + s * t * h * 0.48 + c * w * 0.022)
      colors.push(col.r * (0.42 + t * 0.85), col.g * (0.42 + t * 0.85), col.b * (0.42 + t * 0.85))
    }
  }
  const grass = new T.BufferGeometry()
  grass.setAttribute('position', new T.Float32BufferAttribute(blade, 3))
  grass.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  grass.computeVertexNormals()

  const temporary: T.Matrix4[]=[]
  const strands: T.Matrix4[] = [],
    rocks: T.Matrix4[] = []

  // 1. Coastal dune & headland grass clusters (denser along shore & bluffs)
  for (let i = 0; i < (compact ? 420 : 580); i++) {
    const shoreline = i % 3 !== 0
    const cx = shoreline ? rng()*132-58 : rng() * 62 - 31,
      cz = shoreline ? -14.7-rng()*7 : rng() * 52 - 23
    for (let j = 0; j < (compact ? 14 : 28); j++) {
      const angle=rng()*tau,radius=Math.sqrt(rng())*1.94
      const x = cx + Math.cos(angle)*radius,
        z = cz + Math.sin(angle)*radius
      if (Math.abs(z+12.72)<1.2 || onStreetBlock(x, z) || absInside(x,z) || (z>19 && Math.abs(x)<21)) continue
      const y = height(x, z)
      if (y < -1.18) continue
      dummy.position.set(x, y - 0.03, z)
      dummy.rotation.set(0, rng() * tau, 0)
      const scale = 0.54 + rng() * 1.13
      dummy.scale.set(scale, scale, scale)
      dummy.updateMatrix()
      strands.push(dummy.matrix.clone())
      if (j === 0 && y < -0.46) {
        dummy.scale.set(scale * 0.64, 0.32 * scale, scale * 0.43)
        dummy.updateMatrix()
        rocks.push(dummy.matrix.clone())
      }
    }
  }

  // 2. Dense lawn & verge grass across Lot 07 and surrounding lawns (clear of house pad, patio, pool, path, and road)
  const yardTarget = compact ? 5200 : 13500
  for (let i = 0; i < yardTarget; i++) {
    const near=i%2===0
    const x=(rng()-.5)*(near?31:44)
    const z=(rng()-.5)*(near?31:52)+(near?3:9)
    // Clear the excavation footprint
    if(Math.abs(x)<9.85 && z> -5.85 && z<9.3)continue
    const path=(Math.abs(x)<6.45 && z> -11.4 && z<=-4.5) ||
      (((x> -5.5 && x< -3.29)||(x>3.18 && x<9.11)||(z>16.6&&x> -5.5&&x<9.1)) && z>8.6 && z<20)
    if (Math.abs(z+12.72)<1.1 || onStreetBlock(x,z)) continue
    const y = height(x, z)
    if (y < -0.52) continue
    const size = 0.28 + rng() * 0.48
    dummy.position.set(x, y - 0.007, z)
    dummy.rotation.set(0, rng() * tau, 0)
    dummy.scale.set(0.85 + rng() * 0.35, size, 0.85 + rng() * 0.35)
    dummy.updateMatrix()
    if(path)temporary.push(dummy.matrix.clone())
    else strands.push(dummy.matrix.clone())
  }
  // Short grass between the beds. Keep the long dune blades on the shore.
  const sod=seeded(903)
  for(let i=0;i<(compact?3800:8600);i++){
    const x=sod()*22-11,z=i%3===0?-6-sod()*5.24:9.43+sod()*5.49
    if(z>0&&(Math.abs(x+4.38)<1.05||Math.abs(x-6.18)<3.03))continue
    if(z<0&&x> -5.54&&x<4.68)continue
    const size=.18+sod()*.12
    dummy.position.set(x,-.006,z)
    dummy.rotation.set(0,sod()*tau,0)
    dummy.scale.set(.53,size,.53)
    dummy.updateMatrix()
    strands.push(dummy.matrix.clone())
  }
  const pathGrass=grove(grass,meadow,temporary,false)
  // Store permanent grass in contiguous ground tiles for bulk visibility tests.
  const tiles = new Map<number, T.Matrix4[]>()
  for (const m of strands) {
    const key = Math.floor(m.elements[12] / 3) * 1024 + Math.floor(m.elements[14] / 3)
    let tile = tiles.get(key)
    if (!tile) tiles.set(key, tile = [])
    tile.push(m)
  }
  const patches = Array.from(tiles.values())
  const lawn = grove(grass, meadow, patches.flat(), false)
  if (lawn) lawn.userData.grassTiles = patches.map(patch => patch.length)
  grove(
    new T.DodecahedronGeometry(1, 1),
    new T.MeshStandardMaterial({ color: '#76695b', roughness: 0.93 }),
    rocks,
    true,
  )

  return {
    clearPaths(p:number){
      if(!pathGrass)return
      const left=1-smooth(.51,.533,p)
      pathGrass.visible=left>0
      pathGrass.scale.y=Math.max(.001,left)
    },
    grassGeo: grass,
    grassMat: meadow,
    setNeighborhoodVisible(visible: boolean) {
      for (const b of neighborhoodBatches) b.visible = visible
    },
  }
}

function absInside(x: number, z: number) {
  return Math.abs(x)<12.4+1.4*Math.sin(.85*z+x*.24) && z> -12.7+Math.sin(x*1.4)
}

function onStreetBlock(x: number, z: number) {
  return Math.abs(x-7) < 70 && z > -8 && z < 49 && (z > 15 || Math.abs(x) > 12)
}
