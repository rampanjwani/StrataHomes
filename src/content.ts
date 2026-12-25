import { rooms } from './tour'
export interface StoryBeat {
  id: string
  range: [number, number]
  stepLabel: string
  title: string
  body: string
  jumpProgress: number
  align?: 'left' | 'right' | 'center'
}

export const BRAND = {
  name: 'Strata Homes',
  tagline: 'From ground to home',
  note: 'Interactive architectural study — fictional builder demonstration',
}

const build: [string, number, number, string, string, string][] = [
  [
    'arrival',
    0,
    0,
    'American House  /  Lot 07',
    'From the shore to your front door.',
    'Follow a coastal home from the first survey to an evening inside.',
  ],
  [
    'cut',
    0.09,
    0.167,
    'Groundwork',
    'Carving the site',
    'We lift the turf and set aside the soil as the footprint takes shape.',
  ],
  [
    'footings',
    0.2,
    0.238,
    'Footings',
    'A firm perimeter',
    'Concrete footings trace the exterior walls and support the rooms within.',
  ],
  [
    'pour',
    0.253,
    0.28,
    'Concrete',
    'One continuous slab',
    'The pour moves across the site, forming a level base for the timber floor.',
  ],
  [
    'floor',
    0.299,
    0.321,
    'Flooring',
    'A level floor',
    'A raised brick base carries the oak floor and the garage slab.',
  ],
  [
    'frame',
    0.329,
    0.393,
    'Framing',
    'The timber frame',
    'Posts rise in sequence. Beams span the rooms and support the roof.',
  ],
  [
    'walls',
    0.412,
    0.459,
    'Enclosure',
    'Rooms take shape',
    'Timber siding and trim wrap the frame, leaving openings for daylight.',
  ],
  [
    'roof',
    0.478,
    0.502,
    'Roofing',
    'Under one roof',
    'The pitched roof extends over the recessed porch and garage.',
  ],
  [
    'finish',
    0.524,
    0.554,
    'Exterior finish',
    'A change of tone',
    'A warm finish moves across the facade, revealing the painted timber siding.',
  ],
  [
    'windows',
    0.58,
    0.606,
    'Glazing',
    'Framing the view',
    'Glass and joinery complete the openings before the evening lights come on.',
  ],
  [
    'evening',
    0.625,
    0.68,
    'Evening Reveal',
    'At last light',
    'The porch lights come on. Follow the front path for a seven-stop tour.',
  ],
]
const chapters: [string, number, number, string, string, string][] = [
  ...build,
  ...rooms.map((r, i): [string, number, number, string, string, string] => [
    r.id,
    r.start,
    r.id === 'porch' ? 0.934 : r.id === 'suite' ? 0.894 : r.start + 0.016,
    'Home tour  /  ' + (i + 1) + ' of 7',
    r.title,
    r.body,
  ]),
  [
    'closing',
    0.944,
    0.995,
    'Coastal living',
    'A home after dark',
    'Warm windows face the bay as the light leaves the water. Scroll on to tell us about your project.',
  ],
]
export const STORY_BEATS: StoryBeat[] = chapters.map(([id, start, jumpProgress, label, title, body], i) => ({
  id,
  range: [start, chapters[i + 1]?.[1] ?? 1],
  jumpProgress,
  stepLabel: String(i + 1).padStart(2, '0') + ' · ' + label,
  title,
  body,
}))

export const ASSET_CREDITS = [
  {
    item: 'American House',
    creator: 'AleixoAlonso',
    source: 'https://sketchfab.com/3d-models/american-house-798ffaeadacf4e08a2665785422fb45d',
    license: 'Creative Commons Attribution 4.0',
    status: 'Staged shell, animated doors, adapted materials and compressed textures.',
  },
  {
    item: 'Modern Modular House 15',
    creator: 'TurboSquid · model 2530005',
    source:
      'https://www.turbosquid.com/3d-models/2026-modern-modular-house-15-for-blender-eevee-and-cycles-3d-2530005',
    license: 'TurboSquid asset license',
    status: 'Selected furnishings, lighting and landscape details adapted to this floor plan.',
  },
  {
    item: 'Kloofendal 48d Partly Cloudy · Pure Sky',
    creator: 'Poly Haven',
    source: 'https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky',
    license: 'CC0',
    status: 'Environment lighting, background and sea reflections.',
  },
  ...[
    ['rough_linen', 'Rough Linen', 'colormass and Rico Cilliers'],
    ['oak_veneer_01', 'Oak Veneer 01', 'Jenelle van Heerden'],
    ['herringbone_parquet', 'Herringbone Parquet', 'Sergej Majboroda and Jenelle van Heerden'],
    ['white_plaster_02', 'White Plaster 02', 'Rob Tuytel'],
    ['marble_01', 'Marble 01', 'Rob Tuytel'],
    ['grass_ground', 'Grass Ground', 'Charlotte Baglioni'],
    ['dirt', 'Dirt', 'Charlotte Baglioni'],
    ['coast_sand_01', 'Coast Sand 01', 'Rob Tuytel'],
    ['pine_bark', 'Pine Bark', 'Dimitrios Savva'],
    ['island_tree_02', 'Island Tree 02 · leaf atlas', 'Rob Tuytel and Rico Cilliers'],
  ].map(([slug, item, creator]) => ({
    item,
    creator,
    source: 'https://polyhaven.com/a/' + slug,
    license: 'Poly Haven · CC0',
    status: 'Locally optimized texture maps',
  })),
  {
    item: 'Coastal landscape, excavation and structural staging',
    creator: 'Generated procedurally in-repo (src/scene.ts & src/parts.ts)',
    source: 'Local workspace',
    license: 'Project original',
    status: 'Terrain, shoreline, vegetation geometry, concrete pour and timber frame',
  },
  {
    item: 'Typography — Manrope & Newsreader',
    creator: 'Fontsource Variable packages',
    source: 'https://fontsource.org',
    license: 'SIL Open Font License 1.1',
    status: 'Bundled locally via npm',
  },
]
