import { walk } from './walk'
import * as T from 'three'
import { smooth } from './parts'
type Point = [number, number, number]
const curve = (points: Point[]) => new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
// Unequal intervals keep the survey flight brisk and let the completed facade settle.
const shots: [number, Point, Point][] = [
  [0, [-18, 34, -47], [0, 0, 6]],
  [0.028, [-43, 27, -13], [0, 0, 4]],
  [0.062, [-27, 19, 21], [0, 0, 2]],
  [0.097, [-4, 9, 25], [0, 0, 2]],
  [0.163, [7, 6.8, 19], [0, -0.28, 2]],
  [0.222, [8.8, 7.25, 15], [0, -0.2, 2]],
  [0.274, [6, 6, 19], [0, 0, 2]],
  [0.326, [1.5, 6.2, 25], [0, 1.7, 3]],
  [0.404, [-3, 5.5, 26], [0, 2.15, 3]],
  [0.461, [-7.5, 6, 27], [0, 3.55, 3]],
  [0.509, [-10, 16, 25], [0, 4.3, 2.5]],
  [0.566, [6, 9, 28], [0, 4.5, 3]],
  [0.607, [1, 4.6, 28], [0, 4.46, 4]],
  [0.661, [-7.4, 4.5, 29], [0, 4.12, 4]],
  [0.68, [-8.5, 4.25, 29], [0, 4.12, 4]],
]
const orbit = curve(shots.map((s) => s[1]))
const aim = curve(shots.map((s) => s[2]))
function shotTime(p: number) {
  const i = shots.findIndex(([at]) => at > p)
  if (i < 1) return 1
  const u = (p - shots[i - 1][0]) / (shots[i][0] - shots[i - 1][0])
  return (i - 1 + u) / (shots.length - 1)
}
export const rooms: {
  id: string
  start: number
  title: string
  body: string
}[] = [
  {
    id: 'entry',
    start: 0.71,
    title: 'The front porch',
    body: 'A sheltered threshold makes space for a slow arrival.',
  },
  {
    id: 'hall',
    start: 0.746,
    title: 'The entrance hall',
    body: 'The oak floor runs from the threshold to the family room.',
  },
  {
    id: 'living',
    start: 0.78,
    title: 'The living room',
    body: 'An open plan keeps the family close, even on busy evenings.',
  },
  {
    id: 'dining',
    start: 0.812,
    title: 'Around the table',
    body: 'The dining area connects the everyday rhythms of cooking and gathering.',
  },
  {
    id: 'kitchen',
    start: 0.844,
    title: 'The kitchen',
    body: 'Warm cabinetry and a central island put every surface within reach.',
  },
  {
    id: 'suite',
    start: 0.876,
    title: 'A quiet corner',
    body: 'A deep-set window brings soft light into the reading nook.',
  },
  {
    id: 'porch',
    start: 0.926,
    title: 'The deck',
    body: 'A sheltered table looks out over the water.',
  },
]
export function tour(camera: T.PerspectiveCamera) {
  const pos = new T.Vector3(),
    target = new T.Vector3(),
    end = new T.Vector3()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  return (p: number) => {
    const mobile = camera.aspect < 0.85
    // Fit with the lens before backing away. A long dolly would cross the neighbouring houses.
    const portrait = 1 - smooth(0.6, 1.56, camera.aspect)
    const width = 1 + 0.23 * portrait
    const exteriorFov = Math.min(103, Math.max(43, T.MathUtils.radToDeg(2 * Math.atan(0.54 / camera.aspect))))
    const inside = smooth(0.68, 0.715, p) * (1 - smooth(0.948, 0.98, p))
    camera.fov = T.MathUtils.lerp(exteriorFov, mobile ? 80 : 72, inside)
    camera.updateProjectionMatrix()
    if (p < 0.71) {
      const t = shotTime(p)
      orbit.getPoint(t, pos)
      aim.getPoint(t, target)
      pos
        .sub(target)
        .multiplyScalar(T.MathUtils.lerp(Math.min(width, 1.24), width, smooth(0.022, 0.08, p)))
        .add(target)
      const approach = portrait * smooth(0.05, 0.115, p)
      pos.x *= 1 - 0.73 * approach
      pos.y += approach * 4.5
      pos.z += approach * (1 - smooth(0.284, 0.341, p)) * 6
      target.y -= approach * 1.75
      const enter = smooth(0.68, 0.71, p)
      camera.position.copy(pos.lerp(end.set(-4.38, 1.62, 12.2), enter))
      camera.lookAt(target.lerp(end.set(-4.38, 1.62, 4), enter))
      return
    }
    walk(p, camera, reduced.matches)
    // Only widen the pullback once clear of the deck.
    if (p > 0.948 && width > 1) {
      camera.position
        .sub(end.set(0, 3.4, 1))
        .multiplyScalar(1 + (width - 1) * smooth(0.948, 0.985, p))
        .add(end)
    }
  }
}
