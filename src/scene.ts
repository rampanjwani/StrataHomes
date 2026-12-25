import { jobSite } from './estate'
import { createExcavation } from './excavation'
import { residence } from './american'
import { coast } from './coast'
import { framing } from './site'
import { tour } from './tour'
import * as T from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { HouseAudit } from './house'
import { smooth, texture } from './parts'

export interface SceneController {
  setProgress: (p: number) => void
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

export function mountVillaScene(
  container: HTMLElement,
  onLoaded?: (audit: HouseAudit) => void,
  onProgress?: (p: number) => void,
  onError?: () => void,
): SceneController {
  const renderer = new T.WebGLRenderer({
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
  const isConstrained = software || innerWidth <= 768 || (navigator.hardwareConcurrency || 8) <= 4
  const maxRatio = Math.min(devicePixelRatio || 1, software ? 0.75 : isConstrained ? 1.35 : 1.65)
  renderer.setPixelRatio(maxRatio)
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
  renderer.shadowMap.enabled = true
  renderer.localClippingEnabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  container.innerHTML = ''
  container.appendChild(renderer.domElement)

  const scene = new T.Scene()
  scene.fog = new T.Fog(DAY_FOG.clone(), 52, 231)

  const initialW = container.clientWidth || window.innerWidth
  const initialH = Math.max(container.clientHeight || window.innerHeight, 1)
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
    moveCamera = tour(camera)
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

  const anchor = new T.Group()
  anchor.visible = false
  scene.add(anchor)
  let disposed = false
  function release(root: T.Object3D) {
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        if (o instanceof T.InstancedMesh) o.dispose()
        o.customDepthMaterial?.dispose()
        o.geometry.dispose()
        for (const mat of [o.material].flat()) {
          for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose()
          mat.dispose()
        }
      }
    })
  }
  let auditData: HouseAudit = {
    modelName: 'American House by AleixoAlonso',
    sourceStatus: 'american-glb',
    meshes: 0,
    triangles: 0,
    materials: 0,
    footprint: { width: 19.16, depth: 14.6 },
    floorHeights: { ground: 0.64, upper: 0, roof: 8.64, parapet: 8.64 },
    entranceClearance: {
      width: 0.89,
      height: 2.39,
      position: [-4.38, 0.64, 6.01],
    },
    separableGroups: [
      'plinth',
      'siding',
      'walls',
      'roof',
      'glazing',
      'kitchen',
      'rooms',
      'garden',
      'stage_front_door_pivot',
      'rear',
    ],
    testWallName: 'Timber façade and exterior trim',
    notes: ['American House shell and kitchen. Furnished with selected Modern Modular House 15 assets.'],
  }
  const dracoLoader = new DRACOLoader()
  dracoLoader.setDecoderPath('./draco/')
  const loader = new GLTFLoader()
  loader.setDRACOLoader(dracoLoader)
  const size = isConstrained ? 512 : 1024
  Promise.all(
    ['american', 'modular'].map(async (id) => {
      const { scene: model } = await loader.loadAsync('./models/' + id + '-' + size + '.glb')
      if (disposed) release(model)
      else anchor.add(model)
    }),
  )
    .then(() => {
      if (disposed) return
      home = residence(anchor, isConstrained, invalidate,site.sky,site.profile)
      anchor.visible = true
      auditData = {
        ...auditData,
        meshes: home.meshes,
        triangles: home.triangles,
        materials: home.materials,
      }
      lastShadow = -Infinity
      applyProgress(progress)
      onLoaded?.(auditData)
    })
    .catch((err) => {
      if (!disposed) {
        onError?.()
        console.error('Could not assemble coastal residence', err)
      }
    })
  let progress = 0
  let testWallHidden = false
  let customPose: { pos: T.Vector3; look: T.Vector3 } | null = null

