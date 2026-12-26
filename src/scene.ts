import { emptyAudit } from './initialAudit'
import { asset, prefiltered } from './renderAssets'
import { batchRoomShadows, roomVisibility } from './roomVisibility'
import { streetscape } from './streetscape'
import { motionQuality } from './motionQuality'
import { localLighting } from './localLighting'
import { boundHouse, partitionLandscape } from './visibility'
import { jobSite } from './estate'
import { createExcavation } from './excavation'
import { houseLights, residence } from './american'
import { coast } from './coast'
import { framing } from './site'
import { tour } from './tour'
import * as T from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { HouseAudit } from './house'
import { smooth, texture } from './parts'

export interface SceneController {
  setProgress: (p: number, moving?: boolean, now?: number) => void
  getProgress: () => number
  setTestWallHidden: (hidden: boolean) => void
  isTestWallHidden: () => boolean
  getAudit: () => HouseAudit
  setCameraPose?: (pos: [number, number, number], look: [number, number, number]) => void
  dispose: () => void
}

const DAY_FOG = new T.Color('#c7c9be')
const DUSK_FOG = new T.Color('#222d3d')
const LOW_SUN = new T.Color('#ffbd76')
const DAY_SUN = new T.Color('#ffdbab')
const DUSK_SUN = new T.Color('#b4d1ff')
const DAY_HEMI_SKY = new T.Color('#c8dff2')
const DUSK_HEMI_SKY = new T.Color('#7386a3')

function easeInOut(a: number, b: number, t: number): number {
  return smooth(a, b, t)
}

export interface RenderSurface {
  surface: OffscreenCanvas
  clientWidth: number
  clientHeight: number
  ratio: number
  matches: boolean
  hidden: boolean
  onChange?: () => void
  onLive: () => void
  profile?: (r: T.WebGLRenderer, progress: number, draw: () => void) => void
}

