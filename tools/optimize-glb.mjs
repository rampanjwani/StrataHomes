import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

function parseGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('Invalid GLB magic')
  const totalLen = buf.readUInt32LE(8)
  let off = 12
  let json = null
  let bin = Buffer.alloc(0)
  while (off < totalLen) {
    const chunkLen = buf.readUInt32LE(off)
    const chunkType = buf.readUInt32LE(off + 4)
    const data = buf.subarray(off + 8, off + 8 + chunkLen)
    if (chunkType === 0x4e4f534a) {
      json = JSON.parse(data.toString('utf8'))
    } else if (chunkType === 0x004e4942) {
      bin = data
    }
    off += 8 + chunkLen
  }
  return { json, bin }
}

function writeGlb(json, bin) {
  const jsonStr = JSON.stringify(json)
  const jsonRaw = Buffer.from(jsonStr, 'utf8')
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)])

  const binPad = (4 - (bin.length % 4)) % 4
  const binChunk = Buffer.concat([bin, Buffer.alloc(binPad, 0x00)])

  const totalLen = 12 + 8 + jsonChunk.length + (binChunk.length ? 8 + binChunk.length : 0)
  const out = Buffer.alloc(totalLen)
  out.writeUInt32LE(0x46546c67, 0)
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(totalLen, 8)
  out.writeUInt32LE(jsonChunk.length, 12)
  out.writeUInt32LE(0x4e4f534a, 16)
  jsonChunk.copy(out, 20)
  if (binChunk.length) {
    const bOff = 20 + jsonChunk.length
    out.writeUInt32LE(binChunk.length, bOff)
    out.writeUInt32LE(0x004e4942, bOff + 4)
    binChunk.copy(out, bOff + 8)
  }
  return out
}

export async function optimizeGlbFile(filePath, maxDim = 2048, quality = 90) {
  const before = fs.statSync(filePath).size
  const rawGlb = fs.readFileSync(filePath)
  const { json, bin } = parseGlb(rawGlb)
  const images = json.images || []
  const bvs = json.bufferViews || []
  if (!images.length || !bvs.length) return { before, after: before, changed: 0 }

  // Map image bufferViews cleanly
  const imgBvMap = new Map()
  for (let i = 0; i < images.length; i++) {
    const bvIdx = images[i].bufferView
    if (bvIdx !== undefined) {
      if (!imgBvMap.has(bvIdx)) imgBvMap.set(bvIdx, [])
      imgBvMap.get(bvIdx).push(i)
    }
  }

  let changed = 0
  const replacements = new Map() // bvIdx -> { buf, mime }

  for (const [bvIdx, imgIndices] of imgBvMap.entries()) {
    const bv = bvs[bvIdx]
    const start = bv.byteOffset || 0
    const slice = bin.subarray(start, start + bv.byteLength)
    try {
      const meta = await sharp(slice).metadata()
      const w = meta.width || 0
      const h = meta.height || 0
      const ch = meta.channels || 3
      const needsResize = w > maxDim || h > maxDim
      const isWebp = meta.format === 'webp'
      if (isWebp && !needsResize) continue

      let pipe = sharp(slice)
      if (needsResize) {
        pipe = pipe.resize(maxDim, maxDim, { fit: 'inside', withoutEnlargement: true })
      }
      if (ch >= 3) {
        const outBuf = await pipe.webp({ quality }).toBuffer()
        if (outBuf.length < slice.length || needsResize) {
          replacements.set(bvIdx, { buf: outBuf, mime: 'image/webp', imgIndices })
          changed++
        }
      } else if (needsResize || slice.length > 200_000) {
        const outBuf = await pipe.png({ compressionLevel: 9 }).toBuffer()
        if (outBuf.length < slice.length || needsResize) {
          replacements.set(bvIdx, { buf: outBuf, mime: 'image/png', imgIndices })
          changed++
        }
      }
    } catch {
      // Leave unusual image format untouched
    }
  }

  if (!changed) return { before, after: before, changed: 0 }

  // Rebuild BIN preserving 4-byte alignment for every bufferView and bit-exact mesh/draco data
  const newChunks = []
  let cursor = 0
  for (let i = 0; i < bvs.length; i++) {
    const bv = bvs[i]
    const rep = replacements.get(i)
    const slice = rep ? rep.buf : bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)
    const pad = (4 - (cursor % 4)) % 4
    if (pad) {
      newChunks.push(Buffer.alloc(pad, 0))
      cursor += pad
    }
    bv.byteOffset = cursor
    bv.byteLength = slice.length
    newChunks.push(slice)
    cursor += slice.length
    if (rep) {
      for (const idx of rep.imgIndices) images[idx].mimeType = rep.mime
    }
  }
  if (json.buffers?.[0]) json.buffers[0].byteLength = cursor

  // Mirror source index into EXT_texture_webp if glTF validator / loaders inspect it
  let usedWebp = false
  for (const tex of json.textures || []) {
    if (tex.source !== undefined && images[tex.source]?.mimeType === 'image/webp') {
      usedWebp = true
      tex.extensions = tex.extensions || {}
      if (!tex.extensions.EXT_texture_webp) {
        tex.extensions.EXT_texture_webp = { source: tex.source }
      }
    }
  }
  if (usedWebp) {
    json.extensionsUsed = json.extensionsUsed || []
    if (!json.extensionsUsed.includes('EXT_texture_webp')) {
      json.extensionsUsed.push('EXT_texture_webp')
    }
  }

  const outBuf = writeGlb(json, Buffer.concat(newChunks))
  if (outBuf.length < before) {
    const tmp = `${filePath}.opt.glb`
    fs.writeFileSync(tmp, outBuf)
    fs.renameSync(tmp, filePath)
    return { before, after: outBuf.length, changed }
  }
  return { before, after: before, changed: 0 }
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const targetDir = process.argv[2] || 'public/library/houses'
  const maxDim = Number(process.argv[3] || 2048)
  const quality = Number(process.argv[4] || 90)
  const files = fs.readdirSync(targetDir).filter((f) => f.endsWith('.glb'))
  for (const f of files) {
    const fp = path.join(targetDir, f)
    const r = await optimizeGlbFile(fp, maxDim, quality)
    console.log(
      f,
      `${(r.before / 1048576).toFixed(2)} MB -> ${(r.after / 1048576).toFixed(2)} MB (${r.changed} textures)`,
    )
  }
}
