const params = new URLSearchParams(location.search)

export function surfaceSize(element?: HTMLElement, inView = true) {
  return {
    clientWidth: element?.clientWidth ?? innerWidth,
    clientHeight: element?.clientHeight ?? innerHeight,
    ratio: devicePixelRatio,
    matches: matchMedia('(prefers-reduced-motion: reduce)').matches,
    hidden: document.hidden || !inView,
  }
}

function createChannel(element?: HTMLElement) {
  if (
    !window.Worker ||
    !window.OffscreenCanvas ||
    !HTMLCanvasElement.prototype.transferControlToOffscreen ||
    params.has('localRenderer') ||
    params.has('bakeRoom')
  )
    return null
  const canvas = document.createElement('canvas')
  const size = surfaceSize(element)
  let worker: Worker | undefined
  try {
    const surface = canvas.transferControlToOffscreen()
    worker = new Worker(new URL('./scene.worker.ts', import.meta.url), { type: 'module' })
    // On a slow UI download the worker may be ready before the host exists.
    const early: MessageEvent[] = []
    worker.onmessage = (event) => early.push(event)
    worker.onerror = () => early.push(new MessageEvent('message', { data: { type: 'failed' } }))
    worker.postMessage(
      {
        type: 'start',
        size,
        canvas: surface,
        origin: performance.timeOrigin,
        base: document.baseURI,
        trace: params.has('traceFrames'),
      },
      [surface],
    )
    return { canvas, worker, size, early }
  } catch {
    worker?.terminate()
    return null
  }
}

let warming: ReturnType<typeof createChannel> | undefined

export function warmRenderer() {
  warming = createChannel()
}
export function takeChannel(element: HTMLElement) {
  const next = warming === undefined ? createChannel(element) : warming
  warming = undefined
  return next
}
