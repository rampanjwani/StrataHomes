import * as T from 'three'
import { box, cyl, group, mesh, seeded, texture } from './parts'

export interface HouseAudit {
  modelName: string
  sourceStatus: 'temporary-placeholder' | 'american-glb'
  meshes: number
  triangles: number
  materials: number
  footprint: { width: number; depth: number }
  floorHeights: { ground: number; upper: number; roof: number; parapet: number }
  entranceClearance: { width: number; height: number; position: [number, number, number] }
  separableGroups: string[]
  testWallName: string
  notes: string[]
}

export interface VillaRig {
  root: T.Group
  foundationGroup: T.Group
  concretePour: T.Mesh
  groundFloorSlab: T.Group
  columnsGroup: T.Group
  beamsGroup: T.Group
  upperSlabGroup: T.Group
  stairsGroup: T.Group
  interiorWallsGroup: T.Group
  exteriorWallsGroup: T.Group
  roofGroup: T.Group
  windowsGroup: T.Group
  doorsGroup: T.Group
  leftDoorPivot: T.Group
  rightDoorPivot: T.Group
  furnishingsGroup: T.Group
  lightsGroup: T.Group
  exteriorPaintMaterial: T.MeshStandardMaterial
  interiorLights: T.PointLight[]
  emissiveMaterials: T.MeshStandardMaterial[]
  testWallMesh: T.Mesh
  audit: HouseAudit
  setTestWallHidden: (hidden: boolean) => void
  setPaintProgress: (t: number) => void
}

const RAW_PLASTER = new T.Color('#c8c1b4')
const FINAL_PAINT = new T.Color('#f4efe6')

