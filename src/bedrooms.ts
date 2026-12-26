import { paintCanvas, textures } from './renderAssets'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { batch, box, cyl, group, mesh, seeded } from './parts'
import { bedding } from './bedding'

// Bed coordinates run from the headboard toward the foot, in metres.
export function bedrooms(parent: T.Group, linen: T.Texture, grain: T.Texture, compact: boolean) {
  const brass = new T.MeshStandardMaterial({ color: '#bf945e', roughness: 0.34, metalness: 0.74 })
  const wood = (color: string) =>
    new T.MeshStandardMaterial({ color, map: grain, roughness: 0.54, bumpMap: grain, bumpScale: 0.0018 })
  const walnut = wood('#805338'),
    oak = wood('#d9a46e')
  const ivory = new T.MeshStandardMaterial({
    map: linen,
    color: '#fff6e6',
    roughness: 0.91,
    bumpMap: linen,
    bumpScale: 0.002,
  })
  // rough_linen is dyed blue. Divide out its mean linear RGB before tinting.
  const undyed = new T.Color(3.31, 2.31, 1.54)
  ivory.color.multiply(undyed)
  const luminous = new T.MeshStandardMaterial({
    map: linen,
    color: '#f9dfb0',
    emissive: '#ffb468',
    roughness: 0.75,
  })
  luminous.name = 'Lampshade'
  const random = seeded(721)
  function room(style: number, x: number, z: number, w: number) {
    const g = group(parent, x, 0, z)
    g.name = ['Front bedroom', 'Guest bedroom', 'Main bedroom'][style]
    if (style === 1) g.rotation.y = Math.PI / 2
    const timber = style === 2 ? walnut : oak
    function soft(m: T.Material, px: number, y: number, pz: number, a: number, b: number, c: number, r: number) {
      return mesh(g, new RoundedBoxGeometry(a, b, c, 2, r), m, px, y, pz)
    }
    function books(px: number, y: number, pz: number) {
      for (let i = 0; i < 3; i++) {
        const cover = box(g, ['#434d4c', '#995c43', '#c2b496'][i], px, y + 0.019, pz, 0.176, 0.038, 0.224)
        cover.rotation.y = random() * 0.3 - 0.15
        box(g, '#ece1c5', px, y + 0.019, pz, 0.172, 0.029, 0.226).rotation.y = cover.rotation.y
        y += 0.039
      }
    }
    function frame(px: number, y: number, pz: number, a: number, b: number, canvas: T.Texture) {
      box(g, timber, px, y, pz, a, b, 0.043)
      box(g, '#ebe2d0', px, y, pz + 0.019, a - 0.038, b - 0.038, 0.012)
      mesh(
        g,
        new T.PlaneGeometry(a - 0.14, b - 0.14),
        new T.MeshStandardMaterial({ map: canvas, roughness: 0.81 }),
        px,
        y,
        pz + 0.026,
      )
    }
    // A bound rug and recessed base give the draped side panels a dark contact edge.
    const rug = new T.MeshStandardMaterial({
      color: ['#b47750', '#597889', '#b9a387'][style],
      map: linen,
      bumpMap: linen,
      bumpScale: 0.004,
    })
    rug.color.multiply(undyed)
    const rw = w + 0.65
    box(g, rug, 0, 0.651, 1.48, rw, 0.018, 2.32)
    for (const sign of [-1, 1])
      for (const gap of [0.059, 0.09]) {
        box(g, ivory, sign * (rw * 0.5 - gap), 0.661, 1.48, 0.009, 0.002, 2.32 - 2 * gap)
        box(g, ivory, 0, 0.661, 1.48 + sign * (1.16 - gap), rw - gap * 2, 0.002, 0.01)
      }
    box(g, '#3f3025', 0, 0.75, 1.12, w - 0.21, 0.19, 1.84)
    soft(timber, 0, 0.887, 1.115, w + 0.08, 0.162, 2.167, 0.034)
    soft(ivory, 0, 1.07, 1.123, w, 0.266, 2.057, 0.081)
    bedding(g, linen, compact, style, w)
    if (style === 0) {
      // Warm clay wall, ribbed oak and two floating drawers.
      box(g, '#b97459', -0.45, 2.15, -0.139, 3.06, 3.02, 0.028)
      // A shallow chest occupies the recess beside the front windows.
      const mist = new T.MeshStandardMaterial({ color: '#d4bda1', roughness: 0.68 })
      box(g, timber, -1.302, 1.081, 2.04, 0.34, 0.673, 1.08)
      box(g, timber, -1.3, 1.436, 2.04, 0.39, 0.04, 1.12)
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          cyl(g, walnut, -1.3 + 0.13 * s, 0.703, 2.04 + 0.476 * t, 0.029, 0.126)
        }
      for (let i = 0; i < 3; i++) {
        box(g, mist, -1.126, 0.875 + i * 0.209, 2.04, 0.026, 0.198, 1.042)
        for (const side of [-1, 1])
          box(g, brass, -1.091, 0.88 + i * 0.209, 2.04 + side * 0.299, 0.039, 0.018, 0.118)
      }
      books(-1.29, 1.456, 1.73)
      const mirror = new T.MeshStandardMaterial({ color: '#dad4bf', roughness: 0.22, metalness: 0.91 })
      mirror.name = 'Mirror'
      mesh(g, new T.CircleGeometry(0.436, 54), mirror, -1.443, 2.134, 2.04).rotation.y = Math.PI / 2
      mesh(g, new T.TorusGeometry(0.442, 0.014, 8, 56), brass, -1.437, 2.134, 2.04).rotation.y = Math.PI / 2
      box(g, timber, 0, 1.32, -0.056, 1.85, 1.34, 0.11)
      for (let i = -19; i <= 19; i++) cyl(g, timber, i * 0.045, 1.47, 0.004, 0.018, 0.93)
      soft(timber, 0, 1.98, 0, 1.89, 0.071, 0.115, 0.033)
      for (const side of [-1, 1]) {
        const px = side < 0 ? -1.11 : 1.016
        const width = side < 0 ? 0.49 : 0.335
        soft(timber, px, 1.103, 0.23, width, 0.176, 0.392, 0.02)
        box(g, walnut, px, 1.102, 0.431, width - 0.034, 0.127, 0.018)
        box(g, brass, px, 1.12, 0.455, 0.133, 0.013, 0.034)
      }
      books(1.016, 1.192, 0.24)
      const profile = [
        [0.096, 0],
        [0.119, 0.035],
        [0.137, 0.135],
        [0.132, 0.19],
        [0.065, 0.268],
        [0.044, 0.283],
        [0.043, 0.32],
        [0, 0.32],
      ]
      mesh(
        g,
        new T.LatheGeometry(
          profile.map(([x, y]) => new T.Vector2(x, y)),
          28,
        ),
        ivory,
        -1.11,
        1.192,
        0.24,
      )
      cyl(g, brass, -1.11, 1.54, 0.24, 0.016, 0.114)
      mesh(g, new T.CylinderGeometry(0.137, 0.208, 0.257, 36), luminous, -1.11, 1.713, 0.24)
      for (const half of [-1, 1]) {
        const art = new T.CanvasTexture(landscape(half))
        art.colorSpace = T.SRGBColorSpace
        frame(half * 0.33, 2.563, -0.094, 0.598, 0.76, art)
      }
    } else if (style === 1) {
      // Blue tongue-and-groove wall and a turned spindle bed.
      box(g, '#233b49', 0, 1.422, -0.135, 3.08, 1.56, 0.028)
      for (let i = -10; i <= 10; i++)
        box(g, i % 3 ? '#435f71' : '#405d70', i * 0.145, 1.42, -0.107, 0.141, 1.54, 0.037)
      box(g, ivory, 0, 2.198, -0.09, 3.07, 0.054, 0.088)
      for (const side of [-1, 1]) {
        cyl(g, timber, side * 0.792, 1.32, 0, 0.043, 1.35)
        mesh(g, new T.SphereGeometry(0.063, 14, 10), timber, side * 0.792, 2.013, 0)
      }
      for (let i = -8; i <= 8; i++) cyl(g, timber, i * 0.085, 1.571, 0, 0.015, 0.682)
      soft(timber, 0, 1.92, 0, 1.61, 0.082, 0.065, 0.032)
      const print = textures().load('./interior/shore-print.webp')
      print.colorSpace = T.SRGBColorSpace
      frame(0, 2.673, -0.115, 1.18, 0.815, print)
      // A reading sconce leaves the round side table free for books.
      cyl(g, brass, 1.055, 2.021, 0.046, 0.018, 0.29).rotation.x = Math.PI / 2
      cyl(g, brass, 1.055, 1.995, 0.209, 0.036, 0.117)
      mesh(g, new T.CylinderGeometry(0.074, 0.151, 0.18, 24), luminous, 1.055, 1.872, 0.209)
      books(1.08, 1.066, 0.53)
    } else {
      const photo = new T.CanvasTexture(botanical())
      photo.colorSpace = T.SRGBColorSpace
      const art = new T.MeshStandardMaterial({ map: photo, roughness: 0.8 })
      box(g, timber, 1.878, 2.23, 1.91, 0.052, 0.82, 1.04)
      box(g, '#ebdfcd', 1.847, 2.23, 1.91, 0.012, 0.78, 1)
      mesh(g, new T.PlaneGeometry(0.823, 0.624), art, 1.839, 2.23, 1.91).rotation.y = -Math.PI / 2
      // Fluted walnut wall between windows, upholstered channels and paired pendants.
      box(g, walnut, 0, 1.997, -0.473, 1.47, 2.723, 0.115)
      for (let i = -13; i <= 13; i++) box(g, timber, i * 0.054, 2.46, -0.399, 0.037, 1.796, 0.056)
      box(g, walnut, 0, 1.342, -0.135, 2.22, 1.38, 0.234)
      for (let i = -4; i <= 4; i++) soft(ivory, i * 0.236, 1.472, -0.017, 0.236, 1.083, 0.171, 0.064)
      for (const s of [-1, 1]) {
        const px = s * 1.32
        cyl(g, brass, px, 3.322, 0.4, 0.082, 0.054)
        cyl(g, '#463324', px, 2.804, 0.4, 0.008, 1.04)
        cyl(g, brass, px, 2.282, 0.4, 0.055, 0.15)
        mesh(g, new T.SphereGeometry(0.134, 24, 14), luminous, px, 2.123, 0.4)
        cyl(g, brass, px, 2.12, 0.4, 0.138, 0.018)
      }
      books(-1.32, 1.271, 0.41)
      const vase = new T.MeshStandardMaterial({ color: '#4f6453', roughness: 0.36 })
      const vessel = mesh(g, new T.SphereGeometry(0.107, 20, 12), vase, 1.32, 1.388, 0.39)
      vessel.scale.y = 1.33
      cyl(g, vase, 1.32, 1.507, 0.39, 0.052, 0.071)
      for (let i = 0; i < 8; i++) {
        const p = new T.Vector3(1.32, 1.508, 0.39),
          tip = p
            .clone()
            .add(new T.Vector3((random() - 0.5) * 0.39, 0.19 + random() * 0.27, (random() - 0.5) * 0.23))
        const stem = cyl(g, '#655841', 0, 0, 0, 0.003, p.distanceTo(tip))
        stem.position.lerpVectors(p, tip, 0.5)
        stem.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), tip.clone().sub(p).normalize())
        for (let j = 0; j < 5; j++) {
          const leaf = mesh(g, new T.SphereGeometry(1, 7, 4), j % 2 ? '#758456' : '#526340')
          leaf.position.lerpVectors(p, tip, 0.32 + 0.165 * j)
          leaf.scale.set(0.022, 0.058, 0.008)
          leaf.rotation.set(0.6, random() * Math.PI, random() * 2 - 1)
        }
      }
    }
    batch(g)
  }
  room(0, -7.32, 2.725, 1.53)
  room(1, -8.6, -2.93, 1.44)
  room(2, 4.81, -3.96, 1.91)
}

