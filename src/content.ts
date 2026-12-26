export const rooms: [string, number, number, string, string][] = [
  [
    'entry',
    0.71,
    0.726,
    'The front porch',
    'We pair the front door finish with the porch lighting so the handle and threshold are easy to see after dark.',
  ],
  [
    'hall',
    0.742,
    0.748,
    'The entrance hall',
    'From the front door you can see through to the dining area. The bedrooms sit off this main route for privacy.',
  ],
  [
    'living',
    0.788,
    0.81,
    'Open-plan living',
    'The sofa faces the dining area. There’s room to walk from the kitchen island to the deck without crossing the seating area.',
  ],
  [
    'laundry',
    0.824,
    0.83,
    'A compact laundry',
    'Placing the washer and dryer side by side leaves room for a folding counter. Overhead cabinets keep supplies close at hand.',
  ],
  [
    'primary',
    0.834,
    0.8378,
    'The main bedroom',
    'Pendant lights free up the bedside tables. Curtains soften the daylight and give the room privacy at night.',
  ],
  [
    'porch',
    0.926,
    0.934,
    'Outdoor dining',
    'The deck sits just outside the dining area, so it’s a short walk from the kitchen when you eat outdoors.',
  ],
]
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
}

const build: [string, number, number, string, string, string][] = [
  [
    'arrival',
    0,
    0,
    'Site planning',
    'A home for this plot',
    'At Strata Homes, we plan, build and furnish homes. Explore how the waterfront view, neighbouring houses and garden shaped this design.',
  ],
  [
    'cut',
    0.09,
    0.167,
    'Site planning',
    'Room for a garden',
    'We set the house back from the road, leaving space for a front path and a garden between the deck and the water.',
  ],
  [
    'footings',
    0.2,
    0.238,
    'Construction',
    'The foundations',
    'The footing lines show where the walls will stand. This is where you can see how much of the plot the house will occupy.',
  ],
  [
    'pour',
    0.253,
    0.28,
    'Construction',
    'The concrete slab',
    'We plan drainage and service connections around the kitchen and bathrooms before the concrete goes in.',
  ],
  [
    'floor',
    0.299,
    0.321,
    'Construction',
    'Floor levels',
    'We coordinate the floor height with the porch steps, garage and rear deck so you know where each change in level will be.',
  ],
  [
    'frame',
    0.329,
    0.393,
    'Construction',
    'Space to gather',
    'The timber frame spans the central living area, keeping the kitchen, dining table and sofa in one open space.',
  ],
  [
    'walls',
    0.412,
    0.459,
    'Construction',
    'Light and privacy',
    'Window placement matters on a narrow plot. We consider what you’ll see from inside and what neighbours can see from next door.',
  ],
  [
    'roof',
    0.478,
    0.502,
    'Construction',
    'Shelter at the door',
    'The roof extends over the porch. You can step out of the rain before you open the front door.',
  ],
  [
    'finish',
    0.524,
    0.554,
    'Construction',
    'Exterior finishes',
    'We compare siding, trim and roof samples in daylight so you can see how the colours work together.',
  ],
  [
    'windows',
    0.58,
    0.606,
    'Construction',
    'Views through the house',
    'The hall and dining area line up with the garden doors, giving you a glimpse of the water as you walk in.',
  ],
  [
    'evening',
    0.625,
    0.68,
    'Site planning',
    'The garden path',
    'The path leads visitors to the porch while the driveway serves the garage. Planting gives the two routes a soft edge.',
  ],
]
const chapters: [string, number, number, string, string, string][] = [
  ...build,
  ...rooms.map(([id, start, peak, title, body]): [string, number, number, string, string, string] => [
    id,
    start,
    peak,
    id === 'porch' ? 'Outdoor living' : 'Interiors',
    title,
    body,
  ]),
  [
    'closing',
    0.944,
    0.995,
    'Finished home',
    'Your project',
    'What would you keep or change for your own home? Tell us about your plot, your plans or a room you’d like to rethink.',
  ],
]
export const STORY_BEATS: StoryBeat[] = chapters.map(([id, start, jumpProgress, label, title, body], i) => ({
  id,
  range: [start, chapters[i + 1]?.[1] ?? 1],
  jumpProgress,
  stepLabel: label,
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
    status: 'Furnishings, trees, shrubs, grass, street lamps and surface maps adapted for the walkthrough.',
  },
  {
    item: 'Kloofendal 48d Partly Cloudy · Pure Sky',
    creator: 'Poly Haven',
    source: 'https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky',
    license: 'CC0',
    status: 'Environment lighting, background and sea reflections.',
  },
  {
    item: 'Seating, coffee table, side tables and nightstands',
    creator: 'Poly Haven',
    source: 'https://polyhaven.com/models/furniture',
    license: 'Poly Haven · CC0',
    status: 'Six furniture models adapted for the main house.',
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
