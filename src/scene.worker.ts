import { setAssetRoot } from './renderAssets'
import { mountVillaScene, type SceneController, type RenderSurface } from './scene'

let controller: SceneController
let host: RenderSurface
let live = false
self.onmessage = ({ data }) => {
  if (data.type === 'start') {
    setAssetRoot(data.base)
    host = {
      ...data.size,
      surface: data.canvas,
      onLive() {
        if (live) return
        live = true
        const marks = performance
          .getEntriesByType('mark')
          .map((m) => [m.name, m.startTime + performance.timeOrigin - data.origin])
        postMessage({ type: 'ready', audit: controller.getAudit(), marks })
      },
    }
    if (data.trace)
      host.profile = (r, p, draw) => {
        const start = performance.now()
        const shadow = Number(r.shadowMap.needsUpdate)
        draw()
        const elapsed = performance.now() - start
        const { triangles, calls } = r.info.render
        postMessage({
          type: 'trace',
          frame: [
            start + performance.timeOrigin - data.origin,
            p,
            r.getPixelRatio(),
            shadow,
            elapsed,
            triangles,
            calls,
            null,
          ],
          memory: r.info.memory,
        })
      }
    controller = mountVillaScene(host, undefined, undefined, () => postMessage({ type: 'failed' }))
    if (data.trace) {
      const gl = host.surface.getContext('webgl2')!
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      postMessage({ type: 'device', gpu: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) })
    }
  } else if (data.type === 'size') {
    Object.assign(host, data.size)
    host.onChange?.()
  } else if (data.type === 'move') {
    controller.setProgress(data.progress, data.moving, performance.now())
    postMessage({ type: 'done' })
  } else if (data.type === 'wall') controller.setTestWallHidden(data.hidden)
  else if (data.type === 'pose') controller.setCameraPose?.(data.pos, data.look)
}
