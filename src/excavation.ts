import * as T from 'three'
import { box, mesh, smooth } from './parts'

const easeOut3 = (t: number) => 1 - (1 - t) ** 3
const easeInOut = (a: number, b: number, p: number) => smooth(a, b, p)

export interface ExcavationParams {
  plot: T.Group
  scene: T.Scene
  grassMat: T.Material
  bladeMat: T.Material
  grassGeo: T.BufferGeometry
  soilMat: T.MeshStandardMaterial
  cutFloorMat: T.MeshStandardMaterial
  concreteMat: T.MeshStandardMaterial
  wetConcreteMat: T.MeshStandardMaterial
  stoneTex?: T.Texture
  isConstrained: boolean
  cutMinX: number
  cutMaxX: number
  cutMinZ: number
  cutMaxZ: number
}

export function createExcavation({
  plot,
  scene,
  grassMat,
  bladeMat,
  grassGeo,
  soilMat,
  cutFloorMat,
  concreteMat,
  wetConcreteMat,
  isConstrained,
  cutMinX,
  cutMaxX,
  cutMinZ,
  cutMaxZ,
}: ExcavationParams) {
  const cutW = cutMaxX - cutMinX
  const cutD = cutMaxZ - cutMinZ
  const cutCx = (cutMinX + cutMaxX) / 2
  const cutCz = (cutMinZ + cutMaxZ) / 2

  // Deterministic, smoothly interpolated ground variation stays fixed when scrubbing.
  function earth(x:number,z:number){
    const i=Math.floor(x), j=Math.floor(z)
    const value=(u:number,v:number)=>{
      let h=Math.imul(u,374761393)^Math.imul(v,668265263)
      h=Math.imul(h^(h>>>13),1274126177)
      return ((h^(h>>>16))>>>0)/4294967296
    }
    const a=smooth(0,1,x-i),b=smooth(0,1,z-j)
    return T.MathUtils.lerp(T.MathUtils.lerp(value(i,j),value(i+1,j),a),T.MathUtils.lerp(value(i,j+1),value(i+1,j+1),a),b)
  }
  // Sculpted perimeter spoil piles (no machinery)
  const pileCoords: [number, number, number][] = [
    [-11.86, 5.2, 1.5],
    [-11.95, -1.8, 1.3],
    [11.9, 5.8, 1.35],
    [11.96, -1.5, 1.55],
  ]
  const soilPiles = pileCoords.map(([px, pz, scale]) => {
    const geo = new T.PlaneGeometry(2, 2, 32, 32).rotateX(-Math.PI / 2)
    const v = geo.attributes.position
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        z = v.getZ(i)
      const a=earth(2*x+px,3*z+pz)
      const b=earth(6*x+pz,5*z+px)
      const c=earth(17*x+px,17*z+pz)
      const ridge=Math.max(0,1-1.12*Math.abs(x+.27*(a-.5))-.72*Math.abs(z+.18*(b-.5)))
      const h=ridge*(.62+.57*a)+(.26*(b-.5)+.14*(c-.5))*Math.min(1,4*ridge)-.064
      v.setXYZ(i,x*scale*1.31,h*scale,z*scale*1.63)
    }
    geo.computeVertexNormals()
    const p = mesh(plot, geo, soilMat, px, 0, pz)
    p.castShadow = true
    p.receiveShadow = true
    return p
  })

  // A grading pass removes root matter where it stands. The blade instances
  // and the exposed soil share the same irregular cut time in world space.
  let seed = 913
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const tmpObj = new T.Object3D()
  const sodGroup = new T.Group()
  sodGroup.name = 'cut turf'
  plot.add(sodGroup)
  const geo = new T.PlaneGeometry(cutW, cutD, 128, 104).rotateX(-Math.PI / 2).translate(cutCx, 0, cutCz)
  const timeAt = (x: number, z: number) =>
    .072+.034*(cutMaxZ-z)/cutD+.006*(earth(.34*x,.23*z)-.5)
    +.003*(earth(.93*x,1.2*z)-.5)+.0015*(earth(3*x,3*z)-.5)
  const vertices = geo.attributes.position
  // Use the same tangent orientation as the surrounding lawn.
  for(let i=0;i<vertices.count;i++)geo.attributes.uv.setXY(i,vertices.getX(i)*.21,vertices.getZ(i)*.21)
  const grade = Float32Array.from({ length: vertices.count }, (_, i) =>
    timeAt(vertices.getX(i), vertices.getZ(i)),
  )
  geo.setAttribute('cutTime', new T.BufferAttribute(grade, 1))
  const pass = { value: 0 }
  const mat = grassMat.clone()
  mat.customProgramCacheKey = () => 'turf-cut'
  mat.onBeforeCompile = (shader, r) => {
    grassMat.onBeforeCompile(shader, r)
    shader.uniforms.passTime = pass
    shader.vertexShader =
      'attribute float cutTime; varying float edgeTime; uniform float passTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nedgeTime=cutTime; transformed.y-=.047*smoothstep(cutTime-.001,cutTime+.001,passTime);',
      )
    shader.fragmentShader =
      'varying float edgeTime; uniform float passTime;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat tool=passTime-edgeTime+.0012*(texture2D(weather,ground.xz*.9).r-.5); if(tool>.0005)discard; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.106,.053,.021),smoothstep(-.002,.0005,tool));',
      )
  }
  const turf = mesh(sodGroup, geo, mat, 0, 0, 0)
  turf.castShadow = false
  const tufts = Array.from({ length: isConstrained ? 1720 : 3930 }, () => {
    const x = cutMinX + rnd() * cutW,
      z = cutMinZ + rnd() * cutD
    return {
      x,
      z,
      time: timeAt(x, z),
      yaw: rnd() * 6.28,
      size: 0.29 + rnd() * 0.46,
    }
  })
  const blades = new T.InstancedMesh(grassGeo, bladeMat, tufts.length)
  blades.frustumCulled = false
  blades.receiveShadow = true
  sodGroup.add(blades)
  // The remaining turf is always a prefix. Only the narrow strip at the
  // grading edge changes height. Restore the entire exposed strip on rewind.
  tufts.sort((a, b) => b.time - a.time)
  const transforms = blades.instanceMatrix
  transforms.setUsage(T.DynamicDrawUsage)
  for (const [i, { x, z, yaw, size }] of tufts.entries()) {
    tmpObj.position.set(x, -0.007, z)
    tmpObj.rotation.set(0, yaw, 0)
    tmpObj.scale.set(1, size, 1)
    tmpObj.updateMatrix()
    blades.setMatrixAt(i, tmpObj.matrix)
  }
  function remaining(p: number) {
    let lo = 0, hi = tufts.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (tufts[mid].time > p) lo = mid + 1
      else hi = mid
    }
    return lo
  }
  let edge = tufts.length
  function gradeSurface(p: number) {
    pass.value = p
    blades.count = remaining(p)
    const full = remaining(p + 0.002)
    const first = Math.min(edge, full)
    for (let i = first; i < blades.count; i++) {
      const { size, time } = tufts[i]
      // Rotation is solely around Y. Only the Y scale component changes.
      transforms.array[i * 16 + 5] = size * smooth(0, 0.002, time - p)
    }
    if (first < blades.count) {
      transforms.addUpdateRange(first * 16, (blades.count - first) * 16)
      transforms.needsUpdate = true
    }
    edge = full
  }
  // 2. Stationary topsoil bed + compacted subgrade floor + cut perimeter walls + stepped digging prisms
  // Subgrade floor sits fixed at y = -0.76 (top = -0.61), revealed as digging cells carve downward.
  const excavationFloor = box(plot, cutFloorMat, cutCx, -0.76, cutCz, cutW, 0.3, cutD)
  const cutWalls = new T.Group()
  plot.add(cutWalls)
  const inset = 0.15
  const slabW = cutW - 2 * inset
  const slabD = cutD - 2 * inset
  const endWalls: T.Mesh[] = []
  const sideWalls: T.Mesh[] = []
  for (const sign of [-1, 1]) {
    endWalls.push(box(cutWalls, soilMat, cutCx, -0.46, cutCz + sign * cutD / 2, cutW, 0.9, 0.18))
    sideWalls.push(box(cutWalls, soilMat, cutCx + sign * cutW / 2, -0.46, cutCz, 0.18, 0.9, cutD - 0.18))
  }

  // Two passes of overlapping scoops in one continuous surface.
  const digGeo = new T.PlaneGeometry(cutW, cutD, isConstrained ? 64 : 110, isConstrained ? 68 : 118).rotateX(
    -Math.PI / 2,
  )
  const earthCells = mesh(plot, digGeo, cutFloorMat, cutCx, 0, cutCz)
  earthCells.name = 'dig surface'
  earthCells.receiveShadow = true
  const v = digGeo.attributes.position
  function digTime(x: number, z: number) {
    const distance=(cutMaxZ-z)/cutD
    const rough=.33*earth(1.3*x,.8*z)+.67*earth(.37*x,.46*z)
    return {
      pass1Start:.117+.029*(.7*distance+.3*rough),
      pass2Start:.15+.034*(.69*distance+.31*earth(.52*x+19,.54*z+13)),
    }
  }
  const digCells = Array.from({ length: v.count }, (_, i) => {
    const x = v.getX(i) + cutCx,
      z = v.getZ(i) + cutCz
    return {
      x,
      z,
      ...digTime(x, z),
      rough: (rnd() - 0.5) * 0.68 + 0.36*(earth(x*1.7,z*1.5)-.5),
    }
  })
  // Short local ballistic hops along the active cut.
  const clodCount = isConstrained ? 56 : 112
  const clodGeo = new T.DodecahedronGeometry(0.092, 0)
  const clodMat = soilMat.clone()
  clodMat.color.set('#f0d4b2').multiplyScalar(1.42)
  const clods = new T.InstancedMesh(clodGeo, clodMat, clodCount)
  clods.castShadow = true
  clods.receiveShadow = true
  clods.frustumCulled = false
  plot.add(clods)

  interface ClodThrow {
    x0: number
    z0: number
    y0: number
    px: number
    pz: number
    start: number
    dur: number
    arcH: number
    size: number
    rx: number
    ry: number
    rz: number
  }
  const clodThrows: ClodThrow[] = []
  for (let i = 0; i < clodCount; i++) {
    const dc = digCells[Math.floor(rnd() * digCells.length)]
    const pass2 = i % 2 === 1
    const baseStart = i % 3 === 0 ? timeAt(dc.x, dc.z) : pass2 ? dc.pass2Start : dc.pass1Start
    clodThrows.push({
      x0: dc.x + (rnd() - 0.5) * 0.9,
      z0: dc.z + (rnd() - 0.5) * 0.9,
      y0: i % 3 === 0 ? 0 : pass2 ? -0.3 : -0.04,
      px: dc.x + (rnd() - 0.5) * 0.94,
      pz: dc.z + rnd() * 0.46,
      start: baseStart + rnd() * 0.004,
      dur: 0.003 + rnd() * 0.003,
      arcH: 0.07 + rnd() * 0.21,
      size: 0.65 + rnd() * 0.95,
      rx: (rnd() - 0.5) * 7,
      ry: (rnd() - 0.5) * 7,
      rz: (rnd() - 0.5) * 7,
    })
  }

  // 3. Footings tracing the perimeter & interior load walls end-to-end
  const procFoundation = new T.Group()
  procFoundation.name = 'strip footings'
  scene.add(procFoundation)
  interface FootingRun {
    mesh: T.Mesh
    cx: number
    cz: number
    w: number
    d: number
    axis: 'x' | 'z'
    dir: 1 | -1
    start: number
    end: number
  }
  const footingRuns: FootingRun[] = []
  const addFooting = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    axis: 'x' | 'z',
    dir: 1 | -1,
    start: number,
    end: number,
  ) => {
    const m = box(procFoundation, concreteMat, cx, -0.46, cz, w, 0.30, d)
    footingRuns.push({ mesh: m, cx, cz, w, d, axis, dir, start, end })
  }
  addFooting(cutCx, cutMaxZ - 0.5, cutW - 0.4, 0.8, 'x', 1, 0.2, 0.214)
  addFooting(cutMaxX - 0.5, cutCz, 0.8, cutD - 1.2, 'z', -1, 0.208, 0.222)
  addFooting(cutCx, cutMinZ + 0.5, cutW - 0.4, 0.8, 'x', -1, 0.214, 0.228)
  addFooting(cutMinX + 0.5, cutCz, 0.8, cutD - 1.2, 'z', 1, 0.22, 0.233)
  addFooting(-2.35, cutCz, 0.43, cutD - 1.8, 'z', 1, 0.224, 0.236)
  addFooting(2.35, cutCz, 0.43, cutD - 1.8, 'z', -1, 0.226, 0.238)
  addFooting(0, 2.1, cutW - 1.8, 0.42, 'x', 1, 0.229, 0.24)

  // Grade from the back of the cut toward the street. The finished bed sits
  // 30 mm above the strips, so no two horizontal faces share a depth.
  const bedGeo = new T.PlaneGeometry(cutW, cutD, 1, 64).rotateX(-Math.PI / 2)
  const bed = bedGeo.attributes.position
  const baseFill = mesh(scene, bedGeo, cutFloorMat, cutCx, 0, cutCz)
  baseFill.name = 'compacted bed'
  baseFill.castShadow = false

  // 4. Perimeter timber formwork boards & flowing liquid concrete pour
  const formwork = new T.Group()
  scene.add(formwork)
  const formBoards = [
    box(formwork, '#9e744b', cutCx, -0.14, cutMinZ + inset - 0.03, slabW + 0.12, 0.32, 0.06),
    box(formwork, '#9e744b', cutCx, -0.14, cutMaxZ - inset + 0.03, slabW + 0.12, 0.32, 0.06),
    box(formwork, '#9e744b', cutMinX + inset - 0.03, -0.14, cutCz, 0.06, 0.32, slabD),
    box(formwork, '#9e744b', cutMaxX - inset + 0.03, -0.14, cutCz, 0.06, 0.32, slabD),
  ]

  const pourUniforms = {
    pourFront: { value: 0 },
    cureT: { value: 0 },
  }
  const pourGeo = new T.BoxGeometry(slabW, 0.28, slabD, 44, 4, 48)
  const pourPos=pourGeo.attributes.position
  pourGeo.setAttribute('pourNoise',new T.Float32BufferAttribute(Array.from({length:pourPos.count},(_,i)=>earth(pourPos.getX(i)*.67,pourPos.getZ(i)*.72)),1))
  wetConcreteMat.customProgramCacheKey = () => 'viscous-concrete-pour'
  wetConcreteMat.onBeforeCompile = (shader) => {
    shader.uniforms.pourFront = pourUniforms.pourFront
    shader.uniforms.cureT = pourUniforms.cureT
    shader.vertexShader =
      'attribute float pourNoise;uniform float pourFront, cureT;\nvarying float vPourEdge;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 slabUV = position.xz / vec2(${slabW.toFixed(3)}, ${slabD.toFixed(3)}) + .5;
        float surge = slabUV.x * .62 + slabUV.y * .38 + .085*(pourNoise-.5) + .024*sin(position.z*.85+position.x*.3);
        float diff = pourFront * 1.32 - surge;
        float fill = smoothstep(0., .19, diff);
        float topMask = smoothstep(-.13, .13, position.y);
        float ripple = sin(diff * 32.) * .011 * (1. - cureT) * smoothstep(.05, .45, diff) * (1. - smoothstep(.45, .95, diff));
        float hLift = mix(-.165, .14 + ripple, fill);
        transformed.y = mix(-.165, hLift, topMask);
        vPourEdge = clamp(diff * 5.5, 0., 1.);`,
      )
    shader.fragmentShader =
      'uniform float pourFront, cureT;\nvarying float vPourEdge;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if (vPourEdge < .05 && pourFront < .99) discard;
          float sheenMix = clamp(cureT * .9 + smoothstep(.2, 1., vPourEdge) * cureT * .1, 0., 1.);
          diffuseColor.rgb = mix(vec3(.24, .23, .21), vec3(.53, .52, .50), sheenMix);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(.13, .88, cureT);`,
        )
  }
  const concretePour = mesh(scene, pourGeo, wetConcreteMat, cutCx, -0.14, cutCz)
  concretePour.castShadow = false
  concretePour.receiveShadow = true

  let lastSodProgress = -1
  let lastFill = -1

  function update(progress: number) {
    sodGroup.visible = progress < 0.118
    const t = Math.max(0.068, progress)
    if (sodGroup.visible && lastSodProgress !== t) {
      gradeSurface(t)
      lastSodProgress = t
    }
    earthCells.visible = progress >= 0.068 && progress < 0.241
    if (earthCells.visible) {
      for (const [i, c] of digCells.entries()) {
        const first = smooth(c.pass1Start, c.pass1Start + 0.012, progress)
        const second = smooth(c.pass2Start, c.pass2Start + 0.014, progress)
        v.setY(i, -0.045 - 0.27 * first - 0.294 * second + c.rough * (0.032 + 0.06 * first) * (1 - second))
      }
      v.needsUpdate = true
      digGeo.computeVertexNormals()
    }
    earthCells.position.y = -0.11 * smooth(0.235, 0.241, progress)
    const showClods = progress >= 0.068 && progress < 0.21
    clods.visible = showClods
    if (showClods) {
      let active = 0
      for (let i = 0; i < clodThrows.length; i++) {
        const ct = clodThrows[i]
        const u = (progress - ct.start) / ct.dur
        if (u <= 0 || u >= 1) continue
        const x = T.MathUtils.lerp(ct.x0, ct.px, u)
        const z = T.MathUtils.lerp(ct.z0, ct.pz, u)
        const y = ct.y0 * (1 - u) + (ct.y0 - 0.11) * u + 4 * ct.arcH * u * (1 - u)
        const s = ct.size * (u < 0.12 ? u / 0.12 : u > 0.85 ? (1 - u) / 0.15 : 1)
        tmpObj.position.set(x, y, z)
        tmpObj.rotation.set(ct.rx * u, ct.ry * u, ct.rz * u)
        tmpObj.scale.set(s*(1+.18*ct.rx), s*(.7+.09*ct.ry), s*(.9+.14*ct.rz))
        tmpObj.updateMatrix()
        clods.setMatrixAt(active++, tmpObj.matrix)
      }
      clods.count = active
      clods.instanceMatrix.needsUpdate = true
    }

    // Subgrade floor sits at -0.61; cut walls appear once perimeter topsoil strips away
    excavationFloor.visible = progress >= 0.068
    cutWalls.visible = progress >= 0.068

    // Perimeter spoil mounds accumulate as sod & dug soil clods land, then clear during backfill
    const pilesRise = easeOut3(T.MathUtils.clamp((progress - 0.078) / 0.122, 0, 1))
    const pilesClear = easeInOut(0.3, 0.37, progress)
    const pileFactor = pilesRise * (1 - pilesClear)
    for (let i = 0; i < soilPiles.length; i++) {
      const pile = soilPiles[i]
      pile.visible = pileFactor > 0.01
      const s = Math.max(.001,Math.pow(pileFactor, .82+.53*earth(i,9)))
      pile.scale.set(0.46 + 0.54 * s, s, 0.29 + 0.71 * s)
      pile.position.y = -.06 * (1 - s)
    }

    // 3. Segmented trench footings + compacted gravel + formwork + viscous liquid pour
    procFoundation.visible = progress >= 0.2 && progress < 0.25
    if (procFoundation.visible) {
      for (const r of footingRuns) {
        const t = easeInOut(r.start, r.end, progress)
        r.mesh.visible = t > 0.005
        if (!r.mesh.visible) continue
        if (r.axis === 'x') {
          r.mesh.scale.x = Math.max(0.01, r.w * t)
          r.mesh.position.x = r.cx - r.dir * ((r.w * (1 - t)) / 2)
        } else {
          r.mesh.scale.z = Math.max(0.01, r.d * t)
          r.mesh.position.z = r.cz - r.dir * ((r.d * (1 - t)) / 2)
        }
      }
    }

    const fillT = T.MathUtils.clamp((progress - 0.238) / 0.012, 0, 1)
    baseFill.visible = fillT > 0
    if (baseFill.visible && fillT !== lastFill) {
      for (let i = 0; i < bed.count; i++) {
        const along = bed.getZ(i) / cutD + 0.5
        bed.setY(i, -0.64 + 0.36 * smooth(along, along + 0.2, fillT * 1.2))
      }
      bed.needsUpdate = true
      bedGeo.computeVertexNormals()
      lastFill = fillT
    }

    const formIn = easeOut3(T.MathUtils.clamp((progress - 0.238) / 0.015, 0, 1))
    const formOut = easeInOut(0.312, 0.336, progress)
    // Keep the cut behind the timber, then backfill the space it leaves.
    const wallDepth = 2 * (inset - 0.06 * (1 - formOut))
    for (const wall of endWalls) wall.scale.z = wallDepth
    for (const wall of sideWalls) {
      wall.scale.x = wallDepth
      wall.scale.z = cutD - wallDepth
    }
    formwork.visible = formIn > 0.01 && formOut < 0.99
    if (formwork.visible) {
      for (let i = 0; i < formBoards.length; i++) {
        const localIn = easeOut3(T.MathUtils.clamp((progress - (0.238 + i * 0.003)) / 0.012, 0, 1))
        const height = 0.32 * localIn * (1 - formOut)
        formBoards[i].scale.y = Math.max(0.001, height)
        formBoards[i].position.y = -0.3 + height / 2
      }
    }
    const pourFront = easeInOut(0.25, 0.298, progress)
    const cureT = easeInOut(0.296, 0.345, progress)
    concretePour.visible = pourFront > 0.005
    pourUniforms.pourFront.value = pourFront
    pourUniforms.cureT.value = cureT
  }

  function dispose() {
    geo.dispose()
    mat.dispose()
    digGeo.dispose()
    bedGeo.dispose()
    clodGeo.dispose()
    clodMat.dispose()
    pourGeo.dispose()
  }

  return { update, dispose }
}