export function createTemporaryVilla(): VillaRig {
  const root = new T.Group()
  root.name = 'temporary_modern_villa'

  const oakTex = texture('oak')
  const stoneTex = texture('stone')

  // Distinct materials: exterior paint material is NEVER shared with trim, glass, interior, or ground.
  const exteriorPaintMaterial = new T.MeshStandardMaterial({
    color: RAW_PLASTER.clone(),
    roughness: 0.78,
    metalness: 0.02,
  })
  exteriorPaintMaterial.name = 'mat_exterior_wall_paint'

  const interiorWallMat = new T.MeshStandardMaterial({
    color: '#efeae1',
    roughness: 0.85,
  })
  const concreteMat = new T.MeshStandardMaterial({
    color: '#9f9b93',
    map: stoneTex,
    roughness: 0.9,
  })
  const wetConcreteMat = new T.MeshStandardMaterial({
    color: '#7d7a74',
    roughness: 0.38,
    metalness: 0.05,
  })
  const darkSteelMat = new T.MeshStandardMaterial({
    color: '#2d3136',
    roughness: 0.42,
    metalness: 0.55,
  })
  const oakMat = new T.MeshStandardMaterial({
    color: '#b89469',
    map: oakTex,
    roughness: 0.62,
  })
  const darkOakMat = new T.MeshStandardMaterial({
    color: '#6d5136',
    map: oakTex,
    roughness: 0.58,
  })
  const stoneCounterMat = new T.MeshStandardMaterial({
    color: '#dedad2',
    roughness: 0.32,
  })
  const glassMat = new T.MeshPhysicalMaterial({
    color: '#c9dfeb',
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.45,
    transparent: true,
    opacity: 0.46,
    ior: 1.48,
    depthWrite: false,
  })
  const warmFabricMat = new T.MeshStandardMaterial({
    color: '#d8cfc2',
    roughness: 0.92,
  })
  const sageFabricMat = new T.MeshStandardMaterial({
    color: '#7a8a79',
    roughness: 0.9,
  })
  const terracottaMat = new T.MeshStandardMaterial({
    color: '#b47452',
    roughness: 0.86,
  })
  const tileMat = new T.MeshStandardMaterial({
    color: '#cfd0cc',
    map: stoneTex,
    roughness: 0.45,
  })
  const lampEmissive = new T.MeshStandardMaterial({
    color: '#fff1d6',
    emissive: new T.Color('#ffcf86'),
    emissiveIntensity: 0,
    roughness: 0.3,
  })
  const emissiveMaterials = [lampEmissive]

  const W = 10.4 // x: -5.2 .. 5.2
  const D = 7.6 // z: -3.8 .. 3.8
  const wallT = 0.24
  const groundY = 0.25
  const upperY = 3.53
  const roofY = 6.61
  const parapetTop = 7.15

  // 1. Foundation & concrete pour
  const foundationGroup = group(root)
  foundationGroup.name = 'stage_foundation'
  // Perimeter footings
  box(foundationGroup, concreteMat, 0, -0.46, 3.65, W + 0.5, 0.48, 0.7)
  box(foundationGroup, concreteMat, 0, -0.46, -3.65, W + 0.5, 0.48, 0.7)
  box(foundationGroup, concreteMat, -5.05, -0.46, 0, 0.7, 0.48, D - 0.6)
  box(foundationGroup, concreteMat, 5.05, -0.46, 0, 0.7, 0.48, D - 0.6)
  // Central grade beam
  box(foundationGroup, concreteMat, 0, -0.46, 0, 0.6, 0.48, D - 0.6)
  // Corner plinth pads
  for (const sx of [-4.8, 0, 4.8]) {
    for (const sz of [-3.4, 3.4]) {
      box(foundationGroup, concreteMat, sx, -0.18, sz, 0.9, 0.36, 0.9)
    }
  }

  const concretePour = box(root, wetConcreteMat, 0, -0.11, 0, W + 0.2, 0.24, D + 0.2)
  concretePour.name = 'stage_concrete_pour'

  const groundFloorSlab = group(root)
  groundFloorSlab.name = 'stage_ground_floor'
  box(groundFloorSlab, concreteMat, 0, 0.11, 0, W + 0.18, 0.22, D + 0.18)
  // Interior oak flooring finish
  box(groundFloorSlab, oakMat, 0, groundY - 0.015, 0, W - 0.3, 0.04, D - 0.3)
  // Front entry step
  box(groundFloorSlab, concreteMat, 0, 0.09, 4.25, 3.1, 0.18, 0.9)
  box(groundFloorSlab, oakMat, 0, 0.19, 4.25, 2.9, 0.04, 0.8)

  // 2. Structural columns & beams
  const columnsGroup = group(root)
  columnsGroup.name = 'stage_columns'
  const colPositions: [number, number][] = [
    [-4.95, -3.55],
    [-1.6, -3.55],
    [1.6, -3.55],
    [4.95, -3.55],
    [-4.95, 0.0],
    [4.95, 0.0],
    [-4.95, 3.55],
    [-1.25, 3.55],
    [1.25, 3.55],
    [4.95, 3.55],
  ]
  for (const [cx, cz] of colPositions) {
    box(columnsGroup, darkSteelMat, cx, (groundY + roofY - 0.28) / 2, cz, 0.22, roofY - 0.28 - groundY, 0.22)
  }

  const beamsGroup = group(root)
  beamsGroup.name = 'stage_beams'
  // Mid-level perimeter beams
  box(beamsGroup, darkSteelMat, 0, upperY - 0.2, 3.55, W, 0.2, 0.22)
  box(beamsGroup, darkSteelMat, 0, upperY - 0.2, -3.55, W, 0.2, 0.22)
  box(beamsGroup, darkSteelMat, -4.95, upperY - 0.2, 0, 0.22, 0.2, D)
  box(beamsGroup, darkSteelMat, 4.95, upperY - 0.2, 0, 0.22, 0.2, D)
  // Roof-level perimeter beams
  box(beamsGroup, darkSteelMat, 0, roofY - 0.2, 3.55, W, 0.2, 0.22)
  box(beamsGroup, darkSteelMat, 0, roofY - 0.2, -3.55, W, 0.2, 0.22)
  box(beamsGroup, darkSteelMat, -4.95, roofY - 0.2, 0, 0.22, 0.2, D)
  box(beamsGroup, darkSteelMat, 4.95, roofY - 0.2, 0, 0.22, 0.2, D)

  // 3. Upper floor slab (with double-height living void and stair void)
  const upperSlabGroup = group(root)
  upperSlabGroup.name = 'stage_upper_slab'
  const uH = 0.28
  const uMid = upperY - uH / 2
  // Back landing (full width, z: -3.7 .. -2.5)
  box(upperSlabGroup, concreteMat, 0, uMid, -3.1, W - 0.1, uH, 1.2)
  // Bedroom wing (x: -3.4 .. 0.6, z: -2.5 .. 3.7)
  box(upperSlabGroup, concreteMat, -1.4, uMid, 0.6, 4.0, uH, 6.2)
  box(upperSlabGroup, oakMat, -1.4, upperY - 0.015, 0.6, 3.9, 0.04, 6.1)
  // Bathroom wing (x: 0.6 .. 5.05, z: -2.5 .. 0.2)
  box(upperSlabGroup, concreteMat, 2.82, uMid, -1.15, 4.45, uH, 2.7)
  box(upperSlabGroup, tileMat, 2.82, upperY - 0.015, -1.15, 4.35, 0.04, 2.6)
  // Landing oak finish
  box(upperSlabGroup, oakMat, -2.0, upperY - 0.015, -3.1, 6.0, 0.04, 1.1)
  // Glass balustrade overlooking double-height living room
  box(upperSlabGroup, darkSteelMat, 0.58, upperY + 0.92, 1.9, 0.06, 0.06, 3.4)
  box(upperSlabGroup, glassMat, 0.58, upperY + 0.48, 1.9, 0.04, 0.88, 3.35)
  // Balustrade along stair void edge
  box(upperSlabGroup, darkSteelMat, -3.38, upperY + 0.92, 0.3, 0.06, 0.06, 4.2)
  box(upperSlabGroup, glassMat, -3.38, upperY + 0.48, 0.3, 0.04, 0.88, 4.1)

  // 4. Staircase (along -X side, rising from z = +2.4 at y=0.25 to z = -2.5 at y=3.53)
  const stairsGroup = group(root)
  stairsGroup.name = 'stage_stairs'
  const steps = 14
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1)
    const sy = groundY + (upperY - groundY) * ((i + 1) / steps)
    const sz = 2.25 - t * 4.55
    box(stairsGroup, oakMat, -4.15, sy - 0.05, sz, 1.25, 0.08, 0.36)
  }
  // Angled steel stringers
  const stringerLen = Math.hypot(4.55, upperY - groundY)
  const stringerAngle = Math.atan2(upperY - groundY, 4.55)
  for (const sx of [-4.68, -3.62]) {
    const st = box(stairsGroup, darkSteelMat, sx, (groundY + upperY) / 2 - 0.12, -0.05, 0.08, 0.16, stringerLen)
    st.rotation.x = stringerAngle
  }

  // 5. Interior partition walls (NOT using exteriorPaintMaterial)
  const interiorWallsGroup = group(root)
  interiorWallsGroup.name = 'stage_interior_walls'
  // Bathroom wall separating bedroom from bathroom (x = 0.6, leaving door gap z = -2.2..-1.1)
  box(interiorWallsGroup, interiorWallMat, 0.6, upperY + 1.4, -0.45, 0.14, 2.8, 1.35)
  box(interiorWallsGroup, interiorWallMat, 0.6, upperY + 2.45, -1.65, 0.14, 0.7, 1.1)
  // Bathroom south wall overlooking living room
  box(interiorWallsGroup, interiorWallMat, 2.8, upperY + 1.4, 0.2, 4.35, 2.8, 0.14)
  // Ground floor subtle kitchen half-wall / pantry divider
  box(interiorWallsGroup, interiorWallMat, 0.2, groundY + 1.45, -2.55, 0.18, 2.9, 2.0)

  // 6. Exterior walls (ALL use exteriorPaintMaterial exclusively!)
  const exteriorWallsGroup = group(root)
  exteriorWallsGroup.name = 'stage_exterior_walls'
  const hFull = roofY - groundY
  const yFullMid = groundY + hFull / 2
  const gWallH = upperY - 0.28 - groundY
  const gWallMid = groundY + gWallH / 2
  const uWallH = roofY - 0.28 - upperY
  const uWallMid = upperY + uWallH / 2

  // Front wall (+Z = 3.74), entrance doorway x ∈ [-1.1, 1.1], y ∈ [0.25, 2.85]
  // Left lower front pier (THIS is the Phase 1 reversible test wall!)
  const testWallMesh = box(exteriorWallsGroup, exteriorPaintMaterial, -3.15, gWallMid, 3.74, 4.1, gWallH, wallT)
  testWallMesh.name = 'test_wall_front_left'
  // Right lower front pier (window opening framed beside it)
  box(exteriorWallsGroup, exteriorPaintMaterial, 4.55, gWallMid, 3.74, 1.3, gWallH, wallT)
  // Header above front entrance door
  box(exteriorWallsGroup, exteriorPaintMaterial, 0, upperY - 0.42, 3.74, 2.2, 0.42, wallT)
  // Upper front left solid wing next to panoramic bedroom window
  box(exteriorWallsGroup, exteriorPaintMaterial, -4.3, uWallMid, 3.74, 1.8, uWallH, wallT)
  // Upper front right pillar framing double-height glazing
  box(exteriorWallsGroup, exteriorPaintMaterial, 4.75, uWallMid, 3.74, 0.9, uWallH, wallT)
  // Mid fascia band across front
  box(exteriorWallsGroup, exteriorPaintMaterial, 0, upperY - 0.14, 3.74, W + 0.12, 0.28, wallT + 0.04)

  // Back wall (-Z = -3.74) with architectural window openings
  box(exteriorWallsGroup, exteriorPaintMaterial, -3.2, yFullMid, -3.74, 4.0, hFull, wallT)
  box(exteriorWallsGroup, exteriorPaintMaterial, 3.6, yFullMid, -3.74, 3.2, hFull, wallT)
  box(exteriorWallsGroup, exteriorPaintMaterial, 0.4, upperY - 0.14, -3.74, 3.2, 0.28, wallT)
  box(exteriorWallsGroup, exteriorPaintMaterial, 0.4, groundY + 0.45, -3.74, 3.2, 0.9, wallT)

  // Left wall (-X = -5.14)
  box(exteriorWallsGroup, exteriorPaintMaterial, -5.14, yFullMid, -2.1, wallT, hFull, 3.4)
  box(exteriorWallsGroup, exteriorPaintMaterial, -5.14, gWallMid, 1.7, wallT, gWallH, 4.2)
  box(exteriorWallsGroup, exteriorPaintMaterial, -5.14, upperY + 0.45, 1.7, wallT, 0.9, 4.2)
  box(exteriorWallsGroup, exteriorPaintMaterial, -5.14, upperY - 0.14, 0, wallT + 0.04, 0.28, D + 0.12)

  // Right wall (+X = 5.14)
  box(exteriorWallsGroup, exteriorPaintMaterial, 5.14, yFullMid, -2.2, wallT, hFull, 3.2)
  box(exteriorWallsGroup, exteriorPaintMaterial, 5.14, yFullMid, 3.05, wallT, hFull, 1.5)
  box(exteriorWallsGroup, exteriorPaintMaterial, 5.14, upperY - 0.14, 0.85, wallT + 0.04, 0.28, 3.0)

  // 7. Roof slab, parapet, and pergola
  const roofGroup = group(root)
  roofGroup.name = 'stage_roof'
  box(roofGroup, concreteMat, 0, roofY - 0.14, 0, W + 0.7, 0.28, D + 0.7)
  // Terrace deck tiles
  box(roofGroup, oakMat, 0, roofY + 0.02, 0, W - 0.4, 0.05, D - 0.4)
  // Parapet walls (low crisp frame)
  const pH = parapetTop - roofY
  const pMid = roofY + pH / 2
  box(roofGroup, exteriorPaintMaterial, 0, pMid, 3.85, W + 0.65, pH, 0.22)
  box(roofGroup, exteriorPaintMaterial, 0, pMid, -3.85, W + 0.65, pH, 0.22)
  box(roofGroup, exteriorPaintMaterial, -5.35, pMid, 0, 0.22, pH, D + 0.45)
  box(roofGroup, exteriorPaintMaterial, 5.35, pMid, 0, 0.22, pH, D + 0.45)
  // Pergola frame on rooftop
  for (const px of [-3.4, 0.6]) {
    for (const pz of [-2.8, 0.8]) {
      box(roofGroup, darkSteelMat, px, roofY + 1.15, pz, 0.12, 2.3, 0.12)
    }
  }
  box(roofGroup, darkSteelMat, -1.4, roofY + 2.32, -2.8, 4.3, 0.12, 0.14)
  box(roofGroup, darkSteelMat, -1.4, roofY + 2.32, 0.8, 4.3, 0.12, 0.14)
  for (let i = 0; i < 8; i++) {
    box(roofGroup, darkOakMat, -1.4, roofY + 2.35, -2.55 + i * 0.45, 4.2, 0.06, 0.1)
  }

  // 8. Windows & frames (separate from exterior walls so they install AFTER paint!)
  const windowsGroup = group(root)
  windowsGroup.name = 'stage_windows'
  const addWindow = (x: number, y: number, z: number, w: number, h: number, d: number, rotY = 0) => {
    const wg = group(windowsGroup, x, y, z)
    wg.rotation.y = rotY
    box(wg, glassMat, 0, 0, 0, w, h, d)
    // Slim perimeter frame
    box(wg, darkSteelMat, 0, h / 2, 0, w + 0.06, 0.06, d + 0.06)
    box(wg, darkSteelMat, 0, -h / 2, 0, w + 0.06, 0.06, d + 0.06)
    box(wg, darkSteelMat, -w / 2, 0, 0, 0.06, h, d + 0.06)
    box(wg, darkSteelMat, w / 2, 0, 0, 0.06, h, d + 0.06)
  }
  // Double-height living room front panoramic window
  addWindow(2.55, groundY + (roofY - 0.28 - groundY) / 2, 3.68, 2.75, roofY - 0.34 - groundY, 0.08)
  // Upper bedroom front panoramic window
  addWindow(-1.45, uWallMid, 3.68, 3.9, uWallH - 0.08, 0.08)
  // Right living room side glazing
  addWindow(5.08, groundY + (roofY - 0.28 - groundY) / 2, 0.85, 2.85, roofY - 0.34 - groundY, 0.08, Math.PI / 2)
  // Back center window (kitchen & upper landing)
  addWindow(0.4, groundY + 1.9, -3.68, 3.15, 2.0, 0.08)
  addWindow(0.4, uWallMid, -3.68, 3.15, uWallH - 0.08, 0.08)
  // Left upper bedroom side window
  addWindow(-5.08, uWallMid + 0.45, 1.7, 4.1, uWallH - 0.98, 0.08, Math.PI / 2)

  // 9. Front double entrance doors (pivots open inward)
  const doorsGroup = group(root)
  doorsGroup.name = 'stage_doors'
  // Doorframe
  box(doorsGroup, darkSteelMat, -1.12, groundY + 1.3, 3.68, 0.08, 2.6, 0.28)
  box(doorsGroup, darkSteelMat, 1.12, groundY + 1.3, 3.68, 0.08, 2.6, 0.28)
  box(doorsGroup, darkSteelMat, 0, groundY + 2.62, 3.68, 2.32, 0.08, 0.28)

  const leftDoorPivot = group(doorsGroup, -1.08, groundY, 3.68)
  box(leftDoorPivot, darkOakMat, 0.53, 1.29, 0, 1.05, 2.55, 0.08)
  box(leftDoorPivot, glassMat, 0.65, 1.35, 0.01, 0.28, 1.75, 0.09)
  cyl(leftDoorPivot, darkSteelMat, 0.94, 1.15, 0.08, 0.025, 0.5)

  const rightDoorPivot = group(doorsGroup, 1.08, groundY, 3.68)
  box(rightDoorPivot, darkOakMat, -0.53, 1.29, 0, 1.05, 2.55, 0.08)
  box(rightDoorPivot, glassMat, -0.65, 1.35, 0.01, 0.28, 1.75, 0.09)
  cyl(rightDoorPivot, darkSteelMat, -0.94, 1.15, 0.08, 0.025, 0.5)

  // 10. Furnishings (hidden until house is enclosed)
  const furnishingsGroup = group(root)
  furnishingsGroup.name = 'stage_furnishings'

  // Living room rug, sofa, coffee table, accent chair
  box(furnishingsGroup, sageFabricMat, 2.4, groundY + 0.02, 1.4, 3.2, 0.03, 2.4)
  box(furnishingsGroup, warmFabricMat, 2.4, groundY + 0.26, 2.2, 2.6, 0.42, 0.85)
  box(furnishingsGroup, warmFabricMat, 2.4, groundY + 0.62, 2.52, 2.6, 0.45, 0.22)
  box(furnishingsGroup, oakMat, 2.4, groundY + 0.22, 1.15, 1.35, 0.34, 0.72)
  box(furnishingsGroup, terracottaMat, 3.7, groundY + 0.32, 1.2, 0.75, 0.5, 0.75)

  // Kitchen island, counter, stools & dining table
  box(furnishingsGroup, stoneCounterMat, 2.4, groundY + 0.48, -1.6, 2.6, 0.92, 1.0)
  box(furnishingsGroup, oakMat, 2.4, groundY + 0.95, -1.6, 2.7, 0.06, 1.1)
  box(furnishingsGroup, darkOakMat, 2.6, groundY + 0.48, -3.2, 3.8, 0.92, 0.68)
  box(furnishingsGroup, stoneCounterMat, 2.6, groundY + 0.95, -3.2, 3.9, 0.05, 0.72)
  for (const sx of [1.6, 2.4, 3.2]) {
    cyl(furnishingsGroup, darkSteelMat, sx, groundY + 0.34, -0.92, 0.04, 0.65)
    cyl(furnishingsGroup, darkOakMat, sx, groundY + 0.68, -0.92, 0.2, 0.06)
  }
  // Dining table
  box(furnishingsGroup, oakMat, -1.6, groundY + 0.74, -1.5, 1.9, 0.08, 0.95)
  for (const lx of [-2.35, -0.85]) {
    for (const lz of [-1.85, -1.15]) {
      box(furnishingsGroup, darkSteelMat, lx, groundY + 0.36, lz, 0.06, 0.72, 0.06)
    }
  }

  // Main bedroom (upper floor, x: -3.4 .. 0.6, z: -2.0 .. 3.6)
  box(furnishingsGroup, darkOakMat, -1.4, upperY + 0.22, 0.9, 2.1, 0.34, 2.2)
  box(furnishingsGroup, warmFabricMat, -1.4, upperY + 0.46, 0.9, 1.95, 0.28, 2.05)
  box(furnishingsGroup, sageFabricMat, -1.4, upperY + 0.62, 1.45, 1.97, 0.1, 1.0)
  box(furnishingsGroup, oakMat, -2.75, upperY + 0.24, 0.2, 0.52, 0.48, 0.48)
  box(furnishingsGroup, oakMat, -0.05, upperY + 0.24, 0.2, 0.52, 0.48, 0.48)

  // Bathroom (upper floor, x: 0.6 .. 4.9, z: -3.5 .. 0.2)
  box(furnishingsGroup, stoneCounterMat, 2.2, upperY + 0.44, -3.1, 1.6, 0.86, 0.6)
  box(furnishingsGroup, glassMat, 3.85, upperY + 1.15, -2.0, 0.05, 2.2, 1.5)
  box(furnishingsGroup, stoneCounterMat, 4.15, upperY + 0.32, -0.75, 1.45, 0.62, 0.82)

  // Rooftop lounge under pergola
  box(furnishingsGroup, warmFabricMat, -1.4, roofY + 0.26, -1.9, 2.8, 0.42, 0.9)
  box(furnishingsGroup, oakMat, -1.4, roofY + 0.2, -0.65, 1.3, 0.32, 0.68)
  // Planters on terrace
  const rng = seeded(11)
  for (const [px, pz] of [
    [-4.3, 2.8],
    [4.2, 2.8],
    [4.2, -2.8],
  ]) {
    box(furnishingsGroup, concreteMat, px, roofY + 0.3, pz, 0.95, 0.58, 0.95)
    for (let i = 0; i < 3; i++) {
      const s = 0.28 + rng() * 0.2
      const b = cyl(furnishingsGroup, '#4c6648', px + (rng() - 0.5) * 0.35, roofY + 0.72 + s * 0.2, pz + (rng() - 0.5) * 0.35, s, 0.55)
      b.scale.set(s, 0.48, s)
    }
  }

  // 11. Lights & glowing fixtures (evening reveal)
  const lightsGroup = group(root)
  lightsGroup.name = 'stage_lights'
  const lampSpots: [number, number, number, number][] = [
    [2.4, upperY + 2.6, 1.4, 24], // living room chandelier zone
    [2.4, groundY + 2.35, -1.6, 16], // kitchen island
    [-1.4, upperY + 2.35, 1.0, 14], // main bedroom
    [2.8, upperY + 2.35, -1.6, 12], // bathroom
    [-1.4, roofY + 2.15, -1.0, 14], // rooftop pergola
  ]
  const interiorLights: T.PointLight[] = []
  for (const [lx, ly, lz, dist] of lampSpots) {
    const fixture = cyl(lightsGroup, lampEmissive, lx, ly, lz, 0.28, 0.08)
    fixture.castShadow = false
    const pl = new T.PointLight('#ffd392', 0, dist, 1.6)
    pl.position.set(lx, ly - 0.25, lz)
    lightsGroup.add(pl)
    interiorLights.push(pl)
  }

  // Audit summary calculation
  let meshes = 0
  let triangles = 0
  const mats = new Set<T.Material>()
  root.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      meshes++
      const idx = obj.geometry.index
      triangles += idx ? idx.count / 3 : (obj.geometry.attributes.position?.count ?? 0) / 3
      if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m))
      else mats.add(obj.material)
    }
  })

  const audit: HouseAudit = {
    modelName: 'Temporary Architectural Villa (replaceable placeholder)',
    sourceStatus: 'temporary-placeholder',
    meshes,
    triangles: Math.round(triangles),
    materials: mats.size,
    footprint: { width: W, depth: D },
    floorHeights: { ground: groundY, upper: upperY, roof: roofY, parapet: parapetTop },
    entranceClearance: { width: 2.2, height: 2.6, position: [0, groundY, 3.68] },
    separableGroups: [
      'foundation',
      'concretePour',
      'groundFloorSlab',
      'columns',
      'beams',
      'upperSlab',
      'stairs',
      'interiorWalls',
      'exteriorWalls',
      'roof',
      'windows',
      'doors',
      'furnishings',
      'lights',
    ],
    testWallName: testWallMesh.name,
    notes: [
      'Procedural test rig, independent of the loaded house.',
      'Temporary villa validates every scroll beat, reversible wall hide/restore, entrance clearance, and 7-stop interior tour.',
      'Exterior paint material (mat_exterior_wall_paint) is strictly isolated from terrain, trim, glass, interior walls, and furnishings.',
    ],
  }

  return {
    root,
    foundationGroup,
    concretePour,
    groundFloorSlab,
    columnsGroup,
    beamsGroup,
    upperSlabGroup,
    stairsGroup,
    interiorWallsGroup,
    exteriorWallsGroup,
    roofGroup,
    windowsGroup,
    doorsGroup,
    leftDoorPivot,
    rightDoorPivot,
    furnishingsGroup,
    lightsGroup,
    exteriorPaintMaterial,
    interiorLights,
    emissiveMaterials,
    testWallMesh,
    audit,
    setTestWallHidden(hidden: boolean) {
      testWallMesh.visible = !hidden
    },
    setPaintProgress(t: number) {
      exteriorPaintMaterial.color.copy(RAW_PLASTER).lerp(FINAL_PAINT, t)
      exteriorPaintMaterial.roughness = T.MathUtils.lerp(0.86, 0.68, t)
    },
  }
}
