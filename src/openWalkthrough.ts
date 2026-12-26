import { takeChannel, surfaceSize } from './renderChannel'
import { emptyAudit } from './initialAudit'
import type { SceneController } from './scene'
import type { HouseAudit } from './house'

export async function openWalkthrough(
  container: HTMLElement,
  loaded: (audit: HouseAudit) => void,
  progressChanged: (p: number) => void,
  failed: () => void,
): Promise<SceneController> {
  let disposed = false
  const local = async () => {
    const { mountVillaScene } = await import('./scene')
    if (disposed) throw Error('Disposed walkthrough')
    return mountVillaScene(container, loaded, progressChanged, failed)
  }
  const channel = takeChannel(container)
  if (!channel) return local()
  const { canvas, worker, early } = channel
  canvas.style.visibility = 'hidden'
  container.replaceChildren(canvas)
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  let inView = true
  const size = () => surfaceSize(container, inView)
  const resize = () => worker.postMessage({ type: 'size', size: size() })
  const observer = new IntersectionObserver(([e]) => {
    if (inView !== e.isIntersecting) {
      inView = e.isIntersecting
      resize()
    }
  })
  observer.observe(container)
  window.addEventListener('resize', resize)
  media.addEventListener('change', resize)
  document.addEventListener('visibilitychange', resize)
  let stopped = false
  function stop() {
    stopped = true
    worker.terminate()
    observer.disconnect()
    window.removeEventListener('resize', resize)
    media.removeEventListener('change', resize)
    document.removeEventListener('visibilitychange', resize)
  }
  let fallback: SceneController | undefined
  let audit: HouseAudit | undefined
  let progress = 0,
    hidden = false,
    busy = false
  // Pace draws with the page compositor. If the GPU falls behind, keep only
  // the most recent requested pose, including the final full-quality frame.
  let pending: { type: 'move'; progress: number; moving: boolean } | undefined
  function flush() {
    if (!pending || busy || !audit || stopped) return
    busy = true
    worker.postMessage(pending)
    pending = undefined
  }
  async function recover() {
    if (stopped) return
    stop()
    try {
      fallback = await local()
      if (progress) fallback.setProgress(progress)
      if (hidden) fallback.setTestWallHidden(hidden)
    } catch {
      if (!disposed) failed()
    }
  }
  worker.onerror = recover
  worker.onmessage = ({ data }) => {
    if (stopped) return
    if (data.type === 'ready') {
      audit = data.audit
      for (const [name, startTime] of data.marks) performance.mark(name, { startTime })
      canvas.style.visibility = ''
      performance.mark('villa-live')
      loaded(data.audit)
      flush()
    } else if (data.type === 'done') {
      busy = false
      flush()
    } else if (data.type === 'failed') recover()
    else if (data.type === 'trace' || data.type === 'device')
      window.dispatchEvent(new CustomEvent('villa-frame', { detail: data }))
  }
  const actual = size()
  if (
    actual.clientWidth !== channel.size.clientWidth ||
    actual.clientHeight !== channel.size.clientHeight ||
    actual.matches !== channel.size.matches ||
    actual.hidden !== channel.size.hidden
  )
    resize()
  // Let the caller install its controller before replaying an early ready
  // notification. A queued Home or End navigation may use it immediately.
  if (early.length)
    setTimeout(() => {
      for (const event of early.splice(0)) worker.onmessage?.call(worker, event)
    }, 0)
  return {
    getAudit: () => fallback?.getAudit() ?? audit ?? emptyAudit,
    getProgress: () => fallback?.getProgress() ?? progress,
    isTestWallHidden: () => fallback?.isTestWallHidden() ?? hidden,
    setTestWallHidden(value) {
      if (fallback) return fallback.setTestWallHidden(value)
      hidden = value
      worker.postMessage({ type: 'wall', hidden })
    },
    setCameraPose(pos, look) {
      if (fallback) return fallback.setCameraPose?.(pos, look)
      worker.postMessage({ type: 'pose', pos, look })
    },
    setProgress(p, moving = false, now) {
      if (fallback) return fallback.setProgress(p, moving, now)
      progress = Math.max(0, Math.min(1, p))
      progressChanged(progress)
      pending = { type: 'move', progress, moving }
      flush()
    },
    dispose() {
      disposed = true
      stop()
      fallback?.dispose()
    },
  }
}
