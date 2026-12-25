// Surveyed coordinates in metres. Heading zero looks down -Z. Keep headings
// unwrapped across 180 degrees so each bend takes the intended direction.
// progress, x, eye level, z, heading, pitch
type Key = [number, number, number, number, number, number]
export const keys: Key[] = [
  [0.71, -4.38, 1.62, 12.2, 0, 0],
  [0.717, -4.38, 1.62, 10.47, 0, -4],
  [0.725, -4.38, 2.23, 9.04, 0, -3],
  [0.736, -4.38, 2.23, 7.23, 0, -2],
  [0.746, -4.38, 2.23, 5.68, 4, -4],
  [0.756, -4.38, 2.23, 4.65, 28, -9],
  [0.768, -4.34, 2.23, 3.44, 94, -13],
  [0.78, -4.31, 2.17, 2.57, 130, -12],
  [0.796, -4.07, 2.14, 2.1, 129, -14],
  [0.805, -3.68, 2.21, 1.66, 68, -10],
  [0.812, -3.28, 2.21, 1.58, 24, -11],
  [0.828, -2.03, 2.21, 1.77, -17, -13],
  [0.835, -1.32, 2.21, 1.64, 10, -10],
  [0.844, -0.55, 2.21, 1.32, 43, -9],
  [0.86, 0.03, 2.21, 0.92, 38, -11],
  [0.871, 0.65, 2.21, 1.28, 80, -10],
  [0.876, 1.21, 2.21, 1.91, 136, -8],
  [0.886, 1.27, 2.12, 2.63, 147, -7],
  [0.894, 1.29, 2.07, 2.82, 143, -6],
  [0.899, 1.29, 2.21, 2.07, 240, -8],
  [0.903, -0.14, 2.21, 1.22, 306, -7],
  [0.908, -0.44, 2.21, 0.03, 351, -6],
  [0.91, -0.49, 2.21, -1.27, 335, -6],
  [0.912, -1.23, 2.21, -1.91, 329, -4],
  [0.915, -1.58, 2.21, -2.39, 360, -4],
  [0.919, -1.58, 2.21, -3.23, 360, -5],
  [0.923, -1.58, 2.21, -5.44, 358, -9],
  [0.926, -1.58, 1.77, -6.91, 337, -7],
  [0.934, -1.11, 1.73, -8.84, 247, -10],
  [0.939, -0.84, 1.82, -9.31, 211, -8],
  [0.943, -0.64, 2.4, -10.05, 190, -3],
  // Settle on the deck before accelerating into the aerial shot.
  [0.9455, -0.64, 2.4, -10.05, 190, -3],
  [0.948, 0.55, 4.61, -13.05, 182, -5],
  [0.96, 3.1, 7.65, -18.8, 189, -12],
  [0.98, 5.1, 10.28, -24.7, 191, -15],
  [1, 6.8, 11.9, -27.35, 193, -16],
]

// Use the same distance scale for scrubbing, the chapter links and the camera.
// A tight corner deserves time even when the eye barely moves in space.
// Leave room for the camera smoothing kernels at both ends of the walk.
export const walkPadding = 0.5
const marks = [
  [0, 0],
  [0.71, 13.845],
]
for (let i = 1; i < keys.length; i++) {
  const a = keys[i - 1],
    b = keys[i]
  const stride = Math.hypot(b[1] - a[1], 1.6 * (b[2] - a[2]), b[3] - a[3])
  const turn = Math.hypot(b[4] - a[4], b[5] - a[5])
  let duration = Math.hypot(stride / 3.35, turn / 112, 0.16)
  if (b[0] > 0.943) duration = Math.max(walkPadding, (b[0] - a[0]) * 34)
  marks.push([b[0], marks[i][1] + duration + (i === 1 || i === keys.length - 1 ? walkPadding : 0)])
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
