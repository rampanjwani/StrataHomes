import fs from 'node:fs'
const labels = [
  'Plot',
  'Groundwork',
  'Footings',
  'Slab',
  'Floor',
  'Frame',
  'Walls',
  'Roof',
  'Finishes',
  'Glazing',
  'Garden',
  'Entry',
  'Hall',
  'Living',
  'Laundry',
  'Bedroom',
  'Deck',
  'Aerial',
]
const pct = (a, q) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * q)] : 0)
const gaps = (a) => a.slice(1).map((v, i) => v - a[i])
export function load(file) {
  const d = JSON.parse(fs.readFileSync(file))
  const zero = d.events.find((e) => e[0] === 'tour-f1')?.[1] - d.marks[0][1]
  if (!Number.isFinite(zero)) throw Error('No trace marks')
  const stamps = [
    ...new Set(d.events.filter((x) => x[0] === 'Display::FrameDisplayed').map((x) => x[1] - zero)),
  ].sort((a, b) => a - b)
  return d.times.map(([id, t, end]) => {
    const frames = d.draws.filter((x, i) => x[0] >= t && x[0] <= end && x[1] !== d.draws[i - 1]?.[1])
    const display = stamps.filter((x) => x >= t && x <= end)
    return {
      id,
      name: labels[+id.slice(1)],
      ms: end - t,
      frames,
      display,
      intervals: gaps([t, ...frames.map((f) => f[0])]),
      present: gaps([t, ...display, end]),
    }
  })
}
export function stats(rows) {
  const sum = (k) => rows.reduce((v, r) => v + r[k].length, 0)
  const ms = rows.reduce((v, r) => v + r.ms, 0)
  const a = rows.flatMap((r) => r.intervals),
    f = rows.flatMap((r) => r.frames),
    p = rows.flatMap((r) => r.present)
  return [
    (sum('frames') * 1000) / ms,
    (sum('display') * 1000) / ms,
    pct(a, 0.95),
    pct(a, 0.99),
    Math.max(...a),
    pct(p, 0.95),
    pct(
      f.map((x) => x[4]),
      0.5,
    ),
    f.some((x) => x[7] != null) ? pct(f.map((x) => x[7]).filter(Number.isFinite), 0.5) : null,
    Math.min(...f.map((x) => x[2])),
    a.filter((t) => t > 33.34).length,
  ].map((n) => n === null ? null : Math.round(n * 10) / 10)
}
if (process.argv[1]?.endsWith('scroll-report.mjs')) {
  for (const file of process.argv.slice(2)) {
    const rows = load(file)
    console.log(file, '3D display p95 p99 max display95 cpu50 gpu50 minDPR gaps>33')
    if (!process.env.BRIEF) for (const r of rows) console.log(r.id, ...stats([r]))
    console.log('all', ...stats(rows))
  }
}
