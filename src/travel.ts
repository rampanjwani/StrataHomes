// Surveyed coordinates in metres. Heading zero looks down -Z. Keep headings
// unwrapped across 180 degrees so each bend takes the intended direction.
// progress, x, eye level, z, heading, pitch
type Key = [number, number, number, number, number, number]
export const keys: Key[] = [
  [0.71, -4.38, 1.62, 12.2, 0, 0],
  [0.717, -4.38, 1.62, 10.47, 0, -4],
  [0.725, -4.38, 2.23, 9.04, 0, -3],
  [0.736, -4.38, 2.23, 7.23, 0, -2],
  [0.746, -4.38, 2.21, 5.68, 0, -4],
  [0.7482, -4.38, 2.21, 4.38, 0, -6],
  [0.77, -4.38, 2.21, 3.26, 22, -8],
  [0.791, -4.36, 2.21, 2.34, 67, -10],
  [0.802, -4.29, 2.21, 2.01, 102, -11],
  [0.80909, -4.15, 2.21, 1.94, 124, -12],
  [0.8105, -3.83, 2.21, 1.92, 123, -12],
  [0.813, -3.28, 2.21, 1.57, 43, -10],
  [0.8159, -2.31, 2.21, 1.77, 4, -13],
  [0.82022, -0.55, 2.21, 1.32, 32, -9],
  [0.8217, 0.03, 2.21, 0.92, 41, -11],
  [0.82281, 0.35, 2.21, 1.14, 44, -10],
  [0.82586, 1.56, 2.21, 1.61, 81, -6],
  [0.828, 3.46, 2.21, 1.75, 93, -9],
  [0.83, 4.65, 2.21, 1.89, 90, -14],
  [0.832, 3.59, 2.21, 1.77, 65, -10],
  [0.8335, 3.56, 2.21, 1.48, 33, -7],
  [0.83574, 3.56, 2.21, 0.16, 19, -9],
  [0.8375, 3.56, 2.21, -0.59, 35, -15],
  [0.83855, 3.85, 2.21, -0.68, 37, -15],
  [0.846, 3.65, 2.21, -0.54, 10, -9],
  [0.854, 3.56, 2.21, 1.51, -4, -6],
  [0.864, 3.56, 2.21, 1.68, -97, -6],
  [0.876, 2.3, 2.21, 1.61, -104, -8],
  [0.888, 1.07, 2.21, 1.53, -78, -9],
  [0.898, 0.02, 2.21, 1.19, -31, -9],
  [0.908, -0.44, 2.21, 0.03, -9, -6],
  [0.91, -0.49, 2.21, -1.27, -25, -6],
  [0.912, -1.23, 2.21, -1.91, -31, -4],
  [0.915, -1.58, 2.21, -2.39, 0, -4],
  [0.919, -1.58, 2.21, -3.23, 0, -5],
  [0.923, -1.58, 2.21, -5.44, -2, -9],
  [0.926, -1.58, 1.77, -6.91, -23, -7],
  [0.934, -1.11, 1.73, -8.84, -113, -10],
  [0.939, -0.84, 1.82, -9.31, -149, -8],
  [0.943, -0.64, 2.4, -10.05, -170, -3],
  [0.9455, -0.64, 2.4, -10.05, -170, -3],
  [0.948, 0.55, 4.61, -13.05, -178, -5],
  [0.96, 3.1, 7.65, -18.8, -171, -12],
  [0.98, 5.1, 10.28, -24.7, -169, -15],
  [1, 6.8, 11.9, -27.35, -167, -16],
]

// Use the same distance scale for scrubbing, the chapter links and the camera.
// A tight corner deserves time even when the eye barely moves in space.
// Leave room for the camera smoothing kernels at both ends of the walk.
export const walkPadding = 0.5
const marks = [
  [0, 0],
  [0.64, 12.48],
  [0.71, 16.68],
]
for (let i = 1; i < keys.length; i++) {
  const a = keys[i - 1],
    b = keys[i]
  const stride = Math.hypot(b[1] - a[1], 1.6 * (b[2] - a[2]), b[3] - a[3])
  const turn = Math.hypot(b[4] - a[4], b[5] - a[5])
  let duration = Math.hypot(stride / 2.85, turn / 66, 0.24)
  if (b[0] > 0.943) duration = Math.max(walkPadding, (b[0] - a[0]) * 34)
  marks.push([b[0], marks[marks.length - 1][1] + duration + (i === 1 || i === keys.length - 1 ? walkPadding : 0)])
}
export const travelLength = marks[marks.length - 1][1]
function convert(value: number, axis: number) {
  const other = 1 - axis
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1],
      b = marks[i]
    if (value <= b[axis]) return a[other] + ((value - a[axis]) * (b[other] - a[other])) / (b[axis] - a[axis])
  }
  return marks[marks.length - 1][other]
}
export const scrollAt = (p: number) => convert(p, 0) / travelLength
export const progressAt = (scroll: number) => convert(scroll * travelLength, 1)

// Critically damped response in viewport units. Limiting the error fed to
// the spring bounds its speed without clipping the turn at a wheel notch.
export function walkingScroll() {
  let velocity = 0
  return {
    reset() {
      velocity = 0
    },
    advance(current: number, target: number, elapsedMs: number) {
      const delta = (target - current) * travelLength
      const dt = Math.min(0.05, Math.max(0, elapsedMs * 0.001))
      const omega = 15
      const maxSpeed = 1.4 + Math.min(1.1, Math.max(0, Math.abs(delta) - 0.45) * 0.65)
      const error = Math.sign(delta) * Math.min(Math.abs(delta), (2 * maxSpeed) / omega)
      const decay = Math.exp(-omega * dt)
      const slope = velocity - omega * error
      const step = error + (slope * dt - error) * decay
      velocity = (velocity - omega * slope * dt) * decay
      if (Math.abs(delta) < 0.0005 && Math.abs(velocity) < 0.01) {
        velocity = 0
        return target
      }
      return Math.min(1, Math.max(0, current + step / travelLength))
    },
  }
}
