import * as T from 'three'
import { keys, scrollAt, travelLength, walkPadding } from './travel'

// Distances are measured in viewport heights. Precompute the speed of each
// segment and the gait phase, so stopping or reversing needs no frame history.
const times = keys.map((k) => scrollAt(k[0]) * travelLength)
times[0] += walkPadding
times[times.length - 1] -= walkPadding
const phase = [0]
for (let i = 1; i < keys.length; i++) {
  const a = keys[i - 1],
    b = keys[i]
  const steps = Math.hypot(b[1] - a[1], b[3] - a[3]) / 0.72
  phase.push(phase[i - 1] + steps)
}
const poses = keys.map((k, i) => [...k.slice(1), phase[i]])
const speeds = poses
  .slice(1)
  .map((pose, i) => pose.map((v, j) => (v - poses[i][j]) / (times[i + 1] - times[i])))

// Integral of quintic smoothstep. Replacing a sharp velocity change with
// this ramp rounds the line either side of the corner, with no spring lag.
function ramp(t: number, r: number) {
  if (t <= -r) return 0
  if (t >= r) return t
  const u = 0.5 + (0.5 * t) / r
  return 2 * r * u ** 4 * (2.5 - 3 * u + u * u)
}
function sample(time: number, axis: number, radius: number) {
  let value = poses[0][axis]
  for (let i = 0; i < speeds.length; i++) {
    const dt = time - times[i]
    if (dt <= -radius) break
    const weight = ramp(dt, radius) - ramp(time - times[i + 1], radius)
    value += speeds[i][axis] * weight
  }
  return value
}
export function walk(p: number, camera: T.PerspectiveCamera, reduced: boolean) {
  const t = scrollAt(p) * travelLength
  // Ease out of the approach and into the final aerial hold at zero speed.
  const first = times[0] - walkPadding,
    last = times[times.length - 1] + walkPadding
  const enter = T.MathUtils.smoothstep(t, first, first + 0.5)
  const exit = T.MathUtils.smoothstep(t, last - 0.6, last)
  const clock = t
  const x = sample(clock, 0, 0.32),
    y = sample(clock, 1, 0.36),
    z = sample(clock, 2, 0.32)
  // Let the gaze lead the feet, keeping the horizon level on the landings.
  const gaze = clock + 0.085 * enter * (1 - exit)
  const yaw = T.MathUtils.degToRad(sample(gaze, 3, 0.84))
  const pitch = T.MathUtils.degToRad(sample(gaze, 4, 0.68))
  const envelope = reduced ? 0 : enter * (1 - T.MathUtils.smoothstep(p, 0.938, 0.943))
  const step = sample(clock, 5, 0.32) * Math.PI
  const sway = 0.006 * Math.sin(step) * envelope
  const rise = 0.004 * Math.sin(2 * step) * envelope
  camera.position.set(x + Math.cos(yaw) * sway, y + rise, z + Math.sin(yaw) * sway)
  camera.rotation.set(pitch, -yaw, 0, 'YXZ')
}
