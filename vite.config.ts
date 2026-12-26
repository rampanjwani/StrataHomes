import { defineConfig, type Plugin } from 'vite'
import { cpSync } from 'node:fs'
import { basename, resolve } from 'node:path'

// Runtime assets only. Keep source exports and superseded bakes available to the tools.
const offlineOnly = new Set([
  'library',
  'pasha_staged.glb',
  'house_fully_furnished.glb',
  'american-evening.webp',
  'grass_ground.webp',
  'grass_ground_n.webp',
  'leaves.webp',
  'woodland.webp',
])

const sharedDraco = (): Plugin => ({
  // Both entry points explicitly use public/draco/. Avoid emitting the
  // loader's additional general-purpose and glTF default decoders.
  name: 'strata-shared-draco',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/loaders/DRACOLoader.js')) return
    return code.replace(
      /new URL\(\s*'\.\.\/libs\/draco\/(?:gltf\/)?([\w.]+)'\s*,\s*import\.meta\.url\s*\)\.toString\(\)/g,
      "'./draco/$1'",
    )
  },
})

export default defineConfig({
  worker: { plugins: () => [sharedDraco()] },
  base: process.env.BASE_PATH || './',
  // Keep legacy model sources on disk without shipping them with the new tour.
  plugins: [
    {
      name: 'retired-gallery-pages',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = req.url?.split('?')[0] ?? ''
          if (!/^\/(library|furniture|houses\/[^/]+)(\.html)?\/?$/.test(path)) return next()
          res.writeHead(302, { Location: '/' }).end()
        })
      },
    },
    sharedDraco(),
    {
      name: 'strata-public-assets',
      apply: 'build',
      writeBundle(options) {
        if (!options.dir) throw Error('Missing build directory')
        cpSync(resolve(import.meta.dirname, 'public'), options.dir, {
          recursive: true,
          filter: (from) => !offlineOnly.has(basename(from)),
        })
      },
    },
  ],
  build: {
    copyPublicDir: false,
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        audit: resolve(import.meta.dirname, 'audit.html'),
      },
    },
  },
})
