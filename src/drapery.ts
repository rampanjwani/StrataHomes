import * as T from 'three'
import { box, cyl, mesh, seeded } from './parts'

// Pleats are gathered at the header and spread under their own weight. Use
// opaque, two-sided linen so folds can cast shadows without alpha sorting.
export function dressWindows(g: T.Group, linen: T.Texture, compact: boolean) {
  const bronze = new T.MeshStandardMaterial({ color: '#80634a', metalness: 0.83, roughness: 0.32 })
  const cloth = new T.MeshPhysicalMaterial({
    color: '#fff0d8',
    map: linen,
    bumpMap: linen,
    bumpScale: 0.0014,
    side: T.DoubleSide,
    roughness: 0.94,
    sheen: 0.62,
    sheenColor: '#ffe7ce',
    sheenRoughness: 0.84,
    vertexColors: true,
  })
  cloth.name = 'Washed linen'
  const rng = seeded(987)
  function curtains(
    cx: number,
    z: number,
    width: number,
    top: number,
    hem: number,
    coverage: number,
    dye?: string,
  ) {
    const fabric = dye ? cloth.clone() : cloth
    if (dye) fabric.color.set(dye)
    const rail = top + 0.046
    cyl(g, bronze, cx, rail, z, 0.014, width + 0.26).rotation.z = Math.PI / 2
    for (const sign of [-1, 1]) {
      const edge = cx + (sign * width) / 2
      cyl(g, bronze, edge + sign * 0.135, rail, z, 0.032, 0.056).rotation.z = Math.PI / 2
      const folds = Math.max(4, Math.round(coverage / 0.106))
      const cols = folds * (compact ? 7 : 11),
        rows = compact ? 17 : 30
      const geo = new T.PlaneGeometry(1, 1, cols, rows)
      const { position, uv } = geo.attributes
      const tint = []
      const seed = rng() * 6.28
      for (let k = 0; k <= folds; k++) {
        mesh(
          g,
          new T.TorusGeometry(0.026, 0.004, 6, 12),
          bronze,
          edge - (sign * k * coverage) / folds,
          rail,
          z,
        ).rotation.y = Math.PI / 2
        box(g, bronze, edge - (sign * k * coverage) / folds, top + 0.009, z, 0.012, 0.032, 0.012)
      }
      for (let j = 0; j <= rows; j++) {
        const t = j / rows
        for (let i = 0; i <= cols; i++) {
          const u = i / cols,
            idx = j * (cols + 1) + i
          const a = u * folds * Math.PI * 2 + t * (0.65 * Math.sin(8 * u + seed) + 0.34 * Math.sin(5 * t + seed))
          const fold = Math.sin(a) + 0.23 * Math.sin(a * 2) + 0.19 * Math.sin(1.6 * a + t * 2)
          const x =
            edge -
            sign *
              (coverage * u +
                0.044 * Math.sin(Math.PI * t) * Math.sin(seed + u * 3) +
                t * t * (0.086 * u + 0.019 * Math.sin(seed + 4 * t)) +
                0.023 * Math.sin(t * 4 + seed) * t)
          const y = top - t * (top - hem) + 0.016 * t * t * Math.cos(a + 0.3) + 0.008 * Math.sin(u * 13) * t
          const depth =
            (0.034 + 0.032 * t + 0.009 * Math.sin(7 * u + t)) * fold + 0.026 * Math.sin(t * 5 + seed) * t
          position.setXYZ(idx, x, y, z + depth)
          uv.setXY(idx, u * coverage * 1.42, t * (top - hem))
          const v =
            (0.84 + 0.15 * fold) *
            (i === 0 || i === cols || j === rows || j === 0 ? 0.8 : 1) *
            (0.85 + 0.15 * Math.sin(t * 3.14))
          tint.push(v, v, v)
        }
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
      geo.computeVertexNormals()
      mesh(g, geo, fabric)
    }
  }
  curtains(-1.56, 5.76, 2.94, 3.29, 0.675, 0.55)
  curtains(-3.81, -2.55, 1.96, 3.32, 0.675, 0.43)
  curtains(1.51, 4.31, 1.64, 3.01, 0.675, 0.39)
  curtains(-7.23, 5.77, 2.94, 3.28, 0.68, 0.72, '#dfaa8c')
  curtains(-7.07, -4.35, 1.69, 3.27, 0.681, 0.51, '#96aebf')
  for (const x of [3.61, 6.08]) curtains(x, -4.34, 1.24, 3.28, 0.681, 0.41, '#a6aa8e')
}
