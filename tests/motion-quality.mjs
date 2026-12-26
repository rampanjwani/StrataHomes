import assert from 'node:assert/strict'
import { motionQuality } from '../src/motionQuality.ts'
for (const max of [1, 1.35, 1.65]) {
  const quality = motionQuality(max)
  let time = 1
  function move(dt, busy = true, n = 1) {
    let ratio
    for (let i = 0; i < n; i++) ratio = quality.sample((time += dt), true, busy)
    return ratio
  }
  assert.equal(move(16.667, true, 180), max)
  assert.equal(move(440), max)
  assert.equal(quality.deferShadows, false)
  assert.equal(move(28, false, 60), max)
  assert.equal(quality.deferShadows, true)
  assert.equal(move(25, true, 12), max * 0.9)
  assert.equal(move(25, true, 50), max * 0.7)
  assert.equal(move(11, true, 26), max * 0.7)
  assert.equal(move(11, true, 85), max * 0.8)
  assert.equal(quality.sample((time += 20), false, false), max)
  assert.equal(quality.deferShadows, false)
  assert.equal(move(16, true, 40), max)
}
console.log('Quality floor, recovery, CPU stalls and 60 FPS stability passed.')
