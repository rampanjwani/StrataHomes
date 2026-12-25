import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const root = process.cwd()
const daeDir = path.join(root, '_staging/modern_apt/source_unpacked')
const outDir = path.join(root, 'public/library/houses')
fs.mkdirSync(outDir, { recursive: true })
const outFile = path.join(outDir, 'modern-apartment-interior.glb')

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.dae': 'application/xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  if (urlPath === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end(`<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

window.convertDAE = async () => {
  const manager = new THREE.LoadingManager();
  let resolveDone;
  const allDone = new Promise((r) => { resolveDone = r; });
  manager.onLoad = () => resolveDone();
  const loader = new ColladaLoader(manager);
  const collada = await loader.loadAsync('/dae/model.dae');
  await allDone;
  let meshes = 0, tris = 0;
  const mats = new Set();
  const imgs = new Set();
  const textures = [];
  collada.scene.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m) continue;
        mats.add(m);
        if (m.map) {
          textures.push(m.map);
          if (!m.map.image || !m.map.image.width) {
            m.map = null;
          } else {
            imgs.add(m.map.image.src);
          }
        }
        // Convert Phong/Lambert/Basic cleanly to Standard PBR preserving gloss/transparency
        if (m.isMeshPhongMaterial || m.isMeshLambertMaterial) {
          const std = new THREE.MeshStandardMaterial({
            name: m.name,
            color: m.color,
            map: m.map,
            transparent: m.transparent,
            opacity: m.opacity,
            side: THREE.DoubleSide,
            roughness: m.isMeshPhongMaterial ? Math.max(0.18, 1 - Math.min(1, (m.shininess || 30) / 120)) : 0.78,
            metalness: 0.05,
            emissive: m.emissive || new THREE.Color(0),
            emissiveIntensity: m.emissiveIntensity ?? 1,
          });
          if (Array.isArray(o.material)) {
            o.material[o.material.indexOf(m)] = std;
          } else {
            o.material = std;
          }
        }
      }
    }
  });
  await Promise.all(textures.map((t) => (t.image && t.image.decode ? t.image.decode().catch(() => {}) : null)));
  const box = new THREE.Box3().setFromObject(collada.scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(collada.scene, { binary: true });
  const bytes = new Uint8Array(glb);
  // Chunk base64 transfer back to Node
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 32768) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  }
  return {
    b64: btoa(chunks.join('')),
    meta: {
      meshes,
      triangles: Math.round(tris),
      materials: mats.size,
      images: imgs.size,
      lights: [],
      cameras: collada.cameras ? Object.keys(collada.cameras) : [],
      worldBg: [0.85, 0.87, 0.9],
      blenderSize: [+size.x.toFixed(2), +size.y.toFixed(2), +size.z.toFixed(2)],
    },
  };
};
</script>`)
    return
  }
  const fp = urlPath.startsWith('/node_modules/')
    ? path.join(root, urlPath.slice(1))
    : urlPath.startsWith('/dae/')
      ? path.join(daeDir, urlPath.slice(5))
      : null
  if (!fp || !fs.existsSync(fp)) {
    res.writeHead(404)
    res.end('Not found')
    return
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' })
  fs.createReadStream(fp).pipe(res)
})

await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const exe = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]
  .filter(Boolean)
  .find((p) => fs.existsSync(p))

const browser = await chromium.launch({ executablePath: exe, headless: true })
const page = await browser.newPage()
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' })
const result = await page.evaluate(() => window.convertDAE())
const buf = Buffer.from(result.b64, 'base64')
fs.writeFileSync(outFile, buf)
result.meta.glbBytes = buf.length

const statsPath = path.join(root, 'tools/house-export-stats.json')
const existing = fs.existsSync(statsPath) ? JSON.parse(fs.readFileSync(statsPath, 'utf8')) : {}
existing['modern-apartment-interior'] = result.meta
fs.writeFileSync(statsPath, JSON.stringify(existing, null, 2))

console.log('DONE modern-apartment-interior:', (buf.length / 1048576).toFixed(2), 'MB |', result.meta)
await browser.close()
server.close()
