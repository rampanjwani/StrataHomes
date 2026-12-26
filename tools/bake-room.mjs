// Bake the finished room once. No cube cameras or secondary scenes run on scroll.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
const street = process.argv.includes('--street')
const server = await createServer({
  server: { host: '127.0.0.1', port: 4405, hmr: false },
  plugins: [
    {
      name: 'capture-interior',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/scene.ts'))
          return code.replace(
            'renderer.render(scene, camera)',
            'renderer.render(scene, camera); window.captureRoom={T,renderer,scene}',
          )
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 480 }, reducedMotion: 'reduce' })
  page.on('pageerror', console.error)
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 500))
  })
  await page.goto(server.resolvedUrls.local[0] + '?bakeRoom')
  await page.waitForFunction(() => window.__villa?.getAudit().meshes > 0, undefined, { timeout: 120000 })
  if (!street) {
    await page.evaluate(() => window.__villa.setProgress(0.53))
    await page.waitForLoadState('networkidle')
    const picture = await page.evaluate(() => {
      const { T, renderer, scene } = window.captureRoom
      const camera = new T.PerspectiveCamera(26, 1.32, 0.1, 550)
      camera.position.set(-6, 2.15, -20)
      camera.lookAt(-25, 4.75, -98)
      renderer.setSize(1280, 970)
      renderer.shadowMap.needsUpdate = true
      renderer.render(scene, camera)
      const data = renderer.domElement.toDataURL()
      renderer.setSize(800, 480)
      return data.split(',')[1]
    })
    await sharp(Buffer.from(picture, 'base64')).webp({ quality: 92 }).toFile('public/interior/shore-print.webp')
  }
  await page.evaluate((outside) => {
    window.__villa.setProgress(outside ? 0.612 : 0.8159)
  }, street)
  await page.waitForLoadState('networkidle')
  const data = await page.evaluate((street) => {
    const { T, renderer, scene } = window.captureRoom
    const target = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType })
    const probe = new T.CubeCamera(0.04, 250, target)
    if (street) probe.position.set(0, 2.45, 9.86)
    else probe.position.set(-1.38, 1.96, 1.13)
    renderer.shadowMap.needsUpdate = true
    probe.update(renderer, scene)
    const flat = new T.WebGLRenderTarget(1024, 512)
    const plane = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { cube: { value: target.texture } },
        vertexShader: 'varying vec2 tex;void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `varying vec2 tex; uniform samplerCube cube;
     void main(){
       vec2 a=(tex-.5)*vec2(6.2831853,-3.14159265);
       vec3 d=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
       gl_FragColor=vec4(pow(max(textureCube(cube,d).rgb*.45,vec3(0.)),vec3(.454545)),1.);
     }`,
      }),
    )
    renderer.setRenderTarget(flat)
    renderer.render(plane, new T.OrthographicCamera(-1, 1, 1, -1, 0, 1))
    const pixels = new Uint8Array(1024 * 512 * 4)
    renderer.readRenderTargetPixels(flat, 0, 0, 1024, 512, pixels)
    return btoa(
      Array.from({ length: 512 }, (_, i) =>
        String.fromCharCode(...pixels.subarray(i * 4096, (i + 1) * 4096)),
      ).join(''),
    )
  }, street)
  await sharp(Buffer.from(data, 'base64'), { raw: { width: 1024, height: 512, channels: 4 } })
    .removeAlpha()
    .webp({ quality: 93 })
    .toFile(street ? 'public/coast/street-reflection.webp' : 'public/interior/room-reflection.webp')
} finally {
  await browser.close()
  await server.close()
}
