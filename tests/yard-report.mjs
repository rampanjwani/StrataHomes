import { load, stats } from './scroll-report.mjs'
import fs from 'node:fs'
const files = process.argv.slice(2)
for (const file of files) {
  const raw = JSON.parse(fs.readFileSync(file))
  const rows = load(file)
  const [fps, display, p95, p99, max, display95, cpu, , , slow] = stats(rows)
  const missed = rows.filter((r) => r.frames.length * 1000 < 60 * r.ms).map((r) => r.id)
  const frames = rows.flatMap((r) => r.frames)
  const worst = rows.map((r) => [r.id, stats([r])[0]]).sort((a, b) => a[1] - b[1])[0]
  const full = Math.max(...frames.map((f) => f[2]))
  const restore = rows.filter((r) => r.frames.at(-1)?.[2] === full).length
  const overBudget = rows.flatMap((r) => r.intervals).filter((ms) => ms > 1000 / 60).length
  console.log('Frames over 16.67 ms',overBudget,'of',frames.length)
  console.log(file, JSON.stringify({ fps, display, p95, p99, max, display95, cpu, slow, missed, worst, restore }))
  console.log('startup', raw.startup?.['first-contentful-paint'], raw.startup?.['villa-live'])
  console.log('move 3D-FPS display-FPS p95-ms max-ms render-ms shadow-refresh')
  for (const id of ['f1', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f17', 'r16', 'r10', 'r9', 'r8']) {
    const r = rows.find((r) => r.id === id)
    const [fps, display, p95, p99, max, display95, cpu] = stats([r])
    const shadow = r.frames.filter((x) => x[3]).length
    console.log(id, fps, display, p95, max, cpu, Math.round((100 * shadow) / r.frames.length) + '%')
  }
}
