import { walk } from './walk'
import * as T from 'three'
import { smooth } from './parts'

// Progress, eye, focus and vertical lens angle. The last shot matches the first walking pose.
type Shot = [number, number, number, number, number, number, number, number]
const front: Shot[] = [
  [0, -1.2, 19, 20, 0, 0, 2, 49],
  [0.097, -2, 10.1, 20.2, 0, 0, 2, 48],
  [0.163, 3, 7.9, 19.8, 0, -0.28, 2, 46],
  [0.222, 5, 7.6, 18.9, 0, -0.2, 2, 46],
  [0.274, 4, 7.4, 19.6, 0, 0, 2, 48],
  [0.326, 1.5, 7.4, 20.4, 0, 1.7, 3, 49],
  [0.404, -2, 7.2, 20.8, 0, 2.6, 3, 52],
  [0.461, -4, 8.4, 21, 0, 3.4, 3, 53],
  [0.509, -4.6, 14, 21.3, 0, 4, 3, 52],
  [0.566, 1.8, 9.4, 21.4, 0, 4.2, 4, 55],
  [0.607, 1, 5.1, 21.5, 0, 4.1, 4, 54],
  [0.64, -1.5, 3.95, 21.1, -0.55, 3.85, 5.7, 54],
  [0.668, -3.5, 2.45, 18.5, -3.65, 2.15, 7.8, 56],
  [0.688, -4.38, 1.68, 15.96, -4.38, 1.52, 8, 61],
  [0.71, -4.38, 1.62, 12.2, -4.38, 1.62, 4, 72],
]
// Shape-preserving Hermite interpolation gives a continuous velocity even
// when two successive shots have very different scroll lengths.
function track(keys: Shot[]) {
  const tangents = keys.map((row, i) =>
    row.map((v, k) => {
      if (!i || i === keys.length - 1) return 0
      const prev = keys[i - 1],
        next = keys[i + 1]
      const a = (v - prev[k]) / (row[0] - prev[0]),
        b = (next[k] - v) / (next[0] - row[0])
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
    }),
  )
  return (p: number, out: number[]) => {
    let i = 0
    while (i < keys.length - 2 && p > keys[i + 1][0]) i++
    const a = keys[i],
      b = keys[i + 1],
      dt = b[0] - a[0],
      t = T.MathUtils.clamp((p - a[0]) / dt, 0, 1)
    for (let k = 1; k < 8; k++)
      out[k] =
        a[k] +
        (b[k] - a[k]) * t * t * (3 - 2 * t) +
        dt * t * (1 - t) * ((1 - t) * tangents[i][k] - t * tangents[i + 1][k])
  }
}
const approach = track(front)
export { rooms } from './content'
export function tour(camera: T.PerspectiveCamera, reduced: { matches: boolean } = matchMedia('(prefers-reduced-motion: reduce)')) {
  const values: number[] = [],
    target = new T.Vector3()
  return (p: number) => {
    // Keep even the outer near-plane corners inside the tested eye clearance.
    camera.near = Math.min(0.035, 0.12 / Math.hypot(1, 1.25, 1.25 * camera.aspect))
    if (p >= 0.71) {
      camera.fov = T.MathUtils.lerp(
        camera.aspect < 0.85 ? 80 : 72,
        camera.aspect < 0.85 ? 94 : 46,
        smooth(0.948, 0.98, p),
      )
      camera.updateProjectionMatrix()
      walk(p, camera, reduced.matches)
      return
    }
    approach(p, values)
    const portrait = 1 - smooth(0.55, 1.58, camera.aspect)
    const [, x, y, z, tx, ty, tz, lens] = values
    const wide = 1 - smooth(0.607, 0.685, p)
    const walkIn = smooth(0.668, 0.71, p)
    const fov = Math.min(
      101,
      lens + portrait * (13 + wide * 28) * (1 - walkIn) + (camera.aspect < 0.85 ? 8 : 0) * walkIn,
    )
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.position.set(x, y, z)
    target.set(tx, ty, tz)

    camera.position.z -= portrait * wide * 3.35
    // Keep the near edge of the frame on the property for wide and tall screens.
    const bottom = Math.atan2(y - ty, Math.hypot(x - tx, camera.position.z - tz)) + T.MathUtils.degToRad(fov * 0.5)
    camera.position.z = Math.min(camera.position.z, 16.8 + y / Math.tan(Math.min(bottom, 1.56)))
    camera.lookAt(target)
  }
}
