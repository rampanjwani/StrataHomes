import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export type LightingPreset = 'original' | 'daylight' | 'evening' | 'studio'

export interface StageCameraPreset {
  id: string
  label: string
  isOriginal: boolean
  apply: (cam: T.PerspectiveCamera, controls: OrbitControls) => void
}

export interface StageMetrics {
  meshes: number
  triangles: number
  materials: number
  textures: number
  embeddedLights: number
  shadowCasters: number
  cameras: StageCameraPreset[]
  bounds: { size: [number, number, number]; center: [number, number, number] }
}

export interface StageOptions {
  container: HTMLElement
  dracoPath: string
  mode: 'house' | 'furniture'
  cameraMode?: 'original' | 'exterior' | 'interior'
  defaultLighting?: LightingPreset
  worldBg?: [number, number, number]
  onProgress?: (pct: number) => void
  onLoaded?: (metrics: StageMetrics) => void
  onError?: (err: unknown) => void
}

function buildSkyScene(worldBg: [number, number, number], evening: boolean): T.Scene {
  const s = new T.Scene()
  const skyColor = evening
    ? new T.Color('#1d2a42')
    : new T.Color(worldBg[0] * 0.65 + 0.32, worldBg[1] * 0.65 + 0.34, worldBg[2] * 0.65 + 0.36)
  const groundColor = evening ? new T.Color('#12151c') : new T.Color('#5a5346')

  const domeGeo = new T.SphereGeometry(40, 24, 16)
  const pos = domeGeo.attributes.position
  const cols: number[] = []
  const top = skyColor.clone().multiplyScalar(evening ? 1.15 : 1.35)
  const horizon = evening ? new T.Color('#5d4c5c') : new T.Color('#f2ebdc')
  const tmp = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 40
    if (y >= 0) tmp.copy(horizon).lerp(top, Math.pow(y, 0.55))
    else tmp.copy(horizon).lerp(groundColor, Math.min(1, -y * 2.2))
    cols.push(tmp.r, tmp.g, tmp.b)
  }
  domeGeo.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  const dome = new T.Mesh(domeGeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }))
  s.add(dome)

  const sunDisc = new T.Mesh(
    new T.SphereGeometry(2.6, 12, 8),
    new T.MeshBasicMaterial({ color: evening ? '#ff9d5c' : '#fff4d6' }),
  )
  sunDisc.position.set(18, evening ? 6 : 24, 16)
  s.add(sunDisc)
  return s
}

export class ModelStage {
  readonly renderer: T.WebGLRenderer
  readonly scene: T.Scene
  readonly camera: T.PerspectiveCamera
  readonly controls: OrbitControls
  private readonly draco: DRACOLoader
  private readonly loader: GLTFLoader
  private readonly pmrem: T.PMREMGenerator
  private readonly roomEnvTex: T.Texture
  private dayEnvTex: T.Texture
  private nightEnvTex: T.Texture

  private readonly hemi: T.HemisphereLight
  private readonly keySun: T.DirectionalLight
  private readonly fillLight: T.DirectionalLight
  private readonly rimLight: T.DirectionalLight
  private readonly shadowFloor: T.Mesh
  private readonly gridHelper: T.GridHelper

  private readonly modelGroup = new T.Group()
  private embeddedLights: { light: T.Light; baseIntensity: number }[] = []
  private emissiveMats: { mat: T.MeshStandardMaterial | T.MeshPhysicalMaterial; base: number }[] = []
  private presets: StageCameraPreset[] = []
  private activeLighting: LightingPreset
  private shadowsEnabled = true
  private wireframeEnabled = false
  private turntableEnabled = false
  private worldBg: [number, number, number]

  private keys = new Set<string>()
  private raf = 0
  private lastT = performance.now()
  private disposed = false
  private walkSpeed = 4
  private heavyScene = false
  private dirty = true
  private settleUntil = 0

