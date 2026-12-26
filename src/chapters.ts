import { progressAt, scrollAt, travelLength, walkingScroll } from './travel'
import { STORY_BEATS as beats } from './content'

// Navigation always samples the surveyed path, including between chapter stops.
export function chapterNavigation(
  update: (p: number, moving: boolean, now?: number) => void,
  showEnd: (visible: boolean) => void,
  preparing = false,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const wide = matchMedia('(min-width: 769px)')
  const spring = walkingScroll()
  const stops = beats.map((b) => scrollAt(b.jumpProgress))
  let index = 0,
    position = 0,
    target = 0,
    raf = 0,
    last = 0,
    pending = 0
  let sampled = false
  let queued: [number, boolean] | undefined
  function advance(now: number) {
    // Avoid filling the GPU queue on high-refresh desktop displays.
    // Integrate the whole elapsed time on the next tick, preserving speed.
    if (sampled && wide.matches && now - last < 7.8 && now > last) {
      raf = requestAnimationFrame(advance)
      return
    }
    const dt = Math.max(1, now - last)
    sampled = true
    last = now
    // Preserve velocity through the deck-to-aerial move and on reversal.
    position = spring.advance(position, target, dt)
    if (Math.abs(target - position) * travelLength < 0.001) {
      position = target
      spring.reset()
      raf = 0
      if (pending) step(pending)
    } else raf = requestAnimationFrame(advance)
    update(progressAt(position), raf !== 0, now)
  }
  function go(next: number, direct = false) {
    // Retain early input without advancing past poses the visitor never saw.
    if (preparing) {
      queued = [Math.max(0, Math.min(beats.length, next)), direct]
      showEnd(next >= beats.length)
      return
    }
    pending = 0
    next = Math.min(beats.length, Math.max(0, next))
    const wasEnd = index === beats.length
    const closing = next === beats.length
    if (wasEnd !== closing) showEnd(closing)
    index = next
    target = stops[Math.min(index, beats.length - 1)]
    // The enquiry panel shares the final pose. Opening and dismissing it
    // should leave the renderer and its camera untouched.
    if (!direct && (closing || wasEnd) && position === target && !raf) return
    if (direct || closing || wasEnd || reduced.matches) {
      cancelAnimationFrame(raf)
      raf = 0
      spring.reset()
      position = target
      update(beats[Math.min(index, beats.length - 1)].jumpProgress, false)
    } else if (!raf) {
      sampled = false
      last = performance.now()
      raf = requestAnimationFrame(advance)
    }
  }
  function step(dir: number) {
    if (raf && !reduced.matches) {
      if (Math.sign(target - position) === dir) {
        pending = dir
        return
      }
      // Reverse from the current camera pose, even partway through a room.
    }
    go((queued?.[0] ?? index) + dir)
  }
  function blocked(e: Event) {
    if (document.querySelector('[role="dialog"],.audit-panel')) return true
    const field = e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable]')
    if (!field) return false
    // Hover alone shouldn't trap the wheel when the form fades in under it.
    return e.type !== 'wheel' || field === document.activeElement || field.scrollHeight > field.clientHeight + 1
  }
  let lastWheel = -Infinity,
    accum = 0,
    latched = false
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || blocked(e) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    const now = performance.now()
    if (now - lastWheel > 160 || accum * e.deltaY < 0) {
      accum = 0
      latched = false
    }
    lastWheel = now
    accum += e.deltaY * (e.deltaMode ? 18 : 1)
    if (!latched && Math.abs(accum) >= 12) {
      latched = true
      step(Math.sign(accum))
    }
  }
  let start: number | null = null
  function down(e: TouchEvent) {
    start = e.touches.length === 1 && !blocked(e) ? e.touches[0].clientY : null
  }
  function up(e: TouchEvent) {
    if (start === null || blocked(e)) return
    const delta = start - e.changedTouches[0].clientY
    start = null
    if (Math.abs(delta) > 38) step(Math.sign(delta))
  }
  function key(e: KeyboardEvent) {
    if (blocked(e) || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === ' ' && e.target instanceof HTMLElement && e.target.closest('button,a')) return
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) step(e.shiftKey ? -1 : 1)
    else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) step(-1)
    else if (e.key === 'Home') go(0, true)
    else if (e.key === 'End') go(beats.length, true)
    else return
    e.preventDefault()
  }
  window.addEventListener('wheel', wheel, { passive: true })
  window.addEventListener('touchstart', down, { passive: true })
  window.addEventListener('touchend', up)
  window.addEventListener('keydown', key)
  return {
    go,
    step,
    resume() {
      preparing = false
      const request = queued
      queued = undefined
      if (request) go(...request)
    },
    dispose() {
      cancelAnimationFrame(raf)
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchend', up)
      window.removeEventListener('keydown', key)
    },
  }
}
