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

// Load all roughness levels as one losslessly compressed atlas. Three's
// compressed cube container supports unpacked RGBA faces with explicit mips.
export async function prefiltered(name: string) {
  try {
    const response = await fetch(asset('./' + name + '-pmrem.webp'))
    if (!response.ok) return
    const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' })
    const size = image.width / 3
    const canvas = paintCanvas()
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(image, 0, 0)
    image.close()
    const faces = Array.from({ length: 6 }, (_, face) => {
      const mipmaps = []
      let top = 0
      for (let w = size; w >= 8; w >>= 1) {
        const pixels = ctx.getImageData((face % 3) * w, top + Math.floor(face / 3) * w, w, w)
        mipmaps.push({ width: w, height: w, data: new Uint8Array(pixels.data.buffer) })
        top += 2 * w
      }
      return { width: size, height: size, mipmaps }
    })
    const map = new T.CompressedCubeTexture(faces)
    map.colorSpace = T.SRGBColorSpace
    map.isPMREMTexture = true
    map.needsUpdate = true
    return map
  } catch {
    // Fall back to Three's live filter on browsers without bitmap decoding.
    return undefined
  }
}
