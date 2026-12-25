export interface HouseEntry {
  number: number
  slug: string
  name: string
  author: string
  platform: string
  license: string
  sourceUrl: string
  localFiles: string
  notes: string
  defaultLighting: 'original' | 'daylight' | 'evening' | 'studio'
  cameraMode: 'original' | 'exterior' | 'interior'
}

export interface ExportHouseStats {
  meshes: number
  triangles: number
  materials: number
  images: number
  lights: { name: string; type: string; energy: number; color: number[] }[]
  cameras: string[]
  worldBg: [number, number, number]
  blenderSize: [number, number, number]
  glbBytes: number
  vrayWired?: number
  convertedMaterials?: number
}

export interface FurnitureEntry {
  id: string
  name: string
  sourceUrl: string
  resolution: string
  localPath: string
  glbPath: string
  glbBytes: number
  meshes: number
  triangles: number
  materials: number
  images: number
  size: [number, number, number]
}

export const HOUSES: HouseEntry[] = [
  {
    number: 1,
    slug: 'modern-modular-house-15',
    name: 'Modern Modular House 15',
    author: 'Denniswoo1993',
    platform: 'TurboSquid',
    license: 'TurboSquid 3D Model License',
    sourceUrl:
      'https://www.turbosquid.com/3d-models/2026-modern-modular-house-15-for-blender-eevee-and-cycles-3d-2530005',
    localFiles:
      'originals/candidates/Modern_Modular_house_15_BLENDER.zip & originals/candidates/Modern_Modular_house_15_EXPORTS.zip',
    notes:
      'Full Blender Eevee/Cycles residential scene including 54 architectural lights, original camera, exterior garden/street context, and 2K PBR maps.',
    defaultLighting: 'original',
    cameraMode: 'original',
  },
  {
    number: 2,
    slug: 'house-fully-furnished',
    name: 'House Fully Furnished',
    author: 'Pasha',
    platform: 'Sketchfab',
    license: 'CC BY 4.0',
    sourceUrl: 'https://sketchfab.com/3d-models/house-fully-furnished-5b181524700140999d805603f7843373',
    localFiles: 'originals/house_fully_furnished.glb & originals/house-fully-furnished.zip',
    notes:
      'Two-storey furnished house with pitched roof, glazing, porch, exterior landscaping, and all 51 original textures preserved.',
    defaultLighting: 'daylight',
    cameraMode: 'exterior',
  },
  {
    number: 3,
    slug: 'american-house',
    name: 'American House',
    author: 'AleixoAlonso',
    platform: 'Sketchfab',
    license: 'CC BY 4.0',
    sourceUrl: 'https://sketchfab.com/3d-models/american-house-798ffaeadacf4e08a2665785422fb45d',
    localFiles: 'originals/candidates/american_house.glb & originals/candidates/american-house.zip',
    notes:
      'American timber-and-brick suburban residence with interior kitchen appliances, cabinetry, PBR roughness/normal/AO maps, and transparent glazing.',
    defaultLighting: 'daylight',
    cameraMode: 'exterior',
  },
  {
    number: 4,
    slug: 'realistic-house-with-interior',
    name: 'Realistic House with Interior',
    author: 'Blender Studio™',
    platform: 'Sketchfab',
    license: 'CC BY 4.0',
    sourceUrl: 'https://sketchfab.com/3d-models/realistic-house-with-interior-c57c2019e5c84e1a8cd0c37c5b87b7ec',
    localFiles: 'originals/candidates/realistic-house-with-interior.zip',
    notes:
      'Stucco, brick, and oak-floored two-level house shell with interior room divisions and 2K concrete/wood/brick PBR textures.',
    defaultLighting: 'daylight',
    cameraMode: 'exterior',
  },
  {
    number: 5,
    slug: 'mansion-with-full-interior',
    name: 'Mansion with Full Interior',
    author: 'starwars123',
    platform: 'Sketchfab',
    license: 'CC BY 4.0',
    sourceUrl: 'https://sketchfab.com/3d-models/mansion-with-full-interior-7fa3c502a19f426f828a7b43295ccf66',
    localFiles: 'originals/candidates/Mansion with full interior.glb & originals/candidates/mansion-with-full-interior.zip',
    notes:
      'Multi-wing mansion preserving all 238 meshes, 75 materials, stone/marble finishes, and furnished interior layout.',
    defaultLighting: 'daylight',
    cameraMode: 'exterior',
  },
  {
    number: 6,
    slug: 'modern-apartment-interior',
    name: 'Modern Apartment Interior',
    author: 'Katydid',
    platform: 'Sketchfab',
    license: 'CC BY 4.0',
    sourceUrl: 'https://sketchfab.com/3d-models/modern-apartment-interior-400c9069181a4342a7142433dfa3466e',
    localFiles: 'originals/candidates/modern-apartment-interior.zip',
    notes:
      'Detailed COLLADA/SketchUp apartment interior converted cleanly to PBR standard materials with all 42 textures and interior furnishings intact.',
    defaultLighting: 'daylight',
    cameraMode: 'interior',
  },
  {
    number: 7,
    slug: '3d-floor-plan-apartment-flat',
    name: '3D Floor Plan Apartment Flat',
    author: 'CGTrader Author',
    platform: 'CGTrader',
    license: 'CGTrader Free License',
    sourceUrl: 'https://www.cgtrader.com/free-3d-models/interior/house-interior/3d-floor-plan-apartment',
    localFiles:
      'originals/candidates/apartment_3d_floor_plan.blend & originals/candidates/3D_floor_plan_apartment_flat_TEXTURES.rar',
    notes:
      'Cutaway furnished apartment floor plan relinked against all extracted RAR textures with legacy Cycles shaders converted to PBR + overhead architectural camera.',
    defaultLighting: 'daylight',
    cameraMode: 'original',
  },
]

export const POLYHAVEN_COLLECTION = {
  name: 'Poly Haven Furniture',
  count: 85,
  license: 'CC0 1.0 Public Domain',
  sourceUrl: 'https://polyhaven.com/models/furniture',
  localRoot: 'originals/candidates/Poly Haven/',
  inventoryCsv: 'originals/candidates/Poly Haven inventory.csv',
}

export function categorizeFurniture(id: string): string {
  const s = id.toLowerCase()
  if (s.startsWith('chinese_')) return 'Chinese Collection'
  if (s.includes('chair') || s.includes('stool') || s.includes('sofa') || s.includes('ottoman') || s.includes('bench') || s.includes('bed'))
    return 'Seating & Beds'
  if (s.includes('table') || s.includes('desk') || s.includes('console') || s.includes('cart'))
    return 'Tables & Desks'
  if (s.includes('cabinet') || s.includes('shelf') || s.includes('shelves') || s.includes('drawer') || s.includes('commode') || s.includes('nightstand') || s.includes('rack'))
    return 'Storage & Cabinets'
  return 'Decor & Misc'
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '—'
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(2)} MB`
  return `${Math.round(bytes / 1024)} KB`
}