// A two-panel coastal print. Sample the same horizon across both frames.
function landscape(half: number) {
  const c = paintCanvas()
  c.width = 256
  c.height = 344
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e6c097'
  ctx.fillRect(0, 0, 256, 344)
  ctx.translate(half < 0 ? 0 : -263, 0)
  ctx.fillStyle = '#fcdfac'
  ctx.beginPath()
  ctx.arc(344, 94, 57, 0, Math.PI * 2)
  ctx.fill()
  for (const [i, color] of ['#bf7761', '#ad543a', '#765042', '#404f4c'].entries()) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, 344)
    for (let j = 0; j <= 520; j++)
      ctx.lineTo(j, 152 + 39 * i + 26 * Math.sin(0.013 * j + i * 2) + 13 * Math.cos(0.031 * j + i))
    ctx.lineTo(520, 344)
    ctx.fill()
  }
  return c
}

// Olive branches on warm paper, framed above the passage to the dressing room.
function botanical() {
  const canvas = paintCanvas()
  canvas.width = 480
  canvas.height = 360
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#e4d6b9'
  ctx.fillRect(0, 0, 480, 360)
  ctx.fillStyle = '#c29362'
  ctx.beginPath()
  ctx.arc(336, 124, 82, 0, 2 * Math.PI)
  ctx.fill()
  const rng = seeded(335)
  for (const [angle, origin, height] of [
    [-0.51, 243, 292],
    [0.06, 204, 345],
    [0.66, 182, 302],
  ]) {
    for (let i = 0; i < 18; i++) {
      const t = i / 18
      const x = origin + Math.sin(angle) * height * t + 18 * Math.sin(3 * t)
      const y = 360 - Math.cos(angle) * height * t
      ctx.fillStyle = '#535037'
      ctx.beginPath()
      ctx.arc(x, y, 2.1 - t, 0, Math.PI * 2)
      ctx.fill()
      const a = angle + (i % 2 ? 1 : -1) * (0.75 + rng() * 0.53)
      const w = 9 + 6 * rng(),
        h = (24 + 23 * rng()) * (1 - 0.4 * t)
      ctx.fillStyle = i % 3 ? '#435948' : '#778056'
      ctx.beginPath()
      ctx.ellipse(x + Math.sin(a) * h, y - Math.cos(a) * h, w, h, a, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#4d533e'
      ctx.lineWidth = 3 - 2 * t
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(
        origin + Math.sin(angle) * height * (t + 1 / 18) + 18 * Math.sin(3 * (t + 1 / 18)),
        y - (height * Math.cos(angle)) / 18,
      )
      ctx.stroke()
    }
  }
  return canvas
}
