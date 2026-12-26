// Sample consecutive moving frames only. A single compilation / GC spike
// should not cause a canvas resize. Keep the UI at CSS resolution.
export function motionQuality(maxRatio: number) {
  let level = 0,
    last = 0,
    duration = 0,
    count = 0,
    late = 0,
    busy = 0,
    fast = 0,
    pressure = 0,
    limited = false,
    recovery = 0
  function clear() {
    duration = count = late = busy = 0
  }
  return {
    get deferShadows() {
      return last !== 0 && limited
    },
    sample(now: number, moving: boolean, gpuBusy: boolean) {
      const dt = now - last
      if (!moving || !last || dt <= 0 || dt > 100) {
        clear()
        fast = 0
        pressure = 0
        if (!moving) level = 0
      } else {
        // Shadow submissions can be CPU-bound even at low resolution.
        // Require sustained misses and recover gradually to avoid oscillation.
        pressure = Math.min(14, Math.max(0, pressure + (dt > 20 ? 1 : -1)))
        // Retain the measured load across neighboring steps. Repeatedly
        // restarting at maximum shadow frequency causes a hitch at each wheel tick.
        if (pressure >= 3) limited = true
        recovery = dt < 14 ? recovery + 1 : 0
        if (recovery >= 45) limited = false
        duration += dt
        count++
        if (dt > 18) late++
        if (gpuBusy) busy++
        if (duration >= 270 && count >= 6) {
          const avg = duration / count
          // Reallocating a native canvas for a marginal miss can cost
          // several frames. Reserve that tradeoff for sustained pressure.
          const threshold = maxRatio <= 1 ? 22 : 17.3
          if (avg > threshold && late >= count * 0.22 && busy >= count * 0.3) {
            level = Math.min(3, level + 1)
            fast = 0
          } else if (avg < 13 && late <= 1) {
            if (++fast >= 3) {
              level = Math.max(0, level - 1)
              fast = 0
            }
          } else fast = 0
          clear()
        }
      }
      last = moving ? now : 0
      return maxRatio * (1 - level * 0.1)
    },
  }
}