export function mountVillaScene(
  container: HTMLElement | RenderSurface,
  onLoaded?: (audit: HouseAudit) => void,
  onProgress?: (p: number) => void,
  onError?: () => void,
): SceneController {
  performance.mark('villa-start')
  const remote = 'surface' in container ? container : undefined
  const hidden = () => (remote ? remote.hidden : document.hidden)
  const media = remote ? undefined : matchMedia('(prefers-reduced-motion: reduce)')
  const renderer = new T.WebGLRenderer({
    canvas: remote?.surface,
    antialias: true,
    powerPreference: 'high-performance',
  })
  // Software rasterizers share the CPU with input and layout. Keep the weather
  // running at a lower cadence and leave room for the scroll timeline.
  const gl = renderer.getContext() as WebGL2RenderingContext
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software = Boolean(
    debug &&
    /swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(
      gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    ),
  )
  const isConstrained = software || container.clientWidth <= 768 || (navigator.hardwareConcurrency || 8) <= 4
  const dracoLoader = new DRACOLoader()
  dracoLoader.setDecoderPath(asset('./draco/'))
  dracoLoader.preload()
  const loader = new GLTFLoader()
  loader.setDRACOLoader(dracoLoader)
  const size = isConstrained ? 512 : 1024
  // Start requests before building the procedural terrain.
  const skyMap = prefiltered('coast/sky')
  const roomMap = prefiltered('interior/room-reflection')
  const models = ['american', 'modular', 'streetscape'].map((id) => ({
    id,
    loaded: loader.loadAsync(asset('./models/' + id + (id === 'streetscape' ? '' : '-' + size) + '.glb')),
  }))
  const canopies = loader.loadAsync(asset('./models/canopies.glb')).catch(() => null)
  const maxRatio = Math.min(
    remote?.ratio ?? (devicePixelRatio || 1),
    software ? 0.75 : isConstrained ? 1.35 : 1.65,
  )
  renderer.setPixelRatio(maxRatio)
  renderer.setSize(container.clientWidth || 1, container.clientHeight || 1, !remote)
  renderer.shadowMap.enabled = true
  renderer.localClippingEnabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  if (!('surface' in container)) {
    container.innerHTML = ''
    renderer.domElement.style.visibility = 'hidden'
    container.appendChild(renderer.domElement)
  }

  const scene = new T.Scene()
  // The scene root never moves. Avoid forcing a full matrix multiply for
  // every descendant of the static house each frame.
  scene.matrixAutoUpdate = false
  scene.fog = new T.Fog(DAY_FOG.clone(), 52, 231)

  const initialW = container.clientWidth || 1
  const initialH = Math.max(container.clientHeight || 1, 1)
  const initialAspect = initialW / initialH
  const camera = new T.PerspectiveCamera(initialAspect < 0.85 ? 54 : 42, initialAspect, 0.035, 580)

  // Lighting
  const hemi = new T.HemisphereLight(DAY_HEMI_SKY.clone(), new T.Color('#706554'), 1.05)
  scene.add(hemi)

  const sun = new T.DirectionalLight(DAY_SUN.clone(), 2.05)
  sun.position.set(22, 32, 24)
  sun.castShadow = true
  const shadowSize = software ? 768 : isConstrained ? 1024 : 2048
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.camera.near = 4
  sun.shadow.camera.far = 95
  const d = 24
  sun.shadow.camera.left = -d
  sun.shadow.camera.right = d
  sun.shadow.camera.top = d
  sun.shadow.camera.bottom = -d
  sun.shadow.radius = isConstrained ? 1.35 : 2.45
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.03
  scene.add(sun)

  const fill = new T.DirectionalLight('#b7cde3', 0.5)
  fill.position.set(-18, 14, -18)
  scene.add(fill)

  const plot = new T.Group()
  plot.name = 'coastal_plot'
  scene.add(plot)
  const site = coast(plot, isConstrained, invalidate)
  site.sky.mapping = T.EquirectangularReflectionMapping
  scene.environment = site.sky
  const grassMat = site.turf
  const soilMat = site.soil
  soilMat.color.setRGB(1.71, 1.44, 1.06)
  const cutFloorMat = site.soil.clone()
  cutFloorMat.color.setRGB(1.99, 1.64, 1.33)
  const stoneTex = texture('stone')
  // Mix two rotated scales of aggregate through the exposed bed.
  cutFloorMat.onBeforeCompile = (shader) => {
    shader.uniforms.variation = { value: site.noise }
    shader.fragmentShader =
      'uniform sampler2D variation;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
    vec2 soilUV=vMapUv;
    vec2 crossUV=mat2(.8,-.6,.6,.8)*soilUV;
    float mottling=texture2D(variation,crossUV*.42).r;
    float grit=texture2D(variation,soilUV*2.96).r;
    vec3 grains=mix(texture2D(map,soilUV).rgb,texture2D(map,crossUV*1.71+.34).rgb,smoothstep(.23,.74,mottling));
    float aggregate=texture2D(map,crossUV*3.4+vec2(.41,.29)).g;
    diffuseColor.rgb*=grains*mix(vec3(.78,.67,.55),vec3(1.62,1.46,1.26),smoothstep(.17,.81,mottling))*(.42+grit+1.8*aggregate);
    `,
      )
  }
  const concreteMat = new T.MeshStandardMaterial({
    color: '#74797b',
    map: stoneTex,
    roughness: 0.88,
  })
  const wetConcreteMat = new T.MeshStandardMaterial({
    color: '#7d7a74',
    roughness: 0.38,
    metalness: 0.05,
  })

  const cutMinX = -9.85,
    cutMaxX = 9.85,
    cutMinZ = -5.85,
    cutMaxZ = 9.3
  const frame = framing(scene),
    job = jobSite(scene),
    moveCamera = tour(camera, remote ?? media)
  let home: ReturnType<typeof residence> | undefined
  const earthwork = createExcavation({
    plot,
    scene,
    grassMat,
    bladeMat: site.bladeMat,
    grassGeo: site.grassGeo,
    soilMat,
    cutFloorMat,
    concreteMat,
    wetConcreteMat,
    stoneTex,
    isConstrained,
    cutMinX,
    cutMaxX,
    cutMinZ,
    cutMaxZ,
  })

  performance.mark('villa-plot')
  const fixtures = new T.Group()
  scene.add(fixtures)
  const lighting = houseLights(fixtures, isConstrained)
  const anchor = new T.Group()

  let selectRooms: ReturnType<typeof roomVisibility> | undefined
  let ready = false
  let disposed = false
  function release(root: T.Object3D) {
    const resources = new Set<T.Material | T.Texture | T.BufferGeometry>()
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        if (o instanceof T.InstancedMesh) o.dispose()
        if (o.customDepthMaterial) resources.add(o.customDepthMaterial)
        resources.add(o.geometry)
        for (const mat of [o.material].flat()) {
          for (const value of Object.values(mat)) if (value instanceof T.Texture) resources.add(value)
          resources.add(mat)
        }
      }
    })
    for (const resource of resources) resource.dispose()
  }
  let auditData = emptyAudit
  let streetLights: ((dusk: number, p: number) => void) | undefined
  // Queue landscape programs with the final sky and lights while Draco
  // decodes the house. The second compile reuses these programs.
  const preparePlot = Promise.all([site.ready, skyMap]).then(([, sky]) => {
    if (sky && !disposed) scene.environment = sky
    if (disposed || software) return
    localLighting(scene)
    renderer.compile(scene, camera)
    performance.mark('villa-landscape')
  })
  Promise.all([
    preparePlot,
    ...models.map(async ({ id, loaded }) => {
      const { scene: model } = await loaded
      if (disposed) release(model)
      else if (id === 'streetscape') {
        const low = await canopies
        if (disposed) {
          release(model)
          if (low) release(low.scene)
        } else streetLights = streetscape(plot, model, isConstrained, site.tide, low?.scene)
      } else anchor.add(model)
    }),
  ])
    .then(async () => {
      if (disposed) return
      performance.mark('villa-models')
      const room = await roomMap
      if (disposed) return
      home = residence(
        anchor,
        isConstrained,
        invalidate,
        site.sky,
        site.profile,
        site.glassNormal,
        lighting,
        room,
      )
      boundHouse(anchor)
      anchor.updateMatrix()
      anchor.matrixAutoUpdate = false
      anchor.getObjectByName('rooms')?.traverse((o) => {
        if (o instanceof T.Group || o.type === 'Object3D') {
          o.updateMatrix()
          o.matrixAutoUpdate = false
        }
      })
      partitionLandscape(plot, camera, [sun.shadow, home.pendantShadow])
      localLighting(scene)
      localLighting(anchor)
      selectRooms = roomVisibility(anchor, isConstrained)
      batchRoomShadows(anchor)
      lastShadow = -Infinity
      applyProgress(progress)
      // Keep the house detached until the site and foundation are primed.
      // Three's compile pass includes invisible descendants.
      performance.mark('villa-assemble')
      if (!software) {
        const compiling = renderer.compileAsync(scene, camera)
        const uploaded = new Set<T.Texture>()
        scene.traverse((node) => {
          if (node instanceof T.Mesh) uploadMaps(node, uploaded)
        })
        await compiling
      }
      if (disposed) return
      performance.mark('villa-compile')
      if (!software && !moving && progress === 0) primeSite()
      scene.add(anchor)
      ready = true
      invalidate()
      performance.mark('villa-prime')
      auditData = {
        ...auditData,
        meshes: home.meshes,
        triangles: home.triangles,
        materials: home.materials,
      }
      onLoaded?.(auditData)
      if (!software) {
        await home.finishesReady
        if (!disposed) await prepareHouse([...home.stages, anchor])
      }
    })
    .catch((err) => {
      if (!disposed) {
        onError?.()
        console.error('Could not assemble coastal residence', err)
      }
    })
  function uploadMaps(mesh: T.Mesh, uploaded: Set<T.Texture>) {
    for (const material of [mesh.material].flat()) {
      for (const t of Object.values(material)) {
        if (
          !(t instanceof T.Texture) ||
          uploaded.has(t) ||
          !t.image?.width ||
          t.mapping !== T.UVMapping ||
          t.isRenderTargetTexture
        )
          continue
        renderer.initTexture(t)
        uploaded.add(t)
      }
    }
  }

  // Warm materials in reveal order. Limit both CPU time and pending GPU
  // links, so the next wheel event doesn't sit behind an entire room.
  async function prepareHouse(groups: T.Object3D[]) {
    const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
    await pause(35)
    if (disposed) return
    const list: T.Mesh[] = []
    const visited = new Set<T.Material | T.Material[]>()
    for (const group of groups)
      group.traverse((node) => {
        if (node instanceof T.Mesh && !visited.has(node.material)) {
          visited.add(node.material)
          list.push(node)
        }
      })
    const uploaded = new Set<T.Texture>()
    const pending = new Set<Promise<unknown>>()
    let start = performance.now()
    for (const [index, mesh] of list.entries()) {
      // Use pauses first. With uninterrupted input, spread the work across
      // the approach so all materials are queued by the wall reveal.
      const deadline = 0.12 + 0.29 * (index / list.length)
      while (!disposed && moving && progress < deadline) await pause(12)
      if (disposed) return
      const job = renderer.compileAsync(mesh, camera, scene)
      pending.add(job)
      job.then(
        () => pending.delete(job),
        () => pending.delete(job),
      )
      uploadMaps(mesh, uploaded)
      if (pending.size >= (moving ? 6 : 9)) await Promise.race(pending)
      if (moving || performance.now() - start > 3) {
        await pause(moving ? 10 : 1)
        start = performance.now()
      }
    }
    await Promise.all(pending)
    if (!disposed) performance.mark('villa-house-ready')
  }

  let progress = 0
  let lastSiteProgress = -1
  let testWallHidden = false
  let customPose: { pos: T.Vector3; look: T.Vector3 } | null = null

  function applyProgress(p: number) {
    progress = T.MathUtils.clamp(p, 0, 1)

    // After the last exposure change only the camera and weather move.
    // Avoid walking the construction, fixture and material lists on the
    // most expensive stretch of the aerial shot in either direction.
    if (ready && progress >= 0.944 && lastSiteProgress >= 0.944 && !customPose && lastShadow !== -Infinity) {
      moveCamera(progress)
      invalidate()
      return
    }

    // 1–2. Excavation, perimeter soil clods, formwork & concrete pour
    // No construction transforms change after the final backfill/lighting stages.
    if (progress < 0.37 || lastSiteProgress < 0.37) earthwork.update(progress)
    frame(progress)
    if (progress < 0.7 || lastSiteProgress < 0.7) job(progress)
    lastSiteProgress = progress

    // 4. Evening reveal lighting
    const duskT = easeInOut(0.62, 0.74, progress)

    // Ease exposure to the light coming through the windows as the door opens.
    const indoors = smooth(0.726, 0.757, p) * (1 - smooth(0.905, 0.93, p))
    site.update(duskT * (1 - indoors * 0.22), progress)
    streetLights?.(duskT, progress)
    home?.update(progress, duskT, indoors, testWallHidden)
    scene.environmentIntensity = 0.58 - 0.21 * duskT + 0.64 * indoors
    const aerial = 1 - smooth(0.018, 0.108, p)
    // Track the low morning sun around the site during the survey flight.
    const azimuth = -1.02 + 2.07 * aerial
    sun.position.set(
      42 * Math.sin(azimuth) + 3 * duskT,
      19 - 8 * duskT + 4 * indoors - 4 * aerial,
      42 * Math.cos(azimuth) + 7 * duskT,
    )
    site.sunRay.value.copy(sun.position).normalize()
    sun.target.position.set(0, 0, 5 * aerial)
    sun.target.updateMatrixWorld()
    sun.position.z += 5 * aerial
    sun.shadow.normalBias = 0.024 - 0.018 * indoors + (35 / shadowSize) * aerial
    const extent = 22 + aerial * 31 - 10 * indoors
    Object.assign(sun.shadow.camera, {
      top: extent,
      bottom: -extent,
      left: -extent,
      right: extent,
      far: 155,
    })
    sun.shadow.camera.updateProjectionMatrix()
    if (scene.fog instanceof T.Fog) {
      scene.fog.color.copy(DAY_FOG).lerp(DUSK_FOG, duskT)
    }
    sun.color.copy(DAY_SUN).lerp(DUSK_SUN, duskT).lerp(LOW_SUN, indoors)
    sun.intensity = T.MathUtils.lerp(4.68, 0.78, duskT) + indoors * 2.35
    hemi.color.copy(DAY_HEMI_SKY).lerp(DUSK_HEMI_SKY, duskT)
    hemi.intensity = T.MathUtils.lerp(0.88, 1.04, duskT) + indoors * 0.56
    fill.intensity = T.MathUtils.lerp(0.23, 0.17, duskT)
    renderer.toneMappingExposure =
      1.04 + 0.095 * duskT - 0.055 * smooth(0.707, 0.748, p) * (1 - smooth(0.935, 0.944, p))

    moveCamera(progress)
    invalidate()
    if (customPose) {
      camera.position.copy(customPose.pos)
      camera.lookAt(customPose.look)
      invalidate()
    }
  }

  // Separate real-time weather from the reversible construction playhead.
  const reduced = remote ?? media!
  let weatherTime = 0,
    lastTick = 0,
    idleTimer = 0,
    inView = true
  const isOutside = () => progress < 0.759 || progress >= 0.922
  const live = () => !disposed && !hidden() && inView && !reduced.matches && isOutside()
  function resetMotion() {
    clearTimeout(idleTimer)
    lastTick = 0
    quality.sample(0, false, false)
    if (!hidden() && inView) invalidate()
  }
  const observer = remote
    ? undefined
    : new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting
        resetMotion()
      })
  if (!('surface' in container)) {
    observer?.observe(container)
    document.addEventListener('visibilitychange', resetMotion)
    media?.addEventListener('change', resetMotion)
  }
  renderer.shadowMap.autoUpdate = false
  let lastShadow = -Infinity
  let shadowProgress = -1
  let submitted: WebGLSync | null = null
  const quality = motionQuality(maxRatio)
  let raf = 0,
    last = 0,
    moving = false,
    waiting = false

  function invalidate() {
    if (ready && !disposed && !raf && inView && !hidden()) raf = requestAnimationFrame(render)
  }
  function draw() {
    if (remote?.profile) remote.profile(renderer, progress, submit)
    else submit()
  }
  function submit() {
    renderer.render(scene, camera)
  }
  // ANGLE can defer native pipeline creation and texture uploads until the
  // first draw. Exercise excavation, concrete and framing materials in
  // a tiny scissor, then restore the real view before the browser presents.
  function primeSite() {
    const saved = progress
    renderer.setScissor(0, 0, 1, 1)
    renderer.setScissorTest(true)
    try {
      camera.userData.travelling = true
      for (const pose of [0.085, 0.32, 0.377]) {
        applyProgress(pose)
        renderer.shadowMap.needsUpdate = pose === 0.085
        home!.pendantShadow.autoUpdate = false
        home!.pendantShadow.needsUpdate = renderer.shadowMap.needsUpdate
        draw()
      }
    } finally {
      camera.userData.travelling = false
      renderer.setScissorTest(false)
      renderer.setScissor(0, 0, container.clientWidth, container.clientHeight)
      applyProgress(saved)
      lastShadow = -Infinity
      // The first live frame draws the complete opening and refreshes both maps.
    }
  }
  function render(now: number) {
    raf = 0
    if (disposed) return
    clearTimeout(idleTimer)
    // A fence reports outstanding GPU work without waiting on the main thread.
    if (submitted) {
      if (gl.clientWaitSync(submitted, 0, 0) === gl.TIMEOUT_EXPIRED) {
        waiting = true
        if (software) {
          idleTimer = self.setTimeout(invalidate, 40)
          return
        }
      }
      gl.deleteSync(submitted)
      submitted = null
    }
    const ambient = live()
    if (ambient && lastTick) weatherTime += Math.min((now - lastTick) * 0.001, 0.25)
    lastTick = ambient ? now : 0
    site.animate(weatherTime)
    const dt = now - last
    last = now
    const next = quality.sample(now, moving, waiting)
    waiting = false
    if (next !== renderer.getPixelRatio()) renderer.setPixelRatio(next)
    camera.userData.travelling = moving && !customPose && !testWallHidden
    selectRooms?.(progress, moving && camera.aspect <= 2.4 && !customPose && !testWallHidden)
    const stableInterior =
      progress > 0.757 && progress < 0.89 && shadowProgress > 0.757 && shadowProgress < 0.89
    const stableExterior = progress >= 0.93 && shadowProgress >= 0.93
    // Reuse the last complete map between updates under sustained overload.
    // Compare to the pose that actually cast it so no door change is lost.
    // The lights do not follow the camera. Limit depth passes during
    // assembly and planting, then render the precise final shadows at rest.
    const interval = quality.deferShadows
      ? 72
      : (isConstrained && !software) || (progress >= 0.59 && progress <= 0.71)
        ? 50
        : 30
    const refresh = !moving || now - lastShadow >= interval
    if (
      (refresh && progress !== shadowProgress && !stableInterior && !stableExterior) ||
      lastShadow === -Infinity ||
      (ambient && !moving && now - lastShadow > (software ? 1800 : 280))
    ) {
      renderer.shadowMap.needsUpdate = true
      // The fixed dining light reaches the rear door but not the street.
      if (home) {
        home.pendantShadow.autoUpdate = false
        home.pendantShadow.needsUpdate =
          lastShadow === -Infinity ||
          (progress > 0.613 && shadowProgress <= 0.613) ||
          (progress >= 0.622 && shadowProgress < 0.622) ||
          smooth(0.893, 0.914, progress) !== smooth(0.893, 0.914, shadowProgress) ||
          (progress > 0.613 && progress < 0.622)
      }
      lastShadow = now
      shadowProgress = progress
    }
    draw()
    if (remote) remote.onLive()
    else if (renderer.domElement.style.visibility) {
      renderer.domElement.style.visibility = ''
      performance.mark('villa-live')
    }
    if (moving || software) submitted = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (ambient && !moving) {
      // Yield to input on slow GPUs and cap idle rendering at 30/24 fps.
      const cost = performance.now() - now
      idleTimer = self.setTimeout(
        invalidate,
        Math.max(cost * 0.3, (isConstrained ? 42 : 33) - cost - 6, software ? 800 : dt > 180 ? 175 : 0),
      )
    }
  }
  applyProgress(0)

  const onResize = () => {
    const w = container.clientWidth || 1
    const h = Math.max(container.clientHeight || 1, 1)
    const aspect = w / h
    camera.aspect = aspect
    applyProgress(progress)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, !remote)
  }
  if (remote)
    remote.onChange = () => {
      onResize()
      resetMotion()
    }
  else window.addEventListener('resize', onResize)

  return {
    setProgress(p: number, inMotion = false, now?: number) {
      moving = inMotion
      customPose = null
      applyProgress(p)
      onProgress?.(progress)
      // Navigation is already inside a frame callback. Submit this exact
      // pose before returning to the browser, including the final sharp frame.
      if (now !== undefined && raf) {
        cancelAnimationFrame(raf)
        render(now)
      }
    },
    getProgress: () => progress,
    setTestWallHidden(hidden: boolean) {
      invalidate()
      lastShadow = -Infinity
      testWallHidden = hidden
      applyProgress(progress)
    },
    isTestWallHidden: () => testWallHidden,
    getAudit: () => auditData,
    setCameraPose(pos, look) {
      customPose = { pos: new T.Vector3(...pos), look: new T.Vector3(...look) }
      camera.position.copy(customPose.pos)
      camera.lookAt(customPose.look)
      invalidate()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      clearTimeout(idleTimer)
      if (!remote) {
        media?.removeEventListener('change', resetMotion)
        document.removeEventListener('visibilitychange', resetMotion)
        observer?.disconnect()
        window.removeEventListener('resize', onResize)
      }
      skyMap.then((t) => t?.dispose())
      roomMap.then((t) => t?.dispose())
      site.dispose()
      earthwork.dispose()
      sun.shadow.dispose()
      lighting.pendant.shadow.dispose()
      home?.dispose()

      if (!anchor.parent) release(anchor)
      release(scene)
      dracoLoader.dispose()
      if (submitted) gl.deleteSync(submitted)
      renderer.dispose()
    },
  }
}
