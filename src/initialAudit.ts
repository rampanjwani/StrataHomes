import type { HouseAudit } from './house'
export const emptyAudit: HouseAudit = {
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
  notes: [
    'American House shell and kitchen. Furniture from Poly Haven and Modern Modular House 15. Modular landscaping, lighting and surface maps.',
  ],
}
