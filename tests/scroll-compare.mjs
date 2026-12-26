import { load, stats } from './scroll-report.mjs'
import assert from 'node:assert/strict'
const [before = 'baseline', after = 'final'] = process.argv.slice(2)
const summary = [],
  detail = []
for (const device of ['pc', 'phone']) {
  const all = []
  for (const label of [before, after]) {
    const runs = Array.from({ length: 4 }, (_, i) => load('review/' + label + '-' + device + i + '.json'))
    for (const run of runs) assert.equal(run.length, 34)
    for (const [trip, rows] of [
      ['First', runs[0]],
      ['Warm', runs.slice(1).flat()],
    ]) {
      const [fps, display, p95, p99, worst, display95, cpu, gpu, min, slow] = stats(rows)
      const misses = rows.filter((r) => r.frames.length * 1000 < 60 * r.ms).length
      summary.push([
        device === 'pc' ? 'Desktop' : 'Compact',
        label,
        trip,
        fps,
        p95,
        p99,
        worst,
        slow,
        misses + '/' + rows.length,
        display95,
        cpu,
        gpu,
      ])
      all.push(rows)
    }
  }
  detail.push(['### ' + (device === 'pc' ? 'Desktop' : 'Compact')])
  for (const { id, name } of all[0]) {
    detail.push([
      id,
      name,
      ...all.flatMap((rows) => {
        const [fps, , p95] = stats(rows.filter((r) => r.id === id))
        return [fps, p95]
      }),
    ])
  }
}
function table(head, rows) {
  console.log('| ' + head.join(' | ') + ' |')
  console.log('|' + head.map((_, i) => (i < 2 ? '---' : '---:')).join('|') + '|')
  for (const row of rows) console.log('| ' + row.join(' | ') + ' |')
  console.log()
}
table(
  ['Viewport', 'Build', 'Trip', 'FPS', 'p95', 'p99', 'Max', '>33 ms', 'Below 60', 'Display p95', 'CPU', 'GPU'],
  summary,
)
for (let i = 0; i < detail.length; i += 35) {
  console.log(detail[i][0] + '\n')
  table(
    [
      'Move',
      'Destination',
      'First before',
      'p95',
      'Warm before',
      'p95',
      'First after',
      'p95',
      'Warm after',
      'p95',
    ],
    detail.slice(i + 1, i + 35),
  )
}