  function applyProgress(p: number) {
    progress = T.MathUtils.clamp(p, 0, 1)

    // 1–2. Excavation, perimeter soil clods, formwork & concrete pour
    earthwork.update(progress)
    frame(progress)
    job(progress)

    // 4. Evening reveal lighting
    const duskT = easeInOut(0.59, 0.663, progress)

    // Ease exposure to the light coming through the windows as the door opens.
    const indoors = smooth(0.726, 0.757, p) * (1 - smooth(0.905, 0.93, p))
    site.update(duskT * (1 - indoors * 0.22), progress)
    home?.update(progress, duskT, indoors, testWallHidden)
    scene.environmentIntensity = 0.58 - 0.21 * duskT + 0.52 * indoors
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
    hemi.intensity = T.MathUtils.lerp(0.88, 1.04, duskT) + indoors * 0.49
    fill.intensity = T.MathUtils.lerp(0.23, 0.17, duskT)
    renderer.toneMappingExposure =
      1.04 + 0.095 * duskT - 0.12 * smooth(0.707, 0.748, p) * (1 - smooth(0.935, 0.944, p))

    moveCamera(progress)
    invalidate()
    if (customPose) {
      camera.position.copy(customPose.pos)
      camera.lookAt(customPose.look)
      invalidate()
    }
  }

  // Separate real-time weather from the reversible construction playhead.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let weatherTime = 0,
    lastTick = 0,
    idleTimer = 0,
    inView = true
  const isOutside = () => progress < 0.759 || progress >= 0.922
  const live = () => !disposed && !document.hidden && inView && !reduced.matches && isOutside()
  function resetMotion() {
    clearTimeout(idleTimer)
    lastTick = 0
    if (!document.hidden && inView) invalidate()
  }
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    resetMotion()
  })
  observer.observe(container)
  document.addEventListener('visibilitychange', resetMotion)
  reduced.addEventListener('change', resetMotion)
  renderer.shadowMap.autoUpdate = false
  let lastShadow = -Infinity
  let previousProgress = -1
  let submitted: WebGLSync | null = null
  let raf = 0,
    last = 0,
    samples = 0,
    elapsed = 0

  function invalidate() {
    if (!disposed && !raf && inView && !document.hidden) raf = requestAnimationFrame(render)
  }
  function render(now: number) {
    raf = 0
    if (disposed) return
    clearTimeout(idleTimer)
    // Keep a slow GPU from queuing stale views during rapid scroll.
    if (submitted) {
      if (gl.clientWaitSync(submitted, 0, 0) === gl.TIMEOUT_EXPIRED) {
        idleTimer = window.setTimeout(invalidate, software ? 40 : 8)
        return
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
    if (dt > 0 && dt < 500 && progress !== previousProgress) {
      elapsed += dt
      if (++samples >= 16) {
        const avg = elapsed / samples
        const ratio = renderer.getPixelRatio()
        const next = T.MathUtils.clamp(
          ratio + (avg > 34 ? -0.2 : avg < 19 ? 0.1 : 0),
          Math.min(maxRatio, 0.75),
          maxRatio,
        )
        if (next !== ratio) renderer.setPixelRatio(next)
        samples = elapsed = 0
      }
    } else if (dt >= 500) samples = elapsed = 0
    if (
      (progress !== previousProgress &&
        !(progress > 0.757 && progress < 0.89 && previousProgress > 0.757 && previousProgress < 0.89)) ||
      lastShadow === -Infinity ||
      (ambient && now - lastShadow > (software ? 1800 : 280))
    ) {
      renderer.shadowMap.needsUpdate = true
      lastShadow = now
    }
    previousProgress = progress
    renderer.render(scene, camera)
    if (isConstrained) submitted = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (ambient) {
      // Yield to input on slow GPUs and cap idle rendering at 30/24 fps.
      const cost = performance.now() - now
      idleTimer = window.setTimeout(
        invalidate,
        Math.max(cost * 0.3, (isConstrained ? 42 : 33) - cost - 6, software ? 800 : dt > 180 ? 175 : 0),
      )
    }
  }
  applyProgress(0)

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth
    const h = Math.max(container.clientHeight || window.innerHeight, 1)
    const aspect = w / h
    camera.aspect = aspect
    applyProgress(progress)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }
  window.addEventListener('resize', onResize)

  return {
    setProgress(p: number) {
      customPose = null
      applyProgress(p)
      onProgress?.(progress)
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
      reduced.removeEventListener('change', resetMotion)
      document.removeEventListener('visibilitychange', resetMotion)
      observer.disconnect()
      window.removeEventListener('resize', onResize)
      site.dispose()
      earthwork.dispose()
      home?.dispose()

      release(scene)
      dracoLoader.dispose()
      if (submitted) gl.deleteSync(submitted)
      renderer.dispose()
    },
  }
}
