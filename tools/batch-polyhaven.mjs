import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { optimizeGlbFile } from './optimize-glb.mjs'

const root = process.cwd()
const csvPath = path.join(root, 'originals/candidates/Poly Haven inventory.csv')
const statsPath = path.join(root, 'tools/furniture-export-stats.json')
const outDir = path.join(root, 'public/library/furniture')
fs.mkdirSync(outDir, { recursive: true })

const rows = fs
  .readFileSync(csvPath, 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(',')[0].trim())
  .filter(Boolean)

const existingStats = fs.existsSync(statsPath) ? JSON.parse(fs.readFileSync(statsPath, 'utf8')) : {}
const todo = rows.filter((id) => !(fs.existsSync(path.join(outDir, `${id}.glb`)) && existingStats[id]))

console.log(`Poly Haven total=${rows.length}, remaining=${todo.length}`)

const BLENDER = 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe'
const WORKERS = 4

if (todo.length > 0) {
  const chunks = Array.from({ length: WORKERS }, () => [])
  todo.forEach((id, i) => chunks[i % WORKERS].push(id))

  await Promise.all(
    chunks.map((chunk, wIdx) => {
      if (chunk.length === 0) return Promise.resolve()
      const shardPath = path.join(root, 'tools', `furniture-shard-${wIdx}.json`)
      return new Promise((resolve, reject) => {
        const proc = spawn(
          BLENDER,
          ['--background', '--python', path.join(root, 'tools/export-polyhaven.py')],
          {
            cwd: root,
            env: {
              ...process.env,
              ONLY_IDS: chunk.join(','),
              STATS_OUT: shardPath,
              SKIP_EXISTING: '1',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        )
        proc.stdout.on('data', (d) => {
          for (const line of d.toString().split(/\r?\n/)) {
            if (line.startsWith('[')) console.log(`[W${wIdx}] ${line}`)
          }
        })
        proc.stderr.on('data', (d) => {
          const s = d.toString().trim()
          if (s && s.includes('Error')) console.error(`[W${wIdx} ERR] ${s}`)
        })
        proc.on('close', (code) => {
          if (code !== 0) reject(new Error(`Worker ${wIdx} exited ${code}`))
          else resolve()
        })
      })
    }),
  )
}

// Merge shards + existing stats
const merged = { ...existingStats }
for (let w = 0; w < WORKERS; w++) {
  const sp = path.join(root, 'tools', `furniture-shard-${w}.json`)
  if (fs.existsSync(sp)) {
    Object.assign(merged, JSON.parse(fs.readFileSync(sp, 'utf8')))
    fs.unlinkSync(sp)
  }
}

// Optimize all furniture GLBs cleanly with sharp (1024px WebP RGB/RGBA + lossless PNG grayscale)
console.log('Optimizing furniture GLBs...')
for (const id of rows) {
  const glb = path.join(outDir, `${id}.glb`)
  if (!fs.existsSync(glb)) continue
  const r = await optimizeGlbFile(glb, 1024, 88)
  if (merged[id]) merged[id].glbBytes = r.after
}

fs.writeFileSync(statsPath, JSON.stringify(merged, null, 2))
console.log(`ALL POLY HAVEN DONE: ${Object.keys(merged).length}/${rows.length}`)
