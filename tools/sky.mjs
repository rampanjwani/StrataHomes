import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { FloatType } from 'three'
import fs from 'node:fs'
import sharp from 'sharp'
const b = fs.readFileSync('review/day.hdr')
const { data, width, height } = new HDRLoader()
  .setDataType(FloatType)
  .parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
const dst = Buffer.alloc(width * height * 3)
let max = 0,
  bright = 0
for (let i = 0; i < width * height; i++) {
  if (data[i * 4] > max) {
    max = data[i * 4]
    bright = i
  }
  for (let j = 0; j < 3; j++)
    dst[i * 3 + j] = Math.round(255 * Math.pow(Math.min(1, data[4 * i + j] / 3), 1 / 2.2))
}
console.log(
  max,
  (bright % width) / width,
  bright / width / height,
  data.slice(width * height, width * height + 4),
)
await sharp(dst, { raw: { width, height, channels: 3 } })
  .webp({ quality: 93 })
  .toFile('public/coast/sky.webp')
