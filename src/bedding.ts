import * as T from 'three'
import { mesh, smooth } from './parts'

const { sin, cos, abs, exp, pow, PI } = Math
const gauss = (x: number) => exp(-x * x)

// One cloth batch per room. Vertex colours carry the dye, seams and soft
// contact shadows. The weave stays at the same scale across different pieces.
export function bedding(g: T.Group, linen: T.Texture, compact: boolean, style: number, width: number) {
  const cloth = new T.MeshStandardMaterial({
    map: linen,
    bumpMap: linen,
    bumpScale: 0.0028,
    roughness: 0.96,
    vertexColors: true,
    side: T.DoubleSide,
  })
  cloth.color.setRGB(3.35, 2.3, 1.54)
  cloth.name = 'Cotton percale'
  const white = new T.Color('#fff9ee'),
    light = new T.Color(['#efc7ac', '#bdd0da', '#ded9c6'][style])
  const accent = new T.Color(['#b65232', '#244766', '#63705a'][style])
  const seed = style * 3.19
  const half = width / 2
  const cols = compact ? 62 : 90
  const height = 1.32
  // Bend the cloth around the mattress with a quarter-circle at the edge.
  function bend(s: number, r: number) {
    const a = Math.max(0, Math.min(PI * 0.5, s / r))
    return [s < 0 ? s : r * sin(a), r * (1 - cos(a)) + Math.max(0, s - PI * 0.5 * r), sin(a)]
  }
  function blanketStart(x: number) {
    return (
      (style === 0 ? 1.39 : 1.56) +
      0.04 * sin(4 * x + seed) +
      (style === 0 ? 0.16 : style === 1 ? -0.035 : 0.035) * x
    )
  }
  function panel(kind: 'duvet' | 'cuff' | 'throw', rows: number) {
    const geo = new T.PlaneGeometry(1, 1, cols, rows)
    const { position, uv } = geo.attributes
    const colors: number[] = []
    const blanket = kind === 'throw',
      cuff = kind === 'cuff'
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows,
          k = j * (cols + 1) + i
        const x = (2 * u - 1) * (half + (blanket ? 0.48 : cuff ? 0.28 : 0.39))
        const start = 0.72 + 0.05 * sin(5 * x + seed) + 0.02 * cos(x * 13)
        const z = blanket
          ? blanketStart(x) + (style === 0 ? 0.74 : 0.61) * v
          : cuff
            ? start - 0.045 + v * (0.32 + 0.03 * sin(7 * x))
            : start + (2.62 - start) * v
        const [sx, dx, nx] = bend(abs(x) - half + 0.08, 0.14)
        const [sz, dz, nz] = bend(z - 2.12, 0.15)
        const drape = Math.max(nx, nz)
        const edge = Math.max(dx, dz) + 0.41 * Math.min(dx, dz)
        const hanging = 0.019 * sin(23 * z + 1.2 * sin(z * 9) + seed) + 0.01 * cos(49 * z + seed)
        const endFold = 0.019 * sin(19 * x + sin(x * 11)) + 0.009 * sin(x * 46)
        const fold =
          0.013 * sin(8 * x + 3 * z + seed) +
          0.008 * cos(13 * z - 6 * x) +
          0.006 * sin(27 * x + sin(6 * z) + seed) * cos(z * 18)
        const crease =
          gauss((x - 0.42 * sin(z * 2 + seed) - 0.19) / 0.044) * 0.026 +
          gauss((z - 1.14 - 0.17 * x - 0.07 * sin(x * 6 + seed)) / 0.045) * 0.023
        const stitch = style === 2 ? gauss(sin(10 * x) * 4) + gauss(sin(10 * z) * 4) : 0
        const wave = fold - crease - 0.009 * stitch
        const rim = Math.min(i, cols - i, j, rows - j)
        const loft = blanket
          ? 0.043 + 0.005 * cos(z * 58 + sin(6 * x)) + 0.007 * sin(21 * x + z * 3)
          : cuff
            ? 0.033 + 0.028 * gauss((v - 0.18) / 0.22)
            : 0
        const offset = loft + (blanket ? 0.012 : 0)
        const px =
          Math.sign(x) * (half - 0.08 + sx + nx * (hanging + offset + 0.16 * dx * sin(z * 13) + 0.18 * dz))
        const pz = 2.12 + sz + nz * (endFold + offset + 0.19 * dx)
        let y = height - edge + wave * (1 - 0.76 * drape) + loft * (1 - drape * 0.8)
        y += 0.012 * sin(11 * x + seed) * nz + 0.015 * cos(14 * z) * nx
        if (!rim) y -= blanket ? 0.025 : cuff ? 0.019 : 0.046
        position.setXYZ(k, px, y, pz)
        uv.setXY(k, x, z)
        const stripe = blanket ? Math.min(v, 1 - v) : 0
        const tint = blanket
          ? accent.clone()
          : cuff
            ? white.clone()
            : white.clone().lerp(light, style === 0 ? 0.39 : style === 1 ? 0.54 : 0.15)
        if (blanket && style !== 0 && stripe > 0.08 && stripe < 0.145) tint.lerp(white, 0.76)
        if (blanket && style === 1 && j % 6 === 0) tint.lerp(light, 0.64)
        if (!blanket && !cuff && style === 1 && i % 4 === 0) tint.lerp(accent, 0.42)
        const shade = (0.94 + wave * 3.7 - 0.09 * stitch) * (1 - 0.31 * drape) * (rim === 0 ? 0.68 : 1)
        const occlusion = blanket
          ? 1
          : cuff
            ? 1 - 0.52 * gauss((z - 0.79) / 0.136) * gauss(x / 0.49)
            : 1 -
              0.3 * gauss((z - start - 0.28) / 0.06) -
              0.39 * gauss((z - blanketStart(x)) / 0.048) -
              0.38 * gauss((z - start) / 0.17)
        tint.multiplyScalar(shade * occlusion)
        colors.push(...tint.toArray())
      }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    mesh(g, geo, cloth)
  }
  panel('duvet', compact ? 53 : 78)
  panel('cuff', compact ? 9 : 14)
  panel('throw', compact ? 19 : 30)

  // Join two puffed faces at a pinched flange. Small creases run inward
  // from the seam where the filling compresses against the pillowcase.
  function pillow(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt: number,
    turn: number,
    color: T.Color,
    band = false,
  ) {
    const cols = compact ? 18 : 26,
      rows = compact ? 12 : 18
    for (const face of [-1, 1]) {
      const geo = new T.PlaneGeometry(1, 1, cols, rows),
        tints: number[] = []
      const { position, uv } = geo.attributes
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          const u = (i * 2) / cols - 1,
            v = 1 - (2 * j) / rows,
            k = j * (cols + 1) + i
          const edge = 1 - Math.max(abs(u), abs(v))
          const fullness = pow(Math.max(0, (1 - u * u) * (1 - v * v)), 0.39)
          const pinch =
            gauss(6 * sin(u * 9 + v * 1.4 + x * 12 + seed)) * pow(abs(v), 4) +
            gauss(5 * sin(v * 7 - u * 1.6 + seed)) * pow(abs(u), 5)
          const puckering =
            0.004 * sin(u * 24 + v * 2 + x) * pow(abs(v), 4) + 0.003 * cos(19 * v + u * 4) * pow(abs(u), 4)
          const depth = fullness * (d * 0.5 - 0.038 * pinch + 0.006 * sin(10 * u + v * 4))
          position.setXYZ(
            k,
            w * 0.5 * u * (1 - 0.044 * v * v),
            h * 0.5 * v * (1 - 0.064 * u * u) - 0.02 * u * u + puckering,
            face * depth + 0.027 * u * u,
          )
          uv.setXY(k, u * w * 0.5, v * h * 0.5)
          const tint = color.clone()
          if (band && abs(abs(u) - 0.68) < 0.09) tint.lerp(white, 0.72)
          tint.multiplyScalar(
            (0.91 + 0.105 * v - 0.22 * pinch) * (edge === 0 ? 0.8 : 1) * (0.6 + 0.4 * smooth(-1, -0.45, v)),
          )
          const across = x + u * w * 0.5
          if (z < 0.4) tint.multiplyScalar(1 - 0.38 * gauss((v + 0.29) / 0.64))
          else if (z < 0.7) tint.multiplyScalar(1 - 0.4 * gauss((v + 0.2) / 0.67) * gauss(across / 0.46))
          tints.push(...tint.toArray())
        }
      geo.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
      geo.computeVertexNormals()
      const cover = mesh(g, geo, cloth, x, y, z)
      cover.rotation.set(-tilt, turn, 0.035 * sin(x * 12 + z), 'YXZ')
      if (face === 1) {
        // Follow the deformed perimeter, including the gathered corners.
        const hem: T.Vector3[] = []
        const add = (i: number, j: number) =>
          hem.push(new T.Vector3().fromBufferAttribute(position, j * (cols + 1) + i))
        for (let i = 0; i < cols; i++) add(i, 0)
        for (let j = 0; j < rows; j++) add(cols, j)
        for (let i = cols; i > 0; i--) add(i, rows)
        for (let j = rows; j > 0; j--) add(0, j)
        const piping = new T.TubeGeometry(new T.CatmullRomCurve3(hem, true), compact ? 36 : 60, 0.0045, 5, true)
        const dye = new Float32Array(piping.attributes.position.count * 3)
        const thread = color.clone().multiplyScalar(0.67)
        for (let i = 0; i < dye.length; i += 3) thread.toArray(dye, i)
        piping.setAttribute('color', new T.BufferAttribute(dye, 3))
        mesh(g, piping, cloth, x, y, z).rotation.copy(cover.rotation)
      }
    }
  }
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1
    pillow(
      s * width * 0.24,
      1.51 + 0.012 * s,
      0.31,
      width * 0.53,
      0.63,
      0.25,
      0.31 + s * 0.04,
      -s * 0.076,
      style === 1 ? light : white,
    )
    pillow(
      s * width * 0.237,
      1.455,
      0.562 + s * 0.017,
      width * 0.498,
      0.495,
      0.25,
      0.54 + s * 0.077,
      -s * 0.077,
      style === 2 ? light : white,
    )
  }
  if (style === 0) {
    pillow(-0.17, 1.51, 0.76, 0.435, 0.43, 0.19, 0.29, -0.1, accent)
    pillow(0.21, 1.49, 0.8, 0.375, 0.39, 0.19, 0.33, 0.16, new T.Color('#b07e46'))
  } else if (style === 1) {
    pillow(0, 1.49, 0.784, 0.46, 0.427, 0.195, 0.29, -0.09, accent, true)
  } else pillow(0, 1.448, 0.79, 0.91, 0.3, 0.21, 0.18, -0.05, accent, true)
}
