import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { cpSync } from 'node:fs'
import { basename, resolve } from 'node:path'

// Retain vendor copyright banners even when minification removes inline comments.
const gsapNotices = ['gsap-core', 'CSSPlugin', 'Observer', 'ScrollTrigger']
  .map(
    (name) =>
      readFileSync(resolve(import.meta.dirname, 'node_modules/gsap', name + '.js'), 'utf8').match(
        /\/\*![\s\S]*?\*\//,
      )?.[0],
  )
  .join('\n')
export default defineConfig({
  base: process.env.BASE_PATH || './',
  // Keep legacy model sources on disk without shipping them with the new tour.
  plugins: [
    {
      name: 'strata-public-assets',
      apply: 'build',
      writeBundle(options) {
        if (!options.dir) throw Error('Missing build directory')
        cpSync(resolve(import.meta.dirname, 'public'), options.dir, {
          recursive: true,
          filter: (from) => !['pasha_staged.glb', 'house_fully_furnished.glb'].includes(basename(from)),
        })
      },
    },
  ],
  build: {
    copyPublicDir: false,
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: { banner: (chunk) => (chunk.name === 'main' ? gsapNotices : '') },
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        audit: resolve(import.meta.dirname, 'audit.html'),
        library: resolve(import.meta.dirname, 'library.html'),
        furniture: resolve(import.meta.dirname, 'furniture.html'),
        'house-modern-modular-15': resolve(import.meta.dirname, 'houses/modern-modular-house-15.html'),
        'house-fully-furnished': resolve(import.meta.dirname, 'houses/house-fully-furnished.html'),
        'house-american': resolve(import.meta.dirname, 'houses/american-house.html'),
        'house-realistic': resolve(import.meta.dirname, 'houses/realistic-house-with-interior.html'),
        'house-mansion': resolve(import.meta.dirname, 'houses/mansion-with-full-interior.html'),
        'house-modern-apartment': resolve(import.meta.dirname, 'houses/modern-apartment-interior.html'),
        'house-3d-floor-plan': resolve(import.meta.dirname, 'houses/3d-floor-plan-apartment-flat.html'),
      },
    },
  },
})
