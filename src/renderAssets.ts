import * as T from 'three'

// OffscreenCanvas uses ImageBitmap rather than HTMLImageElement. Decode with
// the texture's requested orientation because WebGL ignores flipY for bitmaps.
let base: string | undefined
export function setAssetRoot(url: string) {
  base = url
}
export function asset(path: string) {
  return base ? new URL(path, base).href : path
}
export function paintCanvas() {
  return typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
}
export function textures(manager = T.DefaultLoadingManager) {
  if (!base) return new T.TextureLoader(manager)
  return {
    load(path: string, done?: () => void) {
      const url = asset(path)
      const texture = new T.Texture()
      manager.itemStart(url)
      fetch(url)
        .then((response) => {
          if (!response.ok) throw Error('Image unavailable ' + url)
          return response.blob()
        })
        .then((blob) =>
          createImageBitmap(blob, {
            imageOrientation: texture.flipY ? 'flipY' : 'from-image',
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
          }),
        )
        .then((bitmap) => {
          texture.image = bitmap
          texture.needsUpdate = true
          done?.()
        })
        .catch((err) => {
          manager.itemError(url)
          console.error(err)
        })
        .finally(() => manager.itemEnd(url))
      return texture
    },
  }
}