  constructor(private readonly opts: StageOptions) {
    this.worldBg = opts.worldBg ?? [0.84, 0.88, 0.92]
    this.activeLighting = opts.defaultLighting ?? (opts.mode === 'furniture' ? 'studio' : 'daylight')

    const w = Math.max(1, opts.container.clientWidth || window.innerWidth)
    const h = Math.max(1, opts.container.clientHeight || window.innerHeight)

    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(w, h)
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap
    this.renderer.shadowMap.autoUpdate = false
    opts.container.appendChild(this.renderer.domElement)

    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(42, w / h, 0.03, 1200)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.065
    this.controls.addEventListener('change', () => this.invalidate())

    this.pmrem = new T.PMREMGenerator(this.renderer)
    const roomScene = new RoomEnvironment()
    this.roomEnvTex = this.pmrem.fromScene(roomScene, 0.04).texture
    roomScene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        ;(o.material as T.Material).dispose()
      }
    })
    this.dayEnvTex = this.pmrem.fromScene(buildSkyScene(this.worldBg, false), 0.04).texture
    this.nightEnvTex = this.pmrem.fromScene(buildSkyScene(this.worldBg, true), 0.04).texture

    this.hemi = new T.HemisphereLight('#eef5ff', '#706351', 0.85)
    this.keySun = new T.DirectionalLight('#fff2da', 2.2)
    this.keySun.castShadow = true
    this.keySun.shadow.mapSize.set(2048, 2048)
    this.fillLight = new T.DirectionalLight('#bfd6ef', 0.55)
    this.rimLight = new T.DirectionalLight('#ffebd2', 0.45)
    this.scene.add(this.hemi, this.keySun, this.fillLight, this.rimLight, this.modelGroup)

    this.shadowFloor = new T.Mesh(
      new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
      new T.ShadowMaterial({ opacity: 0.28 }),
    )
    this.shadowFloor.receiveShadow = true
    this.scene.add(this.shadowFloor)

    this.gridHelper = new T.GridHelper(40, 40, '#8d969d', '#c8ced4')
    this.gridHelper.visible = opts.mode === 'furniture'
    this.scene.add(this.gridHelper)

    this.draco = new DRACOLoader()
    this.draco.setDecoderPath(opts.dracoPath)
    this.loader = new GLTFLoader()
    this.loader.setDRACOLoader(this.draco)

    window.addEventListener('resize', this.onResize)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)

    this.applyLighting(this.activeLighting)
    this.tick()
  }

  async loadModel(url: string, worldBgOverride?: [number, number, number]) {
    if (worldBgOverride) {
      this.worldBg = worldBgOverride
      this.dayEnvTex.dispose()
      this.dayEnvTex = this.pmrem.fromScene(buildSkyScene(this.worldBg, false), 0.04).texture
    }
    this.clearModel()

    return new Promise<StageMetrics>((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          if (this.disposed) return
          const root = gltf.scene
          this.modelGroup.add(root)
          root.updateMatrixWorld(true)

          // Inspect geometry, textures, glass/opaque shadow behavior, and embedded lights
          let meshes = 0
          let triangles = 0
          const matSet = new Set<T.Material>()
          const texSet = new Set<T.Texture>()
          const embeddedLights: { light: T.Light; baseIntensity: number }[] = []
          const emissiveMats: { mat: T.MeshStandardMaterial | T.MeshPhysicalMaterial; base: number }[] = []

          root.traverse((obj) => {
            if (obj instanceof T.Light) {
              // Convert Blender wattage to comfortable WebGL lux
              const base = obj.intensity > 80 ? Math.min(28, obj.intensity * 0.06) : Math.max(0.4, obj.intensity * 0.35)
              obj.intensity = base
              obj.castShadow = false
              embeddedLights.push({ light: obj, baseIntensity: base })
            }
            if (!(obj instanceof T.Mesh)) return
            meshes++
            const geo = obj.geometry
            triangles += geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3

            const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
            let isGlassOnly = true
            for (const m of mats) {
              if (!m) continue
              matSet.add(m)
              for (const val of Object.values(m)) {
                if (val instanceof T.Texture) {
                  val.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
                  texSet.add(val)
                }
              }
              const std = m as T.MeshPhysicalMaterial
              const hasTransmission = typeof std.transmission === 'number' && std.transmission > 0.05
              const isTranspPane = m.transparent && m.opacity < 0.9 && !std.alphaMap
              if (hasTransmission || isTranspPane || /glass|window|glaz|szklo|water/i.test(m.name)) {
                if (isTranspPane || /glass|window|glaz|szklo/i.test(m.name)) {
                  m.depthWrite = false
                  if (std.envMapIntensity !== undefined) std.envMapIntensity = 1.4
                }
              } else {
                isGlassOnly = false
              }
              if ((std.isMeshStandardMaterial || std.isMeshPhysicalMaterial) && std.emissiveIntensity > 0) {
                if (std.emissive.r + std.emissive.g + std.emissive.b > 0.02) {
                  emissiveMats.push({ mat: std, base: std.emissiveIntensity })
                }
              }
            }
            obj.castShadow = !isGlassOnly
            obj.receiveShadow = true
          })

          // Allow up to 2 primary embedded lights (sun / brightest spot) to cast crisp shadows
          const shadowable = embeddedLights
            .filter((e) => e.light instanceof T.DirectionalLight || e.light instanceof T.SpotLight)
            .sort((a, b) => b.baseIntensity - a.baseIntensity)
            .slice(0, 2)
          for (const entry of shadowable) {
            const l = entry.light as T.DirectionalLight | T.SpotLight
            l.castShadow = true
            l.shadow.mapSize.set(1024, 1024)
            l.shadow.bias = -0.0006
          }

          this.embeddedLights = embeddedLights
          this.emissiveMats = emissiveMats

          // Compute full scene box AND architectural core focus box (ignoring giant flat ground/road slabs)
          const box = new T.Box3().setFromObject(root)
          const center = new T.Vector3()
          const size = new T.Vector3()
          box.getCenter(center)
          box.getSize(size)
          const maxDim = Math.max(size.x, size.y, size.z, 0.5)

          const focusBox = new T.Box3()
          const meshBox = new T.Box3()
          const meshSize = new T.Vector3()
          const maxHoriz = Math.max(size.x, size.z)
          root.traverse((o) => {
            if (!(o instanceof T.Mesh)) return
            if (/branches|leaf|tree|lotus|pebble|grass|road/i.test(o.name)) return
            meshBox.setFromObject(o)
            meshBox.getSize(meshSize)
            // Focus on architectural structure volumes, excluding outer lot slabs and distant scatter
            const giantSite = Math.max(meshSize.x, meshSize.z) > maxHoriz * 0.62
            const thinGround = meshSize.y < Math.min(1.6, size.y * 0.15) && Math.max(meshSize.x, meshSize.z) > maxHoriz * 0.35
            if (!giantSite && !thinGround) focusBox.union(meshBox)
          })
          if (focusBox.isEmpty()) focusBox.copy(box)
          const fCenter = new T.Vector3()
          const fSize = new T.Vector3()
          focusBox.getCenter(fCenter)
          focusBox.getSize(fSize)
          const fMaxDim = Math.max(fSize.x, fSize.y, fSize.z, 0.5)

          // Ground shadow catcher and studio grid flush with model base
          this.shadowFloor.position.set(center.x, box.min.y - 0.002, center.z)
          this.shadowFloor.scale.setScalar(Math.max(1, maxDim / 20))
          this.gridHelper.position.set(center.x, box.min.y - 0.003, center.z)
          const gridScale = Math.max(0.25, Math.ceil(maxDim * 2) / 40)
          this.gridHelper.scale.setScalar(gridScale)

          // Fit directional sunlight & shadow frustum tightly around the focus core
          const sunSpan = Math.max(fMaxDim * 0.85, Math.min(maxDim * 0.65, fMaxDim * 1.4))
          this.keySun.position.set(fCenter.x + sunSpan * 1.2, fCenter.y + sunSpan * 1.5, fCenter.z + sunSpan * 1.1)
          this.keySun.target.position.copy(fCenter)
          this.keySun.target.updateMatrixWorld()
          Object.assign(this.keySun.shadow.camera, {
            left: -sunSpan,
            right: sunSpan,
            top: sunSpan,
            bottom: -sunSpan,
            near: Math.max(0.1, sunSpan * 0.01),
            far: sunSpan * 6,
          })
          this.keySun.shadow.bias = -0.0005
          this.keySun.shadow.normalBias = Math.min(0.18, Math.max(0.008, sunSpan * 0.0025))
          this.keySun.shadow.camera.updateProjectionMatrix()

          this.fillLight.position.set(fCenter.x - sunSpan, fCenter.y + sunSpan * 0.8, fCenter.z - sunSpan)
          this.rimLight.position.set(fCenter.x + sunSpan * 0.3, fCenter.y + sunSpan * 0.9, fCenter.z - sunSpan * 1.3)

          this.walkSpeed = Math.max(1.2, Math.min(28, fMaxDim * 0.2))
          this.controls.maxDistance = Math.max(50, maxDim * 5)
          this.camera.far = Math.max(600, maxDim * 16)
          this.camera.near = Math.max(0.015, fMaxDim * 0.0018)
          this.camera.updateProjectionMatrix()

          // Build camera presets: Exterior Hero, Close Detail, Top Plan + ALL original scene cameras!
          const presets: StageCameraPreset[] = []
          if (this.opts.mode === 'furniture') {
            presets.push({
              id: 'hero',
              label: 'Studio Hero',
              isOriginal: false,
              apply: (cam, ctr) => {
                cam.fov = 38
                cam.updateProjectionMatrix()
                cam.position.set(center.x + maxDim * 1.12, center.y + maxDim * 0.68, center.z + maxDim * 1.25)
                ctr.target.copy(center)
                ctr.update()
              },
            })
            presets.push({
              id: 'front',
              label: 'Front',
              isOriginal: false,
              apply: (cam, ctr) => {
                cam.fov = 38
                cam.updateProjectionMatrix()
                cam.position.set(center.x, center.y + maxDim * 0.25, center.z + maxDim * 1.55)
                ctr.target.copy(center)
                ctr.update()
              },
            })
            presets.push({
              id: 'detail',
              label: 'Material Close-Up',
              isOriginal: false,
              apply: (cam, ctr) => {
                cam.fov = 34
                cam.updateProjectionMatrix()
                cam.position.set(center.x + maxDim * 0.56, center.y + maxDim * 0.34, center.z + maxDim * 0.62)
                ctr.target.copy(center)
                ctr.update()
              },
            })
          } else {
            presets.push({
              id: 'hero',
              label: 'Exterior 3/4',
              isOriginal: false,
              apply: (cam, ctr) => {
                cam.fov = 44
                cam.updateProjectionMatrix()
                const d = fMaxDim * 1.15
                cam.position.set(
                  fCenter.x + d * 0.84,
                  focusBox.min.y + Math.max(fSize.y * 0.88, d * 0.4),
                  fCenter.z + d * 0.88,
                )
                ctr.target.set(fCenter.x, focusBox.min.y + fSize.y * 0.3, fCenter.z)
                ctr.update()
              },
            })
            presets.push({
              id: 'interior',
              label: 'Interior / Eye',
              isOriginal: false,
              apply: (cam, ctr) => {
                cam.fov = 58
                cam.updateProjectionMatrix()
                const eyeY =
                  focusBox.min.y + (fSize.y > 12 ? fSize.y * 0.36 : Math.min(1.85, Math.max(1.3, fSize.y * 0.36)))
                const origin = new T.Vector3(fCenter.x, eyeY, fCenter.z)
                // Cast 8 horizontal rays to find the longest open interior sightline
                let bestDir = new T.Vector3(1, 0, -0.5).normalize()
                let bestSpan = -1
                let oppDist = fMaxDim * 0.25
                const minHit = Math.max(2.0, fMaxDim * 0.08)
                for (let k = 0; k < 8; k++) {
                  const a = (k * Math.PI) / 4
                  const dir = new T.Vector3(Math.cos(a), 0, Math.sin(a))
                  const fHits = new T.Raycaster(origin, dir, 0.05, fMaxDim).intersectObject(root, true)
                  const bHits = new T.Raycaster(origin, dir.clone().negate(), 0.05, fMaxDim).intersectObject(root, true)
                  const fD = fHits.length ? fHits[0].distance : fMaxDim * 0.5
                  const bD = bHits.length ? bHits[0].distance : fMaxDim * 0.5
                  if (fD + bD > bestSpan && fD > minHit) {
                    bestSpan = fD + bD
                    bestDir = dir
                    oppDist = Math.min(bD * 0.72, fMaxDim * 0.34)
                  }
                }
                cam.position.copy(origin).addScaledVector(bestDir, -Math.max(fMaxDim * 0.04, oppDist))
                ctr.target.copy(origin).addScaledVector(bestDir, Math.max(2.0, fMaxDim * 0.25))
                ctr.update()
              },
            })
            presets.push({
              id: 'plan',
              label: 'Top Plan',
              isOriginal: false,
              apply: (cam, ctr) => {
                cam.fov = 40
                cam.updateProjectionMatrix()
                const d = fMaxDim * 1.35
                cam.position.set(fCenter.x, focusBox.max.y + d, fCenter.z + d * 0.04)
                ctr.target.copy(fCenter)
                ctr.update()
              },
            })
          }

          // Extract every embedded original Blender / glTF camera
          if (gltf.cameras?.length) {
            gltf.cameras.forEach((rawCam, idx) => {
              rawCam.updateMatrixWorld(true)
              const wPos = new T.Vector3()
              const wQuat = new T.Quaternion()
              rawCam.getWorldPosition(wPos)
              rawCam.getWorldQuaternion(wQuat)
              const forward = new T.Vector3(0, 0, -1).applyQuaternion(wQuat)
              const target = wPos.clone().addScaledVector(forward, Math.max(4, Math.min(18, maxDim * 0.35)))
              const fov = rawCam instanceof T.PerspectiveCamera ? rawCam.fov : 40
              const label = rawCam.name ? rawCam.name.replace(/\.00/, ' #') : `Scene Cam ${idx + 1}`
              presets.push({
                id: `orig_${idx}`,
                label,
                isOriginal: true,
                apply: (cam, ctr) => {
                  cam.fov = fov
                  cam.updateProjectionMatrix()
                  cam.position.copy(wPos)
                  ctr.target.copy(target)
                  ctr.update()
                },
              })
            })
          }

          this.heavyScene = triangles > 1_500_000
          this.presets = presets
          const mode = this.opts.cameraMode ?? 'exterior'
          const firstOrig = presets.find((p) => p.isOriginal)
          let pickedInitial = false
          if (this.opts.mode === 'house' && mode === 'original' && firstOrig) {
            firstOrig.apply(this.camera, this.controls)
            pickedInitial = true
          } else if (this.opts.mode === 'house' && mode === 'interior') {
            const eye = presets.find((p) => p.id === 'interior')
            if (eye) {
              eye.apply(this.camera, this.controls)
              pickedInitial = true
            }
          }
          if (!pickedInitial) {
            presets[0].apply(this.camera, this.controls)
          }

          this.applyLighting(this.activeLighting)
          this.invalidate(true)

          const metrics: StageMetrics = {
            meshes,
            triangles: Math.round(triangles),
            materials: matSet.size,
            textures: texSet.size,
            embeddedLights: embeddedLights.length,
            shadowCasters: shadowable.length + (this.keySun.visible ? 1 : 0),
            cameras: presets,
            bounds: {
              size: [+size.x.toFixed(2), +size.y.toFixed(2), +size.z.toFixed(2)],
              center: [+center.x.toFixed(2), +center.y.toFixed(2), +center.z.toFixed(2)],
            },
          }
          this.opts.onLoaded?.(metrics)
          resolve(metrics)
        },
        (evt) => {
          if (evt.total > 0) this.opts.onProgress?.(Math.min(100, Math.round((evt.loaded / evt.total) * 100)))
        },
        (err) => {
          this.opts.onError?.(err)
          reject(err)
        },
      )
    })
  }

  selectCamera(id: string) {
    const p = this.presets.find((c) => c.id === id)
    if (p) {
      p.apply(this.camera, this.controls)
      this.invalidate()
    }
  }

  applyLighting(preset: LightingPreset) {
    this.activeLighting = preset
    const hasEmbedded = this.embeddedLights.length > 0

    if (preset === 'studio') {
      this.scene.background = new T.Color('#eceae2')
      this.scene.environment = this.roomEnvTex
      this.hemi.color.set('#ffffff')
      this.hemi.groundColor.set('#9e988e')
      this.hemi.intensity = hasEmbedded ? 0.55 : 0.9
      this.keySun.color.set('#fffbf2')
      this.keySun.intensity = hasEmbedded ? 1.1 : 1.75
      this.fillLight.intensity = 0.6
      this.rimLight.intensity = 0.45
      for (const e of this.embeddedLights) e.light.intensity = e.baseIntensity * 0.85
      for (const em of this.emissiveMats) em.mat.emissiveIntensity = em.base
    } else if (preset === 'evening') {
      this.scene.background = new T.Color('#182233')
      this.scene.environment = this.nightEnvTex
      this.hemi.color.set('#4c6a96')
      this.hemi.groundColor.set('#1a1c22')
      this.hemi.intensity = 0.65
      this.keySun.color.set('#ffb87a')
      this.keySun.intensity = hasEmbedded ? 0.45 : 0.85
      this.fillLight.intensity = 0.3
      this.rimLight.intensity = 0.25
      for (const e of this.embeddedLights) e.light.intensity = e.baseIntensity * 2.4
      for (const em of this.emissiveMats) em.mat.emissiveIntensity = Math.max(1.8, em.base * 2.2)
    } else if (preset === 'daylight') {
      this.scene.background = new T.Color('#dde5ec')
      this.scene.environment = this.dayEnvTex
      this.hemi.color.set('#dcebfa')
      this.hemi.groundColor.set('#7a6b58')
      this.hemi.intensity = hasEmbedded ? 0.55 : 0.78
      this.keySun.color.set('#fff1d6')
      this.keySun.intensity = hasEmbedded ? 1.25 : 1.68
      this.fillLight.intensity = 0.42
      this.rimLight.intensity = 0.28
      for (const e of this.embeddedLights) e.light.intensity = e.baseIntensity
      for (const em of this.emissiveMats) em.mat.emissiveIntensity = em.base
    } else {
      // 'original'
      const [r, g, b] = this.worldBg
      const luminance = r * 0.299 + g * 0.587 + b * 0.114
      const bg = new T.Color(r * 0.72 + 0.18, g * 0.72 + 0.2, b * 0.72 + 0.22)
      this.scene.background = luminance < 0.12 ? new T.Color('#192230') : bg
      this.scene.environment = luminance < 0.12 ? this.nightEnvTex : this.dayEnvTex
      this.hemi.intensity = hasEmbedded ? 0.3 : 0.78
      this.keySun.intensity = hasEmbedded ? (this.embeddedLights.length > 20 ? 0.5 : 0.8) : 1.72
      this.fillLight.intensity = hasEmbedded ? 0.18 : 0.44
      this.rimLight.intensity = 0.18
      for (const e of this.embeddedLights) e.light.intensity = e.baseIntensity
      for (const em of this.emissiveMats) em.mat.emissiveIntensity = em.base
    }
    this.setShadows(this.shadowsEnabled)
    this.invalidate(true)
  }

  setShadows(enabled: boolean) {
    this.shadowsEnabled = enabled
    this.renderer.shadowMap.enabled = enabled
    this.keySun.castShadow = enabled
    this.shadowFloor.visible = enabled
    this.renderer.shadowMap.needsUpdate = true
    this.invalidate(true)
  }

  setExposure(v: number) {
    this.renderer.toneMappingExposure = v
    this.invalidate()
  }

  setWireframe(enabled: boolean) {
    this.wireframeEnabled = enabled
    this.modelGroup.traverse((o) => {
      if (o instanceof T.Mesh) {
        const ms = Array.isArray(o.material) ? o.material : [o.material]
        for (const m of ms) {
          if (m && 'wireframe' in m) (m as T.MeshStandardMaterial).wireframe = enabled
        }
      }
    })
    this.invalidate()
  }

  setTurntable(enabled: boolean) {
    this.turntableEnabled = enabled
    this.controls.autoRotate = enabled
    this.controls.autoRotateSpeed = 1.4
    this.invalidate()
  }

  invalidate(recomputeShadows = false) {
    if (recomputeShadows) this.renderer.shadowMap.needsUpdate = true
    this.dirty = true
    this.settleUntil = this.heavyScene ? 0 : performance.now() + 450
    if (!this.raf && !this.disposed) {
      this.lastT = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    }
  }

  private clearModel() {
    while (this.modelGroup.children.length) {
      const child = this.modelGroup.children.pop()!
      this.modelGroup.remove(child)
      child.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          const ms = Array.isArray(o.material) ? o.material : [o.material]
          for (const m of ms) {
            if (!m) continue
            for (const v of Object.values(m)) {
              if (v instanceof T.Texture) v.dispose()
            }
            m.dispose()
          }
        }
      })
    }
    this.embeddedLights = []
    this.emissiveMats = []
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    const k = e.key.toLowerCase()
    this.keys.add(k)
    if (k === 'r') this.selectCamera('hero')
    this.invalidate()
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase())
  }

  private onResize = () => {
    const w = Math.max(1, this.opts.container.clientWidth || window.innerWidth)
    const h = Math.max(1, this.opts.container.clientHeight || window.innerHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.invalidate()
  }

  private tick = () => {
    this.raf = 0
    if (this.disposed) return
    const now = performance.now()
    const dt = Math.min(0.05, (now - this.lastT) / 1000)
    this.lastT = now

    if (this.keys.size > 0) {
      const forward = new T.Vector3()
      this.camera.getWorldDirection(forward)
      const right = new T.Vector3().crossVectors(forward, this.camera.up).normalize()
      const move = new T.Vector3()
      if (this.keys.has('w') || this.keys.has('arrowup')) move.add(forward)
      if (this.keys.has('s') || this.keys.has('arrowdown')) move.sub(forward)
      if (this.keys.has('d') || this.keys.has('arrowright')) move.add(right)
      if (this.keys.has('a') || this.keys.has('arrowleft')) move.sub(right)
      if (this.keys.has('e')) move.y += 1
      if (this.keys.has('q')) move.y -= 1
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(this.walkSpeed * dt)
        this.camera.position.add(move)
        this.controls.target.add(move)
        this.dirty = true
      }
    }

    const damping = this.controls.update()
    if (this.dirty || damping || this.turntableEnabled || this.keys.size > 0 || now < this.settleUntil) {
      this.dirty = false
      this.renderer.render(this.scene, this.camera)
      if (this.turntableEnabled || this.keys.size > 0 || now < this.settleUntil) {
        this.raf = requestAnimationFrame(this.tick)
      }
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.clearModel()
    this.roomEnvTex.dispose()
    this.dayEnvTex.dispose()
    this.nightEnvTex.dispose()
    this.pmrem.dispose()
    this.draco.dispose()
    this.controls.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
