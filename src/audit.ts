import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const host = document.getElementById('canvas-host')!
const statsEl = document.getElementById('stats')!

const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
host.appendChild(renderer.domElement)

const scene = new T.Scene()
scene.background = new T.Color('#dfe6ec')

const camera = new T.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 500)
const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true

const hemi = new T.HemisphereLight('#e4f0fb', '#7a6d5a', 1.15)
scene.add(hemi)
const sun = new T.DirectionalLight('#fff5e4', 2.0)
sun.position.set(18, 28, 20)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
scene.add(sun)
const fill = new T.DirectionalLight('#bdd2e8', 0.65)
fill.position.set(-18, 12, -16)
scene.add(fill)

const grid = new T.GridHelper(60, 60, '#9aa5ad', '#c5cdd4')
scene.add(grid)

const claddingMeshes: T.Mesh[] = []
const glassMeshes: T.Mesh[] = []
let modelCenter = new T.Vector3()
let modelSize = new T.Vector3(10, 10, 10)
let claddingHidden = false
let glassHidden = false

function setView(kind: 'front' | 'rear' | 'top' | 'low') {
  const maxD = Math.max(modelSize.x, modelSize.y, modelSize.z)
  const c = modelCenter
  if (kind === 'front') {
    camera.position.set(c.x + maxD * 0.9, c.y + maxD * 0.45, c.z + maxD * 0.95)
  } else if (kind === 'rear') {
    camera.position.set(c.x - maxD * 0.9, c.y + maxD * 0.45, c.z - maxD * 0.95)
  } else if (kind === 'top') {
    camera.position.set(c.x, c.y + maxD * 1.45, c.z + 0.01)
  } else {
    camera.position.set(c.x + maxD * 0.85, c.y + maxD * 0.14, c.z + maxD * 0.18)
  }
  controls.target.copy(c)
  controls.update()
}

declare global {
  interface Window {
    __auditViewer?: {
      ready: boolean
      setView: (kind: 'front' | 'rear' | 'top' | 'low') => void
      toggleCladding: () => boolean
      toggleGlass: () => boolean
      info: Record<string, unknown>
    }
  }
}

const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath('./draco/')
const loader = new GLTFLoader()
loader.setDRACOLoader(dracoLoader)
loader.load(
  import.meta.env.DEV && location.search.includes('original') ? './library/houses/american-house.glb' : './models/american-1024.glb',
  (gltf) => {
    const root = gltf.scene
    // Compute raw box
    const rawBox = new T.Box3().setFromObject(root)
    const rawSize = rawBox.getSize(new T.Vector3())
    const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z)

    // Normalize largest dimension to 20 units for clean inspection
    const scale = 20 / maxDim
    root.scale.setScalar(scale)
    root.updateMatrixWorld(true)

    const normBox = new T.Box3().setFromObject(root)
    const center = normBox.getCenter(new T.Vector3())
    root.position.set(-center.x, -normBox.min.y, -center.z)
    root.updateMatrixWorld(true)

    let meshes = 0
    let lines = 0
    let tris = 0
    const mats = new Set<T.Material>()
    const houseBox = new T.Box3()
    root.traverse((obj) => {
      if (obj instanceof T.LineSegments) {
        lines += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 2
        mats.add(obj.material)
      }
      if (obj instanceof T.Mesh) {
        meshes++
        obj.castShadow = true
        obj.material.toneMapped = false
        obj.receiveShadow = true
        const idx = obj.geometry.index
        tris += idx ? idx.count / 3 : (obj.geometry.attributes.position?.count ?? 0) / 3
        const m = obj.material as T.MeshStandardMaterial
        const name = m?.name || ''
        mats.add(m)
        if (/Wood058/i.test(name)) claddingMeshes.push(obj)
        if (/Window_Glass/i.test(name)) glassMeshes.push(obj)
        if (/RoofingTiles003|Wood058/i.test(name)) {
          houseBox.expandByObject(obj)
        }
      }
    })
    const targetBox = houseBox.isEmpty() ? normBox : houseBox
    modelCenter = targetBox.getCenter(new T.Vector3())
    modelSize = targetBox.getSize(new T.Vector3())
    root.position.x -= modelCenter.x
    root.position.z -= modelCenter.z
    root.updateMatrixWorld(true)
    const finalHouseBox = new T.Box3()
    root.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        const m = obj.material as T.MeshStandardMaterial
        if (/RoofingTiles003|Wood058/i.test(m?.name || '')) {
          finalHouseBox.expandByObject(obj)
        }
      }
    })
    modelCenter = finalHouseBox.getCenter(new T.Vector3())
    modelSize = finalHouseBox.getSize(new T.Vector3())
    // Re-zoom nicely: scale the house up slightly by framing closer
    scene.add(root)
    setView('front')

    const info = {
      rawSize: rawSize.toArray().map((n) => Number(n.toFixed(2))),
      normalizedSize: modelSize.toArray().map((n) => Number(n.toFixed(2))),
      scaleFactor: Number(scale.toFixed(5)),
      meshes,
      triangles: Math.round(tris),
      lines,
      materials: mats.size,
      claddingMeshCount: claddingMeshes.length,
      glassMeshCount: glassMeshes.length,
    }
    statsEl.textContent = JSON.stringify(info, null, 2)

    window.__auditViewer = {
      ready: true,
      setView,
      toggleCladding: () => {
        claddingHidden = !claddingHidden
        claddingMeshes.forEach((m) => (m.visible = !claddingHidden))
        return claddingHidden
      },
      toggleGlass: () => {
        glassHidden = !glassHidden
        glassMeshes.forEach((m) => (m.visible = !glassHidden))
        return glassHidden
      },
      info,
    }
  },
  undefined,
  (err) => {
    statsEl.textContent = `Load failed: ${String(err)}`
    console.error(err)
  },
)

document.getElementById('v-front')!.addEventListener('click', () => setView('front'))
document.getElementById('v-rear')!.addEventListener('click', () => setView('rear'))
document.getElementById('v-top')!.addEventListener('click', () => setView('top'))
document.getElementById('v-low')!.addEventListener('click', () => setView('low'))
document.getElementById('toggle-wall')!.addEventListener('click', () => {
  claddingHidden = !claddingHidden
  claddingMeshes.forEach((m) => (m.visible = !claddingHidden))
})
document.getElementById('toggle-glass')!.addEventListener('click', () => {
  glassHidden = !glassHidden
  glassMeshes.forEach((m) => (m.visible = !glassHidden))
})

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

function animate() {
  requestAnimationFrame(animate)
  controls.update()
  renderer.render(scene, camera)
}
animate()
